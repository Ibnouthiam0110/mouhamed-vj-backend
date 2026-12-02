import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { LuChevronRight, LuMusic, LuPlus, LuSearch } from 'react-icons/lu'
import { FaYoutube } from 'react-icons/fa6'
import { useConfig } from '../../auth/session'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader, StatusBadge } from '../../components/Page'
import { PlayButton } from '../../components/Player'
import { api, errorMessage } from '../../lib/api'
import { formatDuration, plural } from '../../lib/format'
import { resolveMediaUrl, thumbnailUrl } from '../../lib/media'
import type { Album, Song } from '../../lib/types'

const STATUS_TABS = [
  { value: '', label: 'Tous' },
  { value: 'published', label: 'En ligne' },
  { value: 'draft', label: 'Brouillons' },
]

export default function SongsPage() {
  const config = useConfig()
  const [params, setParams] = useSearchParams()
  const album = params.get('album') ?? ''
  const status = params.get('statut') ?? ''
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [q, setQ] = useState(search)

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const albums = useQuery({ queryKey: ['albums'], queryFn: async () => (await api.get<Album[]>('/albums')).data })
  const songs = useQuery({
    queryKey: ['songs', { album, status, q }],
    queryFn: async () =>
      (
        await api.get<Song[]>('/songs', {
          params: { album: album || undefined, status: status || undefined, q: q || undefined },
        })
      ).data,
    placeholderData: keepPreviousData,
  })

  const filtered = Boolean(album || status || q)

  return (
    <>
      <PageHeader
        title="Titres"
        description="Les morceaux que les visiteurs peuvent écouter sur le site. Un titre sans album apparaît comme single."
        actions={
          <Link to="/titres/nouveau" className="btn btn-primary">
            <LuPlus aria-hidden /> Ajouter un titre
          </Link>
        }
      />

      <div className="toolbar">
        <label className="search">
          <LuSearch aria-hidden />
          <span className="visually-hidden">Rechercher un titre</span>
          <input
            type="search"
            className="input"
            placeholder="Rechercher un titre"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="toolbar-select">
          <span className="visually-hidden">Album</span>
          <select className="select" value={album} onChange={(event) => update('album', event.target.value)}>
            <option value="">Tous les albums et singles</option>
            <option value="singles">Singles uniquement</option>
            {albums.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <div className="tabs" role="tablist" aria-label="Filtrer par statut">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              className="tab"
              aria-selected={status === tab.value}
              onClick={() => update('statut', tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {songs.isPending ? (
        <LoadingBlock rows={6} />
      ) : songs.isError ? (
        <ErrorBlock message={errorMessage(songs.error)} onRetry={() => void songs.refetch()} />
      ) : songs.data.length === 0 ? (
        filtered ? (
          <EmptyState title="Aucun titre ne correspond à ces filtres">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setSearch('')
                setParams(new URLSearchParams(), { replace: true })
              }}
            >
              Afficher tous les titres
            </button>
          </EmptyState>
        ) : (
          <EmptyState
            icon={<LuMusic aria-hidden />}
            title="Aucun titre pour l’instant"
            action={
              <Link to="/titres/nouveau" className="btn btn-primary">
                <LuPlus aria-hidden /> Ajouter votre premier titre
              </Link>
            }
          >
            Ajoutez un morceau avec son fichier audio, ses paroles ou son clip YouTube.
          </EmptyState>
        )
      ) : (
        <>
          <p className="list-count">{plural(songs.data.length, 'titre')}</p>
          <ul className="list song-list">
            {songs.data.map((song) => {
              const cover = song.coverImage ?? song.album?.coverImage ?? null
              const audio = resolveMediaUrl(song.audioUrl, config.siteUrl)
              return (
                <li key={song.id} className="list-row song-row">
                  <div className="song-row-play">
                    {audio ? <PlayButton src={audio} title={song.title} size="sm" /> : <span className="play-placeholder" aria-hidden />}
                  </div>
                  <div className="thumb">
                    {cover ? <img src={thumbnailUrl(cover, config.siteUrl) ?? ''} alt="" loading="lazy" /> : <LuMusic aria-hidden />}
                  </div>
                  <Link to={`/titres/${song.id}`} className="list-row-main">
                    <span className="list-row-title">{song.title}</span>
                    <span className="list-row-meta">
                      {song.album ? song.album.title : 'Single'}
                      {song.youtubeUrl && (
                        <span className="inline-tag">
                          <FaYoutube aria-hidden /> Clip
                        </span>
                      )}
                      {!audio && !song.youtubeUrl && <span className="inline-warning">Sans son ni clip</span>}
                    </span>
                  </Link>
                  <span className="song-row-duration numeric">{formatDuration(song.duration)}</span>
                  <StatusBadge published={song.isPublished} />
                  <Link to={`/titres/${song.id}`} className="row-chevron" aria-label={`Modifier ${song.title}`}>
                    <LuChevronRight aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
