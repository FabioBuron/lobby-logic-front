'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useAuth } from '@clerk/nextjs'
import { usePathname, useRouter } from 'next/navigation'
import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import SidebarContent from './SidebarContent'
import NotificationsPanel from './NotificationsPanel'
import { IconMenu, IconClose, IconBell } from './LayoutIcons'

export default function DashboardClient({ 
  children,
  modal 
}: { 
  children: React.ReactNode
  modal?: React.ReactNode 
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  const pathname = usePathname()
  
  const { isLoaded, isSignedIn } = useAuth()
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const serverUnreadCount = useQuery(api.alerts.unreadCount, isLoaded && isSignedIn ? {} : 'skip')
  const unreadCount = serverUnreadCount ?? 0
  // Cerrar sidebar al cambiar de ruta (móvil)
  useEffect(() => {
    setIsSidebarOpen(false)
  }, [pathname])

  return (
    <div className="dashboard-layout" style={{ 
      display: 'flex', 
      minHeight: '100vh',
      backgroundColor: 'var(--color-canvas)',
      color: 'var(--color-ink)'
    }}>
      {/* Sidebar - Escritorio */}
      <aside style={{
        width: '280px',
        borderRight: '1px solid var(--color-hairline)',
        backgroundColor: 'var(--color-canvas)',
        display: 'flex',
        flexDirection: 'column',
        position: 'fixed',
        top: 0, bottom: 0, left: 0,
        zIndex: 50,
      }} className="desktop-only">
        <SidebarContent 
          games={games} 
          currentPath={pathname} 
          activeGameId={pathname.startsWith('/games/') ? pathname.split('/')[2] : null} 
        />
      </aside>

      {/* Sidebar - Móvil (Overlay) */}
      {isSidebarOpen && (
        <div 
          className="mobile-overlay"
          onClick={() => setIsSidebarOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.4)',
            backdropFilter: 'blur(4px)',
            zIndex: 100,
          }}
        />
      )}
      
      <aside style={{
        width: '280px',
        backgroundColor: 'var(--color-canvas)',
        position: 'fixed',
        top: 0, bottom: 0, left: isSidebarOpen ? 0 : '-280px',
        zIndex: 101,
        transition: 'left 0.3s ease',
        boxShadow: isSidebarOpen ? '20px 0 50px rgba(0,0,0,0.1)' : 'none',
      }} className="mobile-only">
        <div style={{ position: 'absolute', top: 16, right: 16 }}>
          <button onClick={() => setIsSidebarOpen(false)} className="btn btn-icon">
            <IconClose />
          </button>
        </div>
        <SidebarContent 
          games={games} 
          currentPath={pathname} 
          activeGameId={pathname.startsWith('/games/') ? pathname.split('/')[2] : null} 
          onNavClick={() => setIsSidebarOpen(false)}
        />
      </aside>

      {/* Main Content */}
      <div style={{ 
        flex: 1, 
        marginLeft: '280px',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0, // Evita que flex items desborden
      }} className="main-wrapper">
        
        {/* Top Header (Móvil & Global Actions) */}
        <header style={{
          height: '64px',
          padding: '0 var(--space-lg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--color-hairline-soft)',
          position: 'sticky',
          top: 0,
          backgroundColor: 'rgba(250, 249, 245, 0.8)',
          backdropFilter: 'blur(8px)',
          zIndex: 40,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
            <button 
              className="btn btn-icon mobile-only" 
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Abrir menú"
              style={{ display: 'none' }}
            >
              <IconMenu />
            </button>
            
            <Link href="/" style={{ textDecoration: 'none', color: 'inherit' }} className="mobile-only">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ 
                  height: 24, 
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Image 
                    src="/logo.svg" 
                    alt="L" 
                    width={20} 
                    height={24} 
                    style={{ imageRendering: 'pixelated', shapeRendering: 'crispEdges' } as any}
                  />
                </div>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 400 }}>Lobby Logic</span>
              </div>
            </Link>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
            {/* Notificaciones */}
            <div style={{ position: 'relative' }}>
              <button 
                className="btn btn-icon" 
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                style={{ position: 'relative' }}
              >
                <IconBell />
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute',
                    top: 6, right: 6,
                    width: 8, height: 8,
                    backgroundColor: 'var(--color-primary)',
                    borderRadius: '50%',
                    border: '2px solid var(--color-canvas)',
                  }} />
                )}
              </button>

              {isNotificationsOpen && (
                <>
                  <div 
                    style={{ position: 'fixed', inset: 0, zIndex: 60 }} 
                    onClick={() => setIsNotificationsOpen(false)} 
                  />
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    width: '320px',
                    maxHeight: '480px',
                    backgroundColor: 'var(--color-canvas)',
                    border: '1px solid var(--color-hairline)',
                    borderRadius: 'var(--rounded-lg)',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.1)',
                    zIndex: 61,
                    overflow: 'hidden',
                  }}>
                    <NotificationsPanel onClose={() => setIsNotificationsOpen(false)} games={games} />
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main style={{ padding: 'var(--space-xl)', flex: 1 }}>
          {children}
        </main>
      </div>

      {modal}

      <style jsx global>{`
        @media (max-width: 1024px) {
          .desktop-only { display: none !important; }
          .main-wrapper { margin-left: 0 !important; }
          .mobile-only { display: flex !important; }
          .mobile-overlay {
            display: block !important;
          }
          header .btn[aria-label="Abrir menú"] {
            display: flex !important;
          }
        }
      `}</style>
    </div>
  )
}
