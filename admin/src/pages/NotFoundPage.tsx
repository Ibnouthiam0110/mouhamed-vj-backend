import { Link } from 'react-router-dom'
import { EmptyState, PageHeader } from '../components/Page'

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page introuvable" />
      <EmptyState
        title="Cette adresse ne correspond à aucune page de l’espace artiste."
        action={
          <Link to="/" className="btn btn-primary">
            Revenir à l’accueil
          </Link>
        }
      />
    </>
  )
}
