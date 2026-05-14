from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import Base, engine
from app.api.v1 import auth, projects, files, share, annotations
import app.models  # ensure models are registered

# Create tables on startup (use Alembic in production)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="GX-GeoShare API",
    description="Drone data sharing platform — upload Cesium 3D Tiles and GeoTIFF, share via link",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(projects.router, prefix="/api/v1")
app.include_router(files.router, prefix="/api/v1")
app.include_router(share.router, prefix="/api/v1")
app.include_router(annotations.router, prefix="/api/v1")


@app.get("/health")
def health():
    return {"status": "ok", "service": "gx-geoshare-api"}
