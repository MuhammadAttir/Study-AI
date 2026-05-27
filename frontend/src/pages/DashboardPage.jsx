import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquare, FileText, GraduationCap, Brain, Plus, TrendingUp, Clock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { filesAPI, chatAPI, quizAPI, subjectsAPI } from '../services/api'
import { formatDistanceToNow } from 'date-fns'

function StatCard({ icon: Icon, label, value, color, to }) {
  const content = (
    <div className="card p-5 flex items-center gap-4 hover:shadow-md transition-shadow">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-2xl font-bold font-display text-surface-900 dark:text-white">{value}</p>
        <p className="text-sm text-surface-500">{label}</p>
      </div>
    </div>
  )
  return to ? <Link to={to}>{content}</Link> : content
}

function QuickAction({ icon: Icon, label, to, color }) {
  return (
    <Link to={to} className="card p-4 flex flex-col items-center gap-2 hover:shadow-md transition-all hover:-translate-y-0.5 text-center">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <span className="text-xs font-medium text-surface-700 dark:text-surface-300">{label}</span>
    </Link>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [stats, setStats] = useState({ files: 0, chats: 0, quizzes: 0, subjects: 0 })
  const [recentFiles, setRecentFiles] = useState([])
  const [recentChats, setRecentChats] = useState([])
  const [recentQuizzes, setRecentQuizzes] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const [files, chats, quizzes, subjects] = await Promise.all([
          filesAPI.list(), chatAPI.list(), quizAPI.list(), subjectsAPI.list()
        ])
        setStats({
          files: files.data.length,
          chats: chats.data.length,
          quizzes: quizzes.data.length,
          subjects: subjects.data.length,
        })
        setRecentFiles(files.data.slice(0, 5))
        setRecentChats(chats.data.slice(0, 5))
        setRecentQuizzes(quizzes.data.slice(0, 3))
      } catch (e) { /* ignore */ }
      finally { setLoading(false) }
    }
    load()
  }, [])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">
          {greeting}, {user?.full_name?.split(' ')[0]} 👋
        </h1>
        <p className="text-surface-500 mt-1 text-sm">Here's your study overview</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={FileText} label="Documents" value={stats.files} color="bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400" to="/files" />
        <StatCard icon={MessageSquare} label="Chats" value={stats.chats} color="bg-violet-100 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400" to="/chat" />
        <StatCard icon={GraduationCap} label="Quizzes" value={stats.quizzes} color="bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400" to="/quiz" />
        <StatCard icon={Brain} label="Subjects" value={stats.subjects} color="bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400" to="/subjects" />
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-sm font-semibold text-surface-700 dark:text-surface-300 mb-3 uppercase tracking-wider">Quick Actions</h2>
        <div className="grid grid-cols-4 lg:grid-cols-7 gap-3">
          <QuickAction icon={Plus} label="New Chat" to="/chat" color="bg-primary-100 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400" />
          <QuickAction icon={FileText} label="Upload" to="/files" color="bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400" />
          <QuickAction icon={GraduationCap} label="New Quiz" to="/quiz" color="bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400" />
          <QuickAction icon={Brain} label="Notes" to="/notes" color="bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400" />
        </div>
      </div>

      {/* Recent content */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent files */}
        <div className="card">
          <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-800">
            <h3 className="font-semibold text-sm text-surface-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-surface-400" /> Recent Documents
            </h3>
            <Link to="/files" className="text-xs text-primary-600 dark:text-primary-400 hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-surface-100 dark:divide-surface-800">
            {loading ? (
              [...Array(3)].map((_, i) => <div key={i} className="p-4 skeleton h-12 m-3 rounded" />)
            ) : recentFiles.length === 0 ? (
              <div className="p-8 text-center">
                <FileText className="w-8 h-8 text-surface-300 mx-auto mb-2" />
                <p className="text-sm text-surface-500">No documents yet</p>
                <Link to="/files" className="text-xs text-primary-600 mt-1 inline-block">Upload your first file →</Link>
              </div>
            ) : recentFiles.map(f => (
              <div key={f.id} className="flex items-center gap-3 p-3 hover:bg-surface-50 dark:hover:bg-surface-800/50">
                <div className="w-8 h-8 bg-blue-100 dark:bg-blue-950/40 rounded-lg flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4 h-4 text-blue-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-surface-900 dark:text-surface-100 truncate">{f.original_filename}</p>
                  <p className="text-xs text-surface-400">{formatDistanceToNow(new Date(f.uploaded_at), { addSuffix: true })}</p>
                </div>
                <span className="badge bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400">{f.file_type}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent chats */}
        <div className="card">
          <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-800">
            <h3 className="font-semibold text-sm text-surface-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-surface-400" /> Recent Chats
            </h3>
            <Link to="/chat" className="text-xs text-primary-600 dark:text-primary-400 hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-surface-100 dark:divide-surface-800">
            {loading ? (
              [...Array(3)].map((_, i) => <div key={i} className="p-4 skeleton h-12 m-3 rounded" />)
            ) : recentChats.length === 0 ? (
              <div className="p-8 text-center">
                <MessageSquare className="w-8 h-8 text-surface-300 mx-auto mb-2" />
                <p className="text-sm text-surface-500">No chats yet</p>
                <Link to="/chat" className="text-xs text-primary-600 mt-1 inline-block">Start your first chat →</Link>
              </div>
            ) : recentChats.map(c => (
              <Link key={c.id} to={`/chat/${c.id}`} className="flex items-center gap-3 p-3 hover:bg-surface-50 dark:hover:bg-surface-800/50 block">
                <div className="w-8 h-8 bg-violet-100 dark:bg-violet-950/40 rounded-lg flex items-center justify-center flex-shrink-0">
                  <MessageSquare className="w-4 h-4 text-violet-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-surface-900 dark:text-surface-100 truncate">{c.title}</p>
                  <p className="text-xs text-surface-400">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</p>
                </div>
                <span className="badge bg-violet-50 dark:bg-violet-950/30 text-violet-600 dark:text-violet-400">{c.mode}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Quiz scores */}
      {recentQuizzes.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-800">
            <h3 className="font-semibold text-sm text-surface-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-surface-400" /> Recent Quiz Scores
            </h3>
            <Link to="/quiz" className="text-xs text-primary-600 dark:text-primary-400 hover:underline">View all</Link>
          </div>
          <div className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-surface-100 dark:divide-surface-800">
            {recentQuizzes.map(q => (
              <div key={q.id} className="p-4">
                <p className="text-sm font-medium text-surface-900 dark:text-surface-100 truncate mb-1">{q.title}</p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-surface-100 dark:bg-surface-800 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${(q.score || 0) >= 70 ? 'bg-emerald-500' : (q.score || 0) >= 40 ? 'bg-yellow-500' : 'bg-red-500'}`}
                      style={{ width: `${q.score || 0}%` }}
                    />
                  </div>
                  <span className="text-sm font-bold text-surface-900 dark:text-surface-100">{q.score ?? '—'}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
