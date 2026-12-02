const HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]

const parseUrl = (value: string) => {
  try {
    const url = new URL(value.trim())
    return HOSTS.includes(url.hostname.toLowerCase()) ? url : null
  } catch {
    return null
  }
}

export const youtubeId = (value: string | null | undefined) => {
  const url = value ? parseUrl(value) : null
  if (!url) return null
  let id: string | null = null
  if (url.hostname.toLowerCase() === 'youtu.be') id = url.pathname.split('/')[1] || null
  else if (url.searchParams.get('v')) id = url.searchParams.get('v')
  else {
    const [, kind, value] = url.pathname.split('/')
    if (['embed', 'shorts', 'live', 'v'].includes(kind)) id = value || null
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

export const youtubeThumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`

// Reads "t=90", "t=1m30s" or "start=90" from a pasted link.
export const youtubeStartTime = (value: string) => {
  const url = parseUrl(value)
  const raw = url?.searchParams.get('t') ?? url?.searchParams.get('start')
  if (!raw) return null
  if (/^\d+s?$/.test(raw)) return parseInt(raw, 10)
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw)
  if (!match || !raw) return null
  const [, h, m, s] = match
  return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0)
}
