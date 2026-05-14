from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.storage import get_presigned_url
from app.models.user import User
from app.models.project import Project, File, ShareLink
from app.schemas.project import ShareLinkCreate, ShareLinkOut, SharedViewResponse, FileViewResponse, ProjectOut

router = APIRouter(prefix="/share", tags=["share"])


@router.post("", response_model=ShareLinkOut, status_code=201)
def create_share_link(
    data: ShareLinkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not data.file_id and not data.project_id:
        raise HTTPException(status_code=400, detail="Either file_id or project_id required")

    # Validate ownership
    if data.file_id:
        f = db.query(File).filter(File.id == data.file_id).first()
        if not f:
            raise HTTPException(status_code=404, detail="File not found")
        p = db.query(Project).filter(Project.id == f.project_id, Project.owner_id == current_user.id).first()
        if not p:
            raise HTTPException(status_code=403, detail="Access denied")

    if data.project_id:
        p = db.query(Project).filter(Project.id == data.project_id, Project.owner_id == current_user.id).first()
        if not p:
            raise HTTPException(status_code=404, detail="Project not found")

    expires_at = None
    if data.expires_hours:
        expires_at = datetime.utcnow() + timedelta(hours=data.expires_hours)

    link = ShareLink(
        file_id=data.file_id,
        project_id=data.project_id,
        created_by=current_user.id,
        expires_at=expires_at,
    )
    db.add(link)
    db.commit()
    db.refresh(link)

    return ShareLinkOut(
        id=link.id,
        token=link.token,
        file_id=link.file_id,
        project_id=link.project_id,
        expires_at=link.expires_at,
        created_at=link.created_at,
        share_url=f"/share/{link.token}",
    )


@router.get("/{token}", response_model=SharedViewResponse)
def resolve_share_link(token: str, db: Session = Depends(get_db)):
    link = db.query(ShareLink).filter(ShareLink.token == token).first()
    if not link:
        raise HTTPException(status_code=404, detail="Share link not found")

    if link.expires_at and link.expires_at < datetime.utcnow():
        raise HTTPException(status_code=403, detail="This share link has expired")

    response = SharedViewResponse(token=token)

    if link.file_id:
        f = db.query(File).filter(File.id == link.file_id).first()
        if f and f.status == "ready":
            response.file = _build_file_view(f)

    elif link.project_id:
        p = db.query(Project).filter(Project.id == link.project_id).first()
        if p:
            response.project = ProjectOut.model_validate(p)
            files = db.query(File).filter(File.project_id == p.id, File.status == "ready").all()
            response.files = [_build_file_view(f) for f in files]

    return response


def _build_file_view(f: File) -> FileViewResponse:
    if f.file_type == "3dtiles":
        url = get_presigned_url(f.tileset_path, expires_hours=12)
        return FileViewResponse(id=f.id, name=f.name, file_type=f.file_type, url=url, tileset_url=url)
    else:
        url = get_presigned_url(f.raw_path, expires_hours=12)
        return FileViewResponse(id=f.id, name=f.name, file_type=f.file_type, url=url)
