import { useState } from 'react'
import { LuEye, LuEyeOff } from 'react-icons/lu'
import { Field } from './Field'

type PasswordInputProps = {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  error?: string
  hint?: string
  autoFocus?: boolean
}

export function PasswordInput({ label, value, onChange, autoComplete, error, hint, autoFocus }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  return (
    <Field label={label} error={error} hint={hint}>
      {(aria) => (
        <div className="password-input">
          <input
            className="input"
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete={autoComplete}
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={autoFocus}
            {...aria}
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            aria-pressed={visible}
          >
            {visible ? <LuEyeOff aria-hidden /> : <LuEye aria-hidden />}
          </button>
        </div>
      )}
    </Field>
  )
}

const strength = (password: string) => {
  if (!password) return null
  if (password.length < 10) return { level: 0, label: 'Trop court : 10 caractères minimum' }
  let score = 0
  if (password.length >= 10) score += 1
  if (password.length >= 14) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  if (score <= 2) return { level: 1, label: 'Correct' }
  if (score <= 3) return { level: 2, label: 'Bon' }
  return { level: 3, label: 'Très solide' }
}

export const NEW_PASSWORD_HINT = 'Au moins 10 caractères. Une courte phrase facile à retenir fait un excellent mot de passe.'

// New password field with its strength indicator.
export function NewPasswordInput({
  label = 'Nouveau mot de passe',
  value,
  onChange,
  error,
  autoFocus,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
  error?: string
  autoFocus?: boolean
}) {
  const meter = strength(value)
  return (
    <div>
      <PasswordInput
        label={label}
        value={value}
        onChange={onChange}
        error={error}
        autoComplete="new-password"
        hint={NEW_PASSWORD_HINT}
        autoFocus={autoFocus}
      />
      {meter && (
        <div className={`strength strength-${meter.level}`} aria-live="polite">
          <span className="strength-bar" aria-hidden>
            <span />
            <span />
            <span />
          </span>
          {meter.label}
        </div>
      )}
    </div>
  )
}
