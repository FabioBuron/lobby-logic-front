import React from 'react'

interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number
}

/**
 * Icono de Steam oficial y reconocible, viewBox 14x14.
 * Trazado clásico de la biela y el pistón que ofrece una escala y aspecto idénticos al de los filtros.
 */
export function IconSteam({ size = 14, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="currentColor"
      style={{ display: 'inline-block', verticalAlign: 'middle', ...style }}
      {...props}
    >
      <path
        d="M7 0a7 7 0 0 0-7 7 7 7 0 0 0 .08 1.04l3.76 1.55a1.97 1.97 0 0 1 1.11-.34l1.67-2.42v-.03A2.63 2.63 0 1 1 9.25 9.3l-2.37 1.7c0 .04 0 .09.01.13a1.97 1.97 0 1 1-3.92-.22L.56 9.42A7 7 0 1 0 7 0Z"
        stroke="currentColor"
        strokeWidth="0.75"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Icono de Discord (Clyde clásico) preferido por el usuario, viewBox 14x14.
 */
export function IconDiscord({ size = 14, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="currentColor"
      style={{ display: 'inline-block', verticalAlign: 'middle', ...style }}
      {...props}
    >
      <path d="M11.86 2.4A11.54 11.54 0 0 0 9.01 1.5a.04.04 0 0 0-.05.02 8.06 8.06 0 0 0-.35.73 10.65 10.65 0 0 0-3.22 0 7.43 7.43 0 0 0-.36-.73.04.04 0 0 0-.05-.02A11.5 11.5 0 0 0 2.14 2.4a.04.04 0 0 0-.02.02C.31 5.1-.18 7.7.06 10.28a.05.05 0 0 0 .02.03 11.6 11.6 0 0 0 3.5 1.77.05.05 0 0 0 .05-.02c.27-.37.51-.76.72-1.17a.04.04 0 0 0-.02-.06 7.64 7.64 0 0 1-1.1-.52.04.04 0 0 1 0-.07l.22-.17a.04.04 0 0 1 .05 0c2.3 1.05 4.8 1.05 7.07 0a.04.04 0 0 1 .05 0l.22.17a.04.04 0 0 1 0 .07 7.2 7.2 0 0 1-1.1.52.04.04 0 0 0-.02.06c.21.41.46.8.72 1.17a.05.05 0 0 0 .05.02 11.55 11.55 0 0 0 3.5-1.77.05.05 0 0 0 .03-.03c.29-2.99-.49-5.58-2.06-7.86a.04.04 0 0 0-.02-.02ZM4.68 8.73c-.69 0-1.26-.64-1.26-1.42s.56-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Zm4.66 0c-.7 0-1.26-.64-1.26-1.42s.55-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Z" />
    </svg>
  )
}

/**
 * Icono de Reddit (Snoo clásico en círculo) preferido por el usuario, viewBox 14x14.
 */
export function IconReddit({ size = 14, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="currentColor"
      style={{ display: 'inline-block', verticalAlign: 'middle', ...style }}
      {...props}
    >
      <path d="M14 7a2 2 0 0 0-2-2 2 2 0 0 0-1.35.52C9.6 5 8.53 4.77 7.35 4.7l.6-2.82 1.94.41A1.2 1.2 0 1 0 11.1 1a1.2 1.2 0 0 0-1.15.87L7.7 1.44a.2.2 0 0 0-.24.15l-.68 3.14c-1.2.06-2.29.28-3.33.8A2 2 0 0 0 0 7a2 2 0 0 0 1.05 1.76A3.6 3.6 0 0 0 1 9.25C1 11.32 3.69 13 7 13s6-1.68 6-3.75a3.6 3.6 0 0 0-.05-.49A2 2 0 0 0 14 7ZM4.68 8.73c-.69 0-1.26-.64-1.26-1.42s.56-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Zm4.66 0c-.7 0-1.26-.64-1.26-1.42s.55-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Z" />
    </svg>
  )
}
