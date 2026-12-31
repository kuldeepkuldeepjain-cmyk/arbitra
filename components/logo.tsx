interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
  variant?: 'full' | 'icon'
}

const sizes = {
  sm: { icon: 28, gap: 'gap-2' },
  md: { icon: 36, gap: 'gap-2.5' },
  lg: { icon: 48, gap: 'gap-3' },
}

export function AlgoBotLogo({ size = 'md', variant = 'full' }: LogoProps) {
  const s = sizes[size]

  return (
    <span
      role={variant === 'icon' ? 'img' : undefined}
      aria-label={variant === 'icon' ? 'AlgoBot' : undefined}
      className={`inline-flex items-center ${s.gap}`}
    >
      <svg
        width={s.icon}
        height={s.icon}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="9" fill="#0B0F14" />
        <path
          d="M7 25 L15 18 L22 21 L30 10"
          stroke="#00D4FF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="7" cy="25" r="3" fill="#8B5CF6" />
        <circle cx="15" cy="18" r="3" fill="#00D4FF" />
        <circle cx="22" cy="21" r="3" fill="#00D4FF" />
        <circle cx="30" cy="10" r="3" fill="#D6B36A" />
        <path d="M27 10 H30 V13" stroke="#D6B36A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {variant === 'full' && (
        <span className="text-lg font-semibold tracking-tight text-foreground">
          Algo<span className="text-primary">Bot</span>
        </span>
      )}
    </span>
  )
}
