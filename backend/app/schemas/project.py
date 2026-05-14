from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict


class ProjectCreate(BaseModel):
    name: str
    description: str = ""


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class ProjectOut(BaseModel):
    id: str
    name: str
    description: str
    owner_id: str
    created_at: datetime
    file_count: int = 0

    class Config:
        from_attributes = True


class FileOut(BaseModel):
    id: str
    project_id: str
    name: str
    original_name: str
    file_type: str
    size_bytes: int
    status: str
    error_message: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class FileViewResponse(BaseModel):
    id: str
    name: str
    file_type: str
    url: str                          # presigned URL (geotiff/geojson/kml)
    tileset_url: Optional[str] = None # presigned URL for tileset.json (3dtiles)


class ShareLinkCreate(BaseModel):
    file_id: Optional[str] = None
    project_id: Optional[str] = None
    expires_hours: Optional[int] = None  # None = never


class ShareLinkOut(BaseModel):
    id: str
    token: str
    file_id: Optional[str] = None
    project_id: Optional[str] = None
    expires_at: Optional[datetime] = None
    created_at: datetime
    share_url: str

    class Config:
        from_attributes = True


class SharedViewResponse(BaseModel):
    token: str
    file: Optional[FileViewResponse] = None
    project: Optional[ProjectOut] = None
    files: Optional[List[FileViewResponse]] = None


# ── Annotation schemas ───────────────────────────────────────────────────────

class AnnotationCreate(BaseModel):
    file_id: str
    name: str = "Annotation"
    description: str = ""
    annotation_type: str  # point | polyline | polygon
    geometry: str         # GeoJSON geometry as JSON string
    style: str = "{}"


class AnnotationUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    geometry: Optional[str] = None
    style: Optional[str] = None


class AnnotationOut(BaseModel):
    id: str
    file_id: str
    created_by: str
    name: str
    description: str
    annotation_type: str
    geometry: str
    style: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
