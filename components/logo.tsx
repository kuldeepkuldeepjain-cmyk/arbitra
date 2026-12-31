import Image from 'next/image'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
}

const sizes = {
  sm: 'h-12',
  md: 'h-16',
  lg: 'h-20',
}

export function AlgoBotLogo({ size = 'md' }: LogoProps) {
  return (
    <Image
      src="/algobot-logo.png"
      alt="AlgoBot"
      width={1536}
      height={1024}
      sizes={size === 'lg' ? '120px' : size === 'md' ? '96px' : '72px'}
      className={`block w-auto object-contain ${sizes[size]}`}
    />
  )
}
