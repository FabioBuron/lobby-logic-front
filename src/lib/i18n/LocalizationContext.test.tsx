import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { LocalizationProvider, useTranslation } from './LocalizationContext'
import React from 'react'

const TestComponent = () => {
  const { t, setLanguage, language } = useTranslation()
  return (
    <div>
      <span data-testid="lang">{language}</span>
      <span data-testid="msg">{t('dashboard')}</span>
      <button onClick={() => setLanguage('en')}>Switch to EN</button>
    </div>
  )
}

describe('LocalizationContext', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('provides default language (es)', () => {
    render(
      <LocalizationProvider>
        <TestComponent />
      </LocalizationProvider>
    )

    expect(screen.getByTestId('lang')).toHaveTextContent('es')
    expect(screen.getByTestId('msg')).toHaveTextContent('Panel de Control')
  })

  it('changes language and persists to localStorage', () => {
    render(
      <LocalizationProvider>
        <TestComponent />
      </LocalizationProvider>
    )

    const button = screen.getByText('Switch to EN')
    act(() => {
      button.click()
    })

    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByTestId('msg')).toHaveTextContent('Dashboard')
    expect(localStorage.getItem('lobby-logic-lang')).toBe('en')
  })

  it('loads language from localStorage on mount', () => {
    localStorage.setItem('lobby-logic-lang', 'en')
    
    render(
      <LocalizationProvider>
        <TestComponent />
      </LocalizationProvider>
    )

    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByTestId('msg')).toHaveTextContent('Dashboard')
  })
})
