import { FormEvent, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { LuInfo } from 'react-icons/lu'
import { useSession } from '../auth/session'
import { AuthLayout } from '../components/AuthLayout'
import { Spinner, useDocumentTitle } from '../components/Page'
import { PasswordInput } from '../components/Password'
import { errorMessage } from '../lib/api'

export default function LoginPage() {
  useDocumentTitle('Connexion')
  const { status, signIn } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const state = (location.state ?? {}) as { from?: string; expired?: boolean }

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const target = state.from && state.from !== '/connexion' ? state.from : '/'
  if (status === 'authenticated' && !submitting) return <Navigate to={target} replace />

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Indiquez votre adresse e-mail et votre mot de passe.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await signIn({ email: email.trim(), password, remember })
      navigate(target, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setPassword('')
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <form className="login-form" onSubmit={handleSubmit} noValidate>
        <h1 className="login-title">Connexion</h1>
        <p className="login-intro">Gérez vos titres, albums, photos et concerts publiés sur le site.</p>

        {state.expired && !error && (
          <p className="notice">
            <LuInfo aria-hidden /> Votre session a expiré. Reconnectez-vous pour continuer.
          </p>
        )}
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}

        <div className="field">
          <label className="field-label" htmlFor="login-email">
            Adresse e-mail
          </label>
          <input
            id="login-email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <PasswordInput label="Mot de passe" value={password} onChange={setPassword} autoComplete="current-password" />

        <label className="checkbox">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          <span>
            Rester connecté sur cet appareil
            <small>Pendant 30 jours. À éviter sur un ordinateur partagé.</small>
          </span>
        </label>

        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting && <Spinner label="Connexion en cours" />}
          Se connecter
        </button>

        <p className="login-help">
          Mot de passe oublié ? Demandez à la personne qui gère votre site de le réinitialiser.
        </p>
      </form>
    </AuthLayout>
  )
}
