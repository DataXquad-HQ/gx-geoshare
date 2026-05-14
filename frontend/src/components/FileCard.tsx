import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { filesApi, type GeoFile } from '../api'
import { Eye, Share2, Trash2, FileBox, AlertCircle } from 'lucide-react'
import ShareModal from './ShareModal'

const FILE_TYPE_LABELS: Record<string, string> = {
  '3dtiles': '3D Tiles',
  geotiff: 'GeoTIFF',
  geojson: 'GeoJSON',
  kml: 'KML',
}

const FILE_TYPE_COLORS: Record<string, string> = {
  '3dtiles': 'text-blue-400',
  geotiff: 'text-green-400',
  geojson: 'text-yellow-400',
  kml: 'text-orange-400',
}

const FILE_TYPE_BG: Record<string, string> = {
  '3dtiles': 'bg-blue-900/30',
  geotiff: 'bg-green-900/30',
  geojson: 'bg-yellow-900/30',
  kml: 'bg-orange-900/30',
}

interface FileCardProps {
  file: GeoFile
  projectId: string
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export default function FileCard({ file, projectId }: FileCardProps) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showShare, setShowShare] = useState(false)

  const deleteMutation = useMutation({
    mutationFn: () => filesApi.delete(file.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['files', projectId] }),
  })

  return (
    <>
      <div className="card flex items-center gap-4">
        {/* File type icon */}
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${FILE_TYPE_BG[file.file_type] || 'bg-dark-700'}`}>
          <FileBox
            className={`w-5 h-5 ${FILE_TYPE_COLORS[file.file_type] || 'text-gray-400'}`}
          />
        </div>

        {/* File info */}
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate">{file.name}</p>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded ${FILE_TYPE_BG[file.file_type] || 'bg-dark-700'} ${FILE_TYPE_COLORS[file.file_type] || 'text-gray-400'}`}
            >
              {FILE_TYPE_LABELS[file.file_type] || file.file_type.toUpperCase()}
            </span>
            <span className="text-xs text-gray-500">{formatSize(file.size_bytes)}</span>
            <span className="text-xs text-gray-500">{formatDate(file.created_at)}</span>
            {file.status === 'uploading' && (
              <span className="text-xs text-yellow-400">Uploading…</span>
            )}
            {file.status === 'error' && (
              <span className="text-xs text-red-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {file.error_message || 'Error'}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {file.status === 'ready' && (
            <>
              <button
                className="btn-primary flex items-center gap-1.5 text-sm py-1.5"
                onClick={() => navigate(`/view/${file.id}`)}
                title="View in 3D"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">View</span>
              </button>
              <button
                className="btn-secondary flex items-center gap-1.5 text-sm py-1.5"
                onClick={() => setShowShare(true)}
                title="Share"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </>
          )}
          <button
            className="p-2 text-gray-500 hover:text-red-400 transition-colors rounded"
            onClick={() => {
              if (confirm(`Delete "${file.name}"?`)) deleteMutation.mutate()
            }}
            disabled={deleteMutation.isPending}
            title="Delete file"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showShare && (
        <ShareModal fileId={file.id} onClose={() => setShowShare(false)} />
      )}
    </>
  )
}
