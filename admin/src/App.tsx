import { ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, useLocation, useParams, useRouteError } from 'react-router-dom'
import { SessionProvider, useSession } from './auth/session'
import { AppShell } from './components/AppShell'
import { ConfirmProvider } from './components/Dialog'
import { ErrorBlock, Spinner } from './components/Page'
import { PlayerProvider } from './components/Player'
import { ToastProvider } from './components/Toast'
import AccountPage from './pages/AccountPage'
import AlbumEditorPage from './pages/albums/AlbumEditorPage'
import AlbumsPage from './pages/albums/AlbumsPage'
import ConcertEditorPage from './pages/concerts/ConcertEditorPage'
import ConcertsPage from './pages/concerts/ConcertsPage'
import DashboardPage from './pages/DashboardPage'
import GalleryPage from './pages/gallery/GalleryPage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import PasswordSetupPage from './pages/PasswordSetupPage'
import PostEditorPage from './pages/posts/PostEditorPage'
import PostsPage from './pages/posts/PostsPage'
import ProfilePage from './pages/ProfilePage'
import SongEditorPage from './pages/songs/SongEditorPage'
import SongsPage from './pages/songs/SongsPage'

function FullPage({ children }: { children: ReactNode }) {
  return <div className="full-page">{children}</div>
}

function RequireSession({ children }: { children: ReactNode }) {
  const { status, user, expired, retry } = useSession()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <FullPage>
        <Spinner label="Ouverture de l’espace artiste" />
      </FullPage>
    )
  }
  if (status === 'error') {
    return (
      <FullPage>
        <ErrorBlock message="Le serveur ne répond pas pour le moment. Vérifiez votre connexion puis réessayez." onRetry={retry} />
      </FullPage>
    )
  }
  if (status === 'anonymous') {
    return <Navigate to="/connexion" replace state={{ from: location.pathname + location.search, expired }} />
  }
  if (user?.mustChangePassword) return <PasswordSetupPage />
  return <>{children}</>
}

function RouteError() {
  const error = useRouteError()
  console.error(error)
  return (
    <FullPage>
      <ErrorBlock
        message="Cette page n’a pas pu s’afficher. Rechargez la page ; si le problème continue, revenez à l’accueil."
        onRetry={() => window.location.reload()}
      />
    </FullPage>
  )
}

// Remount editors when the id changes, so the form starts from the right item.
const keyed = (Editor: (props: { id?: string }) => JSX.Element) =>
  function KeyedEditor() {
    const { id } = useParams()
    return <Editor key={id ?? 'new'} id={id} />
  }

const SongEditor = keyed(SongEditorPage)
const AlbumEditor = keyed(AlbumEditorPage)
const ConcertEditor = keyed(ConcertEditorPage)
const PostEditor = keyed(PostEditorPage)

const router = createBrowserRouter(
  [
    { path: '/connexion', element: <LoginPage />, errorElement: <RouteError /> },
    {
      path: '/',
      element: (
        <RequireSession>
          <AppShell />
        </RequireSession>
      ),
      errorElement: <RouteError />,
      children: [
        { index: true, element: <DashboardPage /> },
        { path: 'titres', element: <SongsPage /> },
        { path: 'titres/nouveau', element: <SongEditor /> },
        { path: 'titres/:id', element: <SongEditor /> },
        { path: 'albums', element: <AlbumsPage /> },
        { path: 'albums/nouveau', element: <AlbumEditor /> },
        { path: 'albums/:id', element: <AlbumEditor /> },
        { path: 'biographie', element: <ProfilePage /> },
        { path: 'galerie', element: <GalleryPage /> },
        { path: 'concerts', element: <ConcertsPage /> },
        { path: 'concerts/nouveau', element: <ConcertEditor /> },
        { path: 'concerts/:id', element: <ConcertEditor /> },
        { path: 'actualites', element: <PostsPage /> },
        { path: 'actualites/nouveau', element: <PostEditor /> },
        { path: 'actualites/:id', element: <PostEditor /> },
        { path: 'compte', element: <AccountPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: '/admin' }
)

export default function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <ConfirmProvider>
          <PlayerProvider>
            <RouterProvider router={router} />
          </PlayerProvider>
        </ConfirmProvider>
      </ToastProvider>
    </SessionProvider>
  )
}
