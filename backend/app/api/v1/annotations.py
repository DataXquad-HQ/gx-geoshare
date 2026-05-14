"""Annotation CRUD + export endpoints."""
import csv
import json
import io
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.project import Annotation, File
from app.schemas.project import AnnotationCreate, AnnotationUpdate, AnnotationOut

router = APIRouter(prefix="/annotations", tags=["annotations"])


# ── helpers ──────────────────────────────────────────────────────────────────

def _get_annotation_or_404(annotation_id: str, db: Session) -> Annotation:
    ann = db.query(Annotation).filter(Annotation.id == annotation_id).first()
    if not ann:
        raise HTTPException(status_code=404, detail="Annotation not found")
    return ann


def _centroid_from_geojson(geometry_str: str) -> tuple[float, float]:
    """Return (lon, lat) centroid for any geometry type."""
    try:
        geom = json.loads(geometry_str)
        gtype = geom.get("type", "")
        coords = geom.get("coordinates", [])

        if gtype == "Point":
            return coords[0], coords[1]
        elif gtype == "MultiPoint":
            lons = [c[0] for c in coords]
            lats = [c[1] for c in coords]
            return sum(lons) / len(lons), sum(lats) / len(lats)
        elif gtype == "LineString":
            lons = [c[0] for c in coords]
            lats = [c[1] for c in coords]
            return sum(lons) / len(lons), sum(lats) / len(lats)
        elif gtype == "Polygon":
            ring = coords[0]
            lons = [c[0] for c in ring]
            lats = [c[1] for c in ring]
            return sum(lons) / len(lons), sum(lats) / len(lats)
        elif gtype in ("MultiLineString", "MultiPolygon"):
            flat = []
            for sub in coords:
                if gtype == "MultiLineString":
                    flat.extend(sub)
                else:
                    flat.extend(sub[0])
            lons = [c[0] for c in flat]
            lats = [c[1] for c in flat]
            return sum(lons) / len(lons), sum(lats) / len(lats)
    except Exception:
        pass
    return 0.0, 0.0


def _geom_to_wkt(geometry_str: str) -> str:
    """Convert GeoJSON geometry to a simple WKT string (centroid point)."""
    lon, lat = _centroid_from_geojson(geometry_str)
    return f"POINT({lon} {lat})"


# ── CREATE ────────────────────────────────────────────────────────────────────

@router.post("", response_model=AnnotationOut, status_code=201)
def create_annotation(
    payload: AnnotationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify file exists
    file = db.query(File).filter(File.id == payload.file_id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    ann = Annotation(
        file_id=payload.file_id,
        created_by=current_user.id,
        name=payload.name,
        description=payload.description,
        annotation_type=payload.annotation_type,
        geometry=payload.geometry,
        style=payload.style,
    )
    db.add(ann)
    db.commit()
    db.refresh(ann)
    return ann


# ── LIST ──────────────────────────────────────────────────────────────────────

@router.get("", response_model=List[AnnotationOut])
def list_annotations(
    file_id: str = Query(..., description="Filter by file ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(Annotation).filter(Annotation.file_id == file_id).all()


# ── EXPORT ────────────────────────────────────────────────────────────────────

@router.get("/export")
def export_annotations(
    file_id: str = Query(...),
    format: str = Query("geojson", regex="^(geojson|kml|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    annotations = db.query(Annotation).filter(Annotation.file_id == file_id).all()

    if format == "geojson":
        features = []
        for ann in annotations:
            try:
                geom = json.loads(ann.geometry)
            except Exception:
                geom = None
            features.append({
                "type": "Feature",
                "geometry": geom,
                "properties": {
                    "id": ann.id,
                    "name": ann.name,
                    "description": ann.description,
                    "annotation_type": ann.annotation_type,
                    "created_at": ann.created_at.isoformat(),
                },
            })
        collection = {"type": "FeatureCollection", "features": features}
        content = json.dumps(collection, indent=2)
        return Response(
            content=content,
            media_type="application/geo+json",
            headers={"Content-Disposition": f'attachment; filename="annotations_{file_id}.geojson"'},
        )

    elif format == "kml":
        placemarks = []
        for ann in annotations:
            try:
                geom = json.loads(ann.geometry)
                gtype = geom.get("type", "")
                coords = geom.get("coordinates", [])

                if gtype == "Point":
                    coord_str = f"{coords[0]},{coords[1]},{coords[2] if len(coords) > 2 else 0}"
                    geom_kml = f"<Point><coordinates>{coord_str}</coordinates></Point>"
                elif gtype == "LineString":
                    coord_str = " ".join(
                        f"{c[0]},{c[1]},{c[2] if len(c) > 2 else 0}" for c in coords
                    )
                    geom_kml = f"<LineString><coordinates>{coord_str}</coordinates></LineString>"
                elif gtype == "Polygon":
                    ring = coords[0]
                    coord_str = " ".join(
                        f"{c[0]},{c[1]},{c[2] if len(c) > 2 else 0}" for c in ring
                    )
                    geom_kml = (
                        f"<Polygon><outerBoundaryIs><LinearRing>"
                        f"<coordinates>{coord_str}</coordinates>"
                        f"</LinearRing></outerBoundaryIs></Polygon>"
                    )
                else:
                    lon, lat = _centroid_from_geojson(ann.geometry)
                    geom_kml = f"<Point><coordinates>{lon},{lat},0</coordinates></Point>"
            except Exception:
                geom_kml = ""

            placemarks.append(
                f"<Placemark>"
                f"<name>{ann.name}</name>"
                f"<description>{ann.description}</description>"
                f"{geom_kml}"
                f"</Placemark>"
            )

        kml = (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<kml xmlns="http://www.opengis.net/kml/2.2">'
            "<Document>"
            + "".join(placemarks)
            + "</Document></kml>"
        )
        return Response(
            content=kml,
            media_type="application/vnd.google-earth.kml+xml",
            headers={"Content-Disposition": f'attachment; filename="annotations_{file_id}.kml"'},
        )

    else:  # csv
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["name", "type", "description", "geometry_wkt"])
        for ann in annotations:
            wkt = _geom_to_wkt(ann.geometry)
            writer.writerow([ann.name, ann.annotation_type, ann.description, wkt])
        return Response(
            content=output.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="annotations_{file_id}.csv"'},
        )


# ── UPDATE ────────────────────────────────────────────────────────────────────

@router.put("/{annotation_id}", response_model=AnnotationOut)
def update_annotation(
    annotation_id: str,
    payload: AnnotationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ann = _get_annotation_or_404(annotation_id, db)
    if ann.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    if payload.name is not None:
        ann.name = payload.name
    if payload.description is not None:
        ann.description = payload.description
    if payload.geometry is not None:
        ann.geometry = payload.geometry
    if payload.style is not None:
        ann.style = payload.style

    from datetime import datetime
    ann.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(ann)
    return ann


# ── DELETE ────────────────────────────────────────────────────────────────────

@router.delete("/{annotation_id}", status_code=204)
def delete_annotation(
    annotation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ann = _get_annotation_or_404(annotation_id, db)
    if ann.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    db.delete(ann)
    db.commit()
