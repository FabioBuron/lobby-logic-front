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
        fill="currentColor"
      >
        <mask id="moon-mask">
          <rect x="0" y="0" width="24" height="24" fill="white" />
          <circle className="moon-mask-circle" cx="40" cy="-10" r="10" fill="black" />
        </mask>
        
        {/* Cuerpo principal (Círculo) */}
        <circle
          className="sun-moon-center"
          cx="12"
          cy="12"
          r="5.5"
          mask="url(#moon-mask)"
        />
        
        {/* Rayos del sol (Rectangulares/Brutalistas) */}
        <g className="sun-rays">
          <rect x="11" y="1" width="2" height="4" />
          <rect x="11" y="19" width="2" height="4" />
          <rect x="1" y="11" width="4" height="2" />
          <rect x="19" y="11" width="4" height="2" />
          
          <rect x="4" y="4" width="2" height="2" transform="rotate(45 5 5)" />
          <rect x="18" y="18" width="2" height="2" transform="rotate(45 19 19)" />
          <rect x="4" y="18" width="2" height="2" transform="rotate(-45 5 19)" />
          <rect x="18" y="4" width="2" height="2" transform="rotate(-45 19 5)" />
        </g>
      </svg>

      <style jsx>{`
        .theme-toggle {
          background: none;
          border: 1px solid var(--color-hairline);
          cursor: pointer;
          padding: 0;
          border-radius: var(--rounded-md);
          color: var(--color-muted);
          transition: all var(--transition-fast);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          background-color: var(--color-canvas);
          overflow: hidden;
        }

        .theme-toggle:hover {
          border-color: var(--color-primary);
          color: var(--color-primary);
          background-color: var(--color-surface-soft);
        }

        .theme-toggle:active {
          transform: scale(0.92);
        }

        .sun-moon-svg {
          width: 22px;
          height: 22px;
          transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1);
          transform: rotate(0deg);
        }

        .sun-moon-center {
          transition: r 0.4s var(--ease-out);
        }

        .moon-mask-circle {
          transition: cx 0.6s var(--ease-out), cy 0.6s var(--ease-out);
        }

        .sun-rays {
          transition: opacity 0.3s var(--ease-out), transform 0.6s var(--ease-out);
          transform-origin: center;
        }

        /* Estados según tema */
        :global([data-theme='dark']) .sun-moon-svg {
          transform: rotate(40deg);
        }

        :global([data-theme='dark']) .sun-moon-center {
          r: 9;
        }

        :global([data-theme='dark']) .moon-mask-circle {
          cx: 18;
          cy: 6;
        }

        :global([data-theme='dark']) .sun-rays {
          opacity: 0;
          transform: scale(0.2) rotate(90deg);
        }

        :global([data-theme='dark']) .theme-toggle {
          border-color: var(--color-hairline-soft);
        }
      `}</style>
    </button>
  )
}
