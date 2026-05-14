# GX-GeoShare

A geospatial data sharing platform for drone operators and GIS teams. Upload Cesium 3D Tiles, GeoTIFF, GeoJSON and KML datasets to cloud storage, visualize them in an interactive 3D globe (powered by Resium + CesiumJS), and share projects or individual files via secure public links — no account required to view.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser / Client                         │
│  React 18 + Vite + Resium (CesiumJS)  ◄──────────────────────► │
│  Tailwind CSS                                                   │
└──────────────┬───────────────────────────────┬─────────────────┘
               │ HTTP REST (port 80/443)        │ Direct presigned URL
               ▼                               ▼
┌─────────────────────────┐       ┌────────────────────────────┐
│  nginx (port 80)        │       │  MinIO (port 9000)         │
│  Static file server     │       │  S3-compatible object store│
│  React SPA + SPA routing│       │  Bucket: geoshare-files    │
└─────────────────────────┘       └────────────────────────────┘
                                              ▲
               ┌───────────────────────────────┘
               │ presigned URLs / bucket ops
┌─────────────────────────┐
│  FastAPI backend        │
│  (port 8000)            │
│  - Auth (JWT)           │
│  - Projects CRUD        │
│  - File upload          │
│  - Share links          │
│  - Annotations          │
└──────────┬──────────────┘
           │ SQLAlchemy ORM
           ▼
┌─────────────────────────┐
│  PostgreSQL 16          │
│  (port 5432)            │
│  Users, Projects, Files │
│  ShareLinks, Annotations│
└─────────────────────────┘
```

---

## Quick Start — Dev Mode (infra in Docker, code local)

Best for active development with hot-reload.

**1. Start infrastructure (Postgres + MinIO):**
```bash
cd ~/projects/gx-geoshare
docker compose up -d postgres minio minio-init
```

**2. Start backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # edit as needed
uvicorn app.main:app --reload --port 8000
```

**3. Start frontend:**
```bash
cd frontend
npm install
VITE_API_URL=http://localhost:8000 npm run dev
```

Open **http://localhost:5173**

---

## Quick Start — Full Docker Stack

Runs everything in containers — no local Python or Node required.

```bash
cd ~/projects/gx-geoshare

# Optional: copy and edit .env
cp .env.example .env
# Edit SECRET_KEY for production!

docker compose up --build
```

| Service  | URL                          |
|----------|------------------------------|
| Frontend | http://localhost             |
| Backend  | http://localhost:8000/docs   |
| MinIO UI | http://localhost:9001        |

To bring down and remove volumes:
```bash
docker compose down -v
```

---

## Environment Variables

| Variable                    | Default                              | Description                                   |
|-----------------------------|--------------------------------------|-----------------------------------------------|
| `POSTGRES_PASSWORD`         | `geoshare_dev`                       | PostgreSQL password                           |
| `SECRET_KEY`                | `change-me-in-production-...`        | JWT signing key — **change in production!**   |
| `MINIO_ACCESS_KEY`          | `minioadmin`                         | MinIO root user / access key                  |
| `MINIO_SECRET_KEY`          | `minioadmin123`                      | MinIO root password / secret key              |
| `MINIO_BUCKET`              | `geoshare-files`                     | MinIO bucket name                             |
| `FRONTEND_URL`              | `http://localhost`                   | Allowed CORS origin for frontend              |
| `VITE_API_URL`              | `http://localhost:8000`              | Backend API URL baked into the frontend build |

Generate a secure secret key:
```bash
openssl rand -hex 32
```

---

## API Endpoints

| Method | Path                                    | Auth     | Description                       |
|--------|-----------------------------------------|----------|-----------------------------------|
| POST   | `/api/v1/auth/register`                 | —        | Register new user                 |
| POST   | `/api/v1/auth/login`                    | —        | Login → returns JWT tokens        |
| POST   | `/api/v1/auth/refresh`                  | —        | Refresh access token              |
| GET    | `/api/v1/projects`                      | ✅ JWT   | List user's projects              |
| POST   | `/api/v1/projects`                      | ✅ JWT   | Create project                    |
| GET    | `/api/v1/projects/{id}`                 | ✅ JWT   | Get project details               |
| PUT    | `/api/v1/projects/{id}`                 | ✅ JWT   | Update project                    |
| DELETE | `/api/v1/projects/{id}`                 | ✅ JWT   | Delete project                    |
| GET    | `/api/v1/projects/{id}/files`           | ✅ JWT   | List files in project             |
| POST   | `/api/v1/files/upload-url`              | ✅ JWT   | Get presigned upload URL          |
| POST   | `/api/v1/files`                         | ✅ JWT   | Register uploaded file            |
| GET    | `/api/v1/files/{id}`                    | ✅ JWT   | Get file metadata                 |
| DELETE | `/api/v1/files/{id}`                    | ✅ JWT   | Delete file                       |
| POST   | `/api/v1/share`                         | ✅ JWT   | Create share link                 |
| GET    | `/api/v1/share/{token}`                 | —        | Resolve share link (public)       |
| GET    | `/api/v1/files/{id}/annotations`        | ✅ JWT   | List annotations on a file        |
| POST   | `/api/v1/files/{id}/annotations`        | ✅ JWT   | Create annotation                 |
| PUT    | `/api/v1/annotations/{id}`             | ✅ JWT   | Update annotation                 |
| DELETE | `/api/v1/annotations/{id}`             | ✅ JWT   | Delete annotation                 |
| GET    | `/health`                               | —        | Health check                      |

Interactive API docs: **http://localhost:8000/docs**

---

## Directory Structure

```
gx-geoshare/
├── docker-compose.yml          # Full-stack container orchestration
├── .env                        # Local dev environment variables (git-ignored)
├── .env.example                # Template — copy to .env
├── .gitignore
├── README.md
│
├── backend/
│   ├── Dockerfile              # Python 3.11-slim, runs alembic + uvicorn
│   ├── requirements.txt
│   ├── alembic.ini             # Alembic config (DB URL loaded from env)
│   ├── alembic/
│   │   ├── env.py              # Migration env — loads .env, imports all models
│   │   ├── script.py.mako
│   │   └── versions/
│   │       └── 20a08b4aeddb_initial_schema.py   # Initial DB schema migration
│   └── app/
│       ├── main.py             # FastAPI app, CORS, router registration
│       ├── api/v1/
│       │   ├── auth.py
│       │   ├── projects.py
│       │   ├── files.py
│       │   ├── share.py
│       │   └── annotations.py
│       ├── core/
│       │   ├── config.py       # pydantic-settings: reads from env/.env
│       │   ├── database.py     # SQLAlchemy engine + session
│       │   ├── security.py     # JWT helpers
│       │   └── storage.py      # MinIO client
│       ├── models/
│       │   ├── user.py
│       │   └── project.py      # Project, File, ShareLink, Annotation
│       └── schemas/
│           ├── auth.py
│           └── project.py
│
└── frontend/
    ├── Dockerfile              # node:20-alpine build → nginx:alpine serve
    ├── nginx.conf              # SPA routing, gzip, asset caching
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── api/                # Axios client + typed API calls
        ├── components/         # Navbar, FileCard, ShareModal, Annotation*
        ├── pages/              # Login, Register, Dashboard, Project, Viewer, SharedViewer
        └── store/              # Zustand auth store
```

---

## Development Roadmap

### ✅ MVP (Sprint 1-4 — complete)
- User auth (register / login / JWT refresh)
- Project and file management CRUD
- MinIO file upload via presigned URLs
- Cesium 3D globe viewer (3D Tiles + GeoTIFF + GeoJSON + KML)
- Annotation system (point / polyline / polygon)
- Public share links (no login required to view)
- Full Docker Compose production stack
- Alembic database migrations

### 🔜 v1.1 — Collaboration & Polish
- [ ] Team/organization support — invite members to projects
- [ ] File processing pipeline — auto-tile GeoTIFF uploads (GDAL → Cesium terrain)
- [ ] Annotation commenting — threaded discussion per annotation
- [ ] Email notifications on share link access
- [ ] Admin dashboard — usage stats, user management

### 🔮 v1.2 — Enterprise & Scale
- [ ] SSO / OIDC integration (Auth0, Keycloak)
- [ ] Multi-region storage (S3 in AWS, Azure Blob, GCS)
- [ ] WebSocket real-time collaboration — live annotation editing
- [ ] Export annotations as GeoJSON / KML
- [ ] Offline-capable PWA with service worker caching
- [ ] Audit log — track who viewed, downloaded, or edited what
