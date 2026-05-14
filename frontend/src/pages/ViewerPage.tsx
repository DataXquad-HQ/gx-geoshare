import React, { useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { filesApi, type FileViewResponse } from '../api'
import {
  Viewer, Cesium3DTileset, ImageryLayer,
  GeoJsonDataSource, KmlDataSource,
} from 'resium'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import { ArrowLeft, Globe, Layers } from 'lucide-react'
import AnnotationToolbar from '../components/AnnotationToolbar'
import AnnotationList from '../components/AnnotationList'

// Disable Cesium ion globally — we serve our own tiles
Cesium.Ion.defaultAccessToken = ''

// OSM imagery provider (module-level so it's created once)
const osmProvider = new Cesium.OpenStreetMapImageryProvider({
  url: 'https://tile.openstreetmap.org/',
})

export default function ViewerPage() {
  const { fileId } = useParams<{ fileId: string }>()
  const navigate = useNavigate()
  const viewerRef = useRef<any>(null)
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d')
  const queryClient = useQueryClient()

  const { data: fileView, isLoading, error } = useQuery<FileViewResponse>({
    queryKey: ['file-view', fileId],
    queryFn: () => filesApi.getView(fileId!).then(r => r.data),
    enabled: !!fileId,
    staleTime: 10 * 60 * 1000, // 10 min — presigned URL is valid 12h
  })

  const refetchAnnotations = () => {
    queryClient.invalidateQueries({ queryKey: ['annotations', fileId] })
  }

  const toggleMode = () => {
    const cesiumViewer = viewerRef.current?.cesiumElement
    if (!cesiumViewer) return
    if (viewMode === '3d') {
      cesiumViewer.scene.morphTo2D(1.0)
      setViewMode('2d')
    } else {
      cesiumViewer.scene.morphTo3D(1.0)
      setViewMode('3d')
    }
  }

  if (isLoading) return (
    <div className="min-h-screen bg-dark-900 flex items-center justify-center">
      <div className="text-center">
        <Globe className="w-12 h-12 text-primary-500 animate-pulse mx-auto mb-3" />
        <p className="text-gray-400">Loading viewer...</p>
      </div>
    </div>
  )

  if (error || !fileView) return (
    <div className="min-h-screen bg-dark-900 flex items-center justify-center">
      <div className="text-center">
        <p className="text-red-400 mb-4">Failed to load file</p>
        <button className="btn-secondary" onClick={() => navigate(-1)}>Go back</button>
      </div>
    </div>
  )

  return (
    <div className="h-screen w-screen flex flex-col bg-dark-900">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2 bg-dark-800 border-b border-dark-700 z-10">
        <button onClick={() => navigate(-1)} className="text-gray-400 hover:text-white flex items-center gap-1 text-sm">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <Globe className="w-5 h-5 text-primary-500" />
        <span className="font-semibold text-sm flex-1 truncate">{fileView.name}</span>
        <span className="text-xs text-gray-500 bg-dark-700 px-2 py-1 rounded">
          {fileView.file_type.toUpperCase()}
        </span>
        <button
          className="btn-secondary flex items-center gap-1.5 text-xs py-1.5"
          onClick={toggleMode}
          title="Toggle 2D/3D"
        >
          <Layers className="w-3.5 h-3.5" />
          {viewMode === '3d' ? '2D' : '3D'}
        </button>
      </div>

      {/* CesiumJS Viewer */}
      <div className="flex-1 relative">
        <Viewer
          ref={viewerRef}
          full
          baseLayerPicker={false}
          navigationHelpButton={false}
          homeButton={true}
          geocoder={false}
          timeline={false}
          animation={false}
          fullscreenButton={true}
          baseLayer={false as any}
          style={{ width: '100%', height: '100%' }}
        >
          {/* OSM base imagery */}
          <ImageryLayer imageryProvider={osmProvider} />

          {fileView.file_type === '3dtiles' && fileView.tileset_url && (
            <Cesium3DTilesetLayer url={fileView.tileset_url} viewerRef={viewerRef} />
          )}

          {fileView.file_type === 'geotiff' && (
            <GeoTiffLayer url={fileView.url} />
          )}

          {fileView.file_type === 'geojson' && (
            <GeoJsonDataSource
              data={fileView.url}
              stroke={Cesium.Color.CYAN}
              fill={Cesium.Color.CYAN.withAlpha(0.3)}
              strokeWidth={2}
            />
          )}

          {fileView.file_type === 'kml' && (
            <KmlDataSource
              data={fileView.url}
              camera={viewerRef.current?.cesiumElement?.camera}
              canvas={viewerRef.current?.cesiumElement?.canvas}
            />
          )}
        </Viewer>

        {/* Annotation tools — overlay on top of Cesium viewer */}
        {fileId && (
          <>
            <AnnotationToolbar
              fileId={fileId}
              viewer={viewerRef}
              onAnnotationSaved={refetchAnnotations}
            />
            <AnnotationList
              fileId={fileId}
              viewer={viewerRef}
            />
          </>
        )}
      </div>
    </div>
  )
}

// Sub-component: load 3D Tileset and fly camera to it
function Cesium3DTilesetLayer({ url, viewerRef }: { url: string; viewerRef: any }) {
  const tilesetRef = useRef<any>(null)

  const handleReady = async () => {
    const tileset = tilesetRef.current?.cesiumElement
    const viewer = viewerRef.current?.cesiumElement
    if (tileset && viewer) {
      await viewer.zoomTo(tileset)
    }
  }

  return (
    <Cesium3DTileset
      ref={tilesetRef}
      url={url}
      onReady={handleReady}
    />
  )
}

// Sub-component: load GeoTIFF (COG) as imagery layer
function GeoTiffLayer({ url }: { url: string }) {
  const [provider, setProvider] = React.useState<any>(null)

  React.useEffect(() => {
    // GeoTiffImageryProvider available since CesiumJS 1.87
    const GeoTiff = (Cesium as any).GeoTiffImageryProvider
    if (!GeoTiff) { console.warn('GeoTiffImageryProvider not available'); return }
    GeoTiff.fromUrl(url, { enablePickFeatures: false })
      .then(setProvider)
      .catch(console.error)
  }, [url])

  if (!provider) return null
  return <ImageryLayer imageryProvider={provider} />
}
