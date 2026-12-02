export type Role = 'admin' | 'editor'

export type AdminUser = {
  id: string
  email: string
  name: string | null
  role: Role
  lastLogin: string | null
  passwordChangedAt: string | null
  mustChangePassword: boolean
}

export type AppConfig = {
  siteUrl: string
  maxImageSize: number
  maxAudioSize: number
}

export type MediaKind = 'image' | 'audio'

export type StoredMedia = {
  id: string
  url: string
  kind: MediaKind
  mimeType: string
  originalName: string
  size: number
  width: number | null
  height: number | null
}

export type Song = {
  id: string
  title: string
  duration: number | null
  audioUrl: string | null
  coverImage: string | null
  lyrics: string | null
  youtubeUrl: string | null
  releaseDate: string | null
  trackNumber: number | null
  isPublished: boolean
  albumId: string | null
  album?: Pick<Album, 'id' | 'title' | 'coverImage' | 'isPublished'> | null
  createdAt: string
  updatedAt: string
}

export type Album = {
  id: string
  title: string
  description: string | null
  releaseDate: string | null
  coverImage: string | null
  isPublished: boolean
  songCount?: number
  songs?: Song[]
  createdAt: string
  updatedAt: string
}

export type SocialNetwork = 'instagram' | 'facebook' | 'youtube' | 'tiktok' | 'snapchat' | 'spotify' | 'twitter'

export type Artist = {
  id: string
  name: string
  bio: string
  bioTranslations: { en: string; wo: string }
  profileImage: string | null
  socialLinks: Partial<Record<SocialNetwork, string>>
  updatedAt: string
}

export type GalleryItem = {
  id: string
  type: 'photo' | 'video'
  title: string
  url: string
  category: string | null
  description: string | null
  startTime: number | null
  createdAt: string
}

export type ConcertStatus = 'upcoming' | 'live' | 'past'

export type Concert = {
  id: string
  title: string
  description: string | null
  location: string
  date: string
  ticketUrl: string | null
  image: string | null
  status: ConcertStatus
  createdAt: string
}

export type Post = {
  id: string
  title: string
  content: string
  excerpt: string | null
  featuredImage: string | null
  published: boolean
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type Dashboard = {
  counts: {
    albums: number
    draftAlbums: number
    songs: number
    visibleSongs: number
    songsWithAudio: number
    photos: number
    videos: number
    upcomingConcerts: number
    posts: number
    draftPosts: number
  }
  storage: { bytes: number; files: number }
  recentSongs: Array<{ id: string; title: string; isPublished: boolean; updatedAt: string; albumTitle: string | null }>
  nextConcert: { id: string; title: string; location: string; date: string } | null
}

export type SessionInfo = {
  id: string
  current: boolean
  userAgent: string | null
  ip: string | null
  createdAt: string
  lastSeenAt: string
  expiresAt: string
}
