import axios, { AxiosError, type AxiosInstance } from 'axios'

/**
 * Shared Axios client for the Agentic QA backend.
 *
 * Base URL: VITE_API_URL (spec default http://localhost:5000). Set it to an empty
 * string to run with no backend at all (live screens then show "Backend not connected").
 *
 * Security rules for this file and every service:
 *  - Never log request bodies, headers or responses (they may hold credentials).
 *  - Never persist credentials or tokens in localStorage, sessionStorage or cookies.
 */

const envUrl = import.meta.env.VITE_API_URL as string | undefined
const rawBaseUrl = envUrl === undefined ? 'http://localhost:5000' : envUrl.trim()

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')
export const isApiConfigured = API_BASE_URL.length > 0

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 30_000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  if (!isApiConfigured) throw new ApiError('not_configured', 'VITE_API_URL is empty, so no backend is connected.')
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(toApiError(error)),
)

/** Absolute URL for a static evidence file (`/evidence/...`) served by the backend. */
export function evidenceUrl(path: string | undefined): string | undefined {
  if (!path) return undefined
  if (/^(https?:|blob:|data:)/.test(path) || path.startsWith('/demo/')) return path
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`
}

/* ------------------------------------------------------------------ Errors */

export type ApiErrorKind = 'not_configured' | 'contract_pending' | 'network' | 'http' | 'unknown'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number
  readonly operation?: string

  constructor(kind: ApiErrorKind, message: string, opts: { status?: number; operation?: string } = {}) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = opts.status
    this.operation = opts.operation
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof AxiosError) {
    if (error.cause instanceof ApiError) return error.cause
    if (!error.response) {
      return new ApiError('network', `Could not reach the backend at ${API_BASE_URL}. Is it running?`)
    }
    const data = error.response.data as { message?: unknown } | undefined
    const message =
      typeof data?.message === 'string' ? data.message : `The backend responded with HTTP ${error.response.status}.`
    return new ApiError('http', message, { status: error.response.status })
  }
  return new ApiError('unknown', 'An unexpected error occurred.')
}

/**
 * Placeholder for an operation the API spec does not define yet (e.g. test files,
 * self-heal, creating a Jira ticket). Never makes a network call, never returns
 * invented data: it always rejects so the UI shows an honest pending state.
 */
export function pendingContract<T>(operation: string): Promise<T> {
  if (!isApiConfigured) {
    return Promise.reject(new ApiError('not_configured', 'VITE_API_URL is empty, so no backend is connected.', { operation }))
  }
  return Promise.reject(
    new ApiError('contract_pending', `The API spec has no endpoint for "${operation}" yet.`, { operation }),
  )
}
