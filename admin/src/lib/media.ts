const MEDIA_RE = /^\/media\/[0-9a-f-]{36}$/i

export const isStoredMedia = (url: string | null | undefined) => Boolean(url && MEDIA_RE.test(url))

// Files uploaded from this admin live on the API (/media/...). Older files were
// added to the public site's own folder (/images/..., /uploads/...).
export const resolveMediaUrl = (url: string | null | undefined, siteUrl: string) => {
  if (!url) return null
  if (isStoredMedia(url) || /^(https?:|data:|blob:)/i.test(url)) return url
  if (url.startsWith('/')) return `${siteUrl}${encodeURI(url)}`
  return url
}

// Lighter version for lists and grids.
export const thumbnailUrl = (url: string | null | undefined, siteUrl: string) =>
  isStoredMedia(url) ? `${url}/thumb` : resolveMediaUrl(url, siteUrl)
