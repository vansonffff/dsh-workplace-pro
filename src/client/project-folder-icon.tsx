import type { IconProps } from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Finder's default folder palette, sampled in sRGB. */
export function ProjectFolderIcon({ size = 16, className, expanded = false }: IconProps & { expanded?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path d="M1 3.8c0-.7.6-1.3 1.3-1.3h2.8c.4 0 .7.1 1 .4l1.1 1.2h6.2c.9 0 1.6.7 1.6 1.6v6.6c0 .7-.6 1.2-1.3 1.2H2.3c-.7 0-1.3-.5-1.3-1.2Z" fill="#94ddff" />
      <path
        d={expanded
          ? 'M2.8 7.1c.2-.6.6-.9 1.2-.9h10.7c.5 0 .9.5.7 1l-1.8 5.4c-.2.5-.6.9-1.2.9H2.2c-.7 0-1.1-.6-.9-1.2Z'
          : 'M1 6.4c0-.7.6-1.3 1.3-1.3h11.4c.7 0 1.3.6 1.3 1.3v5.9c0 .7-.6 1.2-1.3 1.2H2.3c-.7 0-1.3-.5-1.3-1.2Z'}
        fill="#72d0fb"
      />
    </svg>
  )
}
