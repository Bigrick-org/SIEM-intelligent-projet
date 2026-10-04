import type { ButtonHTMLAttributes } from 'react'

type GlowButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean
  size?: 'sm' | 'md'
}

// Styles are in index.css (.glow-btn)
export function GlowButton({ active, size = 'md', className = '', children, ...props }: GlowButtonProps) {
  return (
    <button
      type="button"
      className={`glow-btn ${size === 'sm' ? 'glow-btn-sm' : ''} ${className}`}
      data-active={active ? 'true' : undefined}
      {...props}
    >
      {children}
    </button>
  )
}
