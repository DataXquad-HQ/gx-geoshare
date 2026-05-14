import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import { Globe, LogOut, ArrowLeft } from 'lucide-react'

interface NavbarProps {
  backTo?: string
  backLabel?: string
  title?: string
}

export default function Navbar({ backTo, backLabel, title }: NavbarProps) {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <nav className="bg-dark-800 border-b border-dark-700 px-6 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        {backTo && (
          <button
            onClick={() => navigate(backTo)}
            className="text-gray-400 hover:text-white flex items-center gap-1 text-sm mr-2"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel || 'Back'}
          </button>
        )}
        <div
          className="flex items-center gap-2 cursor-pointer"
          onClick={() => navigate('/dashboard')}
        >
          <Globe className="w-6 h-6 text-primary-500" />
          <span className="font-bold text-lg">GX-GeoShare</span>
        </div>
        {title && <span className="text-gray-400 text-sm ml-1">/ {title}</span>}
      </div>

      <div className="flex items-center gap-4">
        {user && (
          <span className="text-gray-400 text-sm hidden sm:block">{user.email}</span>
        )}
        <button
          onClick={handleLogout}
          className="text-gray-400 hover:text-white flex items-center gap-1.5 text-sm"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </nav>
  )
}
