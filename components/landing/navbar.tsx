'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { AlgoBotLogo } from '@/components/logo'

const navLinks = [
  { label: 'Features', href: '#features' },
  { label: 'Markets', href: '#markets' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'AI', href: '#ai' },
  { label: 'Trust', href: '#why-us' },
  { label: 'Pricing', href: '#pricing' },
]

export function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <motion.header
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'border-b border-border bg-background/90 shadow-sm backdrop-blur-xl'
          : 'bg-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center group [&_img]:h-14 [&_img]:w-auto">
          <AlgoBotLogo size="lg" />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`rounded-lg px-4 py-2 text-sm transition-colors hover:bg-muted ${scrolled ? 'text-muted-foreground hover:text-foreground' : 'text-hero-muted hover:bg-hero-surface hover:text-hero-foreground'}`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Desktop CTA */}
        <div className="hidden md:flex items-center gap-3">
          <Link
            href="/sign-in"
            className={`px-4 py-2 text-sm transition-colors ${scrolled ? 'text-muted-foreground hover:text-foreground' : 'text-hero-muted hover:text-hero-foreground'}`}
          >
            Sign In
          </Link>
          <Link
            href="/sign-up"
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-brand-primary/20 transition-all hover:-translate-y-0.5 hover:bg-brand-primary/90 hover:shadow-xl hover:shadow-brand-primary/25"
          >
            Start Free
          </Link>
        </div>

        {/* Mobile menu toggle */}
        <button
          className={`p-2 transition-colors md:hidden ${scrolled ? 'text-muted-foreground hover:text-foreground' : 'text-hero-muted hover:text-hero-foreground'}`}
          onClick={() => setOpen(!open)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="mobile-navigation"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            id="mobile-navigation"
            className="overflow-hidden border-b border-border bg-card/95 px-6 pb-6 text-card-foreground shadow-xl backdrop-blur-xl md:hidden"
          >
            <nav className="flex flex-col gap-1 pt-4">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="px-4 py-3 text-sm text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
                >
                  {link.label}
                </a>
              ))}
              <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-border">
                <Link href="/sign-in" className="text-center py-3 text-sm text-muted-foreground">Sign In</Link>
                <Link
                  href="/sign-up"
                  className="text-center py-3 text-sm font-semibold rounded-lg bg-brand-primary text-primary-foreground"
                >
                  Start Free
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  )
}
