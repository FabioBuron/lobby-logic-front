'use client'

import { useState, useEffect } from 'react'
import { UserProfile } from '@clerk/nextjs'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { Language } from '@/lib/i18n/translations'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, Globe } from 'lucide-react'

export default function GlobalSettingsPage() {
  const { language: globalLang, setLanguage: setGlobalLang, t } = useTranslation()
  const [localLang, setLocalLang] = useState<Language>(globalLang)
  const [isSaving, setIsSaving] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)

  // Sincronizar local con global cuando cambie el contexto
  useEffect(() => {
    setLocalLang(globalLang)
  }, [globalLang])

  const handleSave = (newLang: Language) => {
    if (newLang === globalLang) return
    
    setLocalLang(newLang)
    setIsSaving(true)
    
    // Guardar en el contexto global
    setGlobalLang(newLang)
    
    // Simular guardado para feedback visual
    setTimeout(() => {
      setIsSaving(false)
      setShowSuccess(true)
      setTimeout(() => setShowSuccess(false), 3000)
    }, 400)
  }

  return (
    <div className="animate-fade-in" style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      gap: 'var(--space-xl)',
      maxWidth: '1000px',
      margin: '0 auto',
      width: '100%'
    }}>
      {/* Header */}
      <header style={{ marginBottom: 'var(--space-md)' }}>
        <p className="text-eyebrow" style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-xs)' }}>
          {t('account_settings')}
        </p>
        <h1 className="text-display-md" style={{ color: 'var(--color-ink)', marginBottom: 'var(--space-xs)' }}>
          {t('global_settings')}
        </h1>
        <div style={{ height: '2px', width: '48px', backgroundColor: 'var(--color-primary)', borderRadius: 'var(--rounded-full)' }} />
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
        {/* Sección de Idioma */}
        <section className="card" style={{ borderStyle: 'dashed' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
            <div style={{ flex: '1 1 400px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 'var(--space-xs)' }}>
                <Globe size={18} style={{ color: 'var(--color-muted)' }} />
                <h3 className="text-title-sm">{t('interface_language')}</h3>
              </div>
              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                {t('language_description')}
              </p>
            </div>

            <div style={{ 
              display: 'flex', 
              backgroundColor: 'var(--color-surface-soft)', 
              padding: '4px', 
              borderRadius: 'var(--rounded-lg)',
              border: '1px solid var(--color-hairline)',
              position: 'relative'
            }}>
              <LanguageOption 
                label="Español" 
                flag="🇪🇸" 
                active={localLang === 'es'} 
                onClick={() => handleSave('es')} 
              />
              <LanguageOption 
                label="English" 
                flag="🇺🇸" 
                active={localLang === 'en'} 
                onClick={() => handleSave('en')} 
              />
            </div>
          </div>
          
          <AnimatePresence>
            {showSuccess && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                style={{ overflow: 'hidden' }}
              >
                <div style={{ 
                  marginTop: 'var(--space-md)', 
                  paddingTop: 'var(--space-md)', 
                  borderTop: '1px solid var(--color-hairline-soft)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-xs)',
                  color: 'var(--color-success)'
                }}>
                  <Check size={16} strokeWidth={3} />
                  <span className="text-caption" style={{ fontWeight: 600 }}>{t('success_saved')}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Sección de Perfil (Clerk) */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div>
            <h3 className="text-title-md" style={{ color: 'var(--color-ink)' }}>{t('user_profile')}</h3>
            <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
              {t('profile_description')}
            </p>
          </div>
          
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <UserProfile 
              routing="hash"
              appearance={{
                variables: {
                  colorPrimary: '#cc785c', 
                  colorText: '#2d2d2d',
                  colorTextSecondary: '#6c6a64',
                  colorBackground: '#faf9f5', // --color-canvas
                  fontFamily: 'var(--font-sans)',
                  borderRadius: 'var(--rounded-md)',
                  colorInputBackground: '#faf9f5',
                  colorInputText: '#2d2d2d',
                },
                elements: {
                  rootBox: { 
                    width: '100%', 
                    maxWidth: 'none',
                    boxShadow: 'none',
                  },
                  card: { 
                    width: '100%', 
                    maxWidth: 'none',
                    boxShadow: 'none', 
                    padding: 0,
                    backgroundColor: 'transparent',
                    border: 'none',
                  },
                  navbar: { display: 'none' },
                  pageScrollBox: { 
                    padding: 'var(--space-lg)',
                    width: '100%',
                    maxWidth: 'none',
                  },
                  headerTitle: { 
                    fontFamily: 'var(--font-display)', 
                    color: 'var(--color-ink)',
                    fontSize: '1.25rem',
                    fontWeight: 400,
                    letterSpacing: '-0.02em',
                  },
                  headerSubtitle: { 
                    fontFamily: 'var(--font-sans)', 
                    color: 'var(--color-muted)',
                    fontSize: '0.875rem',
                  },
                  profileSection: {
                    borderBottom: '1px solid var(--color-hairline-soft)',
                    paddingBottom: 'var(--space-lg)',
                    marginBottom: 'var(--space-lg)',
                  },
                  profileSectionItem: {
                    justifyContent: 'flex-start',
                    gap: 'var(--space-md)',
                  },
                  profileSectionTitleText: { 
                    fontFamily: 'var(--font-mono)', 
                    fontWeight: 600,
                    fontSize: '11px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--color-muted)',
                  },
                  profileSectionPrimaryButton: {
                    color: 'var(--color-primary)',
                    fontSize: '14px',
                    fontWeight: 500,
                    '&:hover': {
                      backgroundColor: 'rgba(204,120,92,0.05)',
                    }
                  },
                  profileSectionAction: {
                    color: 'var(--color-primary)',
                  },
                  formButtonPrimary: {
                    backgroundColor: 'var(--color-primary)',
                    color: 'var(--color-on-primary)',
                    textTransform: 'none',
                    fontSize: '14px',
                    fontWeight: 500,
                    fontFamily: 'var(--font-sans)',
                    borderRadius: 'var(--rounded-md)',
                    padding: '10px 20px',
                    '&:hover': {
                      backgroundColor: 'var(--color-primary-active)',
                    }
                  },
                  formFieldInput: {
                    borderRadius: 'var(--rounded-md)',
                    border: '1px solid var(--color-hairline)',
                    backgroundColor: 'var(--color-canvas)',
                    fontSize: '14px',
                    '&:focus': {
                      borderColor: 'var(--color-primary)',
                      boxShadow: '0 0 0 2px rgba(204,120,92,0.1)',
                    }
                  },
                  userPreviewMainIdentifier: {
                    fontFamily: 'var(--font-display)',
                    fontWeight: 500,
                    fontSize: '1rem',
                  },
                  breadcrumbs: { display: 'none' },
                  badge: {
                    backgroundColor: 'var(--color-surface-soft)',
                    color: 'var(--color-muted)',
                    border: '1px solid var(--color-hairline)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    textTransform: 'uppercase',
                  },
                  accordionTriggerButton: {
                    '&:hover': {
                      backgroundColor: 'rgba(0,0,0,0.02)',
                    }
                  },
                  profilePage__danger: {
                    backgroundColor: 'rgba(198, 69, 69, 0.03)',
                    border: '1px solid rgba(198, 69, 69, 0.1)',
                  }
                }
              }}
            />
          </div>
        </section>
      </div>
    </div>
  )
}

function LanguageOption({ label, flag, active, onClick }: { label: string, flag: string, active: boolean, onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 16px',
        borderRadius: 'var(--rounded-md)',
        border: 'none',
        backgroundColor: active ? 'var(--color-canvas)' : 'transparent',
        color: active ? 'var(--color-ink)' : 'var(--color-muted)',
        fontWeight: active ? 600 : 400,
        fontSize: '14px',
        cursor: 'pointer',
        transition: 'all var(--transition-fast) var(--ease-out)',
        boxShadow: active ? '0 1px 3px rgba(0,0,0,0.05), 0 1px 2px rgba(0,0,0,0.1)' : 'none',
      }}
    >
      <span style={{ fontSize: '16px' }}>{flag}</span>
      {label}
    </button>
  )
}
