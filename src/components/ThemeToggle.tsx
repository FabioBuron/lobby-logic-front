'use client'

import { useTheme } from './ThemeProvider'

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()

  return (
    <button
      onClick={toggleTheme}
      className="theme-toggle"
      aria-label={`Cambiar a modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
    >
      <svg
        className="sun-moon-svg"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <mask id="moon-mask">
          <rect x="0" y="0" width="100%" height="100%" fill="white" />
          <circle className="moon-mask-circle" cx="24" cy="10" r="8" fill="black" />
        </mask>
        
        <circle
          className="sun-moon-center"
          cx="12"
          cy="12"
          r="5"
          fill="currentColor"
          mask="url(#moon-mask)"
        />
        
        <g className="sun-rays" stroke="currentColor">
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </g>

        {/* Estrellas decorativas para la luna */}
        <circle className="star star-1" cx="19" cy="5" r="0.5" fill="currentColor" />
        <circle className="star star-2" cx="17" cy="14" r="0.5" fill="currentColor" />
        <circle className="star star-3" cx="5" cy="18" r="0.5" fill="currentColor" />
      </svg>

      <style jsx>{`
        .theme-toggle {
          background: none;
          border: none;
          cursor: pointer;
          padding: 8px;
          border-radius: var(--rounded-full);
          color: var(--color-muted);
          transition: background-color var(--transition-fast), color var(--transition-fast);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
        }

        .theme-toggle:hover {
          background-color: var(--color-surface-soft);
          color: var(--color-primary);
        }

        .sun-moon-svg {
          width: 20px;
          height: 20px;
          transition: transform var(--transition-slow) var(--ease-bounce);
        }

        .sun-moon-center {
          transition: r var(--transition-slow) var(--ease-bounce);
        }

        .moon-mask-circle {
          transition: cx var(--transition-slow) var(--ease-out), cy var(--transition-slow) var(--ease-out);
        }

        .sun-rays {
          transition: opacity var(--transition-fast) var(--ease-out), transform var(--transition-slow) var(--ease-bounce);
          transform-origin: center;
        }

        .star {
          opacity: 0;
          transition: opacity var(--transition-slow) var(--ease-out), transform var(--transition-slow) var(--ease-bounce);
          transform: scale(0);
          transform-origin: center;
        }

        .star-1 { transition-delay: 100ms; }
        .star-2 { transition-delay: 200ms; }
        .star-3 { transition-delay: 300ms; }

        /* Estados según tema */
        :global([data-theme='dark']) .sun-moon-svg {
          transform: rotate(40deg);
        }

        :global([data-theme='dark']) .sun-moon-center {
          r: 9;
        }

        :global([data-theme='dark']) .moon-mask-circle {
          cx: 18;
          cy: 8;
        }

        :global([data-theme='dark']) .sun-rays {
          opacity: 0;
          transform: scale(0.6) rotate(-10deg);
        }

        :global([data-theme='dark']) .star {
          opacity: 1;
          transform: scale(1);
        }
      `}</style>
    </button>
  )
}
