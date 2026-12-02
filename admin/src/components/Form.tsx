import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { LuCircleCheck } from 'react-icons/lu'
import { Dialog } from './Dialog'
import { Spinner } from './Page'

// Form state with a snapshot of the last saved values, to know when there is something to save.
export function useFormState<T extends object>(initial: T) {
  const [values, setValues] = useState<T>(initial)
  const [saved, setSaved] = useState<T>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key as string]) return current
      const next = { ...current }
      delete next[key as string]
      return next
    })
  }, [])

  const reset = useCallback((next: T) => {
    setValues(next)
    setSaved(next)
    setErrors({})
  }, [])

  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(saved), [values, saved])

  return { values, saved, set, setValues, reset, dirty, errors, setErrors }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// When editing, only what changed since the last save is sent: a field the artist did not
// touch is never rewritten. Nested groups (social links, translations) are compared key by key.
export function changedFields<T extends Record<string, unknown>>(next: T, previous: T): Partial<T> {
  const changes: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(next)) {
    const before = previous[key]
    if (isPlainObject(value) && isPlainObject(before)) {
      const nested = changedFields(value, before)
      if (Object.keys(nested).length) changes[key] = nested
    } else if (JSON.stringify(value) !== JSON.stringify(before)) {
      changes[key] = value
    }
  }
  return changes as Partial<T>
}

export function useUnsavedChanges(dirty: boolean) {
  const allowed = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !allowed.current && dirty && currentLocation.pathname !== nextLocation.pathname
  )

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const dialog = (
    <Dialog
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title="Quitter sans enregistrer ?"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => blocker.reset?.()}>
            Rester sur la page
          </button>
          <button type="button" className="btn btn-danger" onClick={() => blocker.proceed?.()}>
            Quitter sans enregistrer
          </button>
        </>
      }
    >
      <p>Les modifications de cette page seront perdues.</p>
    </Dialog>
  )

  // Call before navigating away on purpose, for example right after saving.
  const allowNavigation = useCallback(() => {
    allowed.current = true
  }, [])

  return { dialog, allowNavigation }
}

type SaveBarProps = {
  dirty: boolean
  saving: boolean
  submitLabel?: string
  isNew?: boolean
  extra?: ReactNode
}

export function SaveBar({ dirty, saving, submitLabel = 'Enregistrer', isNew, extra }: SaveBarProps) {
  return (
    <div className={`savebar${dirty || isNew ? ' is-dirty' : ''}`}>
      <p className="savebar-status">
        {isNew ? (
          'Pas encore enregistré'
        ) : dirty ? (
          'Modifications non enregistrées'
        ) : (
          <>
            <LuCircleCheck aria-hidden /> Tout est enregistré
          </>
        )}
      </p>
      <div className="savebar-actions">
        {extra}
        <button type="submit" className="btn btn-primary" disabled={saving || (!dirty && !isNew)}>
          {saving && <Spinner label="Enregistrement" />}
          {submitLabel}
        </button>
      </div>
    </div>
  )
}
