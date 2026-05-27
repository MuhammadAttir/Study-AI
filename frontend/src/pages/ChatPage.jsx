import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Send, Plus, Trash2, Bot, User, Loader2, FileText, X, ChevronDown } from 'lucide-react'
import { chatAPI, filesAPI } from '../services/api'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'

const MODES = [
  { value: 'explain', label: 'Explain', color: 'text-blue-500' },
  { value: 'exam', label: 'Exam Prep', color: 'text-orange-500' },
  { value: 'research', label: 'Research', color: 'text-purple-500' },
  { value: 'programming', label: 'Code', color: 'text-green-500' },
  { value: 'quiz', label: 'Quiz', color: 'text-red-500' },
]

function MarkdownMessage({ content }) {
  return (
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
        {content}
      </ReactMarkdown>
    </div>
  )
}

export default function ChatPage() {
  const { chatId } = useParams()
  const navigate = useNavigate()
  const [chats, setChats] = useState([])
  const [current, setCurrent] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [files, setFiles] = useState([])
  const [selectedFiles, setSelectedFiles] = useState([])
  const [showFilePicker, setShowFilePicker] = useState(false)
  const [mode, setMode] = useState('explain')
  const bottomRef = useRef(null)

  useEffect(() => {
    loadChats()
    filesAPI.list().then(r => setFiles(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    if (chatId) loadChat(chatId)
    else { setCurrent(null); setMessages([]) }
  }, [chatId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const loadChats = async () => {
    const { data } = await chatAPI.list()
    setChats(data)
  }

  const loadChat = async (id) => {
    const { data } = await chatAPI.get(id)
    setCurrent(data)
    setMessages(data.messages)
    setMode(data.mode)
  }

  const newChat = async () => {
    const { data } = await chatAPI.create({ mode })
    setChats(c => [data, ...c])
    navigate(`/chat/${data.id}`)
  }

  const deleteChat = async (id, e) => {
    e.preventDefault(); e.stopPropagation()
    await chatAPI.delete(id)
    setChats(c => c.filter(x => x.id !== id))
    if (chatId === String(id)) navigate('/chat')
  }

  const sendMessage = async () => {
    if (!input.trim() || sending) return
    if (!current) { await newChat(); return }

    const text = input.trim()
    setInput('')
    setSending(true)

    const tempMsg = { id: Date.now(), sender: 'user', message: text, created_at: new Date().toISOString() }
    setMessages(m => [...m, tempMsg])

    try {
      const { data } = await chatAPI.sendMessage(current.id, { message: text, file_ids: selectedFiles })
      setMessages(m => [...m, data])
      loadChats()
    } catch (err) {
      toast.error('Failed to send message')
      setMessages(m => m.filter(x => x.id !== tempMsg.id))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Chat sidebar */}
      <div className="w-64 flex-shrink-0 border-r border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 flex flex-col hidden lg:flex">
        <div className="p-3 border-b border-surface-200 dark:border-surface-800">
          <button onClick={newChat} className="btn-primary w-full justify-center text-sm">
            <Plus className="w-4 h-4" /> New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chats.map(c => (
            <button
              key={c.id}
              onClick={() => navigate(`/chat/${c.id}`)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-colors group flex items-center gap-2 ${
                chatId === String(c.id)
                  ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400'
                  : 'hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-700 dark:text-surface-300'
              }`}
            >
              <span className="flex-1 truncate">{c.title}</span>
              <button
                onClick={(e) => deleteChat(c.id, e)}
                className="opacity-0 group-hover:opacity-100 hover:text-red-500 transition-opacity flex-shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </button>
          ))}
        </div>
      </div>

      {/* Main chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        {!current ? (
          /* Welcome screen */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 bg-primary-100 dark:bg-primary-950/50 rounded-2xl flex items-center justify-center mb-4">
              <Bot className="w-8 h-8 text-primary-600 dark:text-primary-400" />
            </div>
            <h2 className="font-display text-2xl font-bold text-surface-900 dark:text-white mb-2">StudyAI Assistant</h2>
            <p className="text-surface-500 max-w-sm mb-6 text-sm">Ask questions about your documents, get explanations, or explore any topic.</p>
            <div className="flex flex-wrap gap-2 justify-center mb-6">
              {MODES.map(m => (
                <button key={m.value} onClick={() => setMode(m.value)}
                  className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${mode === m.value
                    ? 'bg-primary-600 text-white border-primary-600'
                    : 'border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:border-primary-400'}`}>
                  {m.label}
                </button>
              ))}
            </div>
            <button onClick={newChat} className="btn-primary">
              <Plus className="w-4 h-4" /> Start Chat
            </button>
          </div>
        ) : (
          <>
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 && (
                <div className="text-center py-12">
                  <p className="text-surface-400 text-sm">Send a message to start the conversation</p>
                </div>
              )}
              {messages.map((msg, idx) => (
                <div key={msg.id || idx} className={`flex gap-3 animate-slide-up ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                    msg.sender === 'user'
                      ? 'bg-primary-600'
                      : 'bg-surface-200 dark:bg-surface-700'
                  }`}>
                    {msg.sender === 'user'
                      ? <User className="w-4 h-4 text-white" />
                      : <Bot className="w-4 h-4 text-surface-600 dark:text-surface-300" />
                    }
                  </div>
                  <div className={`max-w-[80%] ${msg.sender === 'user' ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
                    <div className={`rounded-2xl px-4 py-3 ${
                      msg.sender === 'user'
                        ? 'bg-primary-600 text-white rounded-tr-sm'
                        : 'bg-surface-100 dark:bg-surface-800 rounded-tl-sm'
                    }`}>
                      {msg.sender === 'user'
                        ? <p className="text-sm">{msg.message}</p>
                        : <MarkdownMessage content={msg.message} />
                      }
                    </div>
                    <span className="text-xs text-surface-400 px-1">
                      {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-surface-200 dark:bg-surface-700 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-surface-600 dark:text-surface-300" />
                  </div>
                  <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl rounded-tl-sm px-4 py-3">
                    <Loader2 className="w-4 h-4 animate-spin text-surface-400" />
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* File attachments bar */}
            {selectedFiles.length > 0 && (
              <div className="px-4 py-2 border-t border-surface-200 dark:border-surface-800 flex gap-2 flex-wrap">
                {selectedFiles.map(fid => {
                  const f = files.find(x => x.id === fid)
                  return f ? (
                    <div key={fid} className="flex items-center gap-1.5 bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400 px-2 py-1 rounded-full text-xs">
                      <FileText className="w-3 h-3" />
                      <span className="max-w-[120px] truncate">{f.original_filename}</span>
                      <button onClick={() => setSelectedFiles(s => s.filter(x => x !== fid))}>
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : null
                })}
              </div>
            )}

            {/* Input */}
            <div className="p-4 border-t border-surface-200 dark:border-surface-800">
              <div className="flex gap-2 items-end">
                <button
                  onClick={() => setShowFilePicker(s => !s)}
                  className={`btn-ghost flex-shrink-0 ${showFilePicker ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-600' : ''}`}
                  title="Attach files"
                >
                  <FileText className="w-4 h-4" />
                </button>
                <div className="flex-1 relative">
                  <textarea
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }}}
                    placeholder="Ask anything... (Enter to send, Shift+Enter for new line)"
                    rows={1}
                    className="input resize-none max-h-32 py-3"
                    style={{ minHeight: '44px' }}
                  />
                </div>
                <button
                  onClick={sendMessage}
                  disabled={sending || !input.trim()}
                  className="btn-primary flex-shrink-0 h-11 w-11 !p-0 justify-center"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>

              {/* File picker dropdown */}
              {showFilePicker && (
                <div className="mt-2 card shadow-lg max-h-48 overflow-y-auto">
                  {files.length === 0
                    ? <p className="p-3 text-sm text-surface-500 text-center">No documents uploaded</p>
                    : files.map(f => (
                      <label key={f.id} className="flex items-center gap-3 p-2.5 hover:bg-surface-50 dark:hover:bg-surface-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedFiles.includes(f.id)}
                          onChange={e => {
                            if (e.target.checked) setSelectedFiles(s => [...s, f.id])
                            else setSelectedFiles(s => s.filter(x => x !== f.id))
                          }}
                          className="accent-primary-600"
                        />
                        <FileText className="w-4 h-4 text-surface-400 flex-shrink-0" />
                        <span className="text-sm text-surface-700 dark:text-surface-300 truncate">{f.original_filename}</span>
                      </label>
                    ))
                  }
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
