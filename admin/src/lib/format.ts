const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const relativeFormatter = new Intl.RelativeTimeFormat('fr-FR', { numeric: 'auto' })

const toDate = (value: string | Date | null | undefined) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export const formatDate = (value: string | Date | null | undefined, fallback = '') => {
  const date = toDate(value)
  return date ? dateFormatter.format(date) : fallback
}

export const formatShortDate = (value: string | Date | null | undefined, fallback = '') => {
  const date = toDate(value)
  return date ? shortDateFormatter.format(date) : fallback
}

export const formatDateTime = (value: string | Date | null | undefined, fallback = '') => {
  const date = toDate(value)
  return date ? `${dateFormatter.format(date)} à ${timeFormatter.format(date)}` : fallback
}

// Release and publication dates have no time: they are stored at midnight UTC and shown
// as that calendar day, whatever the time zone of the computer used.
const dayFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export const formatDay = (value: string | Date | null | undefined, fallback = '') => {
  const date = toDate(value)
  return date ? dayFormatter.format(date) : fallback
}

export const formatYear = (value: string | Date | null | undefined) => toDate(value)?.getUTCFullYear() ?? null

export const formatRelative = (value: string | Date | null | undefined) => {
  const date = toDate(value)
  if (!date) return ''
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return 'à l’instant'
  if (abs < 3600) return relativeFormatter.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return relativeFormatter.format(Math.round(seconds / 3600), 'hour')
  if (abs < 86400 * 30) return relativeFormatter.format(Math.round(seconds / 86400), 'day')
  return `le ${formatDate(date)}`
}

export const formatDuration = (seconds: number | null | undefined) => {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return ''
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

// Accepts "3:45", "1:02:30" or a number of seconds.
export const parseDuration = (value: string): number | null | undefined => {
  const text = value.trim()
  if (!text) return null
  if (/^\d+$/.test(text)) return Number(text)
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(text)
  if (!match) return undefined
  const [, hours, minutes, seconds] = match
  if (Number(seconds) > 59) return undefined
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds)
}

export const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  if (bytes < 1024 * 1024 * 1024) {
    const value = bytes / (1024 * 1024)
    return `${Number.isInteger(value) ? value : value.toFixed(1).replace('.', ',')} Mo`
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} Go`
}

export const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count.toLocaleString('fr-FR')} ${count > 1 ? pluralForm : singular}`

const pad = (n: number) => String(n).padStart(2, '0')

// Value for <input type="date"> (a calendar day, see formatDay).
export const toDateInput = (value: string | null | undefined) => {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = toDate(value)
  if (!date) return ''
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

// Value for <input type="datetime-local">, in the computer's local time.
export const toDateTimeInput = (value: string | null | undefined) => {
  const date = toDate(value)
  if (!date) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const fromDateTimeInput = (value: string) => {
  const date = toDate(value)
  return date ? date.toISOString() : null
}
