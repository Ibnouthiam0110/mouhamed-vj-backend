import { FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { LuMonitor, LuSmartphone } from 'react-icons/lu'
import { useSession } from '../auth/session'
import { useConfirm } from '../components/Dialog'
import { TextField } from '../components/Field'
import { ErrorBlock, LoadingBlock, PageHeader, Panel, Spinner } from '../components/Page'
import { NewPasswordInput, PasswordInput } from '../components/Password'
import { useToast } from '../components/Toast'
import { api, ApiError, errorMessage } from '../lib/api'
import { formatDateTime, formatRelative } from '../lib/format'
import type { AdminUser, SessionInfo } from '../lib/types'

const describeDevice = (userAgent: string | null) => {
  if (!userAgent) return { label: 'Appareil inconnu', mobile: false }
  const ua = userAgent
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Navigateur'
  const system = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'système inconnu'
  return { label: `${browser} sur ${system}`, mobile: /iPhone|Android|Mobile/.test(ua) }
}

function ProfileSection({ user }: { user: AdminUser }) {
  const { updateUser } = useSession()
  const toast = useToast()
  const [name, setName] = useState(user.name ?? '')
  const [email, setEmail] = useState(user.email)
  const [currentPassword, setCurrentPassword] = useState('')
  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase()

  const save = useMutation({
    mutationFn: async () =>
      (await api.patch<AdminUser>('/account', { name: name.trim() || null, email: email.trim(), currentPassword: emailChanged ? currentPassword : undefined })).data,
    onSuccess: (saved) => {
      updateUser(saved)
      setCurrentPassword('')
      toast.success('Profil enregistré.')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}

  return (
    <Panel title="Profil" description="Votre nom s’affiche dans cet espace. L’adresse e-mail sert à vous connecter.">
      <form
        className="stack"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          save.mutate()
        }}
        noValidate
      >
        <TextField label="Nom affiché" optional value={name} onChange={(event) => setName(event.target.value)} maxLength={120} autoComplete="name" error={fields.name} />
        <TextField label="Adresse e-mail de connexion" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" error={fields.email} />
        {emailChanged && (
          <PasswordInput
            label="Mot de passe actuel"
            value={currentPassword}
            onChange={setCurrentPassword}
            error={fields.currentPassword}
            autoComplete="current-password"
            hint="Nécessaire pour changer d’adresse e-mail."
          />
        )}
        <div>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending && <Spinner />}
            Enregistrer le profil
          </button>
        </div>
      </form>
    </Panel>
  )
}

function PasswordSection({ user }: { user: AdminUser }) {
  const { updateUser } = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: async () => (await api.post<AdminUser>('/account/password', { currentPassword: current, newPassword: next })).data,
    onSuccess: (saved) => {
      updateUser(saved)
      setCurrent('')
      setNext('')
      setConfirmation('')
      queryClient.invalidateQueries({ queryKey: ['account-sessions'] })
      toast.success('Mot de passe modifié. Les autres appareils ont été déconnectés.')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (next !== confirmation) {
      setLocalError('Les deux nouveaux mots de passe ne correspondent pas.')
      return
    }
    setLocalError(null)
    save.mutate()
  }

  return (
    <Panel
      title="Mot de passe"
      description={user.passwordChangedAt ? `Dernière modification le ${formatDateTime(user.passwordChangedAt)}.` : 'Choisissez un mot de passe que vous n’utilisez nulle part ailleurs.'}
    >
      <form className="stack" onSubmit={handleSubmit} noValidate>
        <PasswordInput label="Mot de passe actuel" value={current} onChange={setCurrent} error={fields.currentPassword} autoComplete="current-password" />
        <NewPasswordInput value={next} onChange={setNext} error={fields.newPassword} />
        <PasswordInput
          label="Confirmez le nouveau mot de passe"
          value={confirmation}
          onChange={setConfirmation}
          error={localError ?? undefined}
          autoComplete="new-password"
        />
        <div>
          <button type="submit" className="btn btn-primary" disabled={save.isPending || !current || !next || !confirmation}>
            {save.isPending && <Spinner />}
            Changer le mot de passe
          </button>
        </div>
      </form>
    </Panel>
  )
}

function SessionsSection() {
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const { signOut } = useSession()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['account-sessions'], queryFn: async () => (await api.get<SessionInfo[]>('/account/sessions')).data })

  const revoke = useMutation({
    mutationFn: async (session: SessionInfo) => api.delete(`/account/sessions/${session.id}`),
    onSuccess: async (_, session) => {
      if (session.current) {
        await signOut()
        navigate('/connexion', { replace: true })
        return
      }
      queryClient.invalidateQueries({ queryKey: ['account-sessions'] })
      toast.success('Appareil déconnecté.')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const revokeOthers = useMutation({
    mutationFn: async () => api.post('/account/sessions/revoke-others'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account-sessions'] })
      toast.success('Tous les autres appareils ont été déconnectés.')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const others = query.data?.filter((session) => !session.current).length ?? 0

  return (
    <Panel
      title="Appareils connectés"
      description="Si vous ne reconnaissez pas un appareil, déconnectez-le puis changez votre mot de passe."
      actions={
        others > 0 && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={revokeOthers.isPending}
            onClick={async () => {
              const ok = await confirm({
                title: 'Déconnecter les autres appareils ?',
                message: 'Seul cet appareil restera connecté.',
                confirmLabel: 'Déconnecter les autres',
              })
              if (ok) revokeOthers.mutate()
            }}
          >
            Déconnecter les autres
          </button>
        )
      }
    >
      {query.isPending ? (
        <LoadingBlock rows={2} />
      ) : query.isError ? (
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <ul className="device-list">
          {query.data.map((session) => {
            const device = describeDevice(session.userAgent)
            const Icon = device.mobile ? LuSmartphone : LuMonitor
            return (
              <li key={session.id} className="device">
                <Icon aria-hidden className="device-icon" />
                <div className="device-text">
                  <span className="device-name">
                    {device.label}
                    {session.current && <span className="inline-tag inline-tag-gold">Cet appareil</span>}
                  </span>
                  <span className="device-meta">
                    Connecté le {formatDateTime(session.createdAt)}
                    {!session.current && `, actif ${formatRelative(session.lastSeenAt)}`}
                  </span>
                  {session.ip && <span className="device-meta">Adresse IP {session.ip}</span>}
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => revoke.mutate(session)} disabled={revoke.isPending}>
                  {session.current ? 'Se déconnecter' : 'Déconnecter'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

export default function AccountPage() {
  const { user } = useSession()
  if (!user) return null

  return (
    <>
      <PageHeader title="Mon compte" description="Vos informations de connexion et la sécurité de votre accès." />
      <div className="account-grid">
        <ProfileSection user={user} />
        <PasswordSection user={user} />
        <SessionsSection />
      </div>
    </>
  )
}
