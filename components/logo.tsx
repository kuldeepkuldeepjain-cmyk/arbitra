import Image from 'next/image'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
}

const sizes = {
  sm: 'h-14',
  md: 'h-18',
  lg: 'h-24',
}

export function AlgoBotLogo({ size = 'md' }: LogoProps) {
  return (
    <Image
      src="/algobot-logo.png"
      alt="AlgoBot"
      width={1536}
      height={1024}
      sizes={size === 'lg' ? '144px' : size === 'md' ? '108px' : '84px'}
      className={`block w-auto object-contain ${sizes[size]}`}
    />
  )
}
