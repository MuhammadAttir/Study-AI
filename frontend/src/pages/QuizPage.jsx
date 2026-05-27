import { useState, useEffect, useRef } from 'react'
import { GraduationCap, Plus, Loader2, CheckCircle, XCircle, Clock, Trophy } from 'lucide-react'
import { quizAPI, filesAPI, subjectsAPI } from '../services/api'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import toast from 'react-hot-toast'

function QuizCard({ quiz, onStart }) {
  const scoreColor = quiz.score >= 70 ? 'text-emerald-600' : quiz.score >= 40 ? 'text-yellow-600' : 'text-red-600'
  return (
    <div className="card p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-2">
        <h3 className="font-medium text-sm text-surface-900 dark:text-surface-100 leading-tight flex-1 pr-2">{quiz.title}</h3>
        <span className={`badge ${
          quiz.difficulty === 'easy' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400' :
          quiz.difficulty === 'hard' ? 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400' :
          'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/30 dark:text-yellow-400'
        }`}>{quiz.difficulty}</span>
      </div>
      <div className="flex items-center gap-3 text-xs text-surface-400 mb-3">
        <span>{quiz.total_questions} questions</span>
        <span>·</span>
        <span className="capitalize">{quiz.quiz_type.replace('_', '/')}</span>
      </div>
      {quiz.completed ? (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-yellow-500" />
            <span className={`font-bold text-sm ${scoreColor}`}>{quiz.score}%</span>
          </div>
          <button onClick={() => onStart(quiz)} className="btn-secondary text-xs py-1 px-3">Retake</button>
        </div>
      ) : (
        <button onClick={() => onStart(quiz)} className="btn-primary w-full justify-center text-xs py-2">Start Quiz</button>
      )}
    </div>
  )
}

function MarkdownRenderer({ children }) {
  if (!children) return null
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code({ node, inline, className, children: codeChildren, ...props }) {
          const match = /language-(\w+)/.exec(className || '')
          return !inline && match ? (
            <SyntaxHighlighter style={oneDark} language={match[1]} PreTag="div" className="rounded-lg text-xs my-2" {...props}>
              {String(codeChildren).replace(/\n$/, '')}
            </SyntaxHighlighter>
          ) : (
            <code className="bg-surface-100 dark:bg-surface-800 rounded px-1.5 py-0.5 text-xs font-mono font-semibold" {...props}>{codeChildren}</code>
          )
        }
      }}
    >
      {children}
    </ReactMarkdown>
  )
}

function QuizRunner({ quiz, onComplete, onClose }) {
  const [answers, setAnswers] = useState({})
  const [current, setCurrent] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const [result, setResult] = useState(null)
  const [timeLeft, setTimeLeft] = useState(quiz.total_questions * 60)
  const [startTime] = useState(Date.now())
  const timerRef = useRef(null)

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) { clearInterval(timerRef.current); handleSubmit(); return 0 }
        return t - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [])

  const handleSubmit = async () => {
    clearInterval(timerRef.current)
    const timeTaken = Math.round((Date.now() - startTime) / 1000)
    try {
      const { data } = await quizAPI.submit({ quiz_id: quiz.id, answers, time_taken: timeTaken })
      setResult(data)
      setSubmitted(true)
      onComplete(data)
    } catch (e) { toast.error('Submit failed') }
  }

  const questions = quiz.questions || []
  const q = questions[current]

  const fmt = (s) => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`

  if (submitted && result) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white dark:bg-surface-900 rounded-2xl p-8 max-w-md w-full text-center animate-slide-up">
          <Trophy className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-bold text-surface-900 dark:text-white mb-2">Quiz Complete!</h2>
          <p className="text-5xl font-bold font-display text-primary-600 mb-2">{result.score}%</p>
          <p className="text-surface-500 text-sm mb-6">
            {result.score >= 70 ? '🎉 Great job!' : result.score >= 40 ? '👍 Keep practicing!' : '📚 Keep studying!'}
          </p>
          <button onClick={onClose} className="btn-primary w-full justify-center">Done</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-surface-900 rounded-2xl max-w-2xl w-full max-h-[90vh] animate-slide-up overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-800 flex-shrink-0">
          <span className="text-sm text-surface-600 dark:text-surface-400">Question {current + 1} / {questions.length}</span>
          <div className="flex items-center gap-1.5 text-sm font-mono">
            <Clock className="w-4 h-4 text-surface-400" />
            <span className={timeLeft < 60 ? 'text-red-500 font-bold' : 'text-surface-600 dark:text-surface-400'}>{fmt(timeLeft)}</span>
          </div>
        </div>

        {/* Progress */}
        <div className="h-1 bg-surface-100 dark:bg-surface-800 flex-shrink-0">
          <div className="h-1 bg-primary-600 transition-all" style={{ width: `${((current + 1) / questions.length) * 100}%` }} />
        </div>

        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          <div className="markdown-content font-medium text-surface-900 dark:text-surface-100 mb-4 text-base leading-relaxed">
            <MarkdownRenderer>{q?.question}</MarkdownRenderer>
          </div>

          {quiz.quiz_type === 'mcq' && q?.options && (
            <div className="space-y-2">
              {q.options.map((opt, i) => {
                const letter = opt.charAt(0)
                const selected = answers[current] === letter
                return (
                  <button
                    key={i}
                    onClick={() => setAnswers(a => ({ ...a, [current]: letter }))}
                    className={`w-full text-left p-3 rounded-xl border text-sm transition-all ${
                      selected
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300'
                        : 'border-surface-200 dark:border-surface-700 hover:border-primary-300 text-surface-700 dark:text-surface-300'
                    }`}
                  >
                    <div className="markdown-content">
                      <MarkdownRenderer>{opt}</MarkdownRenderer>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {quiz.quiz_type === 'true_false' && (
            <div className="flex gap-3">
              {['True', 'False'].map(v => (
                <button
                  key={v}
                  onClick={() => setAnswers(a => ({ ...a, [current]: v.toLowerCase() }))}
                  className={`flex-1 p-3 rounded-xl border text-sm font-medium transition-all ${
                    answers[current] === v.toLowerCase()
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/50 text-primary-700'
                      : 'border-surface-200 dark:border-surface-700 hover:border-primary-300 text-surface-700 dark:text-surface-300'
                  }`}
                >{v}</button>
              ))}
            </div>
          )}

          {(quiz.quiz_type === 'short' || quiz.quiz_type === 'viva') && (
            <textarea
              value={answers[current] || ''}
              onChange={e => setAnswers(a => ({ ...a, [current]: e.target.value }))}
              className="input min-h-[100px] resize-none"
              placeholder="Type your answer..."
            />
          )}
        </div>

        <div className="flex justify-between p-4 border-t border-surface-200 dark:border-surface-800 flex-shrink-0">
          <button
            onClick={() => setCurrent(c => Math.max(0, c - 1))}
            disabled={current === 0}
            className="btn-secondary"
          >Previous</button>
          {current < questions.length - 1
            ? <button onClick={() => setCurrent(c => c + 1)} className="btn-primary">Next</button>
            : <button onClick={handleSubmit} className="btn-primary">Submit Quiz</button>
          }
        </div>
      </div>
    </div>
  )
}

export default function QuizPage() {
  const [quizzes, setQuizzes] = useState([])
  const [files, setFiles] = useState([])
  const [subjects, setSubjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [form, setForm] = useState({ title: '', quiz_type: 'mcq', difficulty: 'medium', num_questions: 10, file_ids: [], topic: '' })

  useEffect(() => {
    load()
    filesAPI.list().then(r => setFiles(r.data)).catch(() => {})
    subjectsAPI.list().then(r => setSubjects(r.data)).catch(() => {})
  }, [])

  const load = async () => {
    setLoading(true)
    const { data } = await quizAPI.list()
    setQuizzes(data)
    setLoading(false)
  }

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  const generate = async (e) => {
    e.preventDefault()
    if (!form.title) { toast.error('Enter a quiz title'); return }
    setGenerating(true)
    try {
      await quizAPI.generate({ ...form, file_ids: form.file_ids.map(Number), num_questions: Number(form.num_questions) })
      toast.success('Quiz generated!')
      setCreating(false)
      load()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Generation failed')
    } finally { setGenerating(false) }
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">Quiz Generator</h1>
          <p className="text-surface-500 text-sm mt-1">AI-powered quizzes from your documents</p>
        </div>
        <button onClick={() => setCreating(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Generate Quiz
        </button>
      </div>

      {/* Generator form */}
      {creating && (
        <div className="card p-5 animate-slide-up">
          <h2 className="font-semibold text-surface-900 dark:text-white mb-4">New Quiz</h2>
          <form onSubmit={generate} className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-surface-600 dark:text-surface-400 mb-1">Title</label>
              <input className="input" value={form.title} onChange={set('title')} placeholder="e.g. Chapter 3 Review" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-surface-600 dark:text-surface-400 mb-1">Type</label>
              <select className="input" value={form.quiz_type} onChange={set('quiz_type')}>
                <option value="mcq">Multiple Choice</option>
                <option value="true_false">True / False</option>
                <option value="short">Short Answer</option>
                <option value="viva">Viva Questions</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-surface-600 dark:text-surface-400 mb-1">Difficulty</label>
              <select className="input" value={form.difficulty} onChange={set('difficulty')}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-surface-600 dark:text-surface-400 mb-1">Number of Questions</label>
              <input type="number" min="1" max="30" className="input" value={form.num_questions} onChange={set('num_questions')} />
            </div>
            <div>
              <label className="block text-xs font-medium text-surface-600 dark:text-surface-400 mb-1">Topic (optional)</label>
              <input className="input" value={form.topic} onChange={set('topic')} placeholder="e.g. Photosynthesis" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-surface-600 dark:text-surface-400 mb-1">Source Documents</label>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {files.map(f => (
                  <label key={f.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-surface-50 dark:hover:bg-surface-800 p-1 rounded">
                    <input
                      type="checkbox"
                      value={f.id}
                      checked={form.file_ids.includes(String(f.id))}
                      onChange={e => {
                        const v = String(f.id)
                        setForm(fr => ({ ...fr, file_ids: e.target.checked ? [...fr.file_ids, v] : fr.file_ids.filter(x => x !== v) }))
                      }}
                      className="accent-primary-600"
                    />
                    <span className="text-surface-700 dark:text-surface-300 truncate">{f.original_filename}</span>
                  </label>
                ))}
                {files.length === 0 && <p className="text-sm text-surface-400 italic">No files uploaded — quiz will be generated from topic</p>}
              </div>
            </div>
            <div className="sm:col-span-2 flex gap-3">
              <button type="submit" className="btn-primary" disabled={generating}>
                {generating && <Loader2 className="w-4 h-4 animate-spin" />}
                {generating ? 'Generating...' : 'Generate Quiz'}
              </button>
              <button type="button" onClick={() => setCreating(false)} className="btn-secondary">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Quiz list */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-32 rounded-xl" />)}
        </div>
      ) : quizzes.length === 0 ? (
        <div className="card p-12 text-center">
          <GraduationCap className="w-12 h-12 text-surface-300 mx-auto mb-3" />
          <p className="font-medium text-surface-600 dark:text-surface-400">No quizzes yet</p>
          <p className="text-sm text-surface-400 mt-1">Generate your first quiz above</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quizzes.map(q => <QuizCard key={q.id} quiz={q} onStart={setActiveQuiz} />)}
        </div>
      )}

      {activeQuiz && (
        <QuizRunner
          quiz={activeQuiz}
          onComplete={(updated) => setQuizzes(qs => qs.map(q => q.id === updated.id ? updated : q))}
          onClose={() => setActiveQuiz(null)}
        />
      )}
    </div>
  )
}
