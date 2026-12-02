import { ReactNode, useMemo } from 'react'

// Bar heights for the level meter, fixed so the picture is the same on every visit.
const levels = (count: number) => {
  let seed = 7
  return Array.from({ length: count }, (_, index) => {
    seed = (seed * 9301 + 49297) % 233280
    const wave = Math.sin(index / 3.2) * 0.25 + 0.55
    return Math.round(Math.min(1, Math.max(0.12, wave + (seed / 233280 - 0.5) * 0.5)) * 100)
  })
}

// Screens shown before entering the admin: sign-in and choice of a personal password.
export function AuthLayout({ children }: { children: ReactNode }) {
  const bars = useMemo(() => levels(48), [])
  const logo = `${import.meta.env.BASE_URL}logo.png`

  return (
    <div className="login">
      <section className="login-stage" aria-hidden>
        <img src={logo} alt="" className="login-logo" />
        <div className="login-wordmark">
          <p className="login-name">
            Mouhamed
            <br />
            VJ
          </p>
          <p className="login-subtitle">Espace artiste</p>
        </div>
        <div className="login-meter">
          {bars.map((height, index) => (
            <span key={index} style={{ height: `${height}%`, animationDelay: `${index * 18}ms` }} />
          ))}
        </div>
      </section>

      <section className="login-panel">
        <div className="login-box">{children}</div>
      </section>
    </div>
  )
}
