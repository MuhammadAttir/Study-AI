import { useState, useEffect } from 'react'
import {
  Notebook, Loader2, Copy, Download, FileText, ChevronDown, Check,
  User, Hash, FolderOpen, Book, GraduationCap, School, Calendar, FileType, Trash2, ArrowRight
} from 'lucide-react'
import { assignmentsAPI, filesAPI } from '../services/api'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import toast from 'react-hot-toast'

const ACADEMIC_LEVELS = ['School', 'College', 'University']
const WORD_COUNTS = [600, 800, 1200, 1400]
const CITATION_STYLES = ['IEEE', 'APA', 'MLA', 'Harvard', 'Chicago']
const TEMPLATES = ['Formal Academic', 'Research Style', 'Minimal', 'University Report', 'Presentation Style']

const LOADING_STEPS = [
  'Generating assignment outline...',
  'Writing executive introduction...',
  'Fleshing out comprehensive body sections...',
  'Synthesizing arguments into a final conclusion...',
  'Assembling and formatting citations in references...',
  'Merging and polishing the final document...'
]

export default function AssignmentPage() {
  // Config state
  const [topic, setTopic] = useState('')
  const [academicLevel, setAcademicLevel] = useState('University')
  const [wordCount, setWordCount] = useState(800)
  const [citationStyle, setCitationStyle] = useState('APA')
  const [template, setTemplate] = useState('Formal Academic')

  // Student Info state
  const [studentName, setStudentName] = useState('')
  const [rollNumber, setRollNumber] = useState('')
  const [department, setDepartment] = useState('')
  const [courseName, setCourseName] = useState('')
  const [instructorName, setInstructorName] = useState('')
  const [institutionName, setInstitutionName] = useState('')
  const [submissionDate, setSubmissionDate] = useState('')

  // Files state
  const [files, setFiles] = useState([])
  const [selectedFiles, setSelectedFiles] = useState([])

  // History and Results state
  const [assignments, setAssignments] = useState([])
  const [selectedAssignment, setSelectedAssignment] = useState(null)
  const [result, setResult] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingStepIdx, setLoadingStepIdx] = useState(0)

  // Load initial data
  useEffect(() => {
    filesAPI.list()
      .then(r => setFiles(r.data))
      .catch(() => {})

    loadHistory()
  }, [])

  // Dynamic loading step animation
  useEffect(() => {
    let interval
    if (loading) {
      setLoadingStepIdx(0)
      interval = setInterval(() => {
        setLoadingStepIdx(prev => {
          if (prev < LOADING_STEPS.length - 1) return prev + 1
          return prev
        })
      }, 5000)
    }
    return () => clearInterval(interval)
  }, [loading])

  const loadHistory = async () => {
    try {
      const { data } = await assignmentsAPI.list()
      setAssignments(data)
    } catch (err) {
      console.error('Failed to load assignments history', err)
    }
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    if (loading) return // Guard against duplicate submissions
    if (!topic.trim()) {
      toast.error('Please enter an assignment topic')
      return
    }

    setLoading(true)
    setResult('')
    setSelectedAssignment(null)

    // Save parameters to verify in recovery match
    const submittedTopic = topic.trim()

    try {
      const { data } = await assignmentsAPI.generate({
        topic: submittedTopic,
        academic_level: academicLevel,
        word_count: wordCount,
        citation_style: citationStyle,
        template,
        student_name: studentName || undefined,
        roll_number: rollNumber || undefined,
        department: department || undefined,
        course_name: courseName || undefined,
        instructor_name: instructorName || undefined,
        institution_name: institutionName || undefined,
        submission_date: submissionDate || undefined,
        file_ids: selectedFiles
      })

      setResult(data.content)
      setSelectedAssignment(data)
      loadHistory()
      toast.success('Assignment created successfully')
      setLoading(false)
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.detail || 'Failed to generate assignment'
      
      // Check if it's a gateway timeout (504), proxy error (502/503), or network error
      const status = err.response?.status
      const isServerError = !status || status >= 500
      
      if (isServerError) {
        toast.loading('Request timed out, but generation is continuing on the server. Polling for results...', {
          id: 'recovery-polling',
          duration: 6000
        })
        
        let attempts = 0
        const maxAttempts = 10
        
        const pollInterval = setInterval(async () => {
          attempts++
          try {
            const { data: historyData } = await assignmentsAPI.list()
            setAssignments(historyData)
            
            // Look for a matching assignment generated in the last 3 minutes
            const match = historyData.find(asn => {
              const ageMs = Date.now() - new Date(asn.created_at).getTime()
              return asn.topic.toLowerCase().trim() === submittedTopic.toLowerCase().trim() && ageMs < 180000
            })
            
            if (match) {
              clearInterval(pollInterval)
              toast.dismiss('recovery-polling')
              selectPastAssignment(match)
              toast.success('Assignment generated successfully in background!')
              setLoading(false)
            } else if (attempts >= maxAttempts) {
              clearInterval(pollInterval)
              toast.dismiss('recovery-polling')
              toast.error('Background generation timed out. Please check your connection.')
              setLoading(false)
            }
          } catch (pollErr) {
            if (attempts >= maxAttempts) {
              clearInterval(pollInterval)
              toast.dismiss('recovery-polling')
              toast.error(msg)
              setLoading(false)
            }
          }
        }, 5000)
      } else {
        toast.error(msg)
        setLoading(false)
      }
    }
  }

  const selectPastAssignment = (asn) => {
    setSelectedAssignment(asn)
    setResult(asn.content)
    // Populate form so the user sees original parameters
    setTopic(asn.topic)
    setAcademicLevel(asn.academic_level)
    setWordCount(asn.word_count)
    setCitationStyle(asn.citation_style)
    setTemplate(asn.template)
    setStudentName(asn.student_name || '')
    setRollNumber(asn.roll_number || '')
    setDepartment(asn.department || '')
    setCourseName(asn.course_name || '')
    setInstructorName(asn.instructor_name || '')
    setInstitutionName(asn.institution_name || '')
    setSubmissionDate(asn.submission_date || '')
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this assignment?')) return

    try {
      await assignmentsAPI.delete(id)
      toast.success('Assignment deleted')
      if (selectedAssignment?.id === id) {
        setSelectedAssignment(null)
        setResult('')
      }
      loadHistory()
    } catch (err) {
      toast.error('Failed to delete assignment')
    }
  }

  const handleCopy = () => {
    if (!result) return
    navigator.clipboard.writeText(result)
    toast.success('Copied text to clipboard')
  }

  const handleDownload = async (format) => {
    if (!selectedAssignment?.id) return
    try {
      const response = await assignmentsAPI.export(selectedAssignment.id, format)
      let mime = 'application/octet-stream'
      if (format === 'pdf') {
        mime = 'application/pdf'
      } else if (format === 'docx') {
        mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      } else if (format === 'tex') {
        mime = 'application/x-latex'
      }
      const blob = new Blob([response.data], { type: mime })
      const link = document.createElement('a')
      link.href = window.URL.createObjectURL(blob)
      link.download = `Assignment_${selectedAssignment.id}.${format}`
      link.click()
      toast.success(`Downloaded ${format.toUpperCase()} document`)
    } catch (err) {
      toast.error(`Failed to download ${format.toUpperCase()}`)
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* Header Panel */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-surface-900 p-6 rounded-2xl border border-surface-200 dark:border-surface-800 shadow-sm">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white flex items-center gap-2">
            <Notebook className="w-7 h-7 text-primary-500" /> Assignment Maker
          </h1>
          <p className="text-surface-500 text-sm mt-1.5">
            Generate comprehensive, outline-grounded academic papers tailored to styles, citations, and grade levels.
          </p>
        </div>
        <div className="flex gap-2">
          <span className="badge bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-400 border border-primary-200/30 py-1.5 px-3 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5">
            <GraduationCap className="w-3.5 h-3.5" /> Reasoning AI Powered
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Side: Parameters & Form */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleGenerate} className="space-y-4">
            {/* Topic Selection */}
            <div className="card p-5 space-y-4 shadow-sm hover:shadow-md transition-shadow duration-200">
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 border-b border-surface-150 dark:border-surface-800 pb-2.5 flex items-center gap-1.5">
                <span className="w-5 h-5 bg-primary-100 dark:bg-primary-950 text-primary-600 dark:text-primary-400 rounded-full flex items-center justify-center text-xs font-mono font-bold">1</span>
                Configuration & Topic
              </h3>
              
              <div>
                <label className="block text-xs font-semibold text-surface-500 dark:text-surface-400 mb-1.5">
                  Assignment Topic *
                </label>
                <textarea
                  className="input text-sm h-24 w-full resize-none focus:ring-1"
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                  placeholder="Describe your assignment prompt in detail..."
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-surface-500 dark:text-surface-400 mb-1.5">
                    Academic Level
                  </label>
                  <select
                    className="input text-sm w-full"
                    value={academicLevel}
                    onChange={e => setAcademicLevel(e.target.value)}
                  >
                    {ACADEMIC_LEVELS.map(level => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-surface-500 dark:text-surface-400 mb-1.5">
                    Word Count
                  </label>
                  <select
                    className="input text-sm w-full"
                    value={wordCount}
                    onChange={e => setWordCount(parseInt(e.target.value))}
                  >
                    {WORD_COUNTS.map(count => (
                      <option key={count} value={count}>{count} words</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-surface-500 dark:text-surface-400 mb-1.5">
                    Citation Style
                  </label>
                  <select
                    className="input text-sm w-full"
                    value={citationStyle}
                    onChange={e => setCitationStyle(e.target.value)}
                  >
                    {CITATION_STYLES.map(style => (
                      <option key={style} value={style}>{style}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-surface-500 dark:text-surface-400 mb-1.5">
                    Template Format
                  </label>
                  <select
                    className="input text-sm w-full"
                    value={template}
                    onChange={e => setTemplate(e.target.value)}
                  >
                    {TEMPLATES.map(tmpl => (
                      <option key={tmpl} value={tmpl}>{tmpl}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Reference Documents */}
            <div className="card p-5 space-y-3 shadow-sm hover:shadow-md transition-shadow duration-200">
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 border-b border-surface-150 dark:border-surface-800 pb-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="w-5 h-5 bg-primary-100 dark:bg-primary-950 text-primary-600 dark:text-primary-400 rounded-full flex items-center justify-center text-xs font-mono font-bold">2</span>
                  Reference Material (Optional)
                </span>
                <span className="text-[10px] bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-400 px-2 py-0.5 rounded font-mono font-semibold">Grounded context</span>
              </h3>
              <p className="text-[11px] text-surface-500 dark:text-surface-450 mt-1 mb-2">
                Upload PDFs, slides, notes, or documents to help the AI generate more accurate assignments.
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {files.length === 0 ? (
                  <p className="text-xs text-surface-400 italic py-2">No files available. Upload files in Documents page first.</p>
                ) : (
                  files.map(f => (
                    <label key={f.id} className="flex items-center gap-2.5 p-2 rounded hover:bg-surface-50 dark:hover:bg-surface-800/60 cursor-pointer transition-colors duration-150">
                      <input
                        type="checkbox"
                        checked={selectedFiles.includes(f.id)}
                        onChange={e => {
                          if (e.target.checked) setSelectedFiles(s => [...s, f.id])
                          else setSelectedFiles(s => s.filter(x => x !== f.id))
                        }}
                        className="accent-primary-600 flex-shrink-0"
                      />
                      <span className="text-xs text-surface-700 dark:text-surface-300 truncate flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-surface-400" />
                        {f.original_filename}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            {/* Student Details Card */}
            <div className="card p-5 space-y-4 shadow-sm hover:shadow-md transition-shadow duration-200">
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 border-b border-surface-150 dark:border-surface-800 pb-2.5 flex items-center gap-1.5">
                <span className="w-5 h-5 bg-primary-100 dark:bg-primary-950 text-primary-600 dark:text-primary-400 rounded-full flex items-center justify-center text-xs font-mono font-bold">3</span>
                Cover Page Details
              </h3>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-surface-400" /> Student Name
                  </label>
                  <input
                    className="input w-full py-1.5"
                    value={studentName}
                    onChange={e => setStudentName(e.target.value)}
                    placeholder="e.g. John Doe"
                  />
                </div>

                <div>
                  <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                    <Hash className="w-3.5 h-3.5 text-surface-400" /> Roll Number
                  </label>
                  <input
                    className="input w-full py-1.5"
                    value={rollNumber}
                    onChange={e => setRollNumber(e.target.value)}
                    placeholder="e.g. CS-2023-45"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                    <FolderOpen className="w-3.5 h-3.5 text-surface-400" /> Department
                  </label>
                  <input
                    className="input w-full py-1.5"
                    value={department}
                    onChange={e => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                  />
                </div>

                <div>
                  <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                    <Book className="w-3.5 h-3.5 text-surface-400" /> Course Name
                  </label>
                  <input
                    className="input w-full py-1.5"
                    value={courseName}
                    onChange={e => setCourseName(e.target.value)}
                    placeholder="e.g. AI Ethics"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                    <School className="w-3.5 h-3.5 text-surface-400" /> Instructor
                  </label>
                  <input
                    className="input w-full py-1.5"
                    value={instructorName}
                    onChange={e => setInstructorName(e.target.value)}
                    placeholder="e.g. Prof. Smith"
                  />
                </div>

                <div>
                  <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5 text-surface-400" /> Institution
                  </label>
                  <input
                    className="input w-full py-1.5"
                    value={institutionName}
                    onChange={e => setInstitutionName(e.target.value)}
                    placeholder="e.g. MIT"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-surface-500 font-semibold mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-surface-400" /> Submission Date
                </label>
                <input
                  className="input w-full py-1.5"
                  value={submissionDate}
                  onChange={e => setSubmissionDate(e.target.value)}
                  placeholder="e.g. October 15, 2026"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full justify-center py-3 font-semibold shadow-lg shadow-primary-500/10 hover:shadow-primary-500/25 transition-all text-sm duration-200 active:scale-[0.98]"
            >
              {loading ? (
                <><Loader2 className="w-5 h-5 animate-spin" /> Generation in progress...</>
              ) : (
                <><Notebook className="w-5 h-5" /> Generate Assignment</>
              )}
            </button>
          </form>

          {/* Past Assignments History */}
          {assignments.length > 0 && (
            <div className="card p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 border-b border-surface-150 dark:border-surface-800 pb-2">
                Previous Papers
              </h3>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {assignments.map(asn => (
                  <div
                    key={asn.id}
                    onClick={() => selectPastAssignment(asn)}
                    className={`flex items-center justify-between p-3 rounded-xl border text-left cursor-pointer transition-all duration-200 group ${
                      selectedAssignment?.id === asn.id
                        ? 'border-primary-500 bg-primary-50/40 dark:bg-primary-950/20 ring-1 ring-primary-500/20'
                        : 'border-surface-200 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/40 hover:border-surface-300 dark:hover:border-surface-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-surface-800 dark:text-surface-200 truncate pr-2">{asn.topic}</p>
                      <p className="text-[10px] text-surface-450 mt-1 flex items-center gap-1.5">
                        <span>{asn.academic_level}</span>
                        <span>&bull;</span>
                        <span>{asn.word_count} words</span>
                        <span>&bull;</span>
                        <span className="font-mono text-[9px] bg-surface-100 dark:bg-surface-800 px-1.5 py-0.5 rounded">{asn.citation_style}</span>
                      </p>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(asn.id) }}
                      className="text-surface-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                      title="Delete assignment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Paper Preview & Exports */}
        <div className="lg:col-span-7 h-[850px] flex flex-col">
          <div className="card h-full flex flex-col overflow-hidden shadow-md">
            {/* Preview Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900">
              <h3 className="text-sm font-bold text-surface-900 dark:text-white flex items-center gap-1.5">
                <FileType className="w-4 h-4 text-surface-400" /> Academic Paper Preview
              </h3>
              {result && (
                <div className="flex gap-1.5">
                  <button onClick={handleCopy} className="btn-secondary !py-1.5 !px-2.5 text-xs flex items-center gap-1" title="Copy text contents">
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                  <button onClick={() => handleDownload('tex')} className="btn-secondary !py-1.5 !px-2.5 text-xs flex items-center gap-1" title="Download LaTeX code">
                    TEX
                  </button>
                  <button onClick={() => handleDownload('docx')} className="btn-secondary !py-1.5 !px-2.5 text-xs flex items-center gap-1" title="Download Microsoft Word document">
                    DOCX
                  </button>
                  <button onClick={() => handleDownload('pdf')} className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1" title="Download formatted PDF">
                    PDF
                  </button>
                </div>
              )}
            </div>

            {/* Preview Panel */}
            <div className="flex-1 overflow-y-auto p-6 bg-surface-100/60 dark:bg-surface-950 flex justify-center border-t border-surface-100 dark:border-surface-900">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full w-full max-w-md gap-6 px-6 self-center">
                  <div className="relative flex items-center justify-center p-5 bg-primary-50 dark:bg-primary-950/20 rounded-3xl border border-primary-100/40 dark:border-primary-900/20 shadow-inner">
                    <Loader2 className="w-12 h-12 animate-spin text-primary-500" />
                    <Notebook className="w-5 h-5 text-primary-500 absolute animate-bounce" />
                  </div>
                  <div className="text-center space-y-4 w-full">
                    <div>
                      <p className="text-sm font-bold text-surface-800 dark:text-surface-200">Assembling Academic Document</p>
                      <p className="text-xs text-primary-500 mt-1.5 min-h-[1rem] transition-all duration-300 font-semibold animate-pulse">
                        {LOADING_STEPS[loadingStepIdx]}
                      </p>
                    </div>
                    {/* Animated Progress Bar */}
                    <div className="w-full bg-surface-200 dark:bg-surface-800 h-2 rounded-full overflow-hidden shadow-inner border border-surface-300/30">
                      <div 
                        className="bg-gradient-to-r from-primary-500 to-primary-600 h-full rounded-full transition-all duration-1000 ease-out" 
                        style={{ width: `${Math.min(98, Math.round(((loadingStepIdx + 1) / LOADING_STEPS.length) * 100))}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-surface-400 font-mono tracking-wider">
                      STEP {loadingStepIdx + 1} OF {LOADING_STEPS.length}
                    </p>
                  </div>
                </div>
              ) : result ? (
                <div className="w-full max-w-2xl bg-white dark:bg-surface-900 border border-surface-250 dark:border-surface-800 shadow-xl p-10 font-serif text-surface-800 dark:text-surface-150 leading-relaxed overflow-y-auto rounded-lg select-text">
                  {/* Styled Premium Title Cover Page */}
                  {selectedAssignment && (
                    <div className="text-center border-b-2 border-double border-surface-200 dark:border-surface-800 pb-10 mb-8 min-h-[400px] flex flex-col justify-between">
                      <div className="space-y-4 mt-6">
                        <p className="text-xs uppercase tracking-widest text-primary-600 dark:text-primary-400 font-sans font-bold">{selectedAssignment.academic_level} Assignment Submission</p>
                        <div className="h-0.5 w-12 bg-primary-500 mx-auto mt-2" />
                      </div>
                      
                      <div className="my-10 px-4">
                        <h1 className="text-2xl font-bold uppercase text-surface-900 dark:text-white leading-relaxed font-serif tracking-wide">{selectedAssignment.topic}</h1>
                      </div>
                      
                      <div className="space-y-2 text-[11px] text-surface-600 dark:text-surface-350 font-sans max-w-sm mx-auto text-left border-l-3 border-primary-500 pl-4 py-3 bg-surface-50 dark:bg-surface-850/40 rounded-r-xl mb-6 shadow-sm border border-surface-200/20">
                        {selectedAssignment.student_name && <p className="flex justify-between py-0.5 border-b border-surface-100 dark:border-surface-800/40"><b className="text-surface-800 dark:text-surface-200">Submitted by:</b> <span>{selectedAssignment.student_name}</span></p>}
                        {selectedAssignment.roll_number && <p className="flex justify-between py-0.5 border-b border-surface-100 dark:border-surface-800/40"><b className="text-surface-800 dark:text-surface-200">Roll Number:</b> <span>{selectedAssignment.roll_number}</span></p>}
                        {selectedAssignment.department && <p className="flex justify-between py-0.5 border-b border-surface-100 dark:border-surface-800/40"><b className="text-surface-800 dark:text-surface-200">Department:</b> <span>{selectedAssignment.department}</span></p>}
                        {selectedAssignment.course_name && <p className="flex justify-between py-0.5 border-b border-surface-100 dark:border-surface-800/40"><b className="text-surface-800 dark:text-surface-200">Course:</b> <span>{selectedAssignment.course_name}</span></p>}
                        {selectedAssignment.instructor_name && <p className="flex justify-between py-0.5 border-b border-surface-100 dark:border-surface-800/40"><b className="text-surface-800 dark:text-surface-200">Instructor:</b> <span>{selectedAssignment.instructor_name}</span></p>}
                        {selectedAssignment.institution_name && <p className="flex justify-between py-0.5 border-b border-surface-100 dark:border-surface-800/40"><b className="text-surface-800 dark:text-surface-200">Institution:</b> <span>{selectedAssignment.institution_name}</span></p>}
                        {selectedAssignment.submission_date && <p className="flex justify-between py-0.5"><b className="text-surface-800 dark:text-surface-200">Date:</b> <span>{selectedAssignment.submission_date}</span></p>}
                      </div>
                    </div>
                  )}

                  {/* Main Paper Content */}
                  <div className="markdown-content font-serif text-base leading-loose space-y-6">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-surface-400 self-center max-w-sm text-center">
                  <div className="p-4 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-850 rounded-2xl shadow-sm">
                    <Notebook className="w-10 h-10 text-primary-500" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-surface-800 dark:text-surface-200">No Document Selected</p>
                    <p className="text-xs text-surface-500 leading-normal">
                      Fill out the configuration parameters, add reference PDFs/notes on the left panel, and click Generate to create a structured assignment paper.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
