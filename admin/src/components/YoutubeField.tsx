import { LuExternalLink } from 'react-icons/lu'
import { FaYoutube } from 'react-icons/fa6'
import { youtubeId, youtubeThumbnail, youtubeWatchUrl } from '../lib/youtube'
import { TextField } from './Field'

type YoutubeFieldProps = {
  value: string
  onChange: (value: string) => void
  label?: string
  hint?: string
  error?: string
  optional?: boolean
}

export function YoutubeField({ value, onChange, label = 'Lien YouTube', hint, error, optional }: YoutubeFieldProps) {
  const id = youtubeId(value)
  const invalid = value.trim() !== '' && !id

  return (
    <div className="youtube-field">
      <TextField
        label={label}
        optional={optional}
        type="url"
        inputMode="url"
        placeholder="https://www.youtube.com/watch?v=…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        error={error ?? (invalid ? 'Ce lien ne ressemble pas à une vidéo YouTube. Copiez l’adresse depuis le bouton Partager de YouTube.' : undefined)}
        hint={hint}
      />
      {id && (
        <div className="youtube-preview">
          <img src={youtubeThumbnail(id)} alt="" loading="lazy" />
          <div>
            <p className="youtube-preview-title">
              <FaYoutube aria-hidden /> Vidéo reconnue
            </p>
            <a href={youtubeWatchUrl(id)} target="_blank" rel="noopener noreferrer" className="text-link">
              Ouvrir sur YouTube <LuExternalLink aria-hidden />
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
