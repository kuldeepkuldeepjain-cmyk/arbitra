'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { fetchAllAuditLogs } from '@/app/actions/audit'
import { ArrowLeft, Filter } from 'lucide-react'

interface AuditLog {
  id: number
  userId: string
  action: string
  resource: string
  resourceId: number | null
  details: Record<string, any> | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: Date | null
}

export default function AuditLogsClient() {
  const router = useRouter()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [filterAction, setFilterAction] = useState<string>('')

  useEffect(() => {
    loadLogs()
  }, [])

  const loadLogs = async () => {
    try {
      setLoading(true)
      const data = await fetchAllAuditLogs(200)
      setLogs(data)
    } catch (error) {
      console.error('Failed to load audit logs:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredLogs = logs.filter((log) =>
    filterAction ? log.action.includes(filterAction) : true
  )

  const uniqueActions = Array.from(new Set(logs.map((log) => log.action)))

  return (
    <div className="min-h-screen p-4 md:p-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Button
          onClick={() => router.push('/admin')}
          variant="ghost"
          className="text-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Admin
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-foreground">Audit Logs</h1>
          <p className="text-muted-foreground mt-1">System activity and user action history</p>
        </div>
      </div>

      {/* Filters */}
      <Card className="bg-muted/50 backdrop-blur border-border/50 p-6 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Filter className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-semibold text-foreground">Filter by Action</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterAction('')}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              filterAction === ''
                ? 'bg-blue-500 text-foreground'
                : 'bg-muted text-foreground hover:bg-muted'
            }`}
          >
            All Actions
          </button>
          {uniqueActions.map((action) => (
            <button
              key={action}
              onClick={() => setFilterAction(action)}
              className={`px-3 py-1 rounded text-sm transition-colors ${
                filterAction === action
                  ? 'bg-blue-500 text-foreground'
                  : 'bg-muted text-foreground hover:bg-muted'
              }`}
            >
              {action}
            </button>
          ))}
        </div>
      </Card>

      {/* Logs Table */}
      <Card className="bg-muted/50 backdrop-blur border-border/50 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-muted-foreground">Loading audit logs...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No audit logs found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 bg-card/20">
                  <th className="px-6 py-3 text-left font-semibold text-foreground">
                    Timestamp
                  </th>
                  <th className="px-6 py-3 text-left font-semibold text-foreground">User ID</th>
                  <th className="px-6 py-3 text-left font-semibold text-foreground">Action</th>
                  <th className="px-6 py-3 text-left font-semibold text-foreground">Resource</th>
                  <th className="px-6 py-3 text-left font-semibold text-foreground">Details</th>
                  <th className="px-6 py-3 text-left font-semibold text-foreground">IP Address</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log, idx) => (
                  <tr key={idx} className="border-b border-border/30 hover:bg-muted/20">
                    <td className="px-6 py-4 text-muted-foreground">
                      {log.createdAt
                        ? new Date(log.createdAt).toLocaleString()
                        : 'Unknown'}
                    </td>
                    <td className="px-6 py-4 text-foreground font-mono text-xs break-all">
                      {log.userId.slice(0, 12)}...
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 rounded bg-amber-500/20 text-amber-700 text-xs font-semibold">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-foreground">{log.resource}</td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">
                      {log.details ? JSON.stringify(log.details).slice(0, 50) : '—'}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">{log.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
