'use server'

import { getAllAuditLogs } from '@/lib/audit'
import { requireRole } from '@/lib/role-middleware'

export async function fetchAllAuditLogs(limit = 200) {
  await requireRole('admin')
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 200) : 200
  return getAllAuditLogs(safeLimit)
}
