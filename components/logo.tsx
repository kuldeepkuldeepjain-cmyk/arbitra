interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
  variant?: 'full' | 'icon'
}

const sizes = {
  sm: { icon: 28, text: 'text-base', gap: 'gap-2' },
  md: { icon: 36, text: 'text-xl',  gap: 'gap-2.5' },
  lg: { icon: 48, text: 'text-3xl', gap: 'gap-3' },
}

export function AlgoBotLogo({ size = 'md', variant = 'full' }: LogoProps) {
  const s = sizes[size]

  return (
    <span
      role={variant === 'icon' ? 'img' : undefined}
      aria-label={variant === 'icon' ? 'AlgoBot' : undefined}
      className={`inline-flex items-center ${s.gap}`}
    >
      {/* Icon mark */}
      <svg
        width={s.icon}
        height={s.icon}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Outer rounded square */}
        <rect width="36" height="36" rx="9" fill="var(--card)" stroke="var(--border)" />

        {/* Neural trend mark — three nodes connected by an upward signal */}
        <path
          d="M7 25 L15 18 L22 21 L30 10"
          stroke="var(--brand-primary)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="7" cy="25" r="3" fill="var(--brand-strong)" />
        <circle cx="15" cy="18" r="3" fill="var(--brand-primary)" />
        <circle cx="22" cy="21" r="3" fill="var(--brand-primary)" />
        <circle cx="30" cy="10" r="3" fill="var(--brand-strong)" />
        <path d="M27 10 H30 V13" stroke="var(--brand-strong)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      {/* Wordmark */}
      {variant === 'full' && (
        <span className={`font-extrabold tracking-tight ${s.text} leading-none select-none`}>
          <span className="text-foreground">Algo</span>
          <span className="text-brand-strong">Bot</span>
        </span>
      )}
    </span>
  )
}
