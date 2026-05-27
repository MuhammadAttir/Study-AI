import { useState, useEffect, useRef } from 'react'
import { Search, FileText, MessageSquare, X, Loader2 } from 'lucide-react'
import { searchAPI } from '../../services/api'
import { useNavigate } from 'react-router-dom'

export default function SearchModal({ onClose }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    inputRef.current?.focus()
    const handleKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  useEffect(() => {
    if (!query.trim()) { setResults(null); return }
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const { data } = await searchAPI.search({ query })
        setResults(data)
      } catch { setResults(null) }
      finally { setLoading(false) }
    }, 400)
    return () => clearTimeout(timer)
  }, [query])

  const hasResults = results && (results.files?.length > 0 || results.chats?.length > 0 || results.chunks?.length > 0)

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/50">
      <div className="w-full max-w-xl bg-white dark:bg-surface-900 rounded-xl shadow-2xl overflow-hidden animate-slide-up">
        {/* Input */}
        <div className="flex items-center gap-3 p-4 border-b border-surface-200 dark:border-surface-800">
          {loading ? <Loader2 className="w-4 h-4 animate-spin text-surface-400" /> : <Search className="w-4 h-4 text-surface-400" />}
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search documents, chats, content..."
            className="flex-1 bg-transparent text-sm text-surface-900 dark:text-surface-100 placeholder-surface-400 focus:outline-none"
          />
          <button onClick={onClose} className="text-surface-400 hover:text-surface-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto">
          {!query && (
            <p className="p-6 text-center text-sm text-surface-400">Start typing to search...</p>
          )}

          {query && !loading && !hasResults && (
            <p className="p-6 text-center text-sm text-surface-400">No results found for "{query}"</p>
          )}

          {hasResults && (
            <div>
              {results.files?.length > 0 && (
                <div>
                  <p className="px-4 py-2 text-xs font-semibold text-surface-400 uppercase tracking-wider">Documents</p>
                  {results.files.map(f => (
                    <button
                      key={f.id}
                      onClick={() => { navigate('/files'); onClose() }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-surface-50 dark:hover:bg-surface-800 text-left"
                    >
                      <FileText className="w-4 h-4 text-blue-500 flex-shrink-0" />
                      <div>
                        <p className="text-sm text-surface-900 dark:text-surface-100">{f.name}</p>
                        <p className="text-xs text-surface-400">{f.type} · {new Date(f.uploaded_at).toLocaleDateString()}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results.chats?.length > 0 && (
                <div>
                  <p className="px-4 py-2 text-xs font-semibold text-surface-400 uppercase tracking-wider">Chats</p>
                  {results.chats.map(c => (
                    <button
                      key={c.id}
                      onClick={() => { navigate(`/chat/${c.id}`); onClose() }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-surface-50 dark:hover:bg-surface-800 text-left"
                    >
                      <MessageSquare className="w-4 h-4 text-violet-500 flex-shrink-0" />
                      <div>
                        <p className="text-sm text-surface-900 dark:text-surface-100">{c.title}</p>
                        <p className="text-xs text-surface-400">{c.mode} mode</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results.chunks?.length > 0 && (
                <div>
                  <p className="px-4 py-2 text-xs font-semibold text-surface-400 uppercase tracking-wider">Document Content</p>
                  {results.chunks.map((c, i) => (
                    <div key={i} className="px-4 py-2.5 hover:bg-surface-50 dark:hover:bg-surface-800">
                      <p className="text-xs text-surface-500 leading-relaxed line-clamp-2">{c.text_preview}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-surface-100 dark:border-surface-800 flex items-center gap-4 text-xs text-surface-400">
          <span><kbd className="bg-surface-100 dark:bg-surface-800 px-1.5 py-0.5 rounded">↑↓</kbd> navigate</span>
          <span><kbd className="bg-surface-100 dark:bg-surface-800 px-1.5 py-0.5 rounded">↵</kbd> open</span>
          <span><kbd className="bg-surface-100 dark:bg-surface-800 px-1.5 py-0.5 rounded">Esc</kbd> close</span>
        </div>
      </div>
    </div>
  )
}
