import { useState, useEffect, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, FileText, Trash2, File, Loader2, Eye, BookOpen } from 'lucide-react'
import { filesAPI, subjectsAPI } from '../services/api'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'

const FILE_ICONS = {
  pdf: '📄', docx: '📝', pptx: '📊', txt: '📃',
  py: '🐍', js: '🟨', ts: '🔷', java: '☕', cpp: '⚙️', default: '📁'
}

function formatBytes(bytes) {
  if (!bytes) return '—'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

export default function FilesPage() {
  const [files, setFiles] = useState([])
  const [subjects, setSubjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [selectedSubject, setSelectedSubject] = useState('')
  const [filterSubject, setFilterSubject] = useState('')

  useEffect(() => {
    load()
    subjectsAPI.list().then(r => setSubjects(r.data)).catch(() => {})
  }, [])

  const load = async (subjectId = filterSubject) => {
    setLoading(true)
    try {
      const { data } = await filesAPI.list(subjectId || undefined)
      setFiles(data)
    } finally { setLoading(false) }
  }

  const onDrop = useCallback(async (accepted) => {
    if (accepted.length === 0) return
    setUploading(true)
    let successful = 0
    for (const file of accepted) {
      const formData = new FormData()
      formData.append('file', file)
      if (selectedSubject) formData.append('subject_id', selectedSubject)
      try {
        await filesAPI.upload(formData, setUploadProgress)
        successful++
      } catch (err) {
        toast.error(`Failed to upload ${file.name}: ${err.response?.data?.detail || 'Unknown error'}`)
      }
    }
    if (successful > 0) {
      toast.success(`${successful} file${successful > 1 ? 's' : ''} uploaded successfully`)
      load()
    }
    setUploading(false)
    setUploadProgress(0)
  }, [selectedSubject, filterSubject])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
      'text/plain': ['.txt', '.md'],
      'text/x-python': ['.py'],
      'text/javascript': ['.js', '.ts'],
    },
    maxSize: 50 * 1024 * 1024,
    multiple: true,
  })

  const deleteFile = async (id) => {
    if (!confirm('Delete this file?')) return
    await filesAPI.delete(id)
    setFiles(f => f.filter(x => x.id !== id))
    toast.success('File deleted')
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">Documents</h1>
          <p className="text-surface-500 text-sm mt-1">{files.length} file{files.length !== 1 ? 's' : ''} uploaded</p>
        </div>
        <select
          value={filterSubject}
          onChange={e => { setFilterSubject(e.target.value); load(e.target.value) }}
          className="input w-40"
        >
          <option value="">All subjects</option>
          {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {/* Upload zone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
          isDragActive
            ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/20'
            : 'border-surface-300 dark:border-surface-700 hover:border-primary-400 hover:bg-surface-50 dark:hover:bg-surface-800/50'
        }`}
      >
        <input {...getInputProps()} />
        {uploading ? (
          <div className="space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary-600 mx-auto" />
            <p className="text-sm text-surface-600 dark:text-surface-400">Uploading & processing...</p>
            <div className="max-w-xs mx-auto bg-surface-200 dark:bg-surface-700 rounded-full h-2">
              <div className="bg-primary-600 h-2 rounded-full transition-all" style={{ width: `${uploadProgress}%` }} />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Upload className={`w-8 h-8 mx-auto ${isDragActive ? 'text-primary-500' : 'text-surface-400'}`} />
            <p className="text-sm font-medium text-surface-700 dark:text-surface-300">
              {isDragActive ? 'Drop files here' : 'Drag & drop files, or click to browse'}
            </p>
            <p className="text-xs text-surface-400">PDF, DOCX, PPTX, TXT, code files · Max 50MB each</p>
          </div>
        )}
      </div>

      {/* Subject assignment for uploads */}
      <div className="flex items-center gap-3">
        <label className="text-sm text-surface-600 dark:text-surface-400 whitespace-nowrap">Assign to subject:</label>
        <select value={selectedSubject} onChange={e => setSelectedSubject(e.target.value)} className="input w-48">
          <option value="">None</option>
          {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {/* Files list */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}
        </div>
      ) : files.length === 0 ? (
        <div className="card p-12 text-center">
          <File className="w-12 h-12 text-surface-300 mx-auto mb-3" />
          <p className="font-medium text-surface-600 dark:text-surface-400">No documents yet</p>
          <p className="text-sm text-surface-400 mt-1">Upload your study materials above</p>
        </div>
      ) : (
        <div className="card divide-y divide-surface-100 dark:divide-surface-800">
          {files.map(f => (
            <div key={f.id} className="flex items-center gap-4 p-4 hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors">
              <div className="w-10 h-10 bg-surface-100 dark:bg-surface-800 rounded-xl flex items-center justify-center text-xl flex-shrink-0">
                {FILE_ICONS[f.file_type] || FILE_ICONS.default}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm text-surface-900 dark:text-surface-100 truncate">{f.original_filename}</p>
                <p className="text-xs text-surface-400 mt-0.5">
                  {formatBytes(f.file_size)} · {formatDistanceToNow(new Date(f.uploaded_at), { addSuffix: true })}
                </p>
              </div>
              <span className="badge bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 uppercase text-[10px] flex-shrink-0">{f.file_type}</span>
              <button
                onClick={() => deleteFile(f.id)}
                className="btn-ghost text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex-shrink-0"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
