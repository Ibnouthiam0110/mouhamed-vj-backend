import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { LuCalendarDays, LuDisc3, LuImages, LuMusic, LuNewspaper, LuUserRound } from 'react-icons/lu'
import { useSession } from '../auth/session'
import { ErrorBlock, LoadingBlock, PageHeader, Panel, StatusBadge } from '../components/Page'
import { api, errorMessage } from '../lib/api'
import { formatBytes, formatDateTime, formatRelative, plural } from '../lib/format'
import type { Dashboard } from '../lib/types'

const SHORTCUTS = [
  { to: '/titres/nouveau', label: 'Ajouter un titre', icon: LuMusic },
  { to: '/albums/nouveau', label: 'Créer un album', icon: LuDisc3 },
  { to: '/galerie', label: 'Ajouter des photos', icon: LuImages },
  { to: '/concerts/nouveau', label: 'Annoncer un concert', icon: LuCalendarDays },
]

const withDrafts = (total: number, drafts: number, noun: string, nounPlural?: string) => {
  const live = total - drafts
  const text = `${plural(live, noun, nounPlural)} en ligne`
  return drafts > 0 ? `${text}, ${plural(drafts, 'brouillon')}` : text
}

export default function DashboardPage() {
  const { user } = useSession()
  const query = useQuery({ queryKey: ['dashboard'], queryFn: async () => (await api.get<Dashboard>('/dashboard')).data })
  const firstName = user?.name?.split(' ')[0]

  return (
    <>
      <PageHeader
        title={firstName ? `Bonjour ${firstName}` : 'Bonjour'}
        description="Que voulez-vous publier aujourd’hui ?"
      />

      <nav className="shortcuts" aria-label="Actions rapides">
        {SHORTCUTS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="shortcut">
            <span className="shortcut-icon">
              <Icon aria-hidden />
            </span>
            {label}
          </Link>
        ))}
      </nav>

      {query.isPending ? (
        <LoadingBlock rows={6} />
      ) : query.isError ? (
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <div className="dashboard-grid">
          <Panel title="Sur le site en ce moment">
            <dl className="summary">
              <div className="summary-row">
                <dt>
                  <LuMusic aria-hidden /> Titres
                </dt>
                <dd>
                  {plural(query.data.counts.visibleSongs, 'titre')} en ligne
                  {query.data.counts.songs > query.data.counts.visibleSongs &&
                    `, ${plural(query.data.counts.songs - query.data.counts.visibleSongs, 'non publié', 'non publiés')}`}
                </dd>
                <Link to="/titres">Gérer</Link>
              </div>
              <div className="summary-row">
                <dt>
                  <LuDisc3 aria-hidden /> Albums
                </dt>
                <dd>{withDrafts(query.data.counts.albums, query.data.counts.draftAlbums, 'album')}</dd>
                <Link to="/albums">Gérer</Link>
              </div>
              <div className="summary-row">
                <dt>
                  <LuImages aria-hidden /> Galerie
                </dt>
                <dd>
                  {plural(query.data.counts.photos, 'photo')} et {plural(query.data.counts.videos, 'vidéo')}
                </dd>
                <Link to="/galerie">Gérer</Link>
              </div>
              <div className="summary-row">
                <dt>
                  <LuCalendarDays aria-hidden /> Concerts
                </dt>
                <dd>
                  {query.data.counts.upcomingConcerts === 0
                    ? 'Aucun concert à venir'
                    : `${plural(query.data.counts.upcomingConcerts, 'concert')} à venir`}
                  {query.data.nextConcert && (
                    <span className="summary-detail">
                      Prochain : {query.data.nextConcert.title}, {query.data.nextConcert.location}, le{' '}
                      {formatDateTime(query.data.nextConcert.date)}
                    </span>
                  )}
                </dd>
                <Link to="/concerts">Gérer</Link>
              </div>
              <div className="summary-row">
                <dt>
                  <LuNewspaper aria-hidden /> Actualités
                </dt>
                <dd>{withDrafts(query.data.counts.posts, query.data.counts.draftPosts, 'article')}</dd>
                <Link to="/actualites">Gérer</Link>
              </div>
              <div className="summary-row">
                <dt>
                  <LuUserRound aria-hidden /> Biographie
                </dt>
                <dd>Texte, photo de profil et réseaux sociaux</dd>
                <Link to="/biographie">Modifier</Link>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Derniers titres modifiés"
            actions={
              <Link to="/titres" className="btn btn-ghost btn-sm">
                Tous les titres
              </Link>
            }
          >
            {query.data.recentSongs.length === 0 ? (
              <p className="muted">Aucun titre pour l’instant.</p>
            ) : (
              <ul className="recent-list">
                {query.data.recentSongs.map((song) => (
                  <li key={song.id}>
                    <Link to={`/titres/${song.id}`} className="recent-item">
                      <span className="recent-title">{song.title}</span>
                      <span className="recent-meta">
                        {song.albumTitle ?? 'Single'}, modifié {formatRelative(song.updatedAt)}
                      </span>
                    </Link>
                    <StatusBadge published={song.isPublished} />
                  </li>
                ))}
              </ul>
            )}
            <p className="storage-note">
              Fichiers envoyés depuis cet espace : {plural(query.data.storage.files, 'fichier')},{' '}
              {formatBytes(query.data.storage.bytes)}.
            </p>
          </Panel>
        </div>
      )}
    </>
  )
}
