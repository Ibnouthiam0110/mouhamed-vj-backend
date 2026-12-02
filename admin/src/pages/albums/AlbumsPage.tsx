import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { LuDisc3, LuPlus } from 'react-icons/lu'
import { useConfig } from '../../auth/session'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '../../components/Page'
import { api, errorMessage } from '../../lib/api'
import { formatYear, plural } from '../../lib/format'
import { thumbnailUrl } from '../../lib/media'
import type { Album } from '../../lib/types'

export default function AlbumsPage() {
  const config = useConfig()
  const albums = useQuery({ queryKey: ['albums'], queryFn: async () => (await api.get<Album[]>('/albums')).data })

  return (
    <>
      <PageHeader
        title="Albums"
        description="Albums et EP, avec leur pochette et l’ordre des titres. Le plus récent apparaît en premier sur le site."
        actions={
          <Link to="/albums/nouveau" className="btn btn-primary">
            <LuPlus aria-hidden /> Créer un album
          </Link>
        }
      />

      {albums.isPending ? (
        <LoadingBlock rows={4} />
      ) : albums.isError ? (
        <ErrorBlock message={errorMessage(albums.error)} onRetry={() => void albums.refetch()} />
      ) : albums.data.length === 0 ? (
        <EmptyState
          icon={<LuDisc3 aria-hidden />}
          title="Aucun album pour l’instant"
          action={
            <Link to="/albums/nouveau" className="btn btn-primary">
              <LuPlus aria-hidden /> Créer un album
            </Link>
          }
        >
          Créez l’album, ajoutez sa pochette, puis ses titres dans l’ordre du disque.
        </EmptyState>
      ) : (
        <ul className="album-grid">
          {albums.data.map((album) => {
            const year = formatYear(album.releaseDate)
            const tracks = album.songCount ?? 0
            return (
              <li key={album.id}>
                <Link to={`/albums/${album.id}`} className="album-tile">
                  <div className="album-cover">
                    {album.coverImage ? (
                      <img src={thumbnailUrl(album.coverImage, config.siteUrl) ?? ''} alt="" loading="lazy" />
                    ) : (
                      <span className="album-cover-empty">
                        <LuDisc3 aria-hidden />
                        Pas de pochette
                      </span>
                    )}
                    {!album.isPublished && <span className="cover-flag">Brouillon</span>}
                  </div>
                  <span className="album-tile-title">{album.title}</span>
                  <span className="album-tile-meta">
                    {[year, tracks ? plural(tracks, 'titre') : 'Aucun titre'].filter(Boolean).join(', ')}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
