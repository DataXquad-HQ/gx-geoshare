import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { X, Upload, Loader2, AlertCircle, FileBox } from 'lucide-react'

interface FileUploadModalProps {
  projectId: string
  onClose: () => void
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export default function FileUploadModal({ projectId, onClose }: FileUploadModalProps) {
  const qc = useQueryClient()
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)

  const onDrop = useCallback((accepted: File[]) => {
    if (accepted[0]) {
      setSelectedFile(accepted[0])
      setError('')
    }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/zip': ['.zip'],
      'application/x-zip-compressed': ['.zip'],
      'image/tiff': ['.tif', '.tiff'],
      'application/geo+json': ['.geojson'],
      'application/json': ['.geojson'],
      'application/vnd.google-earth.kml+xml': ['.kml'],
    },
    multiple: false,
    disabled: uploading,
  })

  const handleUpload = async () => {
    if (!selectedFile) return
    setUploading(true)
    setError('')
    setProgress(0)

    try {
      const form = new FormData()
      form.append('file', selectedFile)
      form.append('project_id', projectId)

      const token = localStorage.getItem('access_token')
      await axios.post('/api/v1/files/upload', form, {
        headers: {
          'Content-Type': 'multipart/form-data',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        onUploadProgress: (e) => {
          if (e.total) {
            setProgress(Math.round((e.loaded / e.total) * 100))
          }
        },
      })

      qc.invalidateQueries({ queryKey: ['files', projectId] })
      onClose()
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } }
      setError(axiosErr.response?.data?.detail || 'Upload failed. Please try again.')
      setUploading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="card w-full max-w-lg mx-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold">Upload File</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white rounded p-1"
            disabled={uploading}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drop zone */}
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors mb-4
            ${isDragActive ? 'border-primary-500 bg-primary-500/10' : 'border-dark-600 hover:border-primary-500/50'}
            ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <input {...getInputProps()} />

          {selectedFile ? (
            <div className="flex flex-col items-center gap-2">
              <FileBox className="w-10 h-10 text-primary-500" />
              <p className="font-medium text-white">{selectedFile.name}</p>
              <p className="text-gray-400 text-sm">{formatSize(selectedFile.size)}</p>
              {!uploading && (
                <p className="text-gray-500 text-xs">Click or drag to replace</p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <Upload className="w-10 h-10 text-gray-500" />
              <p className="text-gray-300 font-medium">
                {isDragActive ? 'Drop file here' : 'Drag & drop or click to browse'}
              </p>
              <p className="text-gray-500 text-xs">
                Supported: .zip (3D Tiles), .tif/.tiff (GeoTIFF), .geojson, .kml
              </p>
            </div>
          )}
        </div>

        {/* Progress bar */}
        {uploading && (
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                Uploading…
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 bg-dark-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-600 transition-all duration-200 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 text-red-400 text-sm mb-4 bg-red-900/20 border border-red-900/40 rounded-lg px-3 py-2">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          <button
            className="btn-primary flex-1 flex items-center justify-center gap-2"
            onClick={handleUpload}
            disabled={!selectedFile || uploading}
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Upload
              </>
            )}
          </button>
          <button
            className="btn-secondary flex-1"
            onClick={onClose}
            disabled={uploading}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
