'use client'

import { useState } from 'react'
import useSWR from 'swr'
import QRCode from 'qrcode'
import { BadgeIndianRupee, CheckCircle2, ClipboardCheck, Copy, CreditCard, LockKeyhole, QrCode, ShieldCheck, Smartphone, WalletCards } from 'lucide-react'
import { getActiveBotActivationPlans, getActivationPaymentMethods } from '@/app/actions/activation-payment-methods'
import { submitActivationFee } from '@/app/actions/referral'
import { Button } from '@/components/ui/button'

type Plan = { id: number; name: string; durationMonths: number; priceInr: string; description: string | null }
type Method = { id: number; method: string; label: string; currency: string; upiId: string | null; walletAddress: string | null; qrImageUrl: string | null; instructions: string | null }

const fallbackPlans: Plan[] = [
  { id: 1, name: '1 Month', durationMonths: 1, priceInr: '25000', description: 'Starter access' },
  { id: 2, name: '3 Months', durationMonths: 3, priceInr: '50000', description: 'Quarterly access' },
  { id: 3, name: '6 Months', durationMonths: 6, priceInr: '85000', description: 'Popular plan' },
  { id: 4, name: '12 Months', durationMonths: 12, priceInr: '125000', description: 'Annual value' },
]

export function TraderActivationPage({ userId, isActivated }: { userId: string; isActivated: boolean }) {
  const { data: activationSettings, error: settingsError } = useSWR(
    userId ? ['trader-activation-settings', userId] : null,
    async () => Promise.all([getActiveBotActivationPlans(), getActivationPaymentMethods()]),
  )
  const plans = activationSettings?.[0]?.length ? activationSettings[0] : fallbackPlans
  const methods: Method[] = activationSettings?.[1] ?? []
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)
  const [selectedMethodId, setSelectedMethodId] = useState<number | null>(null)
  const selectedPlan = plans.find(plan => plan.id === selectedPlanId) ?? plans[0]
  const selectedMethod = methods.find(method => method.id === selectedMethodId) ?? methods[0] ?? null
  const [utr, setUtr] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const isCrypto = selectedMethod?.currency === 'USDT'
  const usdtAmount = Math.ceil(Number(selectedPlan.priceInr) / 100)
  const qrKey = selectedMethod && !isCrypto && selectedMethod.upiId
    ? ['trader-activation-upi-qr', userId, selectedMethod.upiId, selectedPlan.id] as const
    : null
  const { data: upiQrDataUrl } = useSWR(qrKey, async ([, , upiId, planId]) => {
    const plan = plans.find(item => item.id === planId) ?? plans[0]
    const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent('AlgoBot')}&am=${Number(plan.priceInr).toFixed(2)}&cu=INR`
    return QRCode.toDataURL(upiUrl, { width: 360, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0f172a', light: '#ffffff' } })
  }, { revalidateOnFocus: false })

  async function submit() {
    if (!utr.trim()) return setMessage('Enter the UTR or transaction reference.')
    setSaving(true); setMessage(null)
    try {
      const result = await submitActivationFee(utr.trim(), Number(selectedPlan.priceInr), { paymentMethod: selectedMethod?.method, network: isCrypto ? selectedMethod?.label : 'UPI', planId: selectedPlan.id })
      if (!result.success) {
        setMessage(result.message)
        return
      }
      setMessage('Payment submitted. Admin will review your activation shortly.')
      setUtr('')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Payment submission failed.') }
    finally { setSaving(false) }
  }

  if (isActivated) {
    return (
      <section className="mx-auto max-w-7xl pb-8">
        <div role="status" className="rounded-2xl border border-emerald-500/20 bg-card p-6 text-foreground shadow-xl shadow-slate-950/20 md:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <h1 className="text-xl font-bold">Your account is active</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">No additional activation payment is needed. You can continue using your trading workspace.</p>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return <section className="mx-auto max-w-7xl space-y-5 pb-8">
    {settingsError && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">Could not load the latest activation settings. Refresh to try again.</p>}
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-slate-950/40">
      <div className="flex flex-col justify-between gap-5 p-6 md:flex-row md:items-start md:p-7"><div className="flex items-start gap-3"><div className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-3"><ShieldCheck className="h-6 w-6 text-amber-700" /></div><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">Secure activation checkout</p><h1 className="mt-1 text-2xl font-black text-foreground">Activate your Algo Bot</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Choose a plan, pay through INR UPI or USDT on TRC20, BEP20, or ERC20, then submit your payment reference for manual Admin verification.</p></div></div><div className="hidden items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-emerald-700 sm:flex"><LockKeyhole className="h-4 w-4" /> Secure manual review</div></div>
      <div className="grid grid-cols-1 border-t border-border/80 bg-background/30 sm:grid-cols-3"><div className="flex items-center justify-center gap-2 px-3 py-3 text-[10px] font-semibold text-muted-foreground"><BadgeIndianRupee className="h-4 w-4 text-amber-700" /> INR + USDT pricing</div><div className="flex items-center justify-center gap-2 border-x border-border/80 px-3 py-3 text-[10px] font-semibold text-muted-foreground"><ClipboardCheck className="h-4 w-4 text-amber-700" /> Admin verified</div><div className="flex items-center justify-center gap-2 px-3 py-3 text-[10px] font-semibold text-muted-foreground"><ShieldCheck className="h-4 w-4 text-amber-700" /> Secure review</div></div>
    </div>
    <div><div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Select your access</p><h2 className="mt-1 text-lg font-bold text-foreground">Choose an activation plan</h2></div><p className="text-right text-xs text-muted-foreground">One-time payment<br />Manual verification</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Activation plans">{plans.map(plan => <button key={plan.id} onClick={() => setSelectedPlanId(plan.id)} className={`rounded-2xl border p-5 text-left transition ${selectedPlan.id === plan.id ? 'border-amber-400 bg-amber-400/10 shadow-lg shadow-amber-950/20' : 'border-border bg-card hover:border-border'}`}><p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{plan.name}</p><p className="mt-2 text-2xl font-black tracking-tight text-foreground">₹{Number(plan.priceInr).toLocaleString('en-IN')}</p><p className="mt-1 text-[11px] font-semibold text-amber-700">{Math.ceil(Number(plan.priceInr) / 100).toLocaleString('en-US')} USDT equivalent</p><p className="mt-2 text-xs text-muted-foreground">{plan.description}</p>{selectedPlan.id === plan.id && <CheckCircle2 className="mt-4 h-5 w-5 text-amber-700" />}</button>)}</div></div>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xl shadow-slate-950/20"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-amber-700" /><div><h2 className="font-bold text-foreground">Choose payment method</h2><p className="mt-0.5 text-[11px] text-muted-foreground">Final amount for this activation request</p></div></div><span className="rounded-full bg-amber-400/10 px-2 py-1 text-[10px] font-bold text-amber-700">{isCrypto ? 'USDT' : 'INR'}</span></div><div className="mt-4 flex flex-col gap-3">{methods.length ? methods.map(method => <button key={method.id} onClick={() => setSelectedMethodId(method.id)} className={`w-full rounded-xl border p-4 text-left ${selectedMethod?.id === method.id ? 'border-amber-400 bg-amber-400/10' : 'border-border bg-background/50'}`}><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><WalletCards className="h-4 w-4 text-amber-700" /><p className="font-semibold text-foreground">{method.label}</p><span className="rounded bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{method.currency}</span></div>{method.currency === 'USDT' && method.walletAddress && <div className="mt-2 flex items-center gap-2"><p className="truncate text-xs font-mono text-amber-700">{method.walletAddress}</p><button type="button" aria-label="Copy wallet address" onClick={event => { event.stopPropagation(); navigator.clipboard.writeText(method.walletAddress ?? '') }} className="shrink-0 rounded border border-border p-1 text-muted-foreground hover:text-foreground"><Copy className="h-3 w-3" /></button></div>}{method.currency !== 'USDT' && method.upiId && <p className="mt-1 text-sm text-amber-700">{method.upiId}</p>}{method.instructions && <p className="mt-2 text-xs text-muted-foreground">{method.instructions}</p>}</div>{method.currency !== 'USDT' && selectedMethod?.id === method.id && upiQrDataUrl ? <img src={upiQrDataUrl} alt={`UPI QR code to pay ₹${Number(selectedPlan.priceInr).toLocaleString('en-IN')} to ${method.upiId}`} className="h-28 w-28 shrink-0 rounded-lg bg-white object-contain p-1" /> : method.currency !== 'USDT' && method.qrImageUrl ? <img src={method.qrImageUrl} alt={`${method.label} INR payment QR code`} className="h-28 w-28 shrink-0 rounded-lg bg-white object-contain p-1" /> : null}</div></button>) : <p className="text-sm text-muted-foreground">Payment options will appear when configured by admin.</p>}</div></div>
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xl shadow-slate-950/20"><div className="flex items-center gap-2"><Smartphone className="h-5 w-5 text-amber-700" /><div><h2 className="font-bold text-foreground">Complete payment</h2><p className="mt-0.5 text-[11px] text-muted-foreground">Send the exact amount, then submit proof for review</p></div></div><div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4"><div className="flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Amount payable</p><p className="mt-1 text-3xl font-black text-amber-700">{isCrypto ? `${usdtAmount} USDT` : `₹${Number(selectedPlan.priceInr).toLocaleString('en-IN')}`}</p></div><div className="text-right"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Selected plan</p><p className="mt-1 text-sm font-bold text-foreground">{selectedPlan.name}</p></div></div></div><div className="mt-4 flex items-start gap-2 rounded-lg bg-background/60 p-3 text-xs text-muted-foreground"><QrCode className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" /><span>{isCrypto ? `Send exactly ${usdtAmount} USDT on ${selectedMethod?.label} to the wallet above, then paste the blockchain transaction hash.` : 'Scan the QR or use the UPI ID above. Payments are reviewed manually by Admin for account security.'}</span></div><label className="mt-5 block text-xs font-semibold text-muted-foreground" htmlFor="payment-reference">{isCrypto ? 'Blockchain transaction hash' : 'UPI UTR / transaction reference'}</label><input id="payment-reference" value={utr} onChange={e => setUtr(e.target.value)} placeholder={isCrypto ? 'Paste the transaction hash' : 'Enter the UTR or bank reference'} className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-amber-400 focus:ring-2 focus:ring-amber-400/10" /><Button onClick={submit} disabled={saving || !selectedMethod} className="mt-3 w-full bg-amber-500 font-bold text-foreground shadow-lg shadow-amber-950/30 hover:bg-amber-400">{saving ? 'Submitting securely...' : 'Submit payment for approval'}</Button><p className="mt-3 text-center text-[10px] text-muted-foreground">By submitting, you confirm the payment reference is genuine.</p>{message && <p className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-700">{message}</p>}</div>
    </div>
  </section>
}
