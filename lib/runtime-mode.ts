export function isPaperOnlyRuntime() {
  return process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV !== 'production'
}

export function usesTestDatabase() {
  return isPaperOnlyRuntime()
}
