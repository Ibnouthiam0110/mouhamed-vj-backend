import axios from 'axios'
import { ReactNode, useEffect, useRef, useState } from 'react'
import { LuFileAudio, LuImagePlus, LuRefreshCw, LuTrash2, LuX } from 'react-icons/lu'
import { useConfig } from '../auth/session'
import { errorMessage, uploadFile } from '../lib/api'
import { formatBytes, formatDuration } from '../lib/format'
import { resolveMediaUrl } from '../lib/media'
import type { MediaKind, StoredMedia } from '../lib/types'
import { TrackPlayer } from './Player'

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.jfif,.png,.webp,.avif'
export const AUDIO_ACCEPT =
  'audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,audio/flac,audio/ogg,.mp3,.m4a,.aac,.wav,.flac,.ogg'

export function useUpload(kind: MediaKind) {
  const config = useConfig()
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const upload = async (file: File): Promise<StoredMedia | null> => {
    setError(null)
    const max = kind === 'image' ? config.maxImageSize : config.maxAudioSize
    if (file.size > max) {
      setError(`Ce fichier pèse ${formatBytes(file.size)}. La limite est de ${formatBytes(max)}.`)
      return null
    }
    controller.current = new AbortController()
    setProgress(0)
    try {
      return await uploadFile(file, kind, { signal: controller.current.signal, onProgress: setProgress })
    } catch (err) {
      if (!axios.isCancel(err)) setError(errorMessage(err))
      return null
    } finally {
      controller.current = null
      setProgress(null)
    }
  }

  return {
    upload,
    cancel: () => controller.current?.abort(),
    progress,
    uploading: progress !== null,
    error,
    clearError: () => setError(null),
  }
}

type DropZoneProps = {
  accept: string
  multiple?: boolean
  disabled?: boolean
  onFiles: (files: File[]) => void
  className?: string
  children: ReactNode
  label: string
}

export function DropZone({ accept, multiple, disabled, onFiles, className, children, label }: DropZoneProps) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  return (
    <>
      <button
        type="button"
        className={`dropzone${dragging ? ' is-dragging' : ''} ${className ?? ''}`}
        disabled={disabled}
        aria-label={label}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          if (disabled) return
          const files = Array.from(event.dataTransfer.files)
          if (files.length) onFiles(multiple ? files : files.slice(0, 1))
        }}
      >
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </>
  )
}

function UploadProgress({ name, ratio, onCancel }: { name: string; ratio: number; onCancel: () => void }) {
  const percent = Math.round(ratio * 100)
  return (
    <div className="upload-progress">
      <div className="upload-progress-top">
        <span className="upload-progress-name">{name}</span>
        <span className="numeric">{percent < 100 ? `${percent} %` : 'Traitement…'}</span>
      </div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`Envoi de ${name}`}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
        <LuX aria-hidden /> Annuler l’envoi
      </button>
    </div>
  )
}

type ImageInputProps = {
  value: string | null
  onChange: (url: string | null) => void
  label: string
  hint?: string
  shape?: 'square' | 'landscape' | 'portrait'
  error?: string
}

export function ImageInput({ value, onChange, label, hint, shape = 'square', error }: ImageInputProps) {
  const config = useConfig()
  const { upload, cancel, progress, uploading, error: uploadError } = useUpload('image')
  const [pending, setPending] = useState<{ name: string; preview: string } | null>(null)
  const replaceInput = useRef<HTMLInputElement>(null)

  useEffect(() => () => {
    if (pending) URL.revokeObjectURL(pending.preview)
  }, [pending])

  const handleFile = async (file: File) => {
    setPending({ name: file.name, preview: URL.createObjectURL(file) })
    const media = await upload(file)
    setPending(null)
    if (media) onChange(media.url)
  }

  const src = pending?.preview ?? resolveMediaUrl(value, config.siteUrl)
  const message = uploadError ?? error

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {src ? (
        <div className={`image-input image-input-${shape}${uploading ? ' is-uploading' : ''}`}>
          <div className="image-input-frame">
            <img src={src} alt="" />
          </div>
          {uploading && pending ? (
            <UploadProgress name={pending.name} ratio={progress ?? 0} onCancel={cancel} />
          ) : (
            <div className="image-input-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => replaceInput.current?.click()}>
                <LuRefreshCw aria-hidden /> Remplacer
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
                <LuTrash2 aria-hidden /> Retirer
              </button>
            </div>
          )}
          <input
            ref={replaceInput}
            type="file"
            accept={IMAGE_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void handleFile(file)
            }}
          />
        </div>
      ) : (
        <DropZone accept={IMAGE_ACCEPT} onFiles={(files) => void handleFile(files[0])} className={`dropzone-${shape}`} label={`${label} : choisir une image`}>
          <LuImagePlus aria-hidden className="dropzone-icon" />
          <span className="dropzone-title">Ajouter une image</span>
          <span className="dropzone-hint">Glissez-la ici ou cliquez pour la choisir</span>
        </DropZone>
      )}
      {message && <p className="field-error">{message}</p>}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

const readDuration = (file: File) =>
  new Promise<number | null>((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    const done = (value: number | null) => {
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = window.setTimeout(() => done(null), 8000)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer)
      done(Number.isFinite(audio.duration) ? Math.round(audio.duration) : null)
    }
    audio.onerror = () => {
      window.clearTimeout(timer)
      done(null)
    }
    audio.src = url
  })

type AudioInputProps = {
  value: string | null
  onChange: (url: string | null, details?: { duration: number | null; fileName: string }) => void
  title: string
  duration?: number | null
  error?: string
}

export function AudioInput({ value, onChange, title, duration, error }: AudioInputProps) {
  const config = useConfig()
  const { upload, cancel, progress, uploading, error: uploadError } = useUpload('audio')
  const [pendingName, setPendingName] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const replaceInput = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File) => {
    setPendingName(file.name)
    const [detected, media] = await Promise.all([readDuration(file), upload(file)])
    setPendingName(null)
    if (media) {
      setFileName(media.originalName)
      onChange(media.url, { duration: detected, fileName: media.originalName })
    }
  }

  const src = resolveMediaUrl(value, config.siteUrl)
  const message = uploadError ?? error

  return (
    <div className="field">
      <span className="field-label">Fichier audio</span>
      {uploading && pendingName ? (
        <div className="audio-input">
          <UploadProgress name={pendingName} ratio={progress ?? 0} onCancel={cancel} />
        </div>
      ) : src ? (
        <div className="audio-input">
          <TrackPlayer src={src} title={title || 'ce morceau'} fallbackDuration={duration} />
          <div className="audio-input-footer">
            <span className="audio-input-name">
              <LuFileAudio aria-hidden />
              {fileName ?? 'Fichier audio enregistré'}
              {duration ? <span className="muted numeric">{formatDuration(duration)}</span> : null}
            </span>
            <div className="audio-input-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => replaceInput.current?.click()}>
                <LuRefreshCw aria-hidden /> Remplacer
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setFileName(null)
                  onChange(null)
                }}
              >
                <LuTrash2 aria-hidden /> Retirer
              </button>
            </div>
          </div>
          <input
            ref={replaceInput}
            type="file"
            accept={AUDIO_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void handleFile(file)
            }}
          />
        </div>
      ) : (
        <DropZone accept={AUDIO_ACCEPT} onFiles={(files) => void handleFile(files[0])} className="dropzone-audio" label="Choisir un fichier audio">
          <LuFileAudio aria-hidden className="dropzone-icon" />
          <span className="dropzone-title">Ajouter le son</span>
          <span className="dropzone-hint">
            MP3 de préférence, {formatBytes(config.maxAudioSize)} maximum. Glissez le fichier ici ou cliquez pour le choisir.
          </span>
        </DropZone>
      )}
      {message && <p className="field-error">{message}</p>}
    </div>
  )
}
