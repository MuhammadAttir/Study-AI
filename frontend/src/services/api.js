import axios from 'axios'
import toast from 'react-hot-toast'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 90000,
})

// ── Attach token ─────────────────────────────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ── Global response handling ──────────────────────────────────────────────────
api.interceptors.response.use(
  (response) => {
    // Handle 429 limit responses that come back as 200-shaped 429s
    // (FastAPI JSONResponse with status_code=429 is correctly propagated)
    const url = response.config?.url || ''
    if (
      url.includes('/assignments/generate') ||
      url.includes('/chat/') ||
      url.includes('/ai/') ||
      url.includes('/quiz/generate')
    ) {
      window.dispatchEvent(new CustomEvent('ai-usage-updated'))
    }
    return response
  },
  (error) => {
    const status = error.response?.status

    if (status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
      return Promise.reject(error)
    }

    if (status === 429) {
      const msg =
        error.response?.data?.message ||
        'You have reached your daily AI limit. Please try again tomorrow.'
      toast.error(msg, { duration: 5000, id: 'ai-limit' })
      return Promise.reject(error)
    }

    return Promise.reject(error)
  }
)

// ─── Auth ──────────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
}

// ─── Subjects ──────────────────────────────────────────────────────────────────
export const subjectsAPI = {
  list: () => api.get('/subjects/'),
  create: (data) => api.post('/subjects/', data),
  update: (id, data) => api.patch(`/subjects/${id}`, data),
  delete: (id) => api.delete(`/subjects/${id}`),
}

// ─── Files ─────────────────────────────────────────────────────────────────────
export const filesAPI = {
  upload: (formData, onProgress) =>
    api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) =>
        onProgress && onProgress(Math.round((e.loaded * 100) / e.total)),
    }),
  list: (subjectId) =>
    api.get('/files/', { params: subjectId ? { subject_id: subjectId } : {} }),
  get: (id) => api.get(`/files/${id}`),
  delete: (id) => api.delete(`/files/${id}`),
}

// ─── AI ────────────────────────────────────────────────────────────────────────
export const aiAPI = {
  ask: (data) => api.post('/ai/ask', data),
  code: (data) => api.post('/ai/code', data),
  notes: (data) => api.post('/ai/notes', data),
  summarize: (fileId) => api.post(`/ai/summarize/${fileId}`),
  usage: () => api.get('/ai/usage'),
}

// ─── Assignments ───────────────────────────────────────────────────────────────
export const assignmentsAPI = {
  generate: (data) => api.post('/assignments/generate', data),
  list: () => api.get('/assignments/'),
  get: (id) => api.get(`/assignments/${id}`),
  delete: (id) => api.delete(`/assignments/${id}`),
  export: (id, format) => api.get(`/assignments/${id}/export/${format}`, { responseType: 'blob' }),
}


// ─── Chat ──────────────────────────────────────────────────────────────────────
export const chatAPI = {
  list: () => api.get('/chat/'),
  create: (data) => api.post('/chat/', data),
  get: (id) => api.get(`/chat/${id}`),
  update: (id, data) => api.patch(`/chat/${id}`, data),
  delete: (id) => api.delete(`/chat/${id}`),
  sendMessage: (chatId, data) => api.post(`/chat/${chatId}/messages`, data),
}

// ─── Quiz ──────────────────────────────────────────────────────────────────────
export const quizAPI = {
  generate: (data) => api.post('/quiz/generate', data),
  list: () => api.get('/quiz/'),
  get: (id) => api.get(`/quiz/${id}`),
  submit: (data) => api.post(`/quiz/${data.quiz_id}/submit`, data),
  delete: (id) => api.delete(`/quiz/${id}`),
}

// ─── Search ────────────────────────────────────────────────────────────────────
export const searchAPI = {
  search: (data) => api.post('/search/', data),
}

export default api
