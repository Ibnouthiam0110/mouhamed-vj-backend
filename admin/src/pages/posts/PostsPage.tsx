import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { LuChevronRight, LuNewspaper, LuPlus } from 'react-icons/lu'
import { useConfig } from '../../auth/session'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader, StatusBadge } from '../../components/Page'
import { api, errorMessage } from '../../lib/api'
import { formatDay, formatRelative } from '../../lib/format'
import { thumbnailUrl } from '../../lib/media'
import type { Post } from '../../lib/types'

export default function PostsPage() {
  const config = useConfig()
  const query = useQuery({ queryKey: ['posts'], queryFn: async () => (await api.get<Post[]>('/blog')).data })

  return (
    <>
      <PageHeader
        title="Actualités"
        description="Annonces et nouvelles publiées dans la section Actualités du site."
        actions={
          <Link to="/actualites/nouveau" className="btn btn-primary">
            <LuPlus aria-hidden /> Écrire une actualité
          </Link>
        }
      />

      {query.isPending ? (
        <LoadingBlock rows={5} />
      ) : query.isError ? (
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          icon={<LuNewspaper aria-hidden />}
          title="Aucune actualité pour l’instant"
          action={
            <Link to="/actualites/nouveau" className="btn btn-primary">
              <LuPlus aria-hidden /> Écrire une actualité
            </Link>
          }
        >
          Annoncez une sortie, un concert ou une collaboration.
        </EmptyState>
      ) : (
        <ul className="list">
          {query.data.map((post) => (
            <li key={post.id} className="list-row post-row">
              <div className="thumb thumb-wide">
                {post.featuredImage ? <img src={thumbnailUrl(post.featuredImage, config.siteUrl) ?? ''} alt="" loading="lazy" /> : <LuNewspaper aria-hidden />}
              </div>
              <Link to={`/actualites/${post.id}`} className="list-row-main">
                <span className="list-row-title">{post.title}</span>
                <span className="list-row-meta">
                  {post.published && post.publishedAt
                    ? `Publiée le ${formatDay(post.publishedAt)}`
                    : `Modifiée ${formatRelative(post.updatedAt)}`}
                </span>
              </Link>
              <StatusBadge published={post.published} liveLabel="Publiée" />
              <Link to={`/actualites/${post.id}`} className="row-chevron" aria-label={`Modifier ${post.title}`}>
                <LuChevronRight aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
