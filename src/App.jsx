import { BrowserRouter } from 'react-router-dom'
import AppProviders from './context/AppProviders.jsx'
import AppRoutes from './routes/AppRoutes.jsx'

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  )
}
