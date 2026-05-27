import { useState, useEffect } from 'react'
import { Brain, Loader2, Copy, Download, FileText, ChevronDown } from 'lucide-react'
import { aiAPI, filesAPI } from '../services/api'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import toast from 'react-hot-toast'

const NOTE_TYPES = [
  { value: 'summary', label: 'Summary', desc: 'Concise overview' },
  { value: 'detailed', label: 'Detailed Notes', desc: 'Comprehensive notes' },
  { value: 'bullets', label: 'Bullet Points', desc: 'Key points as bullets' },
  { value: 'flashcards', label: 'Flashcards', desc: 'Term + definition pairs' },
  { value: 'keypoints', label: 'Key Points', desc: 'Top 10-15 points' },
  { value: 'formulas', label: 'Formulas', desc: 'Extract equations' },
  { value: 'definitions', label: 'Glossary', desc: 'Terms & definitions' },
  { value: 'exam', label: 'Exam Prep', desc: 'Exam-ready notes' },
]

export default function NotesPage() {
  const [files, setFiles] = useState([])
  const [selectedFiles, setSelectedFiles] = useState([])
  const [noteType, setNoteType] = useState('summary')
  const [topic, setTopic] = useState('')
  const [result, setResult] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => { filesAPI.list().then(r => setFiles(r.data)).catch(() => {}) }, [])

  const generate = async () => {
    if (selectedFiles.length === 0) { toast.error('Select at least one document'); return }
    setLoading(true)
    setResult('')
    try {
      const { data } = await aiAPI.notes({ file_ids: selectedFiles, note_type: noteType, topic: topic || undefined })
      setResult(data.notes)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Generation failed')
    } finally { setLoading(false) }
  }

  const copy = () => {
    navigator.clipboard.writeText(result)
    toast.success('Copied to clipboard')
  }

  const download = () => {
    const blob = new Blob([result], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `notes-${noteType}-${Date.now()}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">Notes Generator</h1>
        <p className="text-surface-500 text-sm mt-1">Generate smart study notes from your documents</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Settings panel */}
        <div className="space-y-4">
          {/* File selection */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-surface-400" /> Documents
            </h3>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {files.length === 0
                ? <p className="text-xs text-surface-400 italic py-2">No files uploaded yet</p>
                : files.map(f => (
                  <label key={f.id} className="flex items-center gap-2 p-1.5 rounded hover:bg-surface-50 dark:hover:bg-surface-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedFiles.includes(f.id)}
                      onChange={e => {
                        if (e.target.checked) setSelectedFiles(s => [...s, f.id])
                        else setSelectedFiles(s => s.filter(x => x !== f.id))
                      }}
                      className="accent-primary-600 flex-shrink-0"
                    />
                    <span className="text-xs text-surface-700 dark:text-surface-300 truncate">{f.original_filename}</span>
                  </label>
                ))
              }
            </div>
          </div>

          {/* Note type */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
              <Brain className="w-4 h-4 text-surface-400" /> Note Type
            </h3>
            <div className="space-y-1">
              {NOTE_TYPES.map(t => (
                <button
                  key={t.value}
                  onClick={() => setNoteType(t.value)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-all ${
                    noteType === t.value
                      ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400'
                      : 'hover:bg-surface-50 dark:hover:bg-surface-800 text-surface-700 dark:text-surface-300'
                  }`}
                >
                  <span className="font-medium">{t.label}</span>
                  <span className="text-xs text-surface-400 ml-2">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Topic filter */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 mb-2">Topic (optional)</h3>
            <input
              className="input text-sm"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              placeholder="e.g. Photosynthesis"
            />
          </div>

          <button
            onClick={generate}
            disabled={loading || selectedFiles.length === 0}
            className="btn-primary w-full justify-center py-2.5"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <><Brain className="w-4 h-4" /> Generate Notes</>}
          </button>
        </div>

        {/* Output */}
        <div className="lg:col-span-2">
          <div className="card h-full min-h-[400px] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-800">
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                {NOTE_TYPES.find(t => t.value === noteType)?.label}
              </h3>
              {result && (
                <div className="flex gap-2">
                  <button onClick={copy} className="btn-ghost py-1 px-2 text-xs">
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                  <button onClick={download} className="btn-ghost py-1 px-2 text-xs">
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 p-4 overflow-y-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-surface-400">
                  <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
                  <p className="text-sm">AI is generating your notes...</p>
                </div>
              ) : result ? (
                <div className="markdown-content">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-surface-400">
                  <Brain className="w-12 h-12 text-surface-200 dark:text-surface-700" />
                  <p className="text-sm">Select documents and click Generate</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
