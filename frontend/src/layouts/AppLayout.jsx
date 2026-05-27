import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import {
  LayoutDashboard, MessageSquare, FileText, BookOpen,
  Brain, Code2, LogOut, Menu, X, Sun, Moon, GraduationCap, Search, Zap, Notebook,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { aiAPI } from '../services/api'
import SearchModal from '../components/common/SearchModal'

const NAV_ITEMS = [
  { to: '/dashboard',  icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/chat',       icon: MessageSquare,   label: 'AI Chat' },
  { to: '/files',      icon: FileText,        label: 'Documents' },
  { to: '/subjects',   icon: BookOpen,        label: 'Subjects' },
  { to: '/notes',      icon: Brain,           label: 'Notes' },
  { to: '/quiz',       icon: GraduationCap,   label: 'Quiz' },
  { to: '/code',       icon: Code2,           label: 'Code' },
  { to: '/assignments', icon: Notebook,        label: 'Assignments' },
]

function UsageMeter({ used, limit }) {
  const pct = Math.min(100, Math.round((used / limit) * 100))
  const color =
    pct >= 90 ? 'bg-red-500'
    : pct >= 70 ? 'bg-yellow-500'
    : 'bg-emerald-500'

  return (
    <div className="px-3 py-2 mx-1 rounded-lg bg-surface-50 dark:bg-surface-800/60">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-medium text-surface-500 dark:text-surface-400 flex items-center gap-1">
          <Zap className="w-3 h-3" /> Daily AI
        </span>
        <span className="text-[11px] font-mono text-surface-600 dark:text-surface-300">
          {used}/{limit}
        </span>
      </div>
      <div className="h-1.5 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {pct >= 90 && (
        <p className="text-[10px] text-red-500 mt-1">Limit almost reached</p>
      )}
    </div>
  )
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen]   = useState(false)
  const [searchOpen, setSearchOpen]     = useState(false)
  const [usage, setUsage]               = useState(null)
  const { user, logout }                = useAuth()
  const { dark, toggle }                = useTheme()
  const navigate                        = useNavigate()

  const fetchUsage = () => {
    aiAPI.usage()
      .then((r) => setUsage(r.data))
      .catch(() => {})
  }

  // Load usage on mount and sync on real-time events
  useEffect(() => {
    fetchUsage()
    window.addEventListener('ai-usage-updated', fetchUsage)
    return () => window.removeEventListener('ai-usage-updated', fetchUsage)
  }, [])

  // Keyboard shortcut ⌘K / Ctrl+K
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearchOpen((s) => !s)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const handleLogout = () => { logout(); navigate('/login') }

  return (
    <div className="flex h-screen overflow-hidden bg-surface-50 dark:bg-surface-950">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ───────────────────────────────────────────────────── */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-30 flex flex-col
        w-64 bg-white dark:bg-surface-900
        border-r border-surface-200 dark:border-surface-800
        transform transition-transform duration-200
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 h-16 border-b border-surface-200 dark:border-surface-800">
          <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-lg font-bold text-surface-900 dark:text-white">
            StudyAI
          </span>
          <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all
                ${isActive
                  ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400'
                  : 'text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 hover:text-surface-900 dark:hover:text-surface-200'
                }
              `}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Usage meter */}
        {usage && (
          <div className="px-1 pb-2">
            <UsageMeter used={usage.prompts_used} limit={usage.daily_limit} />
          </div>
        )}

        {/* User section */}
        <div className="p-3 border-t border-surface-200 dark:border-surface-800">
          <div className="flex items-center gap-3 p-2 rounded-lg">
            <div className="w-8 h-8 bg-primary-100 dark:bg-primary-900 rounded-full flex items-center justify-center">
              <span className="text-primary-700 dark:text-primary-300 text-sm font-semibold">
                {user?.full_name?.[0]?.toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-surface-900 dark:text-surface-100 truncate">
                {user?.full_name}
              </p>
              <p className="text-xs text-surface-500 truncate">{user?.email}</p>
            </div>
          </div>
          <div className="flex gap-2 mt-2">
            <button
              onClick={toggle}
              className="btn-ghost flex-1 justify-center py-1.5"
              title={dark ? 'Light mode' : 'Dark mode'}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={handleLogout}
              className="btn-ghost flex-1 justify-center py-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main area ─────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="h-16 flex items-center gap-4 px-4 lg:px-6 border-b border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 flex-shrink-0">
          <button
            className="lg:hidden btn-ghost"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1" />
          <button
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-2 px-3 py-2 bg-surface-100 dark:bg-surface-800 rounded-lg text-sm text-surface-500 dark:text-surface-400 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors w-48"
          >
            <Search className="w-4 h-4" />
            <span>Search...</span>
            <kbd className="ml-auto text-xs bg-surface-200 dark:bg-surface-700 px-1.5 py-0.5 rounded">
              ⌘K
            </kbd>
          </button>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} />}
    </div>
  )
}
