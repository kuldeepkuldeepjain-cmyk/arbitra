import Image from 'next/image'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
}

const sizes = {
  sm: 'h-10',
  md: 'h-12',
  lg: 'h-14',
}

export function AlgoBotLogo({ size = 'md' }: LogoProps) {
  return (
    <Image
      src="/algobot-logo.png"
      alt="AlgoBot"
      width={1536}
      height={1024}
      sizes={size === 'lg' ? '84px' : size === 'md' ? '72px' : '60px'}
      className={`block w-auto object-contain ${sizes[size]}`}
    />
  )
}
