from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.project import Project, File
from app.schemas.project import ProjectCreate, ProjectUpdate, ProjectOut

router = APIRouter(prefix="/projects", tags=["projects"])


def _get_project_or_404(project_id: str, user: User, db: Session) -> Project:
    p = db.query(Project).filter(Project.id == project_id, Project.owner_id == user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    return p


@router.get("", response_model=List[ProjectOut])
def list_projects(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    projects = db.query(Project).filter(Project.owner_id == current_user.id).order_by(Project.created_at.desc()).all()
    result = []
    for p in projects:
        count = db.query(File).filter(File.project_id == p.id).count()
        out = ProjectOut.model_validate(p)
        out.file_count = count
        result.append(out)
    return result


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(data: ProjectCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    project = Project(name=data.name, description=data.description, owner_id=current_user.id)
    db.add(project)
    db.commit()
    db.refresh(project)
    out = ProjectOut.model_validate(project)
    out.file_count = 0
    return out


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    p = _get_project_or_404(project_id, current_user, db)
    count = db.query(File).filter(File.project_id == p.id).count()
    out = ProjectOut.model_validate(p)
    out.file_count = count
    return out


@router.put("/{project_id}", response_model=ProjectOut)
def update_project(project_id: str, data: ProjectUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    p = _get_project_or_404(project_id, current_user, db)
    if data.name is not None:
        p.name = data.name
    if data.description is not None:
        p.description = data.description
    db.commit()
    db.refresh(p)
    count = db.query(File).filter(File.project_id == p.id).count()
    out = ProjectOut.model_validate(p)
    out.file_count = count
    return out


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    from app.core.storage import delete_prefix
    p = _get_project_or_404(project_id, current_user, db)
    # Delete all file storage
    files = db.query(File).filter(File.project_id == p.id).all()
    for f in files:
        try:
            delete_prefix(f"tiles/{f.id}")
            delete_prefix(f"files/{f.id}")
        except Exception:
            pass
    db.delete(p)
    db.commit()
