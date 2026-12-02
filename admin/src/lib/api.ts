import axios, { AxiosError, AxiosProgressEvent } from 'axios'
import type { MediaKind, StoredMedia } from './types'

export class ApiError extends Error {
  status: number
  fields: Record<string, string>

  constructor(message: string, status: number, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

export const api = axios.create({
  baseURL: '/api/admin',
  withCredentials: true,
  timeout: 30000,
  // Required by the API on every change: a page on another site cannot add it.
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
})

let onUnauthorized: (() => void) | null = null

export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler
}

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: string; fields?: Record<string, string> }>) => {
    if (axios.isCancel(error)) return Promise.reject(error)

    const status = error.response?.status ?? 0
    const data = error.response?.data
    let message = data?.error
    if (!message) {
      if (status === 0) message = 'Connexion au serveur impossible. Vérifiez votre accès à Internet puis réessayez.'
      else if (status === 413) message = 'Fichier trop lourd.'
      else message = 'Une erreur inattendue est survenue. Réessayez dans un instant.'
    }

    const isLogin = error.config?.url?.endsWith('/login')
    if (status === 401 && !isLogin) onUnauthorized?.()

    return Promise.reject(new ApiError(message, status, data?.fields))
  }
)

export const errorMessage = (error: unknown) =>
  error instanceof ApiError || error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'

export const uploadFile = async (
  file: File,
  kind: MediaKind,
  options: { signal?: AbortSignal; onProgress?: (ratio: number) => void } = {}
) => {
  const form = new FormData()
  form.append('file', file)
  const response = await api.post<StoredMedia>('/media', form, {
    params: { kind },
    timeout: 0,
    signal: options.signal,
    onUploadProgress: (event: AxiosProgressEvent) => {
      if (event.total) options.onProgress?.(event.loaded / event.total)
    },
  })
  return response.data
}
