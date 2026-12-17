import { api } from './api'

export interface PortalUser {
  email: string
  role: string
}

/** Who is signed in, or null. The session is an HttpOnly cookie the browser code can't read. */
export async function getSession(): Promise<PortalUser | null> {
  const { data } = await api.get<{ user: PortalUser | null }>('/api/auth/session')
  return data.user ?? null
}

export async function login(email: string, password: string): Promise<PortalUser> {
  const { data } = await api.post<{ user: PortalUser }>('/api/auth/login', { email, password })
  return data.user
}

export async function logout(): Promise<void> {
  await api.post('/api/auth/logout')
}
