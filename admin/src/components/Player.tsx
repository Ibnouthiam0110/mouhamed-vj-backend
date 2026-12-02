import { createContext, CSSProperties, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { LuPause, LuPlay } from 'react-icons/lu'
import { formatDuration } from '../lib/format'

type PlayerState = {
  src: string | null
  playing: boolean
  currentTime: number
  duration: number
  error: boolean
}

type PlayerApi = PlayerState & {
  toggle: (src: string) => void
  seek: (time: number) => void
  stop: () => void
}

const PlayerContext = createContext<PlayerApi | null>(null)

// One shared audio element: starting a song stops the previous one.
export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [state, setState] = useState<PlayerState>({ src: null, playing: false, currentTime: 0, duration: 0, error: false })

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'metadata'
    audioRef.current = audio

    const update = (patch: Partial<PlayerState>) => setState((current) => ({ ...current, ...patch }))
    const onPlay = () => update({ playing: true, error: false })
    const onPause = () => update({ playing: false })
    const onTime = () => update({ currentTime: audio.currentTime })
    const onMeta = () => update({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 })
    const onEnded = () => update({ playing: false, currentTime: 0 })
    const onError = () => update({ playing: false, error: true })

    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    return () => {
      audio.pause()
      audio.removeAttribute('src')
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
      audioRef.current = null
    }
  }, [])

  const toggle = useCallback((src: string) => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.dataset.src === src) {
      if (audio.paused) void audio.play().catch(() => undefined)
      else audio.pause()
      return
    }
    audio.dataset.src = src
    audio.src = src
    setState({ src, playing: false, currentTime: 0, duration: 0, error: false })
    void audio.play().catch(() => undefined)
  }, [])

  const seek = useCallback((time: number) => {
    const audio = audioRef.current
    if (audio && Number.isFinite(time)) audio.currentTime = time
  }, [])

  const stop = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.pause()
    audio.removeAttribute('src')
    delete audio.dataset.src
    setState({ src: null, playing: false, currentTime: 0, duration: 0, error: false })
  }, [])

  const value = useMemo(() => ({ ...state, toggle, seek, stop }), [state, toggle, seek, stop])
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

export const usePlayer = () => {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('usePlayer must be used inside PlayerProvider')
  return context
}

export function PlayButton({ src, title, size = 'md' }: { src: string; title: string; size?: 'sm' | 'md' }) {
  const player = usePlayer()
  const active = player.src === src
  const playing = active && player.playing
  return (
    <button
      type="button"
      className={`play-button play-button-${size}${playing ? ' is-playing' : ''}`}
      onClick={() => player.toggle(src)}
      aria-pressed={playing}
      aria-label={playing ? `Mettre en pause ${title}` : `Écouter ${title}`}
    >
      {playing ? <LuPause aria-hidden /> : <LuPlay aria-hidden />}
    </button>
  )
}

export function TrackPlayer({ src, title, fallbackDuration }: { src: string; title: string; fallbackDuration?: number | null }) {
  const player = usePlayer()
  const active = player.src === src
  const duration = active && player.duration ? player.duration : fallbackDuration ?? 0
  const current = active ? player.currentTime : 0

  return (
    <div className="track-player">
      <PlayButton src={src} title={title} />
      <div className="track-player-body">
        <input
          type="range"
          className="seek"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(current, duration || 1)}
          disabled={!active}
          onChange={(event) => player.seek(Number(event.target.value))}
          aria-label="Position dans le morceau"
          style={{ '--progress': `${duration ? (current / duration) * 100 : 0}%` } as CSSProperties}
        />
        <div className="track-player-time numeric">
          <span>{formatDuration(current)}</span>
          <span>{duration ? formatDuration(duration) : '--:--'}</span>
        </div>
        {active && player.error && <p className="field-error">Lecture impossible : le fichier est introuvable ou endommagé.</p>}
      </div>
    </div>
  )
}
