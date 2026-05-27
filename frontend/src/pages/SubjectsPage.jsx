import { useState, useEffect } from 'react'
import { BookOpen, Plus, Trash2, Edit2, Check, X } from 'lucide-react'
import { subjectsAPI } from '../services/api'
import toast from 'react-hot-toast'

const COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#06b6d4',
]

function SubjectCard({ subject, onDelete, onUpdate }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(subject.name)
  const [semester, setSemester] = useState(subject.semester || '')

  const save = async () => {
    try {
      const { data } = await subjectsAPI.update(subject.id, { name, semester })
      onUpdate(data)
      setEditing(false)
      toast.success('Subject updated')
    } catch { toast.error('Update failed') }
  }

  return (
    <div className="card p-5 group hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: subject.color + '22' }}>
          <BookOpen className="w-5 h-5" style={{ color: subject.color }} />
        </div>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={() => setEditing(e => !e)} className="btn-ghost p-1.5">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => onDelete(subject.id)} className="btn-ghost p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {editing ? (
        <div className="space-y-2">
          <input className="input text-sm py-1.5" value={name} onChange={e => setName(e.target.value)} placeholder="Subject name" />
          <input className="input text-sm py-1.5" value={semester} onChange={e => setSemester(e.target.value)} placeholder="Semester (optional)" />
          <div className="flex gap-1">
            <button onClick={save} className="btn-primary text-xs py-1 px-2"><Check className="w-3 h-3" /> Save</button>
            <button onClick={() => setEditing(false)} className="btn-secondary text-xs py-1 px-2"><X className="w-3 h-3" /></button>
          </div>
        </div>
      ) : (
        <>
          <h3 className="font-semibold text-surface-900 dark:text-surface-100">{subject.name}</h3>
          {subject.semester && <p className="text-sm text-surface-500 mt-0.5">{subject.semester}</p>}
        </>
      )}
    </div>
  )
}

export default function SubjectsPage() {
  const [subjects, setSubjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name: '', semester: '', color: COLORS[0] })

  useEffect(() => { load() }, [])

  const load = async () => {
    setLoading(true)
    const { data } = await subjectsAPI.list()
    setSubjects(data)
    setLoading(false)
  }

  const create = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    try {
      const { data } = await subjectsAPI.create(form)
      setSubjects(s => [...s, data])
      setForm({ name: '', semester: '', color: COLORS[0] })
      setCreating(false)
      toast.success('Subject created')
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed') }
  }

  const del = async (id) => {
    if (!confirm('Delete this subject?')) return
    await subjectsAPI.delete(id)
    setSubjects(s => s.filter(x => x.id !== id))
    toast.success('Subject deleted')
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">Subjects</h1>
          <p className="text-surface-500 text-sm mt-1">Organize your study materials</p>
        </div>
        <button onClick={() => setCreating(c => !c)} className="btn-primary">
          <Plus className="w-4 h-4" /> New Subject
        </button>
      </div>

      {creating && (
        <div className="card p-5 animate-slide-up">
          <h2 className="font-semibold text-surface-900 dark:text-white mb-4 text-sm">Create Subject</h2>
          <form onSubmit={create} className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-40">
              <label className="block text-xs text-surface-500 mb-1">Name *</label>
              <input className="input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Calculus" required />
            </div>
            <div className="flex-1 min-w-32">
              <label className="block text-xs text-surface-500 mb-1">Semester</label>
              <input className="input" value={form.semester} onChange={e => setForm(f => ({ ...f, semester: e.target.value }))} placeholder="e.g. Spring 2025" />
            </div>
            <div>
              <label className="block text-xs text-surface-500 mb-1">Color</label>
              <div className="flex gap-1.5">
                {COLORS.map(c => (
                  <button key={c} type="button" onClick={() => setForm(f => ({ ...f, color: c }))}
                    className={`w-7 h-7 rounded-full transition-transform ${form.color === c ? 'scale-125 ring-2 ring-offset-2 ring-surface-400' : 'hover:scale-110'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary">Create</button>
              <button type="button" onClick={() => setCreating(false)} className="btn-secondary">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-28 rounded-xl" />)}
        </div>
      ) : subjects.length === 0 ? (
        <div className="card p-12 text-center">
          <BookOpen className="w-12 h-12 text-surface-300 mx-auto mb-3" />
          <p className="font-medium text-surface-600 dark:text-surface-400">No subjects yet</p>
          <p className="text-sm text-surface-400 mt-1">Create subjects to organize your documents and chats</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map(s => (
            <SubjectCard key={s.id} subject={s} onDelete={del} onUpdate={updated => setSubjects(ss => ss.map(x => x.id === updated.id ? updated : x))} />
          ))}
        </div>
      )}
    </div>
  )
}
