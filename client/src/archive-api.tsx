// Same-origin HTTP client, session provider, and cancellable data requests.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Message } from './components/ui'

export type User = { id: string; name: string; email: string; role: 'student' | 'reviewer' | 'professor' | 'admin'; faculty_id?: string | null; faculty_name?: string | null; course_id?: string | null; course_name?: string | null }
export type CourseChoice = { id: string; code?: string | null; name: string; faculty_id: string; faculty_name: string }
export type Data = Record<string, any>
type Session = { user: User | null; mode: 'loading' | 'preview' | 'archive' | 'offline' }
const starting: Session = { user: null, mode: 'loading' }
const SessionContext = createContext({ ...starting, reload: async () => {} })

export async function api<T = any>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST', signal?: AbortSignal): Promise<T> {
  const json = body !== undefined && !(body instanceof FormData)
  const res = await fetch(`/api${path}`, { method, credentials: 'same-origin', signal, headers: json ? { 'Content-Type': 'application/json' } : undefined, body: json ? JSON.stringify(body) : body instanceof FormData ? body : undefined })
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('The standalone archive server is not connected.')
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed. Try again.'), { fields: data.fields })
  return data as T
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(starting)
  const reload = useCallback(async () => {
    try { setSession(await api<Session>('/auth/session')) }
    catch { setSession({ user: null, mode: import.meta.env.VITE_ARCHIVE_STANDALONE ? 'offline' : 'preview' }) }
  }, [])
  useEffect(() => { void reload() }, [reload])
  return <SessionContext.Provider value={{ ...session, reload }}>{children}</SessionContext.Provider>
}
export const useSession = () => useContext(SessionContext)

export function Member({ children, roles }: { children: ReactNode; roles?: User['role'][] }) {
  const session = useSession()
  const location = useLocation()
  if (session.mode === 'loading') return <p role="status" className="mx-auto max-w-5xl p-6">Checking your account…</p>
  if (session.mode !== 'archive') return <div className="mx-auto max-w-5xl p-6"><Message title="Standalone server required">Sign in and shared records are available in the standalone build. Follow the repository setup instructions.</Message></div>
  if (!session.user) return <Navigate to="/signin" state={{ from: location.pathname + location.search }} replace />
  if (roles && !roles.includes(session.user.role)) return <div className="mx-auto max-w-5xl p-6"><Message tone="error" title="Access restricted">Your university account does not have permission to view this page.</Message></div>
  return children
}

export function useData<T = any>(path: string | null) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path: null })
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api<T>(path, undefined, 'GET', controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ path, data })
    }).catch(error => {
      if (!controller.signal.aborted) setState({ path, error: error.message })
    })
    return () => controller.abort()
  }, [path, revision])
  return { data: state.path === path ? state.data : undefined, error: state.path === path ? state.error : undefined, reload: () => setRevision(current => current + 1) }
}
