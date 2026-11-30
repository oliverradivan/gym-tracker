import { Suspense } from 'react'
import { lazyWithReload } from './components/lazyWithReload'
import ErrorBoundary from './components/ErrorBoundary'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { AuthProvider, useAuth } from './context/authContext'
import { WorkoutsProvider } from './context/WorkoutsContext'
import { ThemeProvider } from './context/themeContext'
import './App.css'
import { SpeedInsights } from '@vercel/speed-insights/react';

const LoginPage = lazyWithReload(() => import('./pages/login'))
const RegisterPage = lazyWithReload(() => import('./pages/register'))
const NotFoundPage = lazyWithReload(() => import('./pages/404'))
const SwipeDeck = lazyWithReload(() => import('./components/SwipeDeck'))

function PageLoadingFallback() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      Loading page…
    </div>
  )
}

function AppRoutes() {
  const { user } = useAuth()

  return (
    <BrowserRouter>
      <ErrorBoundary>
      <Routes>
        <Route
          path="/login"
          element={
            user ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Suspense fallback={<PageLoadingFallback />}>
                <LoginPage />
              </Suspense>
            )
          }
        />
        <Route
          path="/register"
          element={
            user ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Suspense fallback={<PageLoadingFallback />}>
                <RegisterPage />
              </Suspense>
            )
          }
        />
        
        {/* Protected Routes Wrapper */}
        <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
          <Route
            path="/dashboard"
            element={
              <Suspense fallback={<PageLoadingFallback />}>
                <ErrorBoundary><SwipeDeck /></ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/history"
            element={
              <Suspense fallback={<PageLoadingFallback />}>
                <ErrorBoundary><SwipeDeck /></ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/logworkout"
            element={
              <Suspense fallback={<PageLoadingFallback />}>
                <ErrorBoundary><SwipeDeck /></ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/progress"
            element={
              <Suspense fallback={<PageLoadingFallback />}>
                <ErrorBoundary><SwipeDeck /></ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/progress/:exerciseId"
            element={
              <Suspense fallback={<PageLoadingFallback />}>
                <ErrorBoundary><SwipeDeck /></ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/settings"
            element={
              <Suspense fallback={<PageLoadingFallback />}>
                <ErrorBoundary><SwipeDeck /></ErrorBoundary>
              </Suspense>
            }
          />
        </Route>

        <Route path="/" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
        <Route
          path="*"
          element={
            <Suspense fallback={<PageLoadingFallback />}>
              <NotFoundPage />
            </Suspense>
          }
        />
      </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  )
}

function App() {
  return (
    <>
      <ThemeProvider>
        <AuthProvider>
          <WorkoutsProvider>
            <AppRoutes />
          </WorkoutsProvider>
        </AuthProvider>
      </ThemeProvider>
      <SpeedInsights />
    </>
  )
}

export default App
