import { Navigate, useLocation } from 'react-router-dom'
import useAuthStore from '../../store/authStore'
import { PageLoader } from './GlobalLoader'

function LoginRedirect() {
  const location = useLocation()
  const target = `${location.pathname}${location.search || ''}`
  const to = target && target !== '/login' && target !== '/signup'
    ? `/login?redirect=${encodeURIComponent(target)}`
    : '/login'
  return <Navigate to={to} replace />
}

// Vendor only — must be logged in as vendor and onboarded
export function VendorRoute({ children }) {
  const { isLoggedIn, user, loading } = useAuthStore()
  if (loading && !isLoggedIn) return <PageLoader label="Checking your account…" minHeight="100vh" />
  if (!isLoggedIn) return <LoginRedirect />
  if (user?.role !== 'VENDOR') return <Navigate to="/" replace />
  if (!user?.vendor?.onboarded) return <Navigate to="/vendor-onboarding" replace />
  return children
}

// Rider only — must be logged in as rider
export function RiderRoute({ children }) {
  const { isLoggedIn, user, loading } = useAuthStore()
  if (loading && !isLoggedIn) return <PageLoader label="Checking your account…" minHeight="100vh" />
  if (!isLoggedIn) return <LoginRedirect />
  if (user?.role !== 'RIDER') return <Navigate to="/" replace />
  return children
}

// Pickup Manager only — must be logged in as pickup manager (or admin)
export function PickupManagerRoute({ children }) {
  const { isLoggedIn, user, loading } = useAuthStore()
  if (loading && !isLoggedIn) return <PageLoader label="Checking your account…" minHeight="100vh" />
  if (!isLoggedIn) return <LoginRedirect />
  if (!['PICKUP_MANAGER', 'ADMIN'].includes(user?.role)) return <Navigate to="/" replace />
  return children
}

// Admin only — must be logged in as admin
export function AdminRoute({ children }) {
  const { isLoggedIn, user, loading } = useAuthStore()
  if (loading && !isLoggedIn) return <PageLoader label="Checking your account…" minHeight="100vh" />
  if (!isLoggedIn) return <LoginRedirect />
  if (user?.role !== 'ADMIN') return <Navigate to="/" replace />
  return children
}

// Authenticated users only — must be logged in
export function AuthRoute({ children }) {
  const { isLoggedIn, loading } = useAuthStore()
  if (loading && !isLoggedIn) return <PageLoader label="Checking your account…" minHeight="100vh" />
  if (!isLoggedIn) return <LoginRedirect />
  return children
}