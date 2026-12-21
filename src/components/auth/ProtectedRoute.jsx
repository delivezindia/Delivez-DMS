import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { hasSession, useAuth, wasSignedOut } from '@/context/AuthContext.jsx'

export default function ProtectedRoute() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  // After Sign out the next person starts on their own start page, not on the previous user's screen.
  if (!isAuthenticated || !hasSession()) return <Navigate to="/login" replace state={wasSignedOut() ? undefined : { from: location }} />
  return <Outlet />
}
