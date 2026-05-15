'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { IconClose } from './layout/LayoutIcons'

export default function Modal({ children }: { children: React.ReactNode }) {
  const { back } = useRouter()
  const overlayRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') back()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [back])

  return (
    <div
      ref={overlayRef}
      onClick={(e) => {
        if (e.target === overlayRef.current) back()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(20,20,19,0.7)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--space-md)',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        ref={contentRef}
        style={{
          backgroundColor: 'var(--color-canvas)',
          borderRadius: 'var(--rounded-xl)',
          width: '100%',
          maxWidth: 640,
          maxHeight: '90vh',
          overflowY: 'auto',
          position: 'relative',
          boxShadow: '0 20px 48px rgba(0,0,0,0.2)',
          padding: 'var(--space-xl)',
          animation: 'modalFadeIn 200ms ease-out',
        }}
      >
        <button
          onClick={() => back()}
          className="btn btn-ghost btn-sm"
          style={{
            position: 'absolute',
            top: 'var(--space-sm)',
            right: 'var(--space-sm)',
            padding: 8,
          }}
          aria-label="Cerrar"
        >
          <IconClose size={20} />
        </button>
        {children}
      </div>

      <style>{`
        @keyframes modalFadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
