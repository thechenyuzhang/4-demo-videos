import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/lib/auth'
import { RealtimeProvider } from '@/lib/realtime'
import BoardPage from '@/pages/BoardPage'
import LoginPage from '@/pages/LoginPage'

// The board is the landing page; everything else (incl. Recharts) loads on demand.
const MenuPage = lazy(() => import('@/pages/MenuPage'))
const StorePage = lazy(() => import('@/pages/StorePage'))
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage'))
const ReviewsPage = lazy(() => import('@/pages/ReviewsPage'))
const OpsPage = lazy(() => import('@/pages/OpsPage'))

function Protected() {
  const { session } = useAuth()
  if (!session) return <Navigate to="/login" replace />
  return (
    <RealtimeProvider>
      <AppShell />
    </RealtimeProvider>
  )
}

export default function App() {
  const { session } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route element={<Protected />}>
        <Route index element={<BoardPage />} />
        <Route path="menu" element={<MenuPage />} />
        <Route path="store" element={<StorePage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="ops" element={<OpsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
