import { AuthProvider } from '@/context/AuthContext.jsx'
import { ScopeProvider } from '@/context/ScopeContext.jsx'

export default function AppProviders({ children }) {
  return (
    <AuthProvider>
      <ScopeProvider>{children}</ScopeProvider>
    </AuthProvider>
  )
}
