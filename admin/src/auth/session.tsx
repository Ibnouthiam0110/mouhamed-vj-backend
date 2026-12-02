import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient, type Query } from '@tanstack/react-query'
import { api, ApiError, setUnauthorizedHandler } from '../lib/api'
import type { AdminUser, AppConfig } from '../lib/types'

type SessionData = { user: AdminUser; config: AppConfig }

type SessionContextValue = {
  status: 'loading' | 'authenticated' | 'anonymous' | 'error'
  user: AdminUser | null
  config: AppConfig
  expired: boolean
  // Password typed at sign-in when it was a temporary one, so the next screen
  // does not ask for it a second time. Kept in memory only.
  temporaryPassword: string | null
  signIn: (data: { email: string; password: string; remember: boolean }) => Promise<void>
  signOut: () => Promise<void>
  updateUser: (user: AdminUser) => void
  retry: () => void
}

const DEFAULT_CONFIG: AppConfig = {
  siteUrl: 'https://vj-mouhamed.vercel.app',
  maxImageSize: 15 * 1024 * 1024,
  maxAudioSize: 40 * 1024 * 1024,
}

const SessionContext = createContext<SessionContextValue | null>(null)

const fetchSession = async (): Promise<SessionData | null> => {
  try {
    const { data } = await api.get<SessionData>('/session')
    return data
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

// Everything cached for the signed-in account, except the session the app listens to.
const isAccountData = (query: Query) => query.queryKey[0] !== 'session'

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [expired, setExpired] = useState(false)
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['session'],
    queryFn: fetchSession,
    staleTime: Infinity,
    retry: 1,
  })

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (queryClient.getQueryData(['session'])) setExpired(true)
      queryClient.setQueryData(['session'], null)
    })
    return () => setUnauthorizedHandler(null)
  }, [queryClient])

  const signIn = useCallback(
    async (credentials: { email: string; password: string; remember: boolean }) => {
      await api.post('/login', credentials)
      const session = await fetchSession()
      queryClient.removeQueries({ predicate: isAccountData })
      setExpired(false)
      setTemporaryPassword(session?.user.mustChangePassword ? credentials.password : null)
      queryClient.setQueryData(['session'], session)
    },
    [queryClient]
  )

  const signOut = useCallback(async () => {
    try {
      await api.post('/logout')
    } finally {
      setExpired(false)
      setTemporaryPassword(null)
      queryClient.setQueryData(['session'], null)
      queryClient.removeQueries({ predicate: isAccountData })
    }
  }, [queryClient])

  const updateUser = useCallback(
    (user: AdminUser) => {
      if (!user.mustChangePassword) setTemporaryPassword(null)
      queryClient.setQueryData<SessionData | null>(['session'], (current) => (current ? { ...current, user } : current))
    },
    [queryClient]
  )

  const value = useMemo<SessionContextValue>(() => {
    const data = query.data
    let status: SessionContextValue['status'] = 'loading'
    if (query.isError) status = 'error'
    else if (data) status = 'authenticated'
    else if (data === null) status = 'anonymous'
    return {
      status,
      user: data?.user ?? null,
      config: data?.config ?? DEFAULT_CONFIG,
      expired,
      temporaryPassword,
      signIn,
      signOut,
      updateUser,
      retry: () => void query.refetch(),
    }
  }, [query.data, query.isError, query.refetch, expired, temporaryPassword, signIn, signOut, updateUser])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export const useSession = () => {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession must be used inside SessionProvider')
  return context
}

export const useConfig = () => useSession().config
