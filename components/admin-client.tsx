'use client'

import { useState, useEffect } from 'react'
import useSWR from 'swr'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getRoleLabel, UserRole } from '@/lib/roles'
import {
  LogOut, Users, Trash2, ChevronDown, Wallet, Plus, Download,
  CheckCircle2, XCircle, Clock, AlertCircle, Pencil,
  Zap, Shield, BarChart3, RefreshCw, UserPlus, X, Eye, EyeOff, KeyRound,
  TrendingUp, Activity, PauseCircle, StopCircle, DollarSign, Gift, ArrowUpCircle,
  Sparkles, LogIn, Wifi, Link2,
} from 'lucide-react'

import AdminArbitragePanel from '@/components/admin-arbitrage-panel'
import AdminAiPanel from '@/components/admin-ai-panel'
import { AdminExchangeSignupLinks } from '@/components/admin-exchange-signup-links'

// Single stable barrel — one import entry prevents multiple async-loader chunks
// that go stale across Turbopack rebuilds
import {
  getAllUsers, changeUserRole, deleteUser, createAdminUser, setUserBotActivation,
  createProTraderUser, resetUserPassword,
  getAllDepositAddresses, getAllFundRequests, upsertDepositAddress, reviewFundRequest,
  getAllAutoTradePlans, createAutoTradePlan, updateAutoTradePlanStatus,
  getActivationFeeRequests, approveActivationFee, rejectActivationFee,
  getAllTraderBalances, getAllWithdrawals, reviewWithdrawal,
  getAllActivationPaymentMethods, upsertActivationPaymentMethod, toggleActivationPaymentMethod,
} from '@/app/actions/admin-actions'
import { getAllBotActivationPlans, upsertBotActivationPlan, toggleBotActivationPlan } from '@/app/actions/activation-payment-methods'

type Tab = 'users' | 'deposit-addresses' | 'fund-requests' | 'auto-trade' | 'activation-fees' | 'withdrawals' | 'wallets' | 'arbitrage' | 'ai-support' | 'exchange-signup-links'
type Network = 'TRC20' | 'BEP20' | 'ERC20'

interface User {
  id: string; name: string | null; email: string; phone: string | null; role: string; isActivated: boolean; createdAt: Date
  lastLoginAt: Date | string | null; lastLoginLocation: string | null
  lastActiveAt: Date | string | null; sessionExpiresAt: Date | string | null; lastUserAgent: string | null
}
interface DepositAddress { id: number; network: string; address: string; label: string | null; isActive: boolean; createdAt: Date }
interface FundRequest {
  id: number; userId: string; network: string; amount: string; txHash: string | null
  status: string; note: string | null; reviewedAt: Date | null; createdAt: Date
  userName: string | null; userEmail: string | null
}
interface AutoTradePlan {
  id: number; userId: string; principal: string; grossReturnPct: string; feePct: string
  netReturnPct: string; status: string; startDate: string; endDate: string | null
  note: string | null; createdAt: Date
  user: { id: string; name: string | null; email: string }
}
interface ActivationFeeReq {
  id: number; userId: string; amount: string; txHash: string | null
  status: string; note: string | null; createdAt: Date; reviewedAt: Date | null
  trader: { name: string | null; email: string; referredBy: string | null } | null
}
interface ActivationPaymentMethod {
  id: number; method: string; label: string; currency: string; upiId: string | null; walletAddress: string | null; qrImageUrl: string | null
  instructions: string | null; isActive: boolean; createdAt: Date; updatedAt: Date
}
interface WithdrawalReq {
  id: number; userId: string; amount: string; network: string; walletAddress: string
  status: string; txHash: string | null; note: string | null; createdAt: Date; reviewedAt: Date | null
  trader: { name: string | null; email: string } | null
}
interface TraderBalance {
  id: string; name: string | null; email: string; isActivated: boolean; createdAt: Date
  totalDeposited: number; tradeProfits: number; referralEarnings: number
  totalWithdrawn: number; pendingWithdrawal: number; activationDebit: number; available: number
}

const NETWORK_META: Record<Network, { color: string; bg: string; border: string; chain: string }> = {
  TRC20: { color: 'text-red-700',    bg: 'bg-red-500/10',    border: 'border-red-500/30',    chain: 'TRON Network' },
  BEP20: { color: 'text-yellow-700', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', chain: 'BNB Smart Chain' },
  ERC20: { color: 'text-blue-700',   bg: 'bg-blue-500/10',   border: 'border-blue-500/30',   chain: 'Ethereum Network' },
}

const ROLE_BADGE: Record<string, string> = {
  admin:     'bg-red-500/10 text-red-700 border border-red-500/20',
  protrader: 'bg-violet-500/10 text-violet-700 border border-violet-500/20',
  trader:    'bg-amber-500/10 text-amber-700 border border-amber-500/20',
  viewer:    'bg-muted text-muted-foreground border border-border',
}

const STATUS_META = {
  pending:   { icon: Clock,        color: 'text-yellow-700', bg: 'bg-yellow-500/10 border-yellow-500/20', label: 'Pending' },
  confirmed: { icon: CheckCircle2, color: 'text-green-700',  bg: 'bg-green-500/10 border-green-500/20',  label: 'Confirmed' },
  rejected:  { icon: XCircle,      color: 'text-red-700',    bg: 'bg-red-500/10 border-red-500/20',      label: 'Rejected' },
}

export default function AdminClient({ initialExchangeSignupLinks }: { initialExchangeSignupLinks: { id: number; slug: string; name: string; signupUrl: string | null; isEnabled: boolean; sortOrder: number; updatedAt: Date }[] }) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>('users')

  // Users
  const [users, setUsers] = useState<User[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [userSearch, setUserSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null)

  // Deposit Addresses
  const [addresses, setAddresses] = useState<DepositAddress[]>([])
  const [loadingAddresses, setLoadingAddresses] = useState(false)
  const [editNetwork, setEditNetwork] = useState<Network | null>(null)
  const [editAddress, setEditAddress] = useState('')
  const [editLabel, setEditLabel] = useState('')
  const [savingAddress, setSavingAddress] = useState(false)

  // Fund Requests
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([])
  const [loadingRequests, setLoadingRequests] = useState(false)
  const [reviewModalId, setReviewModalId] = useState<number | null>(null)
  const [reviewAction, setReviewAction] = useState<'confirmed' | 'rejected' | null>(null)
  const [reviewNote, setReviewNote] = useState('')
  const [reviewingId, setReviewingId] = useState<number | null>(null)

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)

  // Create Admin modal
  const [showCreateAdmin, setShowCreateAdmin] = useState(false)
  const [newAdminName, setNewAdminName] = useState('')
  const [newAdminEmail, setNewAdminEmail] = useState('')
  const [newAdminPassword, setNewAdminPassword] = useState('')
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false)
  const [creatingAdmin, setCreatingAdmin] = useState(false)

  // Create Pro Trader modal
  const [showCreateProTrader, setShowCreateProTrader] = useState(false)
  const [newProTraderName, setNewProTraderName] = useState('')
  const [newProTraderEmail, setNewProTraderEmail] = useState('')
  const [newProTraderPassword, setNewProTraderPassword] = useState('')
  const [showNewProTraderPassword, setShowNewProTraderPassword] = useState(false)
  const [creatingProTrader, setCreatingProTrader] = useState(false)

  // Reset Password modal
  const [resetTarget, setResetTarget] = useState<User | null>(null)
  const [resetPassword, setResetPassword] = useState('')
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [resetting, setResetting] = useState(false)
  // After a successful reset we store {userId -> plaintext} so admin can see/copy it with show/hide
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, { plain: string; visible: boolean }>>({})

  // Auto Trade Plans
  const [autoTradePlans, setAutoTradePlans] = useState<AutoTradePlan[]>([])
  const [loadingPlans, setLoadingPlans] = useState(false)
  const [plansError, setPlansError] = useState<string | null>(null)
  const [showCreatePlan, setShowCreatePlan] = useState(false)
  const [planTargetUserId, setPlanTargetUserId] = useState('')
  const [planPrincipal, setPlanPrincipal] = useState('')
  const { data: clientDate = '' } = useSWR(
    'admin-client-date',
    async () => new Date().toISOString().split('T')[0],
    { revalidateOnFocus: false },
  )
  const [planStartDateOverride, setPlanStartDateOverride] = useState<string | null>(null)
  const planStartDate = planStartDateOverride ?? clientDate
  const [planNote, setPlanNote] = useState('')
  const [creatingPlan, setCreatingPlan] = useState(false)
  const [togglingPlanId, setTogglingPlanId] = useState<number | null>(null)

  // Activation Fees
  const [activationFeeReqs, setActivationFeeReqs] = useState<ActivationFeeReq[]>([])
  const [loadingFeeReqs, setLoadingFeeReqs] = useState(false)
  const [reviewingFeeId, setReviewingFeeId] = useState<number | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const [showRejectModal, setShowRejectModal] = useState<number | null>(null)
  const [paymentMethods, setPaymentMethods] = useState<ActivationPaymentMethod[]>([])
  const [paymentForm, setPaymentForm] = useState({ method: 'upi', label: 'UPI', currency: 'INR', upiId: 'sem@slc', walletAddress: '', qrImageUrl: '', instructions: '' })
  const [savingPaymentMethod, setSavingPaymentMethod] = useState(false)
  const [activationPlans, setActivationPlans] = useState<Array<{ id: number; name: string; durationMonths: number; priceInr: string; description: string | null; isActive: boolean }>>([])
  const [planForm, setPlanForm] = useState({ name: '1 Month', durationMonths: '1', priceInr: '25000', description: 'Algo Bot access' })
  const [savingActivationPlan, setSavingActivationPlan] = useState(false)

  // Trader Balances
  const [traderBalances, setTraderBalances] = useState<TraderBalance[]>([])
  const [loadingBalances, setLoadingBalances] = useState(false)

  // Withdrawals
  const [withdrawalReqs, setWithdrawalReqs] = useState<WithdrawalReq[]>([])
  const [loadingWithdrawals, setLoadingWithdrawals] = useState(false)
  const [reviewingWithdrawId, setReviewingWithdrawId] = useState<number | null>(null)
  const [withdrawTxHash, setWithdrawTxHash] = useState('')
  const [withdrawNote, setWithdrawNote] = useState('')
  const [showWithdrawRejectModal, setShowWithdrawRejectModal] = useState<number | null>(null)

  useEffect(() => { loadUsers() }, [])
  useEffect(() => {
    if (activeTab === 'activation-fees') { loadPaymentMethods(); loadActivationPlans() }
    if (activeTab === 'deposit-addresses') loadAddresses()
    if (activeTab === 'fund-requests') loadFundRequests()
    if (activeTab === 'auto-trade') loadAutoTradePlans()
    if (activeTab === 'activation-fees') loadActivationFeeReqs()
    if (activeTab === 'withdrawals') loadWithdrawalReqs()
    if (activeTab === 'wallets') loadTraderBalances()
    if (activeTab === 'ai-support') {
      // Pre-load all context data so the AI has accurate numbers
      loadFundRequests()
      loadWithdrawalReqs()
      loadAutoTradePlans()
      loadActivationFeeReqs()
    }
  }, [activeTab])

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  async function loadUsers() {
    try {
      setLoadingUsers(true)
      setUsers((await getAllUsers()) as User[])
    } catch (e) { showToast(e instanceof Error ? e.message : 'Failed to load users', 'error') }
    finally { setLoadingUsers(false) }
  }

  const downloadTraderContacts = (format: 'csv' | 'xls') => {
    const columns = ['Name', 'Mobile Number', 'Email']
    const rows = users
      .filter(u => u.role === 'trader' || u.role === 'protrader')
      .map(u => [u.name ?? '', u.phone ?? '', u.email])
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`
    const content = format === 'csv'
      ? [columns, ...rows].map(row => row.map(escape).join(',')).join('\\r\\n')
      : [columns, ...rows].map(row => row.map(escape).join('\\t')).join('\\r\\n')
    const blob = new Blob([content], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `trader-contacts-${new Date().toISOString().slice(0, 10)}.${format}`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function loadAddresses() {
    try {
      setLoadingAddresses(true)
      setAddresses((await getAllDepositAddresses()) as DepositAddress[])
    } catch (e) { showToast(e instanceof Error ? e.message : 'Failed to load addresses', 'error') }
    finally { setLoadingAddresses(false) }
  }

  async function loadPaymentMethods() {
    try { setPaymentMethods((await getAllActivationPaymentMethods()) as ActivationPaymentMethod[]) }
    catch (e) { showToast(e instanceof Error ? e.message : 'Failed to load payment methods', 'error') }
  }

  async function loadActivationPlans() {
    try { setActivationPlans((await getAllBotActivationPlans()) as typeof activationPlans) }
    catch (e) { showToast(e instanceof Error ? e.message : 'Failed to load activation plans', 'error') }
  }

  const saveActivationPlan = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSavingActivationPlan(true)
      await upsertBotActivationPlan({ ...planForm, durationMonths: Number(planForm.durationMonths) })
      await loadActivationPlans()
      showToast('Activation plan saved')
    } catch (e) { showToast(e instanceof Error ? e.message : 'Failed to save plan', 'error') }
    finally { setSavingActivationPlan(false) }
  }

  const savePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSavingPaymentMethod(true)
      await upsertActivationPaymentMethod(paymentForm)
      await loadPaymentMethods()
      showToast('Activation payment details saved')
    } catch (e) { showToast(e instanceof Error ? e.message : 'Failed to save payment details', 'error') }
    finally { setSavingPaymentMethod(false) }
  }

  async function loadFundRequests() {
    try {
      setLoadingRequests(true)
      setFundRequests((await getAllFundRequests()) as FundRequest[])
    } catch (e) { showToast(e instanceof Error ? e.message : 'Failed to load requests', 'error') }
    finally { setLoadingRequests(false) }
  }

  const handleBotActivation = async (target: User) => {
    try {
      await setUserBotActivation(target.id, !target.isActivated)
      await loadUsers()
      showToast(`${target.name || target.email} bot access ${target.isActivated ? 'removed' : 'activated'}`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to update bot access', 'error')
    }
  }

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    try {
      setUpdatingUserId(userId)
      await changeUserRole(userId, newRole)
      await loadUsers()
      showToast('Role updated successfully')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to update role', 'error')
    } finally { setUpdatingUserId(null) }
  }

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Delete this user? This cannot be undone.')) return
    try {
      setDeletingUserId(userId)
      await deleteUser(userId)
      await loadUsers()
      showToast('User deleted')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to delete user', 'error')
    } finally { setDeletingUserId(null) }
  }

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setCreatingAdmin(true)
      await createAdminUser(newAdminName, newAdminEmail, newAdminPassword)
      await loadUsers()
      setShowCreateAdmin(false)
      setNewAdminName(''); setNewAdminEmail(''); setNewAdminPassword('')
      showToast('Admin account created successfully')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create admin', 'error')
    } finally { setCreatingAdmin(false) }
  }

  const handleCreateProTrader = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setCreatingProTrader(true)
      await createProTraderUser(newProTraderName, newProTraderEmail, newProTraderPassword)
      await loadUsers()
      setShowCreateProTrader(false)
      setNewProTraderName(''); setNewProTraderEmail(''); setNewProTraderPassword('')
      showToast('Pro Trader account created successfully')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create Pro Trader', 'error')
    } finally { setCreatingProTrader(false) }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return
    try {
      setResetting(true)
      await resetUserPassword(resetTarget.id, resetPassword)
      setRevealedPasswords(prev => ({
        ...prev,
        [resetTarget.id]: { plain: resetPassword, visible: false },
      }))
      setResetTarget(null)
      setResetPassword('')
      showToast(`Password reset for ${resetTarget.name || resetTarget.email}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset password', 'error')
    } finally { setResetting(false) }
  }

  const toggleReveal = (userId: string) => {
    setRevealedPasswords(prev => ({
      ...prev,
      [userId]: { ...prev[userId], visible: !prev[userId].visible },
    }))
  }

  async function loadAutoTradePlans() {
    setLoadingPlans(true)
    setPlansError(null)
    try {
      const data = await getAllAutoTradePlans()
      setAutoTradePlans(data as AutoTradePlan[])
    } catch (err) {
      setPlansError(err instanceof Error ? err.message : 'Failed to load auto-trade plans')
    }
    finally { setLoadingPlans(false) }
  }

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!planTargetUserId) { showToast('Select a user first', 'error'); return }
    const principal = parseFloat(planPrincipal)
    if (!Number.isFinite(principal) || principal <= 0) { showToast('Enter a valid principal amount', 'error'); return }
    if (!planStartDate) { showToast('Select a start date', 'error'); return }
    try {
      setCreatingPlan(true)
      await createAutoTradePlan(planTargetUserId, principal, planStartDate, planNote || undefined)
      await loadAutoTradePlans()
      setShowCreatePlan(false)
      setPlanTargetUserId(''); setPlanPrincipal(''); setPlanNote('')
      setPlanStartDateOverride(new Date().toISOString().split('T')[0])
      showToast('Auto-trade plan created and daily logs generated')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create plan', 'error')
    } finally { setCreatingPlan(false) }
  }

  const handleTogglePlan = async (planId: number, currentStatus: string) => {
    try {
      setTogglingPlanId(planId)
      const next = currentStatus === 'active' ? 'paused' : 'active'
      await updateAutoTradePlanStatus(planId, next as 'active' | 'paused')
      await loadAutoTradePlans()
      showToast(`Plan ${next === 'active' ? 'resumed' : 'paused'}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update plan', 'error')
    } finally { setTogglingPlanId(null) }
  }

  async function loadActivationFeeReqs() {
    setLoadingFeeReqs(true)
    try {
      const data = await getActivationFeeRequests()
      setActivationFeeReqs(data as ActivationFeeReq[])
    } catch { /* ignore */ }
    finally { setLoadingFeeReqs(false) }
  }

  const handleApproveFee = async (feeId: number) => {
    try {
      setReviewingFeeId(feeId)
      await approveActivationFee(feeId)
      await loadActivationFeeReqs()
      showToast('Activation fee approved. Account activated and commissions distributed.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to approve', 'error')
    } finally { setReviewingFeeId(null) }
  }

  const handleRejectFee = async (feeId: number) => {
    try {
      setReviewingFeeId(feeId)
      await rejectActivationFee(feeId, rejectNote || undefined)
      await loadActivationFeeReqs()
      setShowRejectModal(null)
      setRejectNote('')
      showToast('Activation fee rejected.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reject', 'error')
    } finally { setReviewingFeeId(null) }
  }

  async function loadTraderBalances() {
    setLoadingBalances(true)
    try {
      const data = await getAllTraderBalances()
      setTraderBalances(data as TraderBalance[])
    } catch { /* ignore */ }
    finally { setLoadingBalances(false) }
  }

  async function loadWithdrawalReqs() {
    setLoadingWithdrawals(true)
    try {
      const data = await getAllWithdrawals()
      setWithdrawalReqs(data as WithdrawalReq[])
    } catch { /* ignore */ }
    finally { setLoadingWithdrawals(false) }
  }

  const handleApproveWithdrawal = async (id: number) => {
    try {
      setReviewingWithdrawId(id)
      await reviewWithdrawal(id, 'approved', withdrawTxHash || undefined)
      await loadWithdrawalReqs()
      setWithdrawTxHash('')
      showToast('Withdrawal approved and sent.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to approve', 'error')
    } finally { setReviewingWithdrawId(null) }
  }

  const handleRejectWithdrawal = async (id: number) => {
    try {
      setReviewingWithdrawId(id)
      await reviewWithdrawal(id, 'rejected', undefined, withdrawNote || undefined)
      await loadWithdrawalReqs()
      setShowWithdrawRejectModal(null)
      setWithdrawNote('')
      showToast('Withdrawal rejected.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reject', 'error')
    } finally { setReviewingWithdrawId(null) }
  }

  const handleStartEdit = (network: Network) => {
    const existing = addresses.find(a => a.network === network && a.isActive)
    setEditNetwork(network)
    setEditAddress(existing?.address ?? '')
    setEditLabel(existing?.label ?? '')
  }

  const handleSaveAddress = async () => {
    if (!editNetwork || !editAddress.trim()) return
    try {
      setSavingAddress(true)
      await upsertDepositAddress(editNetwork, editAddress, editLabel)
      await loadAddresses()
      setEditNetwork(null); setEditAddress(''); setEditLabel('')
      showToast(`${editNetwork} deposit address saved`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save address', 'error')
    } finally { setSavingAddress(false) }
  }

  const openReview = (id: number, action: 'confirmed' | 'rejected') => {
    setReviewModalId(id); setReviewAction(action); setReviewNote('')
  }

  const handleReview = async () => {
    if (!reviewModalId || !reviewAction) return
    try {
      setReviewingId(reviewModalId)
      await reviewFundRequest(reviewModalId, reviewAction, reviewNote)
      await loadFundRequests()
      setReviewModalId(null); setReviewAction(null); setReviewNote('')
      showToast(`Request ${reviewAction}`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to review request', 'error')
    } finally { setReviewingId(null) }
  }

  const pendingCount = fundRequests.filter(r => r.status === 'pending').length
  const activeAddressNetworks = addresses.filter(a => a.isActive).map(a => a.network)

  // Summary stats
  const traderCount = users.filter(u => u.role === 'trader' || u.role === 'protrader').length
  const confirmedFunds = fundRequests.filter(r => r.status === 'confirmed').reduce((s, r) => s + parseFloat(r.amount), 0)
  const normalizedUserSearch = userSearch.trim().toLowerCase()
  const filteredUsers = users.filter(user => {
    const matchesRole = roleFilter === 'all' || user.role === roleFilter
    const searchable = [user.name, user.email, user.phone, user.lastLoginLocation].filter(Boolean).join(' ').toLowerCase()
    return matchesRole && (!normalizedUserSearch || searchable.includes(normalizedUserSearch))
  })

  return (
    <div className="flex flex-col min-h-screen bg-background font-sans">
      {/* Header */}
      <header className="border-b border-border bg-card/90 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-screen-xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg border border-brand-primary/25 bg-brand-primary/10">
              <Shield className="size-5 text-brand-strong" />
            </div>
            <div>
              <span className="text-foreground font-bold tracking-tight">Arbitrage IQ</span>
              <span className="ml-2 text-sm text-muted-foreground">Operations</span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => { await authClient.signOut(); router.push('/sign-in') }}
            className="text-muted-foreground hover:text-foreground hover:bg-muted gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:block">Sign Out</span>
          </Button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className={`fixed top-20 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium transition-all ${
          toast.type === 'success'
            ? 'bg-green-900/80 border-green-500/30 text-green-700'
            : 'bg-red-900/80 border-red-500/30 text-red-700'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Summary stats bar */}
      <section aria-label="Platform overview" className="border-b border-border bg-background/70">
        <div className="mx-auto grid max-w-screen-xl grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-4 md:px-6">
          {[
            { label: 'Total users', value: users.length, icon: Users },
            { label: 'Traders', value: traderCount, icon: BarChart3 },
            { label: 'Pending deposits', value: pendingCount, icon: Clock },
            { label: 'Confirmed funds', value: `₹${confirmedFunds.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`, icon: Zap },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 sm:px-4">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-primary/10 text-brand-strong">
                <Icon className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground">{label}</p>
                <p className="truncate text-lg font-semibold tabular-nums text-foreground">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Operations navigation: all admin areas stay visible and scannable */}
      <div className="border-b border-border bg-card/80">
        <div className="max-w-screen-xl mx-auto px-4 md:px-6 py-3">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Operations console</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Manage traders, INR payments, activations, balances, and approvals</p>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-green-500/20 bg-green-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-green-700"><span className="h-1.5 w-1.5 rounded-full bg-green-400" />Live</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-10">
            {([
              { key: 'users' as Tab, label: 'Users', icon: Users, badge: users.length, tone: 'blue' },
              { key: 'arbitrage' as Tab, label: 'Arbitrage', icon: Activity, badge: 0, tone: 'violet' },
              { key: 'deposit-addresses' as Tab, label: 'Deposit Addresses', icon: Wallet, badge: activeAddressNetworks.length, tone: 'cyan' },
              { key: 'fund-requests' as Tab, label: 'Fund Requests', icon: Clock, badge: pendingCount, tone: 'yellow' },
              { key: 'auto-trade' as Tab, label: 'Auto Trade', icon: TrendingUp, badge: autoTradePlans.filter(p => p.status === 'active').length, tone: 'green' },
              { key: 'activation-fees' as Tab, label: 'Activations', icon: Gift, badge: activationFeeReqs.filter(f => f.status === 'pending').length, tone: 'amber' },
              { key: 'withdrawals' as Tab, label: 'Withdrawals', icon: ArrowUpCircle, badge: withdrawalReqs.filter(w => w.status === 'pending').length, tone: 'red' },
              { key: 'wallets' as Tab, label: 'Wallets', icon: Wallet, badge: traderBalances.length, tone: 'emerald' },
              { key: 'ai-support' as Tab, label: 'AI Assistant', icon: Sparkles, badge: 0, tone: 'pink' },
              { key: 'exchange-signup-links' as Tab, label: 'Exchange Signup Links', icon: Link2, badge: initialExchangeSignupLinks.length, tone: 'blue' },
            ]).map(tab => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)} className={`group flex min-h-16 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${activeTab === tab.key ? 'border-brand-primary/50 bg-brand-primary/10 text-foreground shadow-sm' : 'border-border bg-background/40 text-muted-foreground hover:border-brand-primary/30 hover:bg-muted/70 hover:text-foreground'}`}>
                <tab.icon className={`h-4 w-4 shrink-0 ${activeTab === tab.key ? 'text-brand-strong' : 'text-muted-foreground group-hover:text-foreground'}`} />
                <span className="min-w-0 flex-1 text-[11px] font-semibold leading-tight">{tab.label}</span>
                {tab.badge > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${tab.key === 'fund-requests' || tab.key === 'activation-fees' || tab.key === 'withdrawals' ? 'bg-amber-400 text-foreground' : 'bg-muted text-foreground'}`}>{tab.badge}</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-screen-xl mx-auto px-4 md:px-6 py-6 w-full">

        {activeTab === 'exchange-signup-links' && <AdminExchangeSignupLinks initialLinks={initialExchangeSignupLinks} />}

        {/* ── USERS TAB ��─ */}
        {activeTab === 'users' && (
          <Card className="bg-card border-border overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                <Users className="size-5 text-brand-strong" />
                User directory
              </h2>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  size="sm"
                  onClick={() => setShowCreateProTrader(true)}
                  className="h-9 gap-2 bg-brand-primary text-primary-foreground text-xs font-semibold hover:bg-brand-primary/90"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Create Pro Trader
                </Button>
                <Button size="sm" variant="outline" onClick={() => downloadTraderContacts('csv')} className="gap-2 h-8 text-xs">
                  <Download className="w-3.5 h-3.5" /> CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => downloadTraderContacts('xls')} className="gap-2 h-8 text-xs">
                  <Download className="w-3.5 h-3.5" /> Excel
                </Button>
                <Button
                  size="sm"
                  onClick={() => setShowCreateAdmin(true)}
                  className="h-9 gap-2 bg-brand-primary text-primary-foreground text-xs font-semibold hover:bg-brand-primary/90"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Create Admin
                </Button>
                <button onClick={loadUsers} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-3 border-b border-border bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-6">
              <label className="sr-only" htmlFor="admin-user-search">Search users</label>
              <input
                id="admin-user-search"
                type="search"
                value={userSearch}
                onChange={event => setUserSearch(event.target.value)}
                placeholder="Search name, email, phone or location"
                className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-brand-primary/60 focus:ring-2 focus:ring-brand-primary/20 sm:max-w-sm"
              />
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <label className="sr-only" htmlFor="admin-user-role-filter">Filter users by role</label>
                <select
                  id="admin-user-role-filter"
                  value={roleFilter}
                  onChange={event => setRoleFilter(event.target.value)}
                  className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-brand-primary/60 focus:ring-2 focus:ring-brand-primary/20"
                >
                  <option value="all">All roles</option>
                  <option value="admin">Admins</option>
                  <option value="protrader">Pro traders</option>
                  <option value="trader">Traders</option>
                  <option value="viewer">Viewers</option>
                </select>
                <span className="whitespace-nowrap text-xs text-muted-foreground">{filteredUsers.length} of {users.length}</span>
              </div>
            </div>
            {loadingUsers ? (
              <div className="p-12 text-center text-muted-foreground">
                <RefreshCw className="mx-auto mb-2 size-6 animate-spin text-brand-strong" />
                Loading users...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-background/40">
                      {['Name', 'Mobile Number', 'Email', 'Role', 'Password', 'Joined', 'Last Login', 'Last Active', 'Status', 'Login Area', 'Actions'].map(h => (
                        <th key={h} className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr><td colSpan={11} className="px-5 py-12 text-center text-sm text-muted-foreground">No users match these filters.</td></tr>
                    ) : filteredUsers.map((u, i) => (
                      <tr key={u.id} className={`border-b border-border/60 hover:bg-muted/30 transition-colors ${i % 2 !== 0 ? 'bg-card/20' : ''}`}>
                        <td className="px-5 py-3.5 text-foreground font-medium" title={`ID: ${u.id}${u.lastUserAgent ? `\nDevice: ${u.lastUserAgent}` : ''}`}>{u.name || '—'}<div className="mt-1 text-[10px] font-normal text-muted-foreground">ID: {u.id.slice(0, 8)}…</div></td>
                        <td className="px-5 py-3.5 text-foreground whitespace-nowrap">{u.phone || <span className="text-muted-foreground italic">Not provided</span>}</td>
                        <td className="px-5 py-3.5 text-muted-foreground">{u.email}</td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ROLE_BADGE[u.role] ?? ROLE_BADGE.viewer}`}>
                              {getRoleLabel(u.role as UserRole)}
                            </span>
                            <div className="relative">
                              <select
                                value={u.role}
                                onChange={e => handleRoleChange(u.id, e.target.value as UserRole)}
                                disabled={updatingUserId === u.id}
                                className="appearance-none bg-muted border border-border text-foreground text-xs rounded-lg px-2 py-1 pr-6 hover:border-border disabled:opacity-50 cursor-pointer focus:outline-none focus:border-brand-primary/50"
                              >
                                <option value="viewer">Viewer</option>
                                <option value="trader">Trader</option>
                                <option value="protrader">Pro Trader</option>
                                <option value="admin">Admin</option>
                              </select>
                              <ChevronDown className="absolute right-1 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground pointer-events-none" />
                            </div>
                          </div>
                        </td>
                        {/* Password cell */}
                        <td className="px-5 py-3.5">
                          {revealedPasswords[u.id] ? (
                            <div className="flex items-center gap-1.5">
                              <code className="text-xs bg-muted border border-border rounded px-2 py-1 text-amber-700 font-mono tracking-wide min-w-[80px]">
                                {revealedPasswords[u.id].visible ? revealedPasswords[u.id].plain : '••••••••'}
                              </code>
                              <button
                                onClick={() => toggleReveal(u.id)}
                                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                title={revealedPasswords[u.id].visible ? 'Hide password' : 'Show password'}
                              >
                                {revealedPasswords[u.id].visible
                                  ? <EyeOff className="w-3.5 h-3.5" />
                                  : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-xs italic">Not set by admin</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-muted-foreground text-xs">{new Date(u.createdAt).toLocaleDateString()}</td>
                        <td className="px-5 py-3.5 text-xs" title={u.sessionExpiresAt ? `Session expires: ${new Date(u.sessionExpiresAt).toLocaleString()}` : undefined}>
                          {u.lastLoginAt ? (
                            <div className="flex items-center gap-1.5 text-foreground whitespace-nowrap" title={new Date(u.lastLoginAt).toLocaleString()}>
                              <LogIn className="w-3.5 h-3.5 text-emerald-700" />
                              {new Date(u.lastLoginAt).toLocaleString()}
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">Never</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          {u.lastActiveAt ? (
                            <div className="flex items-center gap-1.5 text-foreground whitespace-nowrap" title={new Date(u.lastActiveAt).toLocaleString()}>
                              <Activity className="w-3.5 h-3.5 text-cyan-700" />
                              {new Date(u.lastActiveAt).toLocaleString()}
                            </div>
                          ) : <span className="text-muted-foreground italic">Never</span>}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          {u.lastActiveAt && Date.now() - new Date(u.lastActiveAt).getTime() < 15 * 60 * 1000 ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Active now</span>
                          ) : <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2 py-1 text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-muted" />Offline</span>}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          {u.lastLoginLocation ? (
                            <div className="flex items-center gap-1.5 whitespace-nowrap text-foreground" title="Approximate location from Vercel request metadata">
                              <Wifi className="size-3.5 text-brand-strong" />
                              {u.lastLoginLocation}
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">Not available yet</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1">
                            <Button
                              onClick={() => { setResetTarget(u); setResetPassword(''); setShowResetPassword(false) }}
                              variant="ghost"
                              size="sm"
                              className="text-amber-700 hover:text-amber-700 hover:bg-amber-900/20 h-8 w-8 p-0"
                              title="Reset password"
                            >
                              <KeyRound className="w-4 h-4" />
                            </Button>
                            {(u.role === 'trader' || u.role === 'protrader') && (
                              <Button
                                onClick={() => handleBotActivation(u)}
                                variant="ghost"
                                size="sm"
                                className={u.isActivated
                                  ? 'text-emerald-700 hover:text-red-700 hover:bg-red-900/20 h-8 px-2 text-xs'
                                  : 'text-violet-700 hover:text-violet-700 hover:bg-violet-900/20 h-8 px-2 text-xs'}
                                title={u.isActivated ? 'Remove bot access' : 'Activate bot access'}
                              >
                                {u.isActivated ? 'Bot active' : 'Activate bot'}
                              </Button>
                            )}
                            <Button
                              onClick={() => handleDeleteUser(u.id)}
                              disabled={deletingUserId === u.id}
                              variant="ghost"
                              size="sm"
                              className="text-red-700 hover:text-red-700 hover:bg-red-900/20 h-8 w-8 p-0"
                              title="Delete user"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* ── DEPOSIT ADDRESSES TAB ── */}
        {activeTab === 'deposit-addresses' && (
          <div className="space-y-6">
            <p className="text-muted-foreground text-sm">
              Set the USDT wallet addresses for each network. Traders will see these addresses when they request to add funds.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['TRC20', 'BEP20', 'ERC20'] as Network[]).map(network => {
                const meta = NETWORK_META[network]
                const existing = addresses.find(a => a.network === network && a.isActive)
                const isEditing = editNetwork === network
                return (
                  <Card key={network} className="bg-card border-border p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xs border ${meta.bg} ${meta.border} ${meta.color}`}>
                          {network}
                        </div>
                        <div>
                          <div className="text-foreground font-semibold text-sm">USDT {network}</div>
                          <div className="text-muted-foreground text-xs">{meta.chain}</div>
                        </div>
                      </div>
                      <div className={`w-2.5 h-2.5 rounded-full ${existing ? 'bg-green-400' : 'bg-muted'}`} title={existing ? 'Active' : 'Not configured'} />
                    </div>

                    {existing && !isEditing && (
                      <div className={`p-3 rounded-lg border ${meta.border} ${meta.bg} space-y-1`}>
                        <p className={`font-mono text-xs break-all ${meta.color}`}>{existing.address}</p>
                        {existing.label && <p className="text-muted-foreground text-xs">{existing.label}</p>}
                        <p className="text-muted-foreground text-xs">Updated {new Date(existing.createdAt).toLocaleDateString()}</p>
                      </div>
                    )}

                    {!existing && !isEditing && (
                      <div className="bg-background/50 border border-border rounded-lg p-4 text-muted-foreground text-xs text-center">
                        No address configured
                      </div>
                    )}

                    {isEditing && (
                      <div className="space-y-3">
                        <div>
                          <label className="text-muted-foreground text-xs mb-1 block">Wallet Address *</label>
                          <input
                            type="text"
                            value={editAddress}
                            onChange={e => setEditAddress(e.target.value)}
                            placeholder={network === 'TRC20' ? 'T... (TRON)' : '0x... (EVM)'}
                            className={`w-full bg-background border ${meta.border} rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground font-mono text-xs focus:outline-none focus:ring-1 focus:ring-amber-500/50 transition-colors`}
                          />
                        </div>
                        <div>
                          <label className="text-muted-foreground text-xs mb-1 block">Label (optional)</label>
                          <input
                            type="text"
                            value={editLabel}
                            onChange={e => setEditLabel(e.target.value)}
                            placeholder="e.g. Main wallet"
                            className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-xs focus:outline-none focus:ring-1 focus:ring-amber-500/50"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            onClick={() => { setEditNetwork(null); setEditAddress(''); setEditLabel('') }}
                            variant="ghost"
                            size="sm"
                            className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={handleSaveAddress}
                            disabled={savingAddress || !editAddress.trim()}
                            size="sm"
                            className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold"
                          >
                            {savingAddress ? 'Saving...' : 'Save'}
                          </Button>
                        </div>
                      </div>
                    )}

                    {!isEditing && (
                      <Button
                        onClick={() => handleStartEdit(network)}
                        variant="ghost"
                        size="sm"
                        className={`w-full border text-xs gap-1.5 ${existing ? 'border-border text-muted-foreground hover:bg-muted hover:text-foreground' : `${meta.border} ${meta.color}`}`}
                      >
                        {existing ? <><Pencil className="w-3.5 h-3.5" />Update</> : <><Plus className="w-3.5 h-3.5" />Set Address</>}
                      </Button>
                    )}
                  </Card>
                )
              })}
            </div>
          </div>
        )}

        {/* ── FUND REQUESTS TAB ── */}
        {activeTab === 'fund-requests' && (
          <Card className="bg-card border-border overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
              <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                <Clock className="w-5 h-5 text-yellow-700" />
                Fund Requests
              </h2>
              <div className="flex gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-700">{pendingCount} Pending</span>
                <span className="px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-700">{fundRequests.filter(r => r.status === 'confirmed').length} Confirmed</span>
                <span className="px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-700">{fundRequests.filter(r => r.status === 'rejected').length} Rejected</span>
              </div>
            </div>

            {loadingRequests ? (
              <div className="p-12 text-center text-muted-foreground">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-yellow-700" />
                Loading requests...
              </div>
            ) : fundRequests.length === 0 ? (
              <div className="p-16 text-center">
                <Clock className="w-12 h-12 text-foreground mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">No fund requests yet</p>
                <p className="text-muted-foreground text-sm mt-1">Requests will appear here when traders submit deposits.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-background/40">
                      {['Trader', 'Network', 'Amount (USDT)', 'TX Hash', 'Submitted', 'Status', 'Actions'].map(h => (
                        <th key={h} className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {fundRequests.map((req, i) => {
                      const status = req.status as keyof typeof STATUS_META
                      const meta = STATUS_META[status] ?? STATUS_META.pending
                      const StatusIcon = meta.icon
                      const networkMeta = NETWORK_META[req.network as Network]
                      return (
                        <tr key={req.id} className={`border-b border-border/60 hover:bg-muted/30 transition-colors ${i % 2 !== 0 ? 'bg-card/20' : ''}`}>
                          <td className="px-5 py-3.5">
                            <div className="text-foreground font-medium text-sm">{req.userName || 'Unknown'}</div>
                            <div className="text-muted-foreground text-xs">{req.userEmail}</div>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold border ${networkMeta?.border ?? ''} ${networkMeta?.color ?? 'text-muted-foreground'} ${networkMeta?.bg ?? ''}`}>
                              {req.network}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-foreground font-bold">
                            ${parseFloat(req.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-5 py-3.5 text-muted-foreground font-mono text-xs max-w-32 truncate" title={req.txHash ?? ''}>
                            {req.txHash ? req.txHash.slice(0, 14) + '...' : <span className="text-foreground">—</span>}
                          </td>
                          <td className="px-5 py-3.5 text-muted-foreground text-xs whitespace-nowrap">
                                  {new Date(req.createdAt as string | Date).toLocaleString('en-US')}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.bg} ${meta.color}`}>
                              <StatusIcon className="w-3 h-3" />
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            {req.status === 'pending' && (
                              <div className="flex gap-2">
                                <Button
                                  onClick={() => openReview(req.id, 'confirmed')}
                                  size="sm"
                                  className="bg-green-600 hover:bg-green-700 text-foreground h-7 px-2.5 text-xs gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Confirm
                                </Button>
                                <Button
                                  onClick={() => openReview(req.id, 'rejected')}
                                  size="sm"
                                  variant="ghost"
                                  className="border border-red-500/30 text-red-700 hover:bg-red-900/20 h-7 px-2.5 text-xs gap-1"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </Button>
                              </div>
                            )}
                            {req.status !== 'pending' && req.note && (
                              <p className="text-muted-foreground text-xs italic max-w-36 truncate" title={req.note}>{req.note}</p>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* ── AUTO TRADE TAB ── */}
        {activeTab === 'auto-trade' && (
          <div className="space-y-6">
            <Card className="bg-card border-border overflow-hidden">
              <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-amber-700" />
                  Auto-Trade Plans
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => { setShowCreatePlan(true); setPlanTargetUserId(users.find(u => u.role === 'trader' || u.role === 'protrader')?.id ?? '') }}
                    className="bg-amber-600 hover:bg-amber-700 text-black font-semibold gap-2 h-8 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Assign Plan
                  </Button>
                  <button onClick={loadAutoTradePlans} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-6 py-4 border-b border-border">
                {[
                  { label: 'Total Plans', value: autoTradePlans.length, color: 'text-foreground' },
                  { label: 'Active', value: autoTradePlans.filter(p => p.status === 'active').length, color: 'text-green-700' },
                  { label: 'Paused', value: autoTradePlans.filter(p => p.status === 'paused').length, color: 'text-yellow-700' },
                  { label: 'Total Principal', value: '$' + autoTradePlans.reduce((s, p) => s + parseFloat(p.principal), 0).toLocaleString('en-US', { maximumFractionDigits: 0 }), color: 'text-amber-700' },
                ].map(({ label, value, color }) => (
                  <div key={label}>
                    <p className="text-muted-foreground text-xs">{label}</p>
                    <p className={`text-xl font-bold ${color}`}>{value}</p>
                  </div>
                ))}
              </div>

              {loadingPlans ? (
                <div className="p-12 text-center text-muted-foreground">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-700" />
            Loading plans...
          </div>
        ) : plansError ? (
          <div className="p-8 text-center">
            <AlertCircle className="w-6 h-6 text-red-700 mx-auto mb-2" />
            <p className="text-red-700 text-sm font-medium mb-1">Could not load auto-trade plans</p>
            <p className="text-muted-foreground text-xs mb-4">{plansError}</p>
            <button
              onClick={loadAutoTradePlans}
              className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted text-foreground transition-colors"
            >
              Retry
            </button>
          </div>
        ) : autoTradePlans.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-sm">
                  No auto-trade plans yet. Click <span className="text-amber-700">Assign Plan</span> to create one for a trader.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-background/40">
                        {['Trader', 'Principal', 'Monthly Return', 'Fee', 'Net Profit', 'Started', 'Status', 'Actions'].map(h => (
                          <th key={h} className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {autoTradePlans.map((plan, i) => {
                        const principal = parseFloat(plan.principal)
                        const grossPct = parseFloat(plan.grossReturnPct)
                        const feePct = parseFloat(plan.feePct)
                        const netPct = parseFloat(plan.netReturnPct)
                        const monthlyNet = (principal * netPct) / 100
                        const dailyNet = (principal * netPct / 100) / 30
                        return (
                          <tr key={plan.id} className={`border-b border-border/60 hover:bg-muted/30 transition-colors ${i % 2 !== 0 ? 'bg-card/20' : ''}`}>
                            <td className="px-5 py-3.5">
                              <div>
                                <p className="text-foreground font-medium">{plan.user.name || '—'}</p>
                                <p className="text-muted-foreground text-xs">{plan.user.email}</p>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-foreground font-semibold">
                              ${principal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="text-amber-700 font-bold">{grossPct}%</span>
                              <span className="text-muted-foreground text-xs ml-1">/mo</span>
                            </td>
                            <td className="px-5 py-3.5 text-red-700">{feePct}%</td>
                            <td className="px-5 py-3.5">
                              <div>
                                <p className="text-green-700 font-bold">{netPct}%/mo</p>
                                <p className="text-muted-foreground text-xs">${monthlyNet.toFixed(2)}/mo &middot; ${dailyNet.toFixed(4)}/day</p>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-muted-foreground text-xs">
                              {new Date(plan.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                            </td>
                            <td className="px-5 py-3.5">
                              {plan.status === 'active' && (
                                <span className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-500/10 border border-green-500/20 rounded-full px-2.5 py-1 w-fit">
                                  <Activity className="w-3 h-3" />Active
                                </span>
                              )}
                              {plan.status === 'paused' && (
                                <span className="flex items-center gap-1 text-xs font-semibold text-yellow-700 bg-yellow-500/10 border border-yellow-500/20 rounded-full px-2.5 py-1 w-fit">
                                  <PauseCircle className="w-3 h-3" />Paused
                                </span>
                              )}
                              {plan.status === 'completed' && (
                                <span className="flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-500/10 border border-blue-500/20 rounded-full px-2.5 py-1 w-fit">
                                  <CheckCircle2 className="w-3 h-3" />Completed
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              {plan.status !== 'completed' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={togglingPlanId === plan.id}
                                  onClick={() => handleTogglePlan(plan.id, plan.status)}
                                  className={`h-7 px-3 text-xs gap-1 border ${
                                    plan.status === 'active'
                                      ? 'border-yellow-500/30 text-yellow-700 hover:bg-yellow-900/20'
                                      : 'border-green-500/30 text-green-700 hover:bg-green-900/20'
                                  }`}
                                >
                                  {plan.status === 'active'
                                    ? <><PauseCircle className="w-3.5 h-3.5" />Pause</>
                                    : <><Activity className="w-3.5 h-3.5" />Resume</>
                                  }
                                </Button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── ACTIVATION FEES TAB ── */}
        {activeTab === 'activation-fees' && (
          <div className="space-y-6">
            <Card className="bg-card border-border">
              <div className="px-6 py-4 border-b border-border"><div className="flex items-start gap-3"><div className="rounded-lg bg-amber-500/10 p-2"><Gift className="h-5 w-5 text-amber-700" /></div><div><h2 className="text-foreground font-bold text-lg">Bot Activation Plans & INR Payments</h2><p className="text-muted-foreground text-xs mt-1">Set visible plans, INR pricing, UPI/QR payment options, and approve activation requests below.</p></div></div></div>
              <form onSubmit={saveActivationPlan} className="p-6 grid gap-3 md:grid-cols-4"><input value={planForm.name} onChange={e => setPlanForm(v => ({ ...v, name: e.target.value }))} placeholder="Plan name" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" required /><input type="number" min="1" value={planForm.durationMonths} onChange={e => setPlanForm(v => ({ ...v, durationMonths: e.target.value }))} placeholder="Months" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" required /><input type="number" min="1" value={planForm.priceInr} onChange={e => setPlanForm(v => ({ ...v, priceInr: e.target.value }))} placeholder="Price INR" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" required /><input value={planForm.description} onChange={e => setPlanForm(v => ({ ...v, description: e.target.value }))} placeholder="Description" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" /><Button type="submit" disabled={savingActivationPlan} className="md:col-span-4 bg-amber-600 hover:bg-amber-500 text-foreground">{savingActivationPlan ? 'Saving...' : 'Save Activation Plan'}</Button></form>
              <div className="px-6 pb-6 space-y-2">{activationPlans.map(plan => <div key={plan.id} className="flex items-center justify-between rounded-lg border border-border bg-background/40 p-3"><div><p className="text-foreground text-sm font-medium">{plan.name} · ₹{Number(plan.priceInr).toLocaleString('en-IN')}</p><p className="text-muted-foreground text-xs">{plan.description || 'Algo Bot access'} · {plan.isActive ? 'Active' : 'Hidden'}</p></div><Button type="button" variant="outline" size="sm" onClick={async () => { await toggleBotActivationPlan(plan.id, !plan.isActive); await loadActivationPlans() }}>{plan.isActive ? 'Hide' : 'Show'}</Button></div>)}</div>
            </Card>
            <Card className="bg-card border-border">
              <div className="px-6 py-4 border-b border-border">
                <h2 className="text-foreground font-bold text-lg">Activation Payment Details</h2>
                <p className="text-muted-foreground text-xs mt-1">Configure INR UPI or USDT TRC20, BEP20, and ERC20 destinations. Traders submit proof and activation is approved here.</p>
              </div>
              <form onSubmit={savePaymentMethod} className="p-6 grid gap-4 md:grid-cols-2">
                <input value={paymentForm.label} onChange={e => setPaymentForm(v => ({ ...v, label: e.target.value }))} placeholder="Label e.g. UPI" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" required />
                <input value={paymentForm.method} onChange={e => setPaymentForm(v => ({ ...v, method: e.target.value }))} placeholder="Method key: upi / trc20" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" required />
                <input value={paymentForm.currency} onChange={e => setPaymentForm(v => ({ ...v, currency: e.target.value }))} placeholder="Currency: INR or USDT" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" required />
                <input value={paymentForm.upiId} onChange={e => setPaymentForm(v => ({ ...v, upiId: e.target.value }))} placeholder="UPI ID for INR (optional)" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                <input value={paymentForm.walletAddress} onChange={e => setPaymentForm(v => ({ ...v, walletAddress: e.target.value }))} placeholder="USDT wallet address for crypto" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                <div className="space-y-2"><input type="url" value={paymentForm.qrImageUrl} onChange={e => setPaymentForm(v => ({ ...v, qrImageUrl: e.target.value }))} placeholder="QR image URL" className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground" />{paymentForm.qrImageUrl && <img src={paymentForm.qrImageUrl} alt="Payment QR preview" className="h-24 w-24 rounded-lg bg-white object-contain p-1" />}</div>
                <input value={paymentForm.instructions} onChange={e => setPaymentForm(v => ({ ...v, instructions: e.target.value }))} placeholder="Instructions for traders" className="bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground md:col-span-2" />
                <Button type="submit" disabled={savingPaymentMethod} className="md:col-span-2 bg-amber-600 hover:bg-amber-500 text-foreground">{savingPaymentMethod ? 'Saving...' : 'Save Payment Details'}</Button>
              </form>
              <div className="px-6 pb-6 space-y-2">
                {paymentMethods.map(method => <div key={method.id} className="flex items-center justify-between rounded-lg border border-border bg-background/40 p-3"><div><p className="text-foreground text-sm font-medium">{method.label}</p><p className="text-muted-foreground text-xs">{method.currency === 'USDT' ? `${method.label} · ${method.walletAddress || 'Address not set'}` : (method.upiId || 'QR only')}{method.isActive ? ' · Active' : ' · Hidden'}</p></div><Button type="button" variant="outline" size="sm" onClick={async () => { await toggleActivationPaymentMethod(method.id, !method.isActive); await loadPaymentMethods() }}>{method.isActive ? 'Hide' : 'Show'}</Button></div>)}
              </div>
            </Card>
            <Card className="bg-card border-border overflow-hidden">
              <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                  <Gift className="w-5 h-5 text-amber-700" />
                  Activation Fee Requests
                </h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
                    {activationFeeReqs.filter(f => f.status === 'pending').length} pending
                  </span>
                  <button onClick={loadActivationFeeReqs} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Summary */}
              <div className="grid grid-cols-3 gap-4 px-6 py-4 border-b border-border">
                {[
                  { label: 'Total Requests', value: activationFeeReqs.length, color: 'text-foreground' },
                  { label: 'Confirmed', value: activationFeeReqs.filter(f => f.status === 'confirmed').length, color: 'text-green-700' },
                  { label: 'Total Collected', value: '$' + (activationFeeReqs.filter(f => f.status === 'confirmed').length * 100).toLocaleString(), color: 'text-amber-700' },
                ].map(({ label, value, color }) => (
                  <div key={label}>
                    <p className="text-muted-foreground text-xs">{label}</p>
                    <p className={`text-xl font-bold ${color}`}>{value}</p>
                  </div>
                ))}
              </div>

              {loadingFeeReqs ? (
                <div className="p-12 text-center text-muted-foreground">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-700" />
                  Loading...
                </div>
              ) : activationFeeReqs.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-sm">No activation fee requests yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-background/40">
                        {['Trader', 'Amount', 'TX Hash', 'Referred By', 'Status', 'Submitted', 'Actions'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activationFeeReqs.map((fee, i) => (
                        <tr key={fee.id} className={`border-b border-border/60 hover:bg-muted/30 ${i % 2 !== 0 ? 'bg-card/20' : ''}`}>
                          <td className="px-4 py-3.5">
                            <p className="text-foreground font-medium text-xs">{fee.trader?.name || '—'}</p>
                            <p className="text-muted-foreground text-xs">{fee.trader?.email}</p>
                          </td>
                          <td className="px-4 py-3.5 text-amber-700 font-bold">${parseFloat(fee.amount).toFixed(2)}</td>
                          <td className="px-4 py-3.5">
                            <code className="text-muted-foreground text-xs font-mono">
                              {fee.txHash ? `${fee.txHash.slice(0, 16)}...` : '—'}
                            </code>
                          </td>
                          <td className="px-4 py-3.5 text-muted-foreground text-xs">
                            {fee.trader?.referredBy ? (
                              <span className="text-blue-700">Yes</span>
                            ) : '—'}
                          </td>
                          <td className="px-4 py-3.5">
                            {fee.status === 'pending' && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-full px-2.5 py-1 w-fit">
                                <Clock className="w-3 h-3" />Pending
                              </span>
                            )}
                            {fee.status === 'confirmed' && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-500/10 border border-green-500/20 rounded-full px-2.5 py-1 w-fit">
                                <CheckCircle2 className="w-3 h-3" />Confirmed
                              </span>
                            )}
                            {fee.status === 'rejected' && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-500/10 border border-red-500/20 rounded-full px-2.5 py-1 w-fit">
                                <XCircle className="w-3 h-3" />Rejected
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-muted-foreground text-xs">
                            {new Date(fee.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                          </td>
                          <td className="px-4 py-3.5">
                            {fee.status === 'pending' && (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  disabled={reviewingFeeId === fee.id}
                                  onClick={() => handleApproveFee(fee.id)}
                                  className="h-7 px-3 text-xs bg-green-700 hover:bg-green-600 text-foreground gap-1 font-semibold"
                                >
                                  <CheckCircle2 className="w-3 h-3" />Approve
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={reviewingFeeId === fee.id}
                                  onClick={() => setShowRejectModal(fee.id)}
                                  variant="ghost"
                                  className="h-7 px-3 text-xs border border-red-500/30 text-red-700 hover:bg-red-900/20 gap-1"
                                >
                                  <XCircle className="w-3 h-3" />Reject
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── WITHDRAWALS TAB ── */}
        {activeTab === 'withdrawals' && (
          <div className="space-y-6">
            <Card className="bg-card border-border overflow-hidden">
              <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                  <ArrowUpCircle className="w-5 h-5 text-red-700" />
                  Withdrawal Requests
                </h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
                    {withdrawalReqs.filter(w => w.status === 'pending').length} pending
                  </span>
                  <button onClick={loadWithdrawalReqs} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Summary */}
              <div className="grid grid-cols-3 gap-4 px-6 py-4 border-b border-border">
                {[
                  { label: 'Total Requests', value: withdrawalReqs.length, color: 'text-foreground' },
                  { label: 'Approved', value: withdrawalReqs.filter(w => w.status === 'approved').length, color: 'text-green-700' },
                  { label: 'Total Paid Out', value: '$' + withdrawalReqs.filter(w => w.status === 'approved').reduce((s, w) => s + parseFloat(String(w.amount)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), color: 'text-red-700' },
                ].map(({ label, value, color }) => (
                  <div key={label}>
                    <p className="text-muted-foreground text-xs">{label}</p>
                    <p className={`text-xl font-bold ${color}`}>{value}</p>
                  </div>
                ))}
              </div>

              {loadingWithdrawals ? (
                <div className="p-12 text-center text-muted-foreground">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-red-700" />
                  Loading...
                </div>
              ) : withdrawalReqs.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-sm">No withdrawal requests yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-background/40">
                        {['Trader', 'Amount', 'Network', 'Wallet Address', 'Status', 'Submitted', 'Actions'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {withdrawalReqs.map((w, i) => (
                        <tr key={w.id} className={`border-b border-border/60 hover:bg-muted/30 ${i % 2 !== 0 ? 'bg-card/20' : ''}`}>
                          <td className="px-4 py-3.5">
                            <p className="text-foreground font-medium text-xs">{w.trader?.name || '—'}</p>
                            <p className="text-muted-foreground text-xs">{w.trader?.email}</p>
                          </td>
                          <td className="px-4 py-3.5 text-red-700 font-bold">${parseFloat(String(w.amount)).toFixed(2)}</td>
                          <td className="px-4 py-3.5">
                            <span className={`text-xs font-bold border rounded-full px-2 py-0.5 ${
                              w.network === 'TRC20' ? 'text-red-700 bg-red-500/10 border-red-500/20' :
                              w.network === 'BEP20' ? 'text-amber-700 bg-amber-500/10 border-amber-500/20' :
                              'text-blue-700 bg-blue-500/10 border-blue-500/20'
                            }`}>{w.network}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <code className="text-muted-foreground text-xs font-mono">{w.walletAddress.slice(0, 18)}...</code>
                          </td>
                          <td className="px-4 py-3.5">
                            {w.status === 'pending' && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-full px-2.5 py-1 w-fit">
                                <Clock className="w-3 h-3" />Pending
                              </span>
                            )}
                            {w.status === 'approved' && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-500/10 border border-green-500/20 rounded-full px-2.5 py-1 w-fit">
                                <CheckCircle2 className="w-3 h-3" />Approved
                              </span>
                            )}
                            {w.status === 'rejected' && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-500/10 border border-red-500/20 rounded-full px-2.5 py-1 w-fit">
                                <XCircle className="w-3 h-3" />Rejected
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-muted-foreground text-xs">
                            {new Date(w.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                          </td>
                          <td className="px-4 py-3.5">
                            {w.status === 'pending' && (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    placeholder="TX hash (optional)"
                                    value={reviewingWithdrawId === w.id ? withdrawTxHash : ''}
                                    onChange={e => setWithdrawTxHash(e.target.value)}
                                    onFocus={() => setReviewingWithdrawId(w.id)}
                                    className="flex-1 min-w-[100px] bg-muted border border-border rounded px-2 py-1 text-foreground text-xs font-mono focus:outline-none focus:border-green-500/40"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    disabled={reviewingWithdrawId === w.id && !withdrawTxHash && false}
                                    onClick={() => handleApproveWithdrawal(w.id)}
                                    className="h-7 px-3 text-xs bg-green-700 hover:bg-green-600 text-foreground gap-1 font-semibold"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => setShowWithdrawRejectModal(w.id)}
                                    variant="ghost"
                                    className="h-7 px-3 text-xs border border-red-500/30 text-red-700 hover:bg-red-900/20 gap-1"
                                  >
                                    <XCircle className="w-3 h-3" />Reject
                                  </Button>
                                </div>
                              </div>
                            )}
                            {w.status === 'approved' && w.txHash && (
                              <code className="text-green-700/70 text-xs font-mono">{w.txHash.slice(0, 14)}...</code>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── WALLETS TAB ── */}
        {activeTab === 'wallets' && (
          <div className="space-y-6">
            <Card className="bg-card border-border overflow-hidden">
              <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-amber-700" />
                  Trader Wallet Balances
                </h2>
                <button
                  onClick={loadTraderBalances}
                  className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingBalances ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Summary strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-6 py-4 border-b border-border">
                {[
                  {
                    label: 'Total Traders',
                    value: traderBalances.length,
                    color: 'text-foreground',
                    icon: Users,
                  },
                  {
                    label: 'Total Deposited',
                    value: '$' + traderBalances.reduce((s, t) => s + t.totalDeposited, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                    color: 'text-blue-700',
                    icon: ArrowUpCircle,
                  },
                  {
                    label: 'Total Available',
                    value: '$' + traderBalances.reduce((s, t) => s + t.available, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                    color: 'text-amber-700',
                    icon: Wallet,
                  },
                  {
                    label: 'Total Withdrawn',
                    value: '$' + traderBalances.reduce((s, t) => s + t.totalWithdrawn, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                    color: 'text-red-700',
                    icon: DollarSign,
                  },
                ].map(({ label, value, color, icon: Icon }) => (
                  <div key={label} className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-muted shrink-0">
                      <Icon className={`w-4 h-4 ${color}`} />
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">{label}</p>
                      <p className={`text-lg font-bold ${color}`}>{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {loadingBalances ? (
                <div className="p-12 text-center text-muted-foreground">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-amber-700" />
                  Loading balances...
                </div>
              ) : traderBalances.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-sm">
                  No traders registered yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-background/40">
                        {['Trader', 'Status', 'Deposited', 'Trade Profit', 'Referral', 'Withdrawn', 'Pending', 'Available Balance'].map(h => (
                          <th key={h} className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {traderBalances
                        .sort((a, b) => b.available - a.available)
                        .map((t, i) => (
                          <tr
                            key={t.id}
                            className={`border-b border-border/60 hover:bg-muted/30 transition-colors ${i % 2 !== 0 ? 'bg-card/20' : ''}`}
                          >
                            {/* Trader */}
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                                  <span className="text-amber-700 text-xs font-bold">
                                    {(t.name ?? t.email).charAt(0).toUpperCase()}
                                  </span>
                                </div>
                                <div>
                                  <p className="text-foreground font-medium text-sm">{t.name || '��'}</p>
                                  <p className="text-muted-foreground text-xs">{t.email}</p>
                                </div>
                              </div>
                            </td>
                            {/* Activation status */}
                            <td className="px-5 py-4">
                              {t.isActivated ? (
                                <span className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-500/10 border border-green-500/20 rounded-full px-2.5 py-1 w-fit">
                                  <CheckCircle2 className="w-3 h-3" />Active
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground bg-muted/40 border border-border/30 rounded-full px-2.5 py-1 w-fit">
                                  <Clock className="w-3 h-3" />Inactive
                                </span>
                              )}
                            </td>
                            {/* Deposited */}
                            <td className="px-5 py-4">
                              <span className="text-blue-700 font-semibold">
                                ${t.totalDeposited.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </td>
                            {/* Trade profit */}
                            <td className="px-5 py-4">
                              <span className={t.tradeProfits > 0 ? 'text-green-700 font-semibold' : 'text-muted-foreground'}>
                                +${t.tradeProfits.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </td>
                            {/* Referral */}
                            <td className="px-5 py-4">
                              <span className={t.referralEarnings > 0 ? 'text-purple-700 font-semibold' : 'text-muted-foreground'}>
                                +${t.referralEarnings.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </td>
                            {/* Withdrawn */}
                            <td className="px-5 py-4">
                              <span className={t.totalWithdrawn > 0 ? 'text-red-700 font-semibold' : 'text-muted-foreground'}>
                                -${t.totalWithdrawn.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </td>
                            {/* Pending withdrawal */}
                            <td className="px-5 py-4">
                              {t.pendingWithdrawal > 0 ? (
                                <span className="text-amber-700 text-xs font-semibold bg-amber-500/10 border border-amber-500/20 rounded-full px-2 py-0.5">
                                  ${t.pendingWithdrawal.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </td>
                            {/* Available balance — highlighted */}
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2">
                                <div className={`px-3 py-1.5 rounded-lg border font-bold text-sm font-mono ${
                                  t.available > 0
                                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700'
                                    : 'bg-muted border-border text-muted-foreground'
                                }`}>
                                  ${t.available.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── ARBITRAGE TAB ── */}
        {activeTab === 'arbitrage' && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                <Activity className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h2 className="text-foreground font-bold text-lg leading-none">Arbitrage Control Center</h2>
                <p className="text-muted-foreground text-sm mt-0.5">Live multi-exchange scanning, opportunity detection and transfer routing</p>
              </div>
            </div>
            <AdminArbitragePanel />
          </div>
        )}

        {/* ── AI SUPPORT TAB ── */}
        {activeTab === 'ai-support' && (
          <Card className="bg-card border-border p-6">
            <AdminAiPanel
              context={{
                userCount: users.length,
                traderCount: users.filter(u => u.role === 'trader' || u.role === 'protrader').length,
                pendingDeposits: fundRequests.filter(r => r.status === 'pending').length,
                pendingWithdrawals: withdrawalReqs.filter(w => w.status === 'pending').length,
                pendingActivations: activationFeeReqs.filter(f => f.status === 'pending').length,
                activePlans: autoTradePlans.filter(p => p.status === 'active').length,
                confirmedFunds: fundRequests
                  .filter(r => r.status === 'confirmed')
                  .reduce((s, r) => s + parseFloat(r.amount), 0),
              }}
            />
          </Card>
        )}

      </main>

      {/* Reject Withdrawal Modal */}
      {showWithdrawRejectModal !== null && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-foreground font-bold flex items-center gap-2">
                <XCircle className="w-5 h-5 text-red-700" />Reject Withdrawal
              </h3>
              <button onClick={() => { setShowWithdrawRejectModal(null); setWithdrawNote('') }} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Reason (optional)</label>
              <input
                type="text"
                value={withdrawNote}
                onChange={e => setWithdrawNote(e.target.value)}
                placeholder="e.g. Invalid wallet address"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-brand-primary/50 transition-colors"
              />
            </div>
            <div className="flex gap-3">
              <Button onClick={() => { setShowWithdrawRejectModal(null); setWithdrawNote('') }} variant="ghost" className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted">Cancel</Button>
              <Button
                onClick={() => handleRejectWithdrawal(showWithdrawRejectModal)}
                disabled={reviewingWithdrawId === showWithdrawRejectModal}
                className="flex-1 bg-red-700 hover:bg-red-600 text-foreground font-bold"
              >
                {reviewingWithdrawId === showWithdrawRejectModal ? 'Rejecting...' : 'Reject'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Reject Activation Fee Modal */}
      {showRejectModal !== null && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-foreground font-bold flex items-center gap-2">
                <XCircle className="w-5 h-5 text-red-700" />Reject Activation Fee
              </h3>
              <button onClick={() => { setShowRejectModal(null); setRejectNote('') }} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Reason (optional)</label>
              <input
                type="text"
                value={rejectNote}
                onChange={e => setRejectNote(e.target.value)}
                placeholder="e.g. Transaction not found on chain"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-brand-primary/50 transition-colors"
              />
            </div>
            <div className="flex gap-3">
              <Button onClick={() => { setShowRejectModal(null); setRejectNote('') }} variant="ghost" className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted">Cancel</Button>
              <Button
                onClick={() => handleRejectFee(showRejectModal)}
                disabled={reviewingFeeId === showRejectModal}
                className="flex-1 bg-red-700 hover:bg-red-600 text-foreground font-bold"
              >
                {reviewingFeeId === showRejectModal ? 'Rejecting...' : 'Reject'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Review Modal */}
      {reviewModalId !== null && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-md space-y-4">
            <h3 className={`text-lg font-bold ${reviewAction === 'confirmed' ? 'text-green-700' : 'text-red-700'}`}>
              {reviewAction === 'confirmed' ? 'Confirm Deposit' : 'Reject Deposit'}
            </h3>
            <p className="text-muted-foreground text-sm">
              {reviewAction === 'confirmed'
                ? 'Confirming will mark this deposit as received and credited to the trader.'
                : 'Rejecting will notify the trader that their deposit was not accepted.'}
            </p>
            <div>
              <label className="text-muted-foreground text-xs mb-1.5 block">Note for trader <span className="text-muted-foreground">(optional)</span></label>
              <textarea
                value={reviewNote}
                onChange={e => setReviewNote(e.target.value)}
                rows={3}
                placeholder="Add a note or reason..."
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-amber-500/50 resize-none"
              />
            </div>
            <div className="flex gap-3">
              <Button
                onClick={() => { setReviewModalId(null); setReviewAction(null); setReviewNote('') }}
                variant="ghost"
                className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                Cancel
              </Button>
              <Button
                onClick={handleReview}
                disabled={reviewingId !== null}
                className={`flex-1 font-bold ${reviewAction === 'confirmed' ? 'bg-green-600 hover:bg-green-700 text-foreground' : 'bg-red-600 hover:bg-red-700 text-foreground'}`}
              >
                {reviewingId !== null ? 'Processing...' : reviewAction === 'confirmed' ? 'Confirm' : 'Reject'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Create Auto-Trade Plan Modal */}
      {showCreatePlan && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-lg space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-foreground font-bold text-lg">Assign Auto-Trade Plan</h3>
                  <p className="text-muted-foreground text-xs">Fixed 10% gross / 2% fee / 8% net monthly return</p>
                </div>
              </div>
              <button onClick={() => setShowCreatePlan(false)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="space-y-4">
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Select Trader</label>
                <select
                  value={planTargetUserId}
                  onChange={e => setPlanTargetUserId(e.target.value)}
                  required
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-amber-500/50 transition-colors"
                >
                  <option value="">-- select a trader --</option>
                  {users.filter(u => u.role === 'trader' || u.role === 'protrader').map(u => (
                    <option key={u.id} value={u.id}>{u.name || u.email} ({u.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Principal (USDT)</label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="number"
                    min="10"
                    step="0.01"
                    value={planPrincipal}
                    onChange={e => setPlanPrincipal(e.target.value)}
                    required
                    placeholder="e.g. 1000.00"
                    className="w-full bg-background border border-border rounded-lg pl-9 pr-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-amber-500/50 transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Start Date</label>
                <input
                  type="date"
                  value={planStartDate}
                  onChange={e => setPlanStartDateOverride(e.target.value)}
                  required
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-amber-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Note (optional)</label>
                <input
                  type="text"
                  value={planNote}
                  onChange={e => setPlanNote(e.target.value)}
                  placeholder="e.g. Phase 1 investment plan"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-amber-500/50 transition-colors"
                />
              </div>

              {/* Return preview */}
              {planPrincipal && parseFloat(planPrincipal) > 0 && (
                <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl px-4 py-3 grid grid-cols-3 gap-3 text-center">
                  {[
                    { label: 'Monthly Gross', value: `$${((parseFloat(planPrincipal) * 10) / 100).toFixed(2)}`, color: 'text-amber-700' },
                    { label: 'Platform Fee', value: `-$${((parseFloat(planPrincipal) * 2) / 100).toFixed(2)}`, color: 'text-red-700' },
                    { label: 'Trader Net', value: `+$${((parseFloat(planPrincipal) * 8) / 100).toFixed(2)}`, color: 'text-green-700' },
                  ].map(({ label, value, color }) => (
                    <div key={label}>
                      <p className="text-muted-foreground text-xs">{label}</p>
                      <p className={`font-bold text-sm ${color}`}>{value}/mo</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button type="button" onClick={() => setShowCreatePlan(false)} variant="ghost" className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted">Cancel</Button>
                <Button type="submit" disabled={creatingPlan} className="flex-1 bg-amber-600 hover:bg-amber-700 text-black font-bold">
                  {creatingPlan ? 'Creating...' : 'Create Plan'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-md space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-foreground font-bold text-lg">Reset Password</h3>
                  <p className="text-muted-foreground text-xs truncate max-w-[220px]">{resetTarget.name || resetTarget.email}</p>
                </div>
              </div>
              <button
                onClick={() => { setResetTarget(null); setResetPassword('') }}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">New Password</label>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    value={resetPassword}
                    onChange={e => setResetPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 pr-10 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-amber-500/50 transition-colors font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <p className="text-amber-700/80 text-xs leading-relaxed">
                  The new password will be shown in the Users table with a show/hide toggle until you reload. Share it with the user securely.
                </p>
              </div>

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  onClick={() => { setResetTarget(null); setResetPassword('') }}
                  variant="ghost"
                  className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={resetting || resetPassword.length < 8}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-foreground font-bold"
                >
                  {resetting ? 'Resetting...' : 'Reset Password'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Create Pro Trader Modal */}
      {showCreateProTrader && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-md space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-violet-500/20 flex items-center justify-center">
                  <UserPlus className="w-5 h-5 text-violet-700" />
                </div>
                <div>
                  <h3 className="text-foreground font-bold text-lg">Create Pro Trader Account</h3>
                  <p className="text-muted-foreground text-xs">Full arbitrage access + all trading bot features</p>
                </div>
              </div>
              <button
                onClick={() => { setShowCreateProTrader(false); setNewProTraderName(''); setNewProTraderEmail(''); setNewProTraderPassword('') }}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProTrader} className="space-y-4">
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Full Name</label>
                <input
                  type="text"
                  value={newProTraderName}
                  onChange={e => setNewProTraderName(e.target.value)}
                  required
                  placeholder="e.g. Jane Smith"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-violet-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Email Address</label>
                <input
                  type="email"
                  value={newProTraderEmail}
                  onChange={e => setNewProTraderEmail(e.target.value)}
                  required
                  placeholder="protrader@example.com"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-violet-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Password</label>
                <div className="relative">
                  <input
                    type={showNewProTraderPassword ? 'text' : 'password'}
                    value={newProTraderPassword}
                    onChange={e => setNewProTraderPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 pr-10 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-violet-500/50 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewProTraderPassword(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNewProTraderPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Access Includes</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    'All Arbitrage Features',
                    'Exchange API Management',
                    'Trading Bots',
                    'Portfolio & Analytics',
                    'Fund Management',
                    'Audit Log Access',
                  ].map(item => (
                    <div key={item} className="flex items-center gap-1.5 text-xs text-violet-700/80">
                      <CheckCircle2 className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                      {item}
                    </div>
                  ))}
                </div>
                <div className="flex items-start gap-2 bg-violet-500/5 border border-violet-500/20 rounded-lg px-3 py-2.5 mt-2">
                  <Shield className="w-4 h-4 text-violet-700 mt-0.5 shrink-0" />
                  <p className="text-violet-700/70 text-xs leading-relaxed">
                    Cannot manage users or change roles. Share credentials securely.
                  </p>
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  onClick={() => { setShowCreateProTrader(false); setNewProTraderName(''); setNewProTraderEmail(''); setNewProTraderPassword('') }}
                  variant="ghost"
                  className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creatingProTrader}
                  className="flex-1 bg-violet-600 hover:bg-violet-700 text-foreground font-bold"
                >
                  {creatingProTrader ? 'Creating...' : 'Create Pro Trader'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Create Admin Modal */}
      {showCreateAdmin && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-card border-border p-6 w-full max-w-md space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-red-500/20 flex items-center justify-center">
                  <UserPlus className="w-5 h-5 text-red-700" />
                </div>
                <div>
                  <h3 className="text-foreground font-bold text-lg">Create Admin Account</h3>
                  <p className="text-muted-foreground text-xs">Only admins can create other admin accounts</p>
                </div>
              </div>
              <button
                onClick={() => { setShowCreateAdmin(false); setNewAdminName(''); setNewAdminEmail(''); setNewAdminPassword('') }}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAdmin} className="space-y-4">
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Full Name</label>
                <input
                  type="text"
                  value={newAdminName}
                  onChange={e => setNewAdminName(e.target.value)}
                  required
                  placeholder="e.g. John Smith"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-brand-primary/50 transition-colors"
                />
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Email Address</label>
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={e => setNewAdminEmail(e.target.value)}
                  required
                  placeholder="admin@example.com"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-brand-primary/50 transition-colors"
                />
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Password</label>
                <div className="relative">
                  <input
                    type={showNewAdminPassword ? 'text' : 'password'}
                    value={newAdminPassword}
                    onChange={e => setNewAdminPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 pr-10 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-brand-primary/50 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewAdminPassword(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNewAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-red-500/5 border border-red-500/20 rounded-lg px-3 py-2.5">
                <Shield className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
                <p className="text-red-700/80 text-xs leading-relaxed">
                  This account will have full admin access — user management, deposit addresses, and fund approvals. Share credentials securely.
                </p>
              </div>

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  onClick={() => { setShowCreateAdmin(false); setNewAdminName(''); setNewAdminEmail(''); setNewAdminPassword('') }}
                  variant="ghost"
                  className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creatingAdmin}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-foreground font-bold"
                >
                  {creatingAdmin ? 'Creating...' : 'Create Admin'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
