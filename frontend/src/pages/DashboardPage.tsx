import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { projectsApi, type Project } from '../api'
import Navbar from '../components/Navbar'
import ProjectCard from '../components/ProjectCard'
import { Plus, FolderOpen } from 'lucide-react'

export default function DashboardPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list().then((r) => r.data),
  })

  const createMutation = useMutation({
    mutationFn: () => projectsApi.create(newName, newDesc),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['projects'] })
      setShowCreate(false)
      setNewName('')
      setNewDesc('')
      navigate(`/project/${res.data.id}`)
    },
  })

  return (
    <div className="min-h-screen bg-dark-900">
      <Navbar />

      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Projects</h1>
          <button
            className="btn-primary flex items-center gap-2"
            onClick={() => setShowCreate(true)}
          >
            <Plus className="w-4 h-4" /> New Project
          </button>
        </div>

        {/* Create project modal */}
        {showCreate && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
            <div className="card w-full max-w-md mx-4">
              <h2 className="text-lg font-semibold mb-4">New Project</h2>
              <div className="space-y-3">
                <div>
                  <label className="label">Project name</label>
                  <input
                    className="input"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Site Survey 2024"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newName) createMutation.mutate()
                    }}
                  />
                </div>
                <div>
                  <label className="label">Description (optional)</label>
                  <textarea
                    className="input resize-none h-20"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Brief description..."
                  />
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button
                  className="btn-primary flex-1"
                  disabled={!newName || createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  {createMutation.isPending ? 'Creating…' : 'Create'}
                </button>
                <button
                  className="btn-secondary flex-1"
                  onClick={() => setShowCreate(false)}
                >
                  Cancel
                </button>
              </div>
              {createMutation.isError && (
                <p className="text-red-400 text-sm mt-2">Failed to create project.</p>
              )}
            </div>
          </div>
        )}

        {isLoading && <p className="text-gray-400">Loading…</p>}

        {!isLoading && projects.length === 0 && (
          <div className="text-center py-20">
            <FolderOpen className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <p className="text-gray-400 mb-4">No projects yet</p>
            <button className="btn-primary" onClick={() => setShowCreate(true)}>
              Create your first project
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(projects as Project[]).map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      </div>
    </div>
  )
}
