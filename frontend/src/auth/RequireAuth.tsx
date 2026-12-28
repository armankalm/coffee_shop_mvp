import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from './AuthContext'

export function RequireAuth() {
  const { session, initializing } = useAuth()
  const location = useLocation()

  // Telegram auto sign-in is still running: don't bounce to /login yet.
  if (initializing) return null

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}
