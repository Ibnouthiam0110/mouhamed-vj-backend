import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { LuCalendarDays, LuChevronRight, LuMapPin, LuPlus, LuTicket } from 'react-icons/lu'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '../../components/Page'
import { api, errorMessage } from '../../lib/api'
import type { Concert, ConcertStatus } from '../../lib/types'

export const STATUS_LABELS: Record<ConcertStatus, string> = {
  upcoming: 'À venir',
  live: 'En cours',
  past: 'Passé',
}

const dayFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' })
const monthFormatter = new Intl.DateTimeFormat('fr-FR', { month: 'short' })
const yearFormatter = new Intl.DateTimeFormat('fr-FR', { year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })

const isUpcoming = (concert: Concert) => concert.status !== 'past' && new Date(concert.date).getTime() >= Date.now() - 12 * 3600 * 1000

function ConcertRow({ concert }: { concert: Concert }) {
  const date = new Date(concert.date)
  const status: ConcertStatus = isUpcoming(concert) ? concert.status : 'past'
  return (
    <li className="list-row concert-row">
      <div className="date-block" aria-hidden>
        <span className="date-block-day numeric">{dayFormatter.format(date)}</span>
        <span className="date-block-month">{monthFormatter.format(date).replace('.', '')}</span>
        <span className="date-block-year numeric">{yearFormatter.format(date)}</span>
      </div>
      <Link to={`/concerts/${concert.id}`} className="list-row-main">
        <span className="list-row-title">{concert.title}</span>
        <span className="list-row-meta">
          <span className="meta-item">
            <LuMapPin aria-hidden /> {concert.location}
          </span>
          <span className="meta-item">{timeFormatter.format(date)}</span>
          {concert.ticketUrl && (
            <span className="meta-item">
              <LuTicket aria-hidden /> Billetterie
            </span>
          )}
        </span>
      </Link>
      <span className={`badge ${status === 'past' ? 'badge-neutral' : status === 'live' ? 'badge-live' : 'badge-upcoming'}`}>
        {STATUS_LABELS[status]}
      </span>
      <Link to={`/concerts/${concert.id}`} className="row-chevron" aria-label={`Modifier ${concert.title}`}>
        <LuChevronRight aria-hidden />
      </Link>
    </li>
  )
}

export default function ConcertsPage() {
  const query = useQuery({ queryKey: ['concerts'], queryFn: async () => (await api.get<Concert[]>('/concerts')).data })

  const upcoming = (query.data ?? []).filter(isUpcoming).sort((a, b) => a.date.localeCompare(b.date))
  const past = (query.data ?? []).filter((concert) => !isUpcoming(concert))

  return (
    <>
      <PageHeader
        title="Concerts"
        description="Les dates de tournée affichées dans l’agenda du site."
        actions={
          <Link to="/concerts/nouveau" className="btn btn-primary">
            <LuPlus aria-hidden /> Annoncer un concert
          </Link>
        }
      />

      {query.isPending ? (
        <LoadingBlock rows={5} />
      ) : query.isError ? (
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          icon={<LuCalendarDays aria-hidden />}
          title="Aucun concert annoncé"
          action={
            <Link to="/concerts/nouveau" className="btn btn-primary">
              <LuPlus aria-hidden /> Annoncer un concert
            </Link>
          }
        >
          Ajoutez la date, le lieu et le lien de la billetterie : le concert apparaît aussitôt dans l’agenda.
        </EmptyState>
      ) : (
        <div className="stack-lg">
          <section>
            <h2 className="section-title">À venir</h2>
            {upcoming.length === 0 ? (
              <p className="muted">Aucun concert à venir.</p>
            ) : (
              <ul className="list">
                {upcoming.map((concert) => (
                  <ConcertRow key={concert.id} concert={concert} />
                ))}
              </ul>
            )}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="section-title">Passés</h2>
              <ul className="list list-muted">
                {past.map((concert) => (
                  <ConcertRow key={concert.id} concert={concert} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  )
}
