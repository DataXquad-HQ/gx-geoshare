from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, Form
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.storage import (
    upload_file, extract_and_upload_zip, get_presigned_url,
    delete_prefix, validate_zip_has_tileset
)
from app.models.user import User
from app.models.project import Project, File
from app.schemas.project import FileOut, FileViewResponse

router = APIRouter(prefix="/files", tags=["files"])

ALLOWED_TYPES = {
    "application/zip": "3dtiles",
    "application/x-zip-compressed": "3dtiles",
    "application/octet-stream": "3dtiles",  # some browsers send this for zip
    "image/tiff": "geotiff",
    "image/geo+tiff": "geotiff",
    "application/geo+json": "geojson",
    "application/json": "geojson",
    "application/vnd.google-earth.kml+xml": "kml",
    "text/xml": "kml",
    "application/xml": "kml",
}

EXT_TYPE_MAP = {
    ".zip": "3dtiles",
    ".tif": "geotiff",
    ".tiff": "geotiff",
    ".geojson": "geojson",
    ".json": "geojson",
    ".kml": "kml",
}


def _detect_file_type(filename: str, content_type: str) -> str:
    """Detect file type from extension first, then content-type."""
    import os
    ext = os.path.splitext(filename.lower())[1]
    if ext in EXT_TYPE_MAP:
        return EXT_TYPE_MAP[ext]
    return ALLOWED_TYPES.get(content_type, "unknown")


@router.get("/project/{project_id}", response_model=List[FileOut])
def list_project_files(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    project = db.query(Project).filter(Project.id == project_id, Project.owner_id == current_user.id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    files = db.query(File).filter(File.project_id == project_id).order_by(File.created_at.desc()).all()
    return files


@router.post("/upload", response_model=FileOut, status_code=201)
async def upload_file_endpoint(
    file: UploadFile,
    project_id: str = Form(...),
    name: str = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Check project ownership
    project = db.query(Project).filter(Project.id == project_id, Project.owner_id == current_user.id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    file_data = await file.read()
    size = len(file_data)

    # Detect type
    file_type = _detect_file_type(file.filename or "", file.content_type or "")
    if file_type == "unknown":
        raise HTTPException(
            status_code=400,
            detail="Unsupported format. Supported: .zip (3D Tiles), .tif/.tiff (GeoTIFF), .geojson, .kml"
        )

    display_name = name or file.filename or "Unnamed"

    # Create DB record
    db_file = File(
        project_id=project_id,
        created_by=current_user.id,
        name=display_name,
        original_name=file.filename or display_name,
        file_type=file_type,
        size_bytes=size,
        status="uploading",
    )
    db.add(db_file)
    db.commit()
    db.refresh(db_file)

    try:
        if file_type == "3dtiles":
            # Validate ZIP contains tileset.json
            if not validate_zip_has_tileset(file_data):
                db_file.status = "error"
                db_file.error_message = "ZIP must contain a tileset.json file"
                db.commit()
                raise HTTPException(status_code=400, detail="ZIP must contain a tileset.json file")

            tileset_path = extract_and_upload_zip(file_data, f"tiles/{db_file.id}")
            db_file.tileset_path = tileset_path
            db_file.status = "ready"

        elif file_type == "geotiff":
            object_name = f"files/{db_file.id}/{file.filename}"
            upload_file(object_name, file_data, "image/tiff")
            db_file.raw_path = object_name
            db_file.status = "ready"

        elif file_type in ("geojson", "kml"):
            content_type = "application/geo+json" if file_type == "geojson" else "application/vnd.google-earth.kml+xml"
            object_name = f"files/{db_file.id}/{file.filename}"
            upload_file(object_name, file_data, content_type)
            db_file.raw_path = object_name
            db_file.status = "ready"

        db.commit()
        db.refresh(db_file)

    except HTTPException:
        raise
    except Exception as e:
        db_file.status = "error"
        db_file.error_message = str(e)
        db.commit()
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

    return db_file


@router.get("/{file_id}", response_model=FileOut)
def get_file(file_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    f = _get_file_for_user(file_id, current_user, db)
    return f


@router.get("/{file_id}/view", response_model=FileViewResponse)
def get_file_view(file_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    f = _get_file_for_user(file_id, current_user, db)
    return _build_view_response(f)


@router.delete("/{file_id}", status_code=204)
def delete_file(file_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    f = _get_file_for_user(file_id, current_user, db)
    try:
        delete_prefix(f"tiles/{f.id}")
        delete_prefix(f"files/{f.id}")
    except Exception:
        pass
    db.delete(f)
    db.commit()


def _get_file_for_user(file_id: str, user: User, db: Session) -> File:
    f = db.query(File).filter(File.id == file_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    project = db.query(Project).filter(Project.id == f.project_id, Project.owner_id == user.id).first()
    if not project:
        raise HTTPException(status_code=403, detail="Access denied")
    return f


def _build_view_response(f: File) -> FileViewResponse:
    if f.status != "ready":
        raise HTTPException(status_code=400, detail=f"File is not ready (status: {f.status})")

    if f.file_type == "3dtiles":
        tileset_url = get_presigned_url(f.tileset_path, expires_hours=12)
        return FileViewResponse(
            id=f.id,
            name=f.name,
            file_type=f.file_type,
            url=tileset_url,
            tileset_url=tileset_url,
        )
    else:
        url = get_presigned_url(f.raw_path, expires_hours=12)
        return FileViewResponse(
            id=f.id,
            name=f.name,
            file_type=f.file_type,
            url=url,
        )
