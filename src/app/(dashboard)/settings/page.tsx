'use client'

import { useState, useEffect } from 'react'
import { UserProfile, useClerk } from '@clerk/nextjs'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { Language } from '@/lib/i18n/translations'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, Globe, Trash2, AlertTriangle } from 'lucide-react'

export default function GlobalSettingsPage() {
  const { language: globalLang, setLanguage: setGlobalLang, t } = useTranslation()
  const { signOut } = useClerk()
  const [localLang, setLocalLang] = useState<Language>(globalLang)
  const [isSaving, setIsSaving] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)

  // Pestaña activa
  type SettingsTab = 'profile' | 'language' | 'danger'
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile')

  // Estados para eliminar cuenta
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const handleDeleteAccount = async () => {
    const requiredText = globalLang === 'es' ? 'ELIMINAR' : 'DELETE'
    if (confirmText.trim().toUpperCase() !== requiredText) return

    setIsDeleting(true)
    setDeleteError(null)

    try {
      const response = await fetch('/api/user/delete', {
        method: 'POST',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || t('delete_account_error'))
      }

      // Cerrar sesión en el cliente para limpiar cookies e invalidar estado
      await signOut()

      // Redirigir al inicio después de eliminar la cuenta
      window.location.href = '/'
    } catch (err: any) {
      console.error('Error al eliminar la cuenta:', err)
      setDeleteError(err.message || t('delete_account_error'))
      setIsDeleting(false)
    }
  }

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

      {/* Tabs */}
      <div className="tab-list" style={{ display: 'flex', gap: 'var(--space-xs)', marginBottom: 'var(--space-xs)' }}>
        <button
          onClick={() => setActiveTab('profile')}
          className={`tab-item ${activeTab === 'profile' ? 'active' : ''}`}
          style={{
            background: 'none',
            border: 'none',
            outline: 'none',
            cursor: 'pointer',
            padding: '12px 16px',
            fontSize: '14px',
            fontWeight: 500,
            color: activeTab === 'profile' ? 'var(--color-ink)' : 'var(--color-muted)',
            borderBottom: activeTab === 'profile' ? '2px solid var(--color-primary)' : '2px solid transparent',
            transition: 'all var(--transition-fast) var(--ease-out)',
          }}
        >
          {t('user_profile')}
        </button>
        <button
          onClick={() => setActiveTab('language')}
          className={`tab-item ${activeTab === 'language' ? 'active' : ''}`}
          style={{
            background: 'none',
            border: 'none',
            outline: 'none',
            cursor: 'pointer',
            padding: '12px 16px',
            fontSize: '14px',
            fontWeight: 500,
            color: activeTab === 'language' ? 'var(--color-ink)' : 'var(--color-muted)',
            borderBottom: activeTab === 'language' ? '2px solid var(--color-primary)' : '2px solid transparent',
            transition: 'all var(--transition-fast) var(--ease-out)',
          }}
        >
          {t('interface_language')}
        </button>
        <button
          onClick={() => setActiveTab('danger')}
          className={`tab-item ${activeTab === 'danger' ? 'active' : ''}`}
          style={{
            background: 'none',
            border: 'none',
            outline: 'none',
            cursor: 'pointer',
            padding: '12px 16px',
            fontSize: '14px',
            fontWeight: 500,
            color: activeTab === 'danger' ? 'var(--color-error)' : 'var(--color-muted)',
            borderBottom: activeTab === 'danger' ? '2px solid var(--color-error)' : '2px solid transparent',
            transition: 'all var(--transition-fast) var(--ease-out)',
          }}
        >
          {t('delete_account')}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
        {/* Pestaña: Perfil de Usuario */}
        {activeTab === 'profile' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }} className="animate-fade-in">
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
                    colorPrimary: 'var(--color-primary)', 
                    colorText: 'var(--color-ink)',
                    colorTextSecondary: 'var(--color-muted)',
                    colorBackground: 'var(--color-canvas)', 
                    fontFamily: 'var(--font-sans)',
                    borderRadius: 'var(--rounded-md)',
                    colorInputBackground: 'var(--color-canvas)',
                    colorInputText: 'var(--color-ink)',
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
                      color: 'var(--color-ink)',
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
        )}

        {/* Pestaña: Idioma */}
        {activeTab === 'language' && (
          <section className="card animate-fade-in" style={{ borderStyle: 'dashed' }}>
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
        )}

        {/* Pestaña: Zona de Peligro */}
        {activeTab === 'danger' && (
          <section className="card animate-fade-in" style={{ 
            border: '1px dashed var(--color-error)', 
            backgroundColor: 'rgba(198, 69, 69, 0.01)',
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center',
            textAlign: 'center',
            gap: 'var(--space-lg)',
            padding: 'var(--space-xl) var(--space-lg)',
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-md)', maxWidth: '600px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', color: 'var(--color-error)' }}>
                <Trash2 size={24} />
                <h3 className="text-title-lg" style={{ color: 'var(--color-error)', fontWeight: 600 }}>{t('delete_account')}</h3>
              </div>
              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                {t('delete_account_description')}
              </p>

              {/* Caja de advertencia estructurada (Mejora de UX) */}
              <div style={{ 
                textAlign: 'left', 
                backgroundColor: 'rgba(198, 69, 69, 0.03)', 
                border: '1px solid rgba(198, 69, 69, 0.08)', 
                borderRadius: 'var(--rounded-md)',
                padding: 'var(--space-md) var(--space-lg)',
                marginTop: 'var(--space-xs)',
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-xs)',
              }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px', color: 'var(--color-body)' }}>
                  <span style={{ color: 'var(--color-error)', fontWeight: 'bold' }}>•</span>
                  {globalLang === 'es' ? (
                    <span><strong>Acción irreversible:</strong> No podrás recuperar el acceso a tu cuenta ni restaurar tus datos en el futuro.</span>
                  ) : (
                    <span><strong>Irreversible action:</strong> You won't be able to recover account access or restore your data in the future.</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px', color: 'var(--color-body)' }}>
                  <span style={{ color: 'var(--color-error)', fontWeight: 'bold' }}>•</span>
                  {globalLang === 'es' ? (
                    <span><strong>Pérdida de datos:</strong> Se eliminarán permanentemente todos tus juegos monitorizados, configuraciones de scrapers y alertas activas.</span>
                  ) : (
                    <span><strong>Data loss:</strong> All your monitored games, scraper settings, and active alerts will be permanently deleted.</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px', color: 'var(--color-body)' }}>
                  <span style={{ color: 'var(--color-error)', fontWeight: 'bold' }}>•</span>
                  {globalLang === 'es' ? (
                    <span><strong>Historial purgado:</strong> Todos los mensajes de feedback recopilados e insights generados serán borrados de nuestros servidores.</span>
                  ) : (
                    <span><strong>History purged:</strong> All collected feedback messages and generated insights will be wiped from our servers.</span>
                  )}
                </div>
              </div>
            </div>
            
            <button
              onClick={() => setShowDeleteModal(true)}
              style={{
                backgroundColor: 'transparent',
                border: '1px solid var(--color-error)',
                color: 'var(--color-error)',
                padding: '12px 24px',
                borderRadius: 'var(--rounded-md)',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all var(--transition-fast) var(--ease-out)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--color-error)'
                e.currentTarget.style.color = '#ffffff'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent'
                e.currentTarget.style.color = 'var(--color-error)'
              }}
            >
              <Trash2 size={16} />
              {t('delete_account_button')}
            </button>
          </section>
        )}
      </div>

      {/* Modal de Confirmación de Eliminación */}
      <AnimatePresence>
        {showDeleteModal && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.4)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 'var(--space-md)',
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-hairline)',
                borderRadius: 'var(--rounded-lg)',
                padding: 'var(--space-lg)',
                maxWidth: '480px',
                width: '100%',
                boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-md)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', color: 'var(--color-error)' }}>
                <AlertTriangle size={24} />
                <h2 className="text-title-md" style={{ color: 'var(--color-error)' }}>
                  {t('delete_account_confirm_title')}
                </h2>
              </div>

              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                {t('delete_account_confirm_description')}
              </p>

              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={t('delete_account_confirm_placeholder')}
                disabled={isDeleting}
                autoFocus
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 'var(--rounded-md)',
                  border: '1px solid var(--color-hairline)',
                  backgroundColor: 'var(--color-surface-soft)',
                  color: 'var(--color-ink)',
                  fontSize: '14px',
                  outline: 'none',
                }}
              />

              {deleteError && (
                <p className="text-caption" style={{ color: 'var(--color-error)', fontWeight: 500 }}>
                  {deleteError}
                </p>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)', marginTop: 'var(--space-xs)' }}>
                <button
                  onClick={() => {
                    setShowDeleteModal(false)
                    setConfirmText('')
                    setDeleteError(null)
                  }}
                  disabled={isDeleting}
                  style={{
                    backgroundColor: 'var(--color-surface-soft)',
                    border: '1px solid var(--color-hairline)',
                    color: 'var(--color-ink)',
                    padding: '8px 16px',
                    borderRadius: 'var(--rounded-md)',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={isDeleting || confirmText.trim().toUpperCase() !== (globalLang === 'es' ? 'ELIMINAR' : 'DELETE')}
                  style={{
                    backgroundColor: 'var(--color-error)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: 'var(--rounded-md)',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    opacity: (confirmText.trim().toUpperCase() === (globalLang === 'es' ? 'ELIMINAR' : 'DELETE') && !isDeleting) ? 1 : 0.5,
                  }}
                >
                  {isDeleting ? t('delete_account_deleting') : t('delete')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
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
        border: '1px solid transparent',
        backgroundColor: active ? 'var(--color-canvas)' : 'transparent',
        borderColor: active ? 'var(--color-primary)' : 'transparent',
        color: active ? 'var(--color-primary)' : 'var(--color-muted)',
        fontWeight: active ? 600 : 400,
        fontSize: '14px',
        cursor: 'pointer',
        transition: 'all var(--transition-fast) var(--ease-out)',
        boxShadow: active ? '0 1px 3px rgba(0,0,0,0.05)' : 'none',
      }}
    >
      <span style={{ fontSize: '16px' }}>{flag}</span>
      {label}
    </button>
  )
}
