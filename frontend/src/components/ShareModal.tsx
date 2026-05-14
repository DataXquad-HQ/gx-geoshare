import { useState, useEffect } from 'react'
import { shareApi } from '../api'
import { X, Copy, Check, Link2, Loader2 } from 'lucide-react'

interface ShareModalProps {
  fileId: string
  onClose: () => void
}

export default function ShareModal({ fileId, onClose }: ShareModalProps) {
  const [shareUrl, setShareUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    shareApi
      .create({ file_id: fileId })
      .then((res) => {
        setShareUrl(`${window.location.origin}/share/${res.data.token}`)
      })
      .catch((err) => setError(err.response?.data?.detail || 'Failed to create share link'))
      .finally(() => setLoading(false))
  }, [fileId])

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="card w-full max-w-md">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-primary-500" />
            <h2 className="text-lg font-semibold">Share File</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white rounded p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-gray-400 text-sm py-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Generating share link...
          </div>
        )}

        {error && <p className="text-red-400 text-sm py-2">{error}</p>}

        {shareUrl && (
          <div>
            <p className="text-gray-400 text-sm mb-3">
              Anyone with this link can view the file (read-only):
            </p>
            <div className="flex items-center gap-2 bg-dark-700 border border-dark-600 rounded-lg px-3 py-2">
              <input
                className="bg-transparent text-sm text-gray-300 flex-1 outline-none min-w-0"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
              />
              <button
                onClick={handleCopy}
                className="text-gray-400 hover:text-white flex-shrink-0 p-1 rounded"
                title={copied ? 'Copied!' : 'Copy to clipboard'}
              >
                {copied ? (
                  <Check className="w-4 h-4 text-green-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-gray-500 text-xs mt-2">This link never expires.</p>
          </div>
        )}

        <div className="mt-5">
          <button className="btn-secondary w-full" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
