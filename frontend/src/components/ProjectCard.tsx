import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { projectsApi, type Project } from '../api'
import { FolderOpen, FileText, Trash2, Calendar } from 'lucide-react'

interface ProjectCardProps {
  project: Project
}

export default function ProjectCard({ project }: ProjectCardProps) {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const deleteMutation = useMutation({
    mutationFn: () => projectsApi.delete(project.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  })

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })

  return (
    <div
      className="card hover:border-primary-500/50 transition-colors cursor-pointer group"
      onClick={() => navigate(`/project/${project.id}`)}
    >
      <div className="flex items-start justify-between mb-3">
        <FolderOpen className="w-8 h-8 text-primary-500" />
        <button
          className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 p-1 rounded transition-opacity"
          onClick={(e) => {
            e.stopPropagation()
            if (
              confirm(
                `Delete project "${project.name}"? This will permanently delete all files.`
              )
            ) {
              deleteMutation.mutate()
            }
          }}
          disabled={deleteMutation.isPending}
          title="Delete project"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <h3 className="font-semibold mb-1 truncate">{project.name}</h3>

      {project.description && (
        <p className="text-gray-400 text-sm mb-3 line-clamp-2">{project.description}</p>
      )}

      <div className="flex items-center justify-between text-gray-500 text-xs mt-3 pt-3 border-t border-dark-700">
        <div className="flex items-center gap-1">
          <FileText className="w-3 h-3" />
          <span>
            {project.file_count} {project.file_count === 1 ? 'file' : 'files'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          <span>{formatDate(project.created_at)}</span>
        </div>
      </div>
    </div>
  )
}
