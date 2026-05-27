import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import ChatPage from './pages/ChatPage'
import FilesPage from './pages/FilesPage'
import QuizPage from './pages/QuizPage'
import SubjectsPage from './pages/SubjectsPage'
import NotesPage from './pages/NotesPage'
import CodePage from './pages/CodePage'
import AssignmentPage from './pages/AssignmentPage'


function ProtectedRoute({ children }) {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" replace />
}

function GuestRoute({ children }) {
  const { user } = useAuth()
  return !user ? children : <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
      <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="chat/:chatId" element={<ChatPage />} />
        <Route path="files" element={<FilesPage />} />
        <Route path="quiz" element={<QuizPage />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="notes" element={<NotesPage />} />
        <Route path="code" element={<CodePage />} />
        <Route path="assignments" element={<AssignmentPage />} />
      </Route>
    </Routes>
  )
}
