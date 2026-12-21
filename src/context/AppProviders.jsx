import { AuthProvider, useAuth } from '@/context/AuthContext.jsx'
import { ScopeProvider } from '@/context/ScopeContext.jsx'

// The header scope starts fresh after each sign-out, so the next user does not inherit it.
function SessionScope({ children }) {
  const { session } = useAuth()
  return <ScopeProvider key={session}>{children}</ScopeProvider>
}

export default function AppProviders({ children }) {
  return (
    <AuthProvider>
      <SessionScope>{children}</SessionScope>
    </AuthProvider>
  )
}
