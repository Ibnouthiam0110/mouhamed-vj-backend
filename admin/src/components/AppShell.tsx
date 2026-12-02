import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router-dom'
import {
  LuCalendarDays,
  LuDisc3,
  LuExternalLink,
  LuHouse,
  LuImages,
  LuLogOut,
  LuMenu,
  LuMusic,
  LuNewspaper,
  LuSettings,
  LuUserRound,
  LuX,
} from 'react-icons/lu'
import { useSession } from '../auth/session'
import { usePlayer } from './Player'

const NAVIGATION = [
  { items: [{ to: '/', label: 'Accueil', icon: LuHouse, end: true }] },
  {
    title: 'Musique',
    items: [
      { to: '/titres', label: 'Titres', icon: LuMusic },
      { to: '/albums', label: 'Albums', icon: LuDisc3 },
    ],
  },
  {
    title: 'Contenus du site',
    items: [
      { to: '/biographie', label: 'Biographie', icon: LuUserRound },
      { to: '/galerie', label: 'Galerie', icon: LuImages },
      { to: '/concerts', label: 'Concerts', icon: LuCalendarDays },
      { to: '/actualites', label: 'Actualités', icon: LuNewspaper },
    ],
  },
]

// Below this width the navigation becomes a panel opened from the top bar (see layout.css).
const COMPACT_SCREEN = '(max-width: 900px)'

export function AppShell() {
  const { user, config, signOut } = useSession()
  const player = usePlayer()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const firstPage = useRef(true)

  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    if (sidebar.current?.contains(document.activeElement)) menuButton.current?.focus()
  }, [])

  // New page: close the menu and bring keyboard focus to the page content,
  // unless the page has already focused one of its own fields.
  useEffect(() => {
    setMenuOpen(false)
    if (firstPage.current) {
      firstPage.current = false
      return
    }
    const main = document.getElementById('contenu')
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true })
  }, [location.pathname])

  // While the menu is open: the page behind does not scroll, Escape closes it
  // and the keyboard stays inside the menu.
  useEffect(() => {
    if (!menuOpen) return
    closeButton.current?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu()
        return
      }
      if (event.key !== 'Tab' || !sidebar.current) return
      const items = sidebar.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, closeMenu])

  // The menu panel only exists on small screens: close it if the window gets wider.
  useEffect(() => {
    const query = window.matchMedia(COMPACT_SCREEN)
    const onChange = () => {
      if (!query.matches) setMenuOpen(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const handleSignOut = async () => {
    player.stop()
    await signOut()
    navigate('/connexion', { replace: true })
  }

  const displayName = user?.name || user?.email

  return (
    <div className={`shell${menuOpen ? ' nav-open' : ''}`}>
      <a href="#contenu" className="skip-link">
        Aller au contenu
      </a>

      <header className="topbar">
        <button
          type="button"
          ref={menuButton}
          className="topbar-button"
          onClick={() => setMenuOpen(true)}
          aria-label="Ouvrir le menu"
          aria-expanded={menuOpen}
          aria-controls="navigation"
        >
          <LuMenu aria-hidden />
        </button>
        <NavLink to="/" className="topbar-brand" aria-label="Accueil de l’espace artiste">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
          <span>Espace artiste</span>
        </NavLink>
        <a href={config.siteUrl} target="_blank" rel="noopener noreferrer" className="topbar-button" aria-label="Voir le site (nouvel onglet)">
          <LuExternalLink aria-hidden />
        </a>
      </header>

      <div className="scrim" onClick={closeMenu} aria-hidden />

      <aside
        className="sidebar"
        id="navigation"
        ref={sidebar}
        aria-label="Navigation principale"
        onClick={(event) => {
          // A link chosen in the menu closes it, even when the page asks to confirm leaving.
          if ((event.target as HTMLElement).closest('a')) setMenuOpen(false)
        }}
      >
        <div className="sidebar-top">
          <NavLink to="/" className="brand">
            <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="brand-logo" />
            <span className="brand-text">
              <span className="brand-name">Mouhamed VJ</span>
              <span className="brand-sub">Espace artiste</span>
            </span>
          </NavLink>
          <button type="button" ref={closeButton} className="sidebar-close" onClick={closeMenu} aria-label="Fermer le menu">
            <LuX aria-hidden />
          </button>
        </div>

        <nav className="nav">
          {NAVIGATION.map((group, index) => (
            <div className="nav-group" key={index}>
              {group.title && <p className="nav-group-title">{group.title}</p>}
              <ul>
                {group.items.map(({ to, label, icon: Icon, ...rest }) => (
                  <li key={to}>
                    <NavLink to={to} end={'end' in rest ? rest.end : false} className="nav-link">
                      <Icon aria-hidden />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <a href={config.siteUrl} target="_blank" rel="noopener noreferrer" className="nav-link">
            <LuExternalLink aria-hidden />
            Voir le site
          </a>
          <NavLink to="/compte" className="nav-link">
            <LuSettings aria-hidden />
            Mon compte
          </NavLink>
          <div className="sidebar-user">
            <span className="sidebar-user-name" title={user?.email}>
              {displayName}
            </span>
            <button type="button" className="sidebar-logout" onClick={handleSignOut}>
              <LuLogOut aria-hidden />
              Se déconnecter
            </button>
          </div>
        </div>
      </aside>

      <main className="main" id="contenu" tabIndex={-1}>
        {/* Keyed by address so each page fades in when it opens */}
        <div className="content page-enter" key={location.pathname}>
          <Outlet />
        </div>
      </main>

      {/* Each new page opens at the top; Back returns to where the list was left */}
      <ScrollRestoration />
    </div>
  )
}
