import React, { useState, useRef, useCallback } from 'react'
import * as Cesium from 'cesium'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { annotationsApi } from '../api'
import { MapPin, Minus, Square, MousePointer, X, Check } from 'lucide-react'

type ToolType = 'none' | 'point' | 'polyline' | 'polygon'

interface Props {
  fileId: string
  viewer: React.RefObject<any>
  onAnnotationSaved?: () => void
}

interface PendingAnnotation {
  type: ToolType
  geometry: string
  previewEntity: Cesium.Entity | null
}

export default function AnnotationToolbar({ fileId, viewer, onAnnotationSaved }: Props) {
  const [activeTool, setActiveTool] = useState<ToolType>('none')
  const [pending, setPending] = useState<PendingAnnotation | null>(null)
  const [name, setName] = useState('Annotation')
  const [description, setDescription] = useState('')
  const handlerRef = useRef<Cesium.ScreenSpaceEventHandler | null>(null)
  const verticesRef = useRef<Cesium.Cartesian3[]>([])
  const previewEntityRef = useRef<Cesium.Entity | null>(null)
  const queryClient = useQueryClient()

  const createMutation = useMutation({
    mutationFn: (data: Parameters<typeof annotationsApi.create>[0]) =>
      annotationsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['annotations', fileId] })
      onAnnotationSaved?.()
      cancelDrawing()
      setPending(null)
      setName('Annotation')
      setDescription('')
    },
  })

  const getCesiumViewer = useCallback((): Cesium.Viewer | null => {
    return viewer.current?.cesiumElement ?? null
  }, [viewer])

  const removeHandler = useCallback(() => {
    if (handlerRef.current && !handlerRef.current.isDestroyed()) {
      handlerRef.current.destroy()
    }
    handlerRef.current = null
  }, [])

  const removePreview = useCallback(() => {
    const v = getCesiumViewer()
    if (v && previewEntityRef.current) {
      v.entities.remove(previewEntityRef.current)
      previewEntityRef.current = null
    }
  }, [getCesiumViewer])

  const cancelDrawing = useCallback(() => {
    removeHandler()
    removePreview()
    verticesRef.current = []
    setActiveTool('none')
  }, [removeHandler, removePreview])

  const cartesianToGeoJSON = (positions: Cesium.Cartesian3[], type: ToolType): string => {
    const coords = positions.map(pos => {
      const carto = Cesium.Cartographic.fromCartesian(pos)
      return [
        Cesium.Math.toDegrees(carto.longitude),
        Cesium.Math.toDegrees(carto.latitude),
        carto.height,
      ]
    })

    if (type === 'point') {
      return JSON.stringify({ type: 'Point', coordinates: coords[0] })
    } else if (type === 'polyline') {
      return JSON.stringify({ type: 'LineString', coordinates: coords })
    } else {
      // Close polygon ring
      const ring = [...coords]
      if (ring.length > 0) {
        ring.push(ring[0])
      }
      return JSON.stringify({ type: 'Polygon', coordinates: [ring] })
    }
  }

  const startDrawing = useCallback((tool: ToolType) => {
    const v = getCesiumViewer()
    if (!v) return

    cancelDrawing()
    setActiveTool(tool)
    verticesRef.current = []

    const handler = new Cesium.ScreenSpaceEventHandler(v.scene.canvas)
    handlerRef.current = handler

    if (tool === 'point') {
      handler.setInputAction((click: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
        const ray = v.camera.getPickRay(click.position)
        if (!ray) return
        const pos = v.scene.globe.pick(ray, v.scene)
        if (!pos) return

        // Remove old preview
        removePreview()

        const entity = v.entities.add({
          position: pos,
          point: {
            pixelSize: 10,
            color: Cesium.Color.CYAN,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 1,
          },
        })
        previewEntityRef.current = entity

        const geomStr = cartesianToGeoJSON([pos], 'point')
        removeHandler()
        setActiveTool('none')
        setPending({ type: 'point', geometry: geomStr, previewEntity: entity })
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

    } else if (tool === 'polyline') {
      let lineEntity: Cesium.Entity | null = null

      handler.setInputAction((click: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
        const ray = v.camera.getPickRay(click.position)
        if (!ray) return
        const pos = v.scene.globe.pick(ray, v.scene)
        if (!pos) return

        verticesRef.current.push(pos)

        if (lineEntity) v.entities.remove(lineEntity)

        lineEntity = v.entities.add({
          polyline: {
            positions: [...verticesRef.current],
            width: 2,
            material: Cesium.Color.YELLOW,
          },
        })
        previewEntityRef.current = lineEntity
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

      handler.setInputAction(() => {
        if (verticesRef.current.length < 2) { cancelDrawing(); return }
        const geomStr = cartesianToGeoJSON([...verticesRef.current], 'polyline')
        removeHandler()
        setActiveTool('none')
        setPending({ type: 'polyline', geometry: geomStr, previewEntity: previewEntityRef.current })
      }, Cesium.ScreenSpaceEventType.RIGHT_CLICK)

    } else if (tool === 'polygon') {
      let polyEntity: Cesium.Entity | null = null

      handler.setInputAction((click: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
        const ray = v.camera.getPickRay(click.position)
        if (!ray) return
        const pos = v.scene.globe.pick(ray, v.scene)
        if (!pos) return

        verticesRef.current.push(pos)

        if (polyEntity) v.entities.remove(polyEntity)

        if (verticesRef.current.length >= 3) {
          polyEntity = v.entities.add({
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy([...verticesRef.current]),
              material: Cesium.Color.CYAN.withAlpha(0.3),
              outline: true,
              outlineColor: Cesium.Color.CYAN,
            },
          })
        } else {
          polyEntity = v.entities.add({
            polyline: {
              positions: [...verticesRef.current],
              width: 2,
              material: Cesium.Color.CYAN,
            },
          })
        }
        previewEntityRef.current = polyEntity
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

      handler.setInputAction(() => {
        if (verticesRef.current.length < 3) { cancelDrawing(); return }
        const geomStr = cartesianToGeoJSON([...verticesRef.current], 'polygon')
        removeHandler()
        setActiveTool('none')
        setPending({ type: 'polygon', geometry: geomStr, previewEntity: previewEntityRef.current })
      }, Cesium.ScreenSpaceEventType.RIGHT_CLICK)
    }
  }, [getCesiumViewer, cancelDrawing, removeHandler, removePreview])

  const handleToolClick = (tool: ToolType) => {
    if (activeTool === tool) {
      cancelDrawing()
    } else {
      startDrawing(tool)
    }
  }

  const handleSave = () => {
    if (!pending) return
    createMutation.mutate({
      file_id: fileId,
      name: name.trim() || 'Annotation',
      description,
      annotation_type: pending.type as 'point' | 'polyline' | 'polygon',
      geometry: pending.geometry,
      style: '{}',
    })
  }

  const handleCancel = () => {
    removePreview()
    setPending(null)
    setName('Annotation')
    setDescription('')
  }

  const tools = [
    { id: 'point' as ToolType, label: 'Point', icon: MapPin, hint: 'Click to place' },
    { id: 'polyline' as ToolType, label: 'Line', icon: Minus, hint: 'Click vertices, right-click to finish' },
    { id: 'polygon' as ToolType, label: 'Polygon', icon: Square, hint: 'Click vertices, right-click to finish' },
  ]

  return (
    <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 items-end">
      {/* Tool buttons */}
      <div className="bg-dark-800 border border-dark-600 rounded-lg shadow-lg p-2 flex flex-col gap-1">
        <div className="text-xs text-gray-500 px-1 pb-1 border-b border-dark-600 flex items-center gap-1">
          <MousePointer className="w-3 h-3" /> Draw
        </div>
        {tools.map(({ id, label, icon: Icon, hint }) => (
          <button
            key={id}
            onClick={() => handleToolClick(id)}
            title={hint}
            className={`flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium transition-colors ${
              activeTool === id
                ? 'bg-primary-600 text-white'
                : 'text-gray-300 hover:bg-dark-700 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
        {activeTool !== 'none' && (
          <button
            onClick={cancelDrawing}
            className="flex items-center gap-2 px-3 py-1.5 rounded text-xs text-red-400 hover:bg-dark-700 mt-1"
          >
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
        )}
      </div>

      {/* Active drawing hint */}
      {activeTool !== 'none' && (
        <div className="bg-dark-800/90 border border-primary-600/50 rounded px-3 py-1.5 text-xs text-primary-400">
          {activeTool === 'point' ? 'Click on the map to place point' :
           `Click to add vertices. Right-click to finish ${activeTool}.`}
        </div>
      )}

      {/* Save form */}
      {pending && (
        <div className="bg-dark-800 border border-dark-600 rounded-lg shadow-lg p-3 w-64">
          <p className="text-xs font-semibold text-primary-400 mb-2 capitalize">
            Save {pending.type}
          </p>
          <input
            className="w-full bg-dark-700 border border-dark-500 rounded px-2 py-1.5 text-sm text-white mb-2
                       focus:outline-none focus:border-primary-500"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Name"
          />
          <textarea
            className="w-full bg-dark-700 border border-dark-500 rounded px-2 py-1.5 text-sm text-white mb-3
                       focus:outline-none focus:border-primary-500 resize-none"
            rows={2}
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Description (optional)"
          />
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={createMutation.isPending}
              className="flex-1 flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700
                         text-white text-xs font-medium py-1.5 rounded transition-colors disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {createMutation.isPending ? 'Saving…' : 'Save'}
            </button>
            <button
              onClick={handleCancel}
              className="flex-1 flex items-center justify-center gap-1.5 bg-dark-700 hover:bg-dark-600
                         text-gray-300 text-xs font-medium py-1.5 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>
          {createMutation.isError && (
            <p className="text-red-400 text-xs mt-2">Save failed. Try again.</p>
          )}
        </div>
      )}
    </div>
  )
}
