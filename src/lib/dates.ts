import type { Lot } from './types'

export type ExpiryStatus = 'expired' | 'soon' | 'ok' | 'none'

export const SOON_DAYS = 7

function todayUTC(): number {
  const d = new Date()
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Días hasta la fecha (negativo = vencido). Recibe 'YYYY-MM-DD'. */
export function daysUntil(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - todayUTC()) / 86400000)
}

export function statusFor(dateStr: string | null | undefined): ExpiryStatus {
  if (!dateStr) return 'none'
  const n = daysUntil(dateStr)
  if (n < 0) return 'expired'
  if (n <= SOON_DAYS) return 'soon'
  return 'ok'
}

/** Lote con stock que vence primero. */
export function nextExpiring(lots: Lot[]): Lot | undefined {
  return lots
    .filter((l) => l.quantity > 0 && l.expires_on)
    .sort((a, b) => a.expires_on!.localeCompare(b.expires_on!))[0]
}

export function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y.slice(2)}`
}

export function relativeLabel(dateStr: string): string {
  const n = daysUntil(dateStr)
  if (n < -1) return `venció hace ${-n} días`
  if (n === -1) return 'venció ayer'
  if (n === 0) return 'vence hoy'
  if (n === 1) return 'vence mañana'
  if (n <= 60) return `vence en ${n} días`
  return `vence el ${formatDate(dateStr)}`
}

export function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '')
}
