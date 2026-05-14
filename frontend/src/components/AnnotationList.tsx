import React, { useState, useEffect } from 'react'
import * as Cesium from 'cesium'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { annotationsApi, type Annotation } from '../api'
import { MapPin, Minus, Square, Trash2, Edit2, Download, ChevronDown, ChevronLeft, ChevronRight, Check, X } from 'lucide-react'

interface Props {
  fileId: string
  viewer: React.RefObject<any>
}

const typeIcon = (t: string) => {
  if (t === 'point') return <MapPin className="w-3.5 h-3.5 text-cyan-400" />
  if (t === 'polyline') return <Minus className="w-3.5 h-3.5 text-yellow-400" />
  return <Square className="w-3.5 h-3.5 text-cyan-400" />
}

function getCentroid(geometry_str: string): [number, number] | null {
  try {
    const geom = JSON.parse(geometry_str)
    const t = geom.type
    const c = geom.coordinates
    if (t === 'Point') return [c[0], c[1]]
    if (t === 'LineString') {
      const lons = c.map((p: number[]) => p[0])
      const lats = c.map((p: number[]) => p[1])
      return [lons.reduce((a: number, b: number) => a + b, 0) / lons.length,
              lats.reduce((a: number, b: number) => a + b, 0) / lats.length]
    }
    if (t === 'Polygon') {
      const ring = c[0]
      const lons = ring.map((p: number[]) => p[0])
      const lats = ring.map((p: number[]) => p[1])
      return [lons.reduce((a: number, b: number) => a + b, 0) / lons.length,
              lats.reduce((a: number, b: number) => a + b, 0) / lats.length]
    }
  } catch { /* empty */ }
  return null
}

export default function AnnotationList({ fileId, viewer }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const queryClient = useQueryClient()

  const { data: annotations = [] } = useQuery<Annotation[]>({
    queryKey: ['annotations', fileId],
    queryFn: () => annotationsApi.list(fileId).then(r => r.data),
    enabled: !!fileId,
    refetchInterval: 30_000,
  })

  // Render annotations as Cesium entities whenever list changes
  useEffect(() => {
    const v: Cesium.Viewer | undefined = viewer.current?.cesiumElement
    if (!v) return

    // Remove existing annotation entities (tagged with _annotationId)
    const toRemove = v.entities.values.filter(
      (e: Cesium.Entity) => (e as any)._annotationId
    )
    toRemove.forEach((e: Cesium.Entity) => v.entities.remove(e))

    // Add fresh entities
    annotations.forEach(ann => {
      try {
        const geom = JSON.parse(ann.geometry)
        const t = geom.type

        let entity: Cesium.Entity | undefined

        if (t === 'Point') {
          const [lon, lat, alt = 0] = geom.coordinates
          entity = v.entities.add({
            position: Cesium.Cartesian3.fromDegrees(lon, lat, alt),
            point: {
              pixelSize: 10,
              color: Cesium.Color.CYAN,
              outlineColor: Cesium.Color.WHITE,
              outlineWidth: 1,
            },
            label: {
              text: ann.name,
              font: '12px sans-serif',
              fillColor: Cesium.Color.WHITE,
              outlineColor: Cesium.Color.BLACK,
              outlineWidth: 2,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, -18),
              showBackground: true,
              backgroundColor: new Cesium.Color(0, 0, 0, 0.5),
            },
          })
        } else if (t === 'LineString') {
          const positions = geom.coordinates.map(
            (c: number[]) => Cesium.Cartesian3.fromDegrees(c[0], c[1], c[2] ?? 0)
          )
          entity = v.entities.add({
            polyline: {
              positions,
              width: 2,
              material: Cesium.Color.YELLOW,
            },
          })
        } else if (t === 'Polygon') {
          const positions = geom.coordinates[0].map(
            (c: number[]) => Cesium.Cartesian3.fromDegrees(c[0], c[1], c[2] ?? 0)
          )
          entity = v.entities.add({
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(positions),
              material: Cesium.Color.CYAN.withAlpha(0.3),
              outline: true,
              outlineColor: Cesium.Color.CYAN,
            },
          })
        }

        if (entity) {
          (entity as any)._annotationId = ann.id
        }
      } catch { /* skip malformed */ }
    })
  }, [annotations, viewer])

  const deleteMutation = useMutation({
    mutationFn: (id: string) => annotationsApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['annotations', fileId] }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      annotationsApi.update(id, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['annotations', fileId] })
      setEditingId(null)
    },
  })

  const flyTo = (ann: Annotation) => {
    const v: Cesium.Viewer | undefined = viewer.current?.cesiumElement
    if (!v) return
    const centroid = getCentroid(ann.geometry)
    if (!centroid) return
    v.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(centroid[0], centroid[1], 2000),
      duration: 1.5,
    })
  }

  const handleExport = (format: 'geojson' | 'kml' | 'csv') => {
    const url = annotationsApi.exportUrl(fileId, format)
    // Need auth token in header — open as download link with token
    const token = localStorage.getItem('access_token')
    if (!token) { window.open(url); return }

    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.blob())
      .then(blob => {
        const ext = format === 'geojson' ? 'geojson' : format
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `annotations.${ext}`
        a.click()
        URL.revokeObjectURL(a.href)
      })
      .catch(console.error)

    setExportOpen(false)
  }

  return (
    <div className={`absolute top-16 left-0 z-10 flex transition-all ${collapsed ? 'w-8' : 'w-72'}`}>
      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed(c => !c)}
        className="absolute -right-3 top-2 bg-dark-700 border border-dark-500 rounded-full p-0.5
                   text-gray-400 hover:text-white shadow z-20"
      >
        {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
      </button>

      {!collapsed && (
        <div className="bg-dark-800/95 border border-dark-600 rounded-r-lg shadow-xl flex flex-col w-full
                        max-h-[calc(100vh-120px)]">
          {/* Header */}
          <div className="px-3 py-2 border-b border-dark-600 text-xs font-semibold text-primary-400 flex items-center justify-between">
            <span>Annotations ({annotations.length})</span>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {annotations.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-6 px-3">
                No annotations yet. Use the draw tools to add some.
              </p>
            ) : (
              annotations.map(ann => (
                <div
                  key={ann.id}
                  className="group flex items-center gap-2 px-3 py-2 hover:bg-dark-700 cursor-pointer
                             border-b border-dark-700/50 text-sm"
                  onClick={() => flyTo(ann)}
                >
                  <span className="flex-shrink-0">{typeIcon(ann.annotation_type)}</span>

                  {editingId === ann.id ? (
                    <input
                      className="flex-1 bg-dark-600 border border-dark-400 rounded px-1.5 py-0.5 text-xs
                                 text-white focus:outline-none focus:border-primary-500"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      onClick={e => e.stopPropagation()}
                      onKeyDown={e => {
                        if (e.key === 'Enter') updateMutation.mutate({ id: ann.id, name: editName })
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                      autoFocus
                    />
                  ) : (
                    <span className="flex-1 truncate text-gray-200 text-xs">{ann.name}</span>
                  )}

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                       onClick={e => e.stopPropagation()}>
                    {editingId === ann.id ? (
                      <>
                        <button
                          onClick={() => updateMutation.mutate({ id: ann.id, name: editName })}
                          className="text-green-400 hover:text-green-300 p-0.5"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="text-gray-400 hover:text-white p-0.5"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => { setEditingId(ann.id); setEditName(ann.name) }}
                        className="text-gray-400 hover:text-white p-0.5"
                        title="Edit name"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => deleteMutation.mutate(ann.id)}
                      className="text-gray-400 hover:text-red-400 p-0.5"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Export footer */}
          <div className="border-t border-dark-600 p-2 relative">
            <button
              onClick={() => setExportOpen(o => !o)}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-gray-300
                         hover:text-white bg-dark-700 hover:bg-dark-600 rounded py-1.5 px-3 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export
              <ChevronDown className="w-3 h-3 ml-auto" />
            </button>

            {exportOpen && (
              <div className="absolute bottom-12 left-2 right-2 bg-dark-700 border border-dark-500 rounded shadow-lg z-20">
                {(['geojson', 'kml', 'csv'] as const).map(fmt => (
                  <button
                    key={fmt}
                    onClick={() => handleExport(fmt)}
                    className="w-full text-left px-3 py-2 text-xs text-gray-200 hover:bg-dark-600 hover:text-white
                               first:rounded-t last:rounded-b transition-colors uppercase font-medium"
                  >
                    {fmt === 'geojson' ? 'GeoJSON' : fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
