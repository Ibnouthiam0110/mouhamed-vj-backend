import { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, useId } from 'react'

type FieldShellProps = {
  label: string
  hint?: ReactNode
  error?: string
  optional?: boolean
  counter?: string
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode
}

export function Field({ label, hint, error, optional, counter, children }: FieldShellProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className="field">
      <div className="field-top">
        <label className="field-label" htmlFor={id}>
          {label}
          {optional && <span className="field-optional"> (facultatif)</span>}
        </label>
        {counter && <span className="field-counter numeric">{counter}</span>}
      </div>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
      {hint && (
        <div className="field-hint" id={hintId}>
          {hint}
        </div>
      )}
    </div>
  )
}

type CommonProps = { label: string; hint?: ReactNode; error?: string; optional?: boolean }

export function TextField({ label, hint, error, optional, className, ...props }: CommonProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional}>
      {(aria) => <input className={`input ${className ?? ''}`} {...aria} {...props} />}
    </Field>
  )
}

export function TextAreaField({
  label,
  hint,
  error,
  optional,
  className,
  maxLength,
  value,
  ...props
}: CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const length = typeof value === 'string' ? value.length : 0
  const counter = maxLength && length > maxLength * 0.8 ? `${length.toLocaleString('fr-FR')} / ${maxLength.toLocaleString('fr-FR')}` : undefined
  return (
    <Field label={label} hint={hint} error={error} optional={optional} counter={counter}>
      {(aria) => <textarea className={`textarea ${className ?? ''}`} maxLength={maxLength} value={value} {...aria} {...props} />}
    </Field>
  )
}

export function SelectField({
  label,
  hint,
  error,
  optional,
  children,
  className,
  ...props
}: CommonProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional}>
      {(aria) => (
        <select className={`select ${className ?? ''}`} {...aria} {...props}>
          {children}
        </select>
      )}
    </Field>
  )
}

type SwitchProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description?: ReactNode
  disabled?: boolean
}

export function Switch({ checked, onChange, label, description, disabled }: SwitchProps) {
  const id = useId()
  return (
    <div className="switch">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={description ? `${id}-desc` : undefined}
      />
      <div>
        <label htmlFor={id} className="switch-label">
          {label}
        </label>
        {description && (
          <div className="switch-description" id={`${id}-desc`}>
            {description}
          </div>
        )}
      </div>
    </div>
  )
}
