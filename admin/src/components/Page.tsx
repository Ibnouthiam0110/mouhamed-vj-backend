import { ReactNode, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { LuArrowLeft, LuCircleAlert, LuLoaderCircle } from 'react-icons/lu'

export const useDocumentTitle = (title: string) => {
  useEffect(() => {
    document.title = title ? `${title} | Espace artiste` : 'Espace artiste | Mouhamed VJ'
  }, [title])
}

type PageHeaderProps = {
  title: string
  description?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
  status?: ReactNode
}

export function PageHeader({ title, description, actions, back, status }: PageHeaderProps) {
  useDocumentTitle(title)
  return (
    <header className="page-header">
      <div className="page-header-text">
        {back && (
          <Link to={back.to} className="back-link">
            <LuArrowLeft aria-hidden /> {back.label}
          </Link>
        )}
        <div className="page-title-row">
          <h1 className="page-title">{title}</h1>
          {status}
        </div>
        {description && <div className="page-description">{description}</div>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

export function StatusBadge({ published, liveLabel = 'En ligne', draftLabel = 'Brouillon' }: { published: boolean; liveLabel?: string; draftLabel?: string }) {
  return <span className={`badge ${published ? 'badge-live' : 'badge-draft'}`}>{published ? liveLabel : draftLabel}</span>
}

export function Spinner({ label = 'Chargement' }: { label?: string }) {
  return (
    <span className="spinner" role="status">
      <LuLoaderCircle aria-hidden />
      <span className="visually-hidden">{label}</span>
    </span>
  )
}

export function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return (
    <div className="loading-block" aria-busy="true" aria-label="Chargement">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton" style={{ width: `${92 - index * 9}%` }} />
      ))}
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-block" role="alert">
      <LuCircleAlert aria-hidden />
      <div>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            Réessayer
          </button>
        )}
      </div>
    </div>
  )
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state-icon">{icon}</div>}
      <h2 className="empty-state-title">{title}</h2>
      {children && <div className="empty-state-text">{children}</div>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  )
}

export function Panel({ title, description, children, actions, className }: { title?: string; description?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className ?? ''}`}>
      {(title || actions) && (
        <div className="panel-head">
          <div>
            {title && <h2 className="panel-title">{title}</h2>}
            {description && <div className="panel-description">{description}</div>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
