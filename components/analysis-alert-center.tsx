'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, BellOff, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'

export type AnalysisAlert = {
  id: string
  title: string
  message: string
}

export function useAnalysisAlerts() {
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [notificationsEnabled, setNotificationsEnabled] = useState(false)
  const [latestAlert, setLatestAlert] = useState<AnalysisAlert | null>(null)
  const [isRepeating, setIsRepeating] = useState(false)
  const [permissionMessage, setPermissionMessage] = useState('')
  const audioContext = useRef<AudioContext | null>(null)
  const repeatInterval = useRef<number | null>(null)
  const deliveredIds = useRef(new Set<string>())

  const playTone = useCallback(async () => {
    if (typeof window === 'undefined' || !window.AudioContext) return false
    const context = audioContext.current ?? new window.AudioContext()
    audioContext.current = context
    if (context.state === 'suspended') await context.resume()
    const oscillator = context.createOscillator()
    const volume = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(880, context.currentTime)
    volume.gain.setValueAtTime(0.0001, context.currentTime)
    volume.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.36)
    oscillator.connect(volume)
    volume.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.38)
    return true
  }, [])

  const stopRepeating = useCallback(() => {
    if (repeatInterval.current) {
      window.clearInterval(repeatInterval.current)
      repeatInterval.current = null
    }
    setIsRepeating(false)
  }, [])

  useEffect(() => () => {
    if (repeatInterval.current) window.clearInterval(repeatInterval.current)
  }, [])

  const toggleSound = useCallback(async () => {
    if (soundEnabled) {
      stopRepeating()
      setSoundEnabled(false)
      setPermissionMessage('Sound alerts are off.')
      return
    }
    try {
      const played = await playTone()
      if (!played) {
        setPermissionMessage('This browser does not support sound alerts.')
        return
      }
      setSoundEnabled(true)
      setPermissionMessage('Sound alerts are on. Keep this analysis tab open to hear new signals.')
    } catch {
      setPermissionMessage('Sound could not be enabled. Check your browser audio settings and try again.')
    }
  }, [playTone, soundEnabled, stopRepeating])

  const toggleNotifications = useCallback(async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false)
      setPermissionMessage('Browser notifications are off.')
      return
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermissionMessage('This browser does not support desktop notifications.')
      return
    }
    try {
      const permission = Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission
      if (permission === 'granted') {
        setNotificationsEnabled(true)
        setPermissionMessage('Browser notifications are on for new analysis signals.')
      } else {
        setPermissionMessage(permission === 'denied'
          ? 'Notifications are blocked by your browser. Allow them in site settings to enable alerts.'
          : 'Notification permission was not granted.')
      }
    } catch {
      setPermissionMessage('Browser notifications could not be enabled.')
    }
  }, [notificationsEnabled])

  const notify = useCallback((alert: AnalysisAlert) => {
    if (deliveredIds.current.has(alert.id)) return
    deliveredIds.current.add(alert.id)
    if (deliveredIds.current.size > 100) {
      const oldestId = deliveredIds.current.values().next().value
      if (oldestId) deliveredIds.current.delete(oldestId)
    }
    stopRepeating()
    setLatestAlert(alert)
    if (soundEnabled) {
      void playTone().catch(() => undefined)
      repeatInterval.current = window.setInterval(() => {
        void playTone().catch(() => undefined)
      }, 1800)
      setIsRepeating(true)
    }
    if (notificationsEnabled && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const notification = new Notification(alert.title, { body: alert.message, tag: alert.id })
        notification.onclick = () => {
          window.focus()
          notification.close()
        }
      } catch {
        setPermissionMessage('A browser setting prevented this notification from being displayed.')
      }
    }
  }, [notificationsEnabled, playTone, soundEnabled, stopRepeating])

  const acknowledgeAlert = useCallback(() => {
    stopRepeating()
    setPermissionMessage('Alert acknowledged. Repeating sound stopped.')
  }, [stopRepeating])

  return {
    soundEnabled,
    notificationsEnabled,
    latestAlert,
    isRepeating,
    permissionMessage,
    toggleSound,
    toggleNotifications,
    acknowledgeAlert,
    notify,
  }
}

export function AnalysisAlertControls({
  soundEnabled,
  notificationsEnabled,
  latestAlert,
  isRepeating,
  permissionMessage,
  onToggleSound,
  onToggleNotifications,
  onAcknowledgeAlert,
}: {
  soundEnabled: boolean
  notificationsEnabled: boolean
  latestAlert: AnalysisAlert | null
  isRepeating: boolean
  permissionMessage: string
  onToggleSound: () => void
  onToggleNotifications: () => void
  onAcknowledgeAlert: () => void
}) {
  return (
    <section aria-label="Analysis notifications" className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Signal alerts</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Chart setups, AI signals, and options bias use a louder repeating tone until you acknowledge the alert.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={notificationsEnabled ? 'default' : 'outline'} aria-pressed={notificationsEnabled} onClick={onToggleNotifications}>
            {notificationsEnabled ? <Bell data-icon="inline-start" /> : <BellOff data-icon="inline-start" />}
            {notificationsEnabled ? 'Notifications on' : 'Enable notifications'}
          </Button>
          <Button type="button" size="sm" variant={soundEnabled ? 'default' : 'outline'} aria-pressed={soundEnabled} onClick={onToggleSound}>
            {soundEnabled ? <Volume2 data-icon="inline-start" /> : <VolumeX data-icon="inline-start" />}
            {soundEnabled ? 'Sound on' : 'Enable sound'}
          </Button>
        </div>
      </div>
      {permissionMessage && <p role="status" className="text-xs text-muted-foreground">{permissionMessage}</p>}
      {latestAlert && (
        <div aria-live="polite" className="flex flex-col gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-xs font-semibold text-foreground">Latest alert · {latestAlert.title}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{latestAlert.message}</p>
            {isRepeating && <p className="text-xs font-medium text-primary">Repeating sound active</p>}
          </div>
          {isRepeating && <Button type="button" size="sm" variant="outline" onClick={onAcknowledgeAlert}>Acknowledge</Button>}
        </div>
      )}
    </section>
  )
}
