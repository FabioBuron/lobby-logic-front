'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useClerk } from '@clerk/nextjs'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { 
  IconGrid, 
  IconLogout 
} from './LayoutIcons'

interface SidebarContentProps {
  games: Array<{ _id: string; name: string; slug: string; active: boolean }> | undefined
  activeGameId?: string | null
  currentPath: string
  onNavClick?: () => void
}

export default function SidebarContent({
  games,
  currentPath,
  onNavClick,
}: SidebarContentProps) {
  const { signOut } = useClerk()
  const { t, isLoaded } = useTranslation()
  const { push } = useRouter()

  async function handleSignOut() {
    await signOut()
    push('/login')
  }

  if (!isLoaded) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: 'var(--space-lg) var(--space-sm)' }}>
      {/* Logo */}
      <div style={{ padding: '0 var(--space-sm)', marginBottom: 'var(--space-xl)' }}>
        <Link href="/" onClick={onNavClick} style={{ textDecoration: 'none', display: 'block' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <div style={{
              height: 32,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <Image 
                src="/logo.svg" 
                alt="Lobby Logic" 
                width={26.6} 
                height={32} 
                style={{ imageRendering: 'pixelated', shapeRendering: 'crispEdges' } as any}
              />
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 400, color: 'var(--color-ink)', lineHeight: 1.1 }}>
                Lobby Logic
              </div>
              <div className="text-section-ribbon" style={{ color: 'var(--color-muted)', marginTop: 2 }}>
                Analytics
              </div>
            </div>
          </div>
        </Link>
      </div>

      {/* Nav principal */}
      <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        {/* Dashboard */}
        <div className="sidebar-section-label">{t('principal')}</div>
        <Link
          href="/"
          onClick={onNavClick}
          className={`sidebar-nav-item ${currentPath === '/' ? 'active' : ''}`}
          style={{ textDecoration: 'none' }}
        >
          <IconGrid size={15} />
          <span>{t('my_games')}</span>
        </Link>

        {/* Juegos */}
        {games && games.length > 0 && (
          <>
            <div className="sidebar-section-label">{t('games')}</div>
            {games.map((game) => {
              const base = `/games/${game._id}`
              const active = currentPath.startsWith(base)
              return (
                <div key={game._id}>
                  <Link
                    href={base}
                    onClick={onNavClick}
                    className={`sidebar-nav-item ${active ? 'active' : ''}`}
                    style={{ textDecoration: 'none' }}
                  >
                    <div style={{
                      width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                      backgroundColor: game.active ? 'var(--color-success)' : 'var(--color-muted-soft)',
                    }} />
                    <span style={{
                      flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>{game.name}</span>
                  </Link>

                  {/* Sub-nav — visible solo cuando el juego está activo */}
                  {active && (
                    <div style={{ paddingLeft: 'var(--space-lg)', marginTop: 2 }}>
                      {[
                        { href: base, label: t('overview'), exact: true },
                        { href: `${base}/feed`, label: t('messages'), exact: false },
                        { href: `${base}/search`, label: t('search'), exact: false },
                        { href: `${base}/insights`, label: t('insights'), exact: false },
                        { href: `${base}/alerts`, label: t('alerts'), exact: false },
                        { href: `${base}/review`, label: t('review'), exact: false },
                        { href: `${base}/settings`, label: t('settings'), exact: false },
                      ].map(({ href, label, exact }) => {
                        const subActive = exact
                          ? currentPath === href
                          : currentPath.startsWith(href)
                        return (
                          <Link
                            key={href}
                            href={href}
                            onClick={onNavClick}
                            className={`sidebar-nav-item ${subActive ? 'active' : ''}`}
                            style={{ textDecoration: 'none', fontSize: 13 }}
                          >
                            <span>{label}</span>
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </>
        )}
      </nav>

      {/* Footer de sidebar — settings & logout */}
      <div style={{
        borderTop: '1px solid var(--color-hairline)',
        paddingTop: 'var(--space-md)',
        marginTop: 'var(--space-md)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}>
        {/* Añadir juego (ahora fijo en footer) */}
        <Link
          href="/games/new"
          onClick={onNavClick}
          className="btn-sidebar-action"
        >
          <span style={{ fontSize: 16, lineHeight: 1 }}>+</span>
          <span>{t('add_game')}</span>
        </Link>

        <Link
          href="/settings"
          onClick={onNavClick}
          className={`sidebar-nav-item ${currentPath === '/settings' ? 'active' : ''}`}
          style={{ textDecoration: 'none', color: 'var(--color-muted)', width: '100%' }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
          <span>{t('settings')}</span>
        </Link>
        <button
          onClick={handleSignOut}
          className="sidebar-nav-item"
          style={{ color: 'var(--color-muted)', width: '100%' }}
        >
          <IconLogout size={15} />
          <span>{t('logout')}</span>
        </button>
      </div>
    </div>
  )
}
