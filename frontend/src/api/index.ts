import api from './client'

export interface User { id: string; email: string; name: string; created_at: string }
export interface TokenResponse { access_token: string; refresh_token: string; token_type: string; user: User }

export const authApi = {
  register: (email: string, name: string, password: string) =>
    api.post<TokenResponse>('/auth/register', { email, name, password }),
  login: (email: string, password: string) =>
    api.post<TokenResponse>('/auth/login', { email, password }),
  me: () => api.get<User>('/auth/me'),
}

export interface Project {
  id: string; name: string; description: string
  owner_id: string; created_at: string; file_count: number
}

export const projectsApi = {
  list: () => api.get<Project[]>('/projects'),
  create: (name: string, description?: string) =>
    api.post<Project>('/projects', { name, description: description || '' }),
  get: (id: string) => api.get<Project>(`/projects/${id}`),
  update: (id: string, data: { name?: string; description?: string }) =>
    api.put<Project>(`/projects/${id}`, data),
  delete: (id: string) => api.delete(`/projects/${id}`),
}

export interface GeoFile {
  id: string; project_id: string; name: string; original_name: string
  file_type: string; size_bytes: number; status: string
  error_message?: string; created_at: string
}

export interface FileViewResponse {
  id: string; name: string; file_type: string
  url: string; tileset_url?: string
}

export const filesApi = {
  listByProject: (projectId: string) =>
    api.get<GeoFile[]>(`/files/project/${projectId}`),
  upload: (projectId: string, file: File, name?: string) => {
    const form = new FormData()
    form.append('file', file)
    form.append('project_id', projectId)
    if (name) form.append('name', name)
    return api.post<GeoFile>('/files/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  get: (id: string) => api.get<GeoFile>(`/files/${id}`),
  getView: (id: string) => api.get<FileViewResponse>(`/files/${id}/view`),
  delete: (id: string) => api.delete(`/files/${id}`),
}

export interface ShareLink {
  id: string; token: string; file_id?: string; project_id?: string
  expires_at?: string; created_at: string; share_url: string
}

export interface SharedView {
  token: string
  file?: FileViewResponse
  project?: Project
  files?: FileViewResponse[]
}

export const shareApi = {
  create: (data: { file_id?: string; project_id?: string; expires_hours?: number }) =>
    api.post<ShareLink>('/share', data),
  resolve: (token: string) => api.get<SharedView>(`/share/${token}`),
}

// ── Annotations ──────────────────────────────────────────────────────────────

export interface Annotation {
  id: string
  file_id: string
  created_by: string
  name: string
  description: string
  annotation_type: 'point' | 'polyline' | 'polygon'
  geometry: string   // GeoJSON geometry JSON string
  style: string      // JSON string
  created_at: string
  updated_at: string
}

export const annotationsApi = {
  list: (fileId: string) =>
    api.get<Annotation[]>(`/annotations?file_id=${fileId}`),
  create: (data: Omit<Annotation, 'id' | 'created_by' | 'created_at' | 'updated_at'>) =>
    api.post<Annotation>('/annotations', data),
  update: (id: string, data: Partial<Pick<Annotation, 'name' | 'description' | 'geometry' | 'style'>>) =>
    api.put<Annotation>(`/annotations/${id}`, data),
  delete: (id: string) => api.delete(`/annotations/${id}`),
  exportUrl: (fileId: string, format: 'geojson' | 'kml' | 'csv') =>
    `/api/v1/annotations/export?file_id=${fileId}&format=${format}`,
}
