import uuid
from datetime import datetime
from sqlalchemy import Column, String, DateTime, ForeignKey, Integer, BigInteger, Text
from sqlalchemy.orm import relationship

from app.core.database import Base


def gen_uuid():
    return str(uuid.uuid4())


class Project(Base):
    __tablename__ = "projects"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False)
    description = Column(Text, default="")
    owner_id = Column(String, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", back_populates="projects")
    files = relationship("File", back_populates="project", cascade="all, delete-orphan")
    share_links = relationship("ShareLink", back_populates="project", cascade="all, delete-orphan")


class File(Base):
    __tablename__ = "files"

    id = Column(String, primary_key=True, default=gen_uuid)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    created_by = Column(String, ForeignKey("users.id"), nullable=False)

    name = Column(String, nullable=False)          # display name
    original_name = Column(String, nullable=False) # original filename
    file_type = Column(String, nullable=False)     # '3dtiles' | 'geotiff' | 'geojson' | 'kml'
    size_bytes = Column(BigInteger, default=0)
    status = Column(String, default="ready")       # 'uploading' | 'ready' | 'error'
    error_message = Column(Text, nullable=True)

    # MinIO paths
    raw_path = Column(String, nullable=True)       # for geotiff/geojson/kml
    tileset_path = Column(String, nullable=True)   # for 3dtiles: path to tileset.json

    created_at = Column(DateTime, default=datetime.utcnow)

    project = relationship("Project", back_populates="files")
    created_by_user = relationship("User", back_populates="files")
    share_links = relationship("ShareLink", back_populates="file")


class ShareLink(Base):
    __tablename__ = "share_links"

    id = Column(String, primary_key=True, default=gen_uuid)
    token = Column(String, unique=True, nullable=False, index=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String, ForeignKey("projects.id"), nullable=True)
    file_id = Column(String, ForeignKey("files.id"), nullable=True)
    created_by = Column(String, ForeignKey("users.id"), nullable=False)
    expires_at = Column(DateTime, nullable=True)  # None = never expires
    created_at = Column(DateTime, default=datetime.utcnow)

    project = relationship("Project", back_populates="share_links")
    file = relationship("File", back_populates="share_links")


class Annotation(Base):
    __tablename__ = "annotations"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    file_id = Column(String, ForeignKey("files.id", ondelete="CASCADE"), nullable=False)
    created_by = Column(String, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False, default="Annotation")
    description = Column(String, default="")
    annotation_type = Column(String, nullable=False)  # "point" | "polyline" | "polygon"
    geometry = Column(Text, nullable=False)            # GeoJSON geometry string
    style = Column(Text, default="{}")                 # JSON: color, width, fill opacity
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    annotation_file = relationship("File")
    creator = relationship("User")
