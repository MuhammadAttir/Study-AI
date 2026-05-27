import { useState, Suspense, lazy } from 'react'
import { Code2, Play, Loader2, Copy, RotateCcw, ChevronDown } from 'lucide-react'
import { aiAPI } from '../services/api'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import toast from 'react-hot-toast'

const MonacoEditor = lazy(() => import('@monaco-editor/react'))

const LANGUAGES = ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'csharp', 'go', 'rust', 'sql']
const ACTIONS = [
  { value: 'explain', label: 'Explain Code' },
  { value: 'debug', label: 'Debug & Fix' },
  { value: 'optimize', label: 'Optimize' },
  { value: 'convert', label: 'Convert Language' },
  { value: 'generate', label: 'Generate Code' },
]

const SNIPPETS = {
  python: '# Paste your code here or write a description\ndef hello_world():\n    print("Hello, World!")\n\nhello_world()',
  javascript: '// Paste your code here\nfunction greet(name) {\n    return `Hello, ${name}!`;\n}\n\nconsole.log(greet("World"));',
  java: '// Paste your code here\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, World!");\n    }\n}',
  sql: '-- Paste your SQL here\nSELECT * FROM users WHERE active = 1 LIMIT 10;',
}

export default function CodePage() {
  const [code, setCode] = useState(SNIPPETS.python)
  const [language, setLanguage] = useState('python')
  const [action, setAction] = useState('explain')
  const [targetLang, setTargetLang] = useState('javascript')
  const [errorMsg, setErrorMsg] = useState('')
  const [result, setResult] = useState('')
  const [loading, setLoading] = useState(false)
  const [useMonaco, setUseMonaco] = useState(true)

  const run = async () => {
    if (!code.trim()) { toast.error('Enter some code first'); return }
    setLoading(true)
    setResult('')
    try {
      const { data } = await aiAPI.code({
        code,
        language,
        action,
        target_language: action === 'convert' ? targetLang : undefined,
        error_message: action === 'debug' ? errorMsg : undefined,
      })
      setResult(data.response)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Request failed')
    } finally { setLoading(false) }
  }

  const reset = () => {
    setCode(SNIPPETS[language] || '')
    setResult('')
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">Code Assistant</h1>
        <p className="text-surface-500 text-sm mt-1">Explain, debug, optimize, and convert code with AI</p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-surface-500 mb-1">Language</label>
          <select
            className="input w-36"
            value={language}
            onChange={e => { setLanguage(e.target.value); setCode(SNIPPETS[e.target.value] || '') }}
          >
            {LANGUAGES.map(l => <option key={l} value={l}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-surface-500 mb-1">Action</label>
          <select className="input w-44" value={action} onChange={e => setAction(e.target.value)}>
            {ACTIONS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        {action === 'convert' && (
          <div>
            <label className="block text-xs text-surface-500 mb-1">Convert to</label>
            <select className="input w-36" value={targetLang} onChange={e => setTargetLang(e.target.value)}>
              {LANGUAGES.filter(l => l !== language).map(l => <option key={l} value={l}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>)}
            </select>
          </div>
        )}
        {action === 'debug' && (
          <div className="flex-1 min-w-48">
            <label className="block text-xs text-surface-500 mb-1">Error Message (optional)</label>
            <input className="input" value={errorMsg} onChange={e => setErrorMsg(e.target.value)} placeholder="Paste error here..." />
          </div>
        )}
        <div className="flex gap-2 ml-auto">
          <button onClick={reset} className="btn-secondary" title="Reset">
            <RotateCcw className="w-4 h-4" />
          </button>
          <button onClick={run} disabled={loading} className="btn-primary">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {loading ? 'Processing...' : ACTIONS.find(a => a.value === action)?.label}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 h-[520px]">
        {/* Editor */}
        <div className="card overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 py-2 border-b border-surface-200 dark:border-surface-800">
            <span className="text-xs font-mono text-surface-500">editor.{language}</span>
            <button
              onClick={() => setUseMonaco(m => !m)}
              className="text-xs text-surface-400 hover:text-surface-600"
            >
              {useMonaco ? 'Simple' : 'Monaco'}
            </button>
          </div>
          <div className="flex-1 overflow-hidden">
            {useMonaco ? (
              <Suspense fallback={<div className="flex items-center justify-center h-full"><Loader2 className="w-6 h-6 animate-spin text-surface-400" /></div>}>
                <MonacoEditor
                  height="100%"
                  language={language === 'cpp' ? 'cpp' : language === 'csharp' ? 'csharp' : language}
                  value={code}
                  onChange={v => setCode(v || '')}
                  theme="vs-dark"
                  options={{
                    fontSize: 13,
                    fontFamily: 'JetBrains Mono, monospace',
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    lineNumbers: 'on',
                    wordWrap: 'on',
                    padding: { top: 12 },
                    smoothScrolling: true,
                  }}
                />
              </Suspense>
            ) : (
              <textarea
                value={code}
                onChange={e => setCode(e.target.value)}
                className="w-full h-full p-4 bg-surface-900 text-surface-100 font-mono text-sm resize-none focus:outline-none"
                spellCheck={false}
              />
            )}
          </div>
        </div>

        {/* Result */}
        <div className="card flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-surface-200 dark:border-surface-800">
            <span className="text-xs font-semibold text-surface-700 dark:text-surface-300">AI Response</span>
            {result && (
              <button
                onClick={() => { navigator.clipboard.writeText(result); toast.success('Copied') }}
                className="btn-ghost py-1 px-2 text-xs"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-surface-400">
                <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
                <p className="text-sm">AI is analyzing your code...</p>
              </div>
            ) : result ? (
              <div className="markdown-content">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code({ node, inline, className, children, ...props }) {
                      const match = /language-(\w+)/.exec(className || '')
                      return !inline && match ? (
                        <SyntaxHighlighter style={oneDark} language={match[1]} PreTag="div" className="rounded-lg text-xs" {...props}>
                          {String(children).replace(/\n$/, '')}
                        </SyntaxHighlighter>
                      ) : (
                        <code className={className} {...props}>{children}</code>
                      )
                    }
                  }}
                >
                  {result}
                </ReactMarkdown>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-surface-400">
                <Code2 className="w-12 h-12 text-surface-200 dark:text-surface-700" />
                <p className="text-sm text-center">Write or paste code, choose an action,<br />and click Run</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
