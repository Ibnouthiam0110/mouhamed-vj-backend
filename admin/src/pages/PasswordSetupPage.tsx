import { FormEvent, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useSession } from '../auth/session'
import { AuthLayout } from '../components/AuthLayout'
import { Spinner, useDocumentTitle } from '../components/Page'
import { NewPasswordInput, PasswordInput } from '../components/Password'
import { useToast } from '../components/Toast'
import { api, ApiError, errorMessage } from '../lib/api'
import type { AdminUser } from '../lib/types'

// Shown after signing in with a temporary password (first account, or a password reset
// by the person who manages the site): nothing else is reachable until it is replaced.
export default function PasswordSetupPage() {
  useDocumentTitle('Choisissez votre mot de passe')
  const { user, temporaryPassword, updateUser, signOut } = useSession()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [mismatch, setMismatch] = useState(false)

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.post<AdminUser>('/account/password', {
          currentPassword: temporaryPassword ?? current,
          newPassword: next,
        })
      ).data,
    onSuccess: (saved) => {
      updateUser(saved)
      toast.success('Mot de passe enregistré. Bienvenue dans votre espace.')
    },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  // Errors that belong to no visible field are shown above the form.
  const visible = new Set(['newPassword', ...(temporaryPassword ? [] : ['currentPassword'])])
  const generalError =
    save.error && !Object.keys(fields).some((field) => visible.has(field)) ? errorMessage(save.error) : null

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (next !== confirmation) {
      setMismatch(true)
      return
    }
    setMismatch(false)
    save.mutate()
  }

  return (
    <AuthLayout>
      <form className="login-form" onSubmit={handleSubmit} noValidate>
        <h1 className="login-title">Choisissez votre mot de passe</h1>
        <p className="login-intro">
          Vous vous êtes connecté avec un mot de passe provisoire. Remplacez-le par un mot de passe que vous seul
          connaissez{user ? ` pour le compte ${user.email}` : ''}.
        </p>

        {generalError && (
          <p className="notice notice-error" role="alert">
            {generalError}
          </p>
        )}

        {!temporaryPassword && (
          <PasswordInput
            label="Mot de passe provisoire"
            value={current}
            onChange={setCurrent}
            error={fields.currentPassword}
            autoComplete="current-password"
            autoFocus
          />
        )}
        <NewPasswordInput value={next} onChange={setNext} error={fields.newPassword} autoFocus={Boolean(temporaryPassword)} />
        <PasswordInput
          label="Confirmez le nouveau mot de passe"
          value={confirmation}
          onChange={setConfirmation}
          error={mismatch ? 'Les deux mots de passe ne correspondent pas.' : undefined}
          autoComplete="new-password"
        />

        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={save.isPending || !next || !confirmation || (!temporaryPassword && !current)}
        >
          {save.isPending && <Spinner label="Enregistrement en cours" />}
          Enregistrer et continuer
        </button>

        <p className="login-help">
          <button type="button" className="link-button" onClick={() => void signOut()}>
            Se déconnecter
          </button>
        </p>
      </form>
    </AuthLayout>
  )
}
