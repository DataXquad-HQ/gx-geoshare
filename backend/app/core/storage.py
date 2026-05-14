from datetime import datetime, timedelta
import io
import zipfile
from minio import Minio
from minio.commonconfig import CopySource

from app.core.config import settings

_client: Minio = None


def get_minio() -> Minio:
    global _client
    if _client is None:
        _client = Minio(
            settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_SECURE,
        )
    return _client


def upload_file(object_name: str, data: bytes, content_type: str = "application/octet-stream") -> str:
    """Upload bytes to MinIO, return object path."""
    client = get_minio()
    client.put_object(
        settings.MINIO_BUCKET,
        object_name,
        io.BytesIO(data),
        length=len(data),
        content_type=content_type,
    )
    return object_name


def extract_and_upload_zip(zip_data: bytes, prefix: str) -> str:
    """Extract ZIP contents to MinIO under prefix/, return tileset.json path."""
    client = get_minio()
    tileset_path = None

    with zipfile.ZipFile(io.BytesIO(zip_data)) as zf:
        for name in zf.namelist():
            if name.endswith("/"):
                continue  # skip directories
            data = zf.read(name)
            # Strip leading directory if ZIP has single root folder
            parts = name.split("/")
            clean_name = "/".join(parts[1:]) if len(parts) > 1 else name
            object_name = f"{prefix}/{clean_name}"
            content_type = _guess_content_type(clean_name)
            client.put_object(
                settings.MINIO_BUCKET,
                object_name,
                io.BytesIO(data),
                length=len(data),
                content_type=content_type,
            )
            if clean_name == "tileset.json" or name.endswith("tileset.json"):
                tileset_path = object_name

    return tileset_path


def get_presigned_url(object_name: str, expires_hours: int = 12) -> str:
    """Generate a presigned GET URL."""
    client = get_minio()
    url = client.presigned_get_object(
        settings.MINIO_BUCKET,
        object_name,
        expires=timedelta(hours=expires_hours),
    )
    return url


def delete_prefix(prefix: str):
    """Delete all objects under a prefix."""
    client = get_minio()
    objects = client.list_objects(settings.MINIO_BUCKET, prefix=prefix, recursive=True)
    for obj in objects:
        client.remove_object(settings.MINIO_BUCKET, obj.object_name)


def validate_zip_has_tileset(zip_data: bytes) -> bool:
    """Check that ZIP contains a tileset.json."""
    try:
        with zipfile.ZipFile(io.BytesIO(zip_data)) as zf:
            names = zf.namelist()
            return any("tileset.json" in n for n in names)
    except Exception:
        return False


def _guess_content_type(filename: str) -> str:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    return {
        "json": "application/json",
        "b3dm": "application/octet-stream",
        "pnts": "application/octet-stream",
        "i3dm": "application/octet-stream",
        "cmpt": "application/octet-stream",
        "glb": "model/gltf-binary",
        "gltf": "model/gltf+json",
        "tif": "image/tiff",
        "tiff": "image/tiff",
        "geojson": "application/geo+json",
        "kml": "application/vnd.google-earth.kml+xml",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
    }.get(ext, "application/octet-stream")
