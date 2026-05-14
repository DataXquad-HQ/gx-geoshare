import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { shareApi, type SharedView, type FileViewResponse } from '../api'
import { Viewer, Cesium3DTileset, ImageryLayer, GeoJsonDataSource, KmlDataSource } from 'resium'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import { Globe, AlertCircle } from 'lucide-react'

// Disable Cesium ion globally
Cesium.Ion.defaultAccessToken = ''

const osmProvider = new Cesium.OpenStreetMapImageryProvider({
  url: 'https://tile.openstreetmap.org/',
})

export default function SharedViewerPage() {
  const { token } = useParams<{ token: string }>()
  const [data, setData] = useState<SharedView | null>(null)
  const [activeFile, setActiveFile] = useState<FileViewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const viewerRef = useRef<any>(null)

  useEffect(() => {
    if (!token) return
    shareApi.resolve(token)
      .then(res => {
        setData(res.data)
        // Set active file: single file share, or first file in project share
        const file = res.data.file || (res.data.files?.[0] ?? null)
        setActiveFile(file)
      })
      .catch(err => setError(err.response?.data?.detail || 'Failed to load shared content'))
      .finally(() => setLoading(false))
  }, [token])

  if (loading) return (
    <div className="min-h-screen bg-dark-900 flex items-center justify-center">
      <div className="text-center">
        <Globe className="w-12 h-12 text-primary-500 animate-pulse mx-auto mb-3" />
        <p className="text-gray-400">Loading shared view...</p>
      </div>
    </div>
  )

  if (error) return (
    <div className="min-h-screen bg-dark-900 flex items-center justify-center">
      <div className="text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <p className="text-red-400 font-medium">{error}</p>
        <p className="text-gray-500 text-sm mt-2">This link may have expired or is invalid.</p>
      </div>
    </div>
  )

  return (
    <div className="h-screen w-screen flex flex-col bg-dark-900">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2 bg-dark-800 border-b border-dark-700">
        <Globe className="w-5 h-5 text-primary-500" />
        <span className="font-semibold text-sm flex-1 truncate">
          {activeFile?.name || data?.project?.name || 'Shared View'}
        </span>
        <span className="text-xs text-gray-500">Shared via GX-GeoShare · View only</span>

        {/* File selector for project shares */}
        {data?.files && data.files.length > 1 && (
          <select
            className="bg-dark-700 border border-dark-600 text-sm rounded px-2 py-1 text-white"
            onChange={e => {
              const f = data.files?.find(f => f.id === e.target.value)
              if (f) setActiveFile(f)
            }}
            value={activeFile?.id || ''}
          >
            {data.files.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Viewer */}
      <div className="flex-1">
        {activeFile && (
          <Viewer
            ref={viewerRef}
            full
            baseLayerPicker={false}
            navigationHelpButton={false}
            geocoder={false}
            timeline={false}
            animation={false}
            homeButton={true}
            baseLayer={false as any}
          >
            {/* OSM base imagery */}
            <ImageryLayer imageryProvider={osmProvider} />

            {activeFile.file_type === '3dtiles' && activeFile.tileset_url && (
              <SharedTilesetLayer url={activeFile.tileset_url} viewerRef={viewerRef} />
            )}
            {activeFile.file_type === 'geotiff' && (
              <SharedGeoTiffLayer url={activeFile.url} />
            )}
            {activeFile.file_type === 'geojson' && (
              <GeoJsonDataSource data={activeFile.url}
                stroke={Cesium.Color.CYAN} fill={Cesium.Color.CYAN.withAlpha(0.3)} strokeWidth={2} />
            )}
            {activeFile.file_type === 'kml' && (
              <KmlDataSource data={activeFile.url}
                camera={viewerRef.current?.cesiumElement?.camera}
                canvas={viewerRef.current?.cesiumElement?.canvas} />
            )}
          </Viewer>
        )}
      </div>
    </div>
  )
}

function SharedTilesetLayer({ url, viewerRef }: { url: string; viewerRef: any }) {
  const ref = useRef<any>(null)
  const handleReady = async () => {
    const tileset = ref.current?.cesiumElement
    const viewer = viewerRef.current?.cesiumElement
    if (tileset && viewer) await viewer.zoomTo(tileset)
  }
  return <Cesium3DTileset ref={ref} url={url} onReady={handleReady} />
}

function SharedGeoTiffLayer({ url }: { url: string }) {
  const [provider, setProvider] = useState<any>(null)
  useEffect(() => {
    const GeoTiff = (Cesium as any).GeoTiffImageryProvider
    if (!GeoTiff) { console.warn('GeoTiffImageryProvider not available'); return }
    GeoTiff.fromUrl(url, { enablePickFeatures: false })
      .then(setProvider).catch(console.error)
  }, [url])
  if (!provider) return null
  return <ImageryLayer imageryProvider={provider} />
}
