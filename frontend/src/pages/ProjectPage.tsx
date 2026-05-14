import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { projectsApi, filesApi, type GeoFile } from '../api'
import Navbar from '../components/Navbar'
import FileCard from '../components/FileCard'
import FileUploadModal from '../components/FileUploadModal'
import { Upload, FileBox, Loader2 } from 'lucide-react'

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>()
  const [showUpload, setShowUpload] = useState(false)

  const { data: project, isLoading: projLoading } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsApi.get(id!).then((r) => r.data),
    enabled: !!id,
  })

  const { data: files = [], isLoading: filesLoading } = useQuery({
    queryKey: ['files', id],
    queryFn: () => filesApi.listByProject(id!).then((r) => r.data),
    enabled: !!id,
  })

  if (projLoading) {
    return (
      <div className="min-h-screen bg-dark-900 flex items-center justify-center">
        <Loader2 className="animate-spin w-8 h-8 text-primary-500" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-dark-900">
      <Navbar
        backTo="/dashboard"
        backLabel="Dashboard"
        title={project?.name}
      />

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Project header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">{project?.name}</h1>
            {project?.description && (
              <p className="text-gray-400 mt-1">{project.description}</p>
            )}
          </div>
          <button
            className="btn-primary flex items-center gap-2"
            onClick={() => setShowUpload(true)}
          >
            <Upload className="w-4 h-4" /> Upload File
          </button>
        </div>

        {/* Files list */}
        <div>
          <h2 className="text-lg font-semibold mb-4">
            Files {!filesLoading && `(${files.length})`}
          </h2>

          {filesLoading && <p className="text-gray-400">Loading files…</p>}

          {!filesLoading && files.length === 0 && (
            <div className="text-center py-16 border-2 border-dashed border-dark-600 rounded-xl">
              <FileBox className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-500 mb-4">No files yet</p>
              <button
                className="btn-primary"
                onClick={() => setShowUpload(true)}
              >
                Upload your first dataset
              </button>
            </div>
          )}

          <div className="space-y-3">
            {(files as GeoFile[]).map((f) => (
              <FileCard key={f.id} file={f} projectId={id!} />
            ))}
          </div>
        </div>
      </div>

      {showUpload && id && (
        <FileUploadModal projectId={id} onClose={() => setShowUpload(false)} />
      )}
    </div>
  )
}
