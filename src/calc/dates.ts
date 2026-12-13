/**
 * Kalenderdaten als ISO-Text ("2026-12-13"), wie sie in der Datenbank stehen. ISO-Text lässt sich direkt vergleichen.
 * Gerechnet wird in UTC, damit Sommerzeit nichts verschiebt. Monate addieren wie java.time: der 31. wird im kürzeren
 * Monat zum Monatsletzten.
 */
export type IsoDate = string
/** Monat als "2026-12". */
export type YearMonth = string

function parts(date: IsoDate): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}

function iso(y: number, m: number, d: number): IsoDate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function plusMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = parts(date)
  const index = y * 12 + (m - 1) + months
  const ny = Math.floor(index / 12)
  const nm = (index % 12) + 1
  return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}

export function plusDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = parts(date)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** Tage von [from] bis [to]; negativ, wenn [to] davor liegt. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const [y1, m1, d1] = parts(from)
  const [y2, m2, d2] = parts(to)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

export function yearMonth(date: IsoDate): YearMonth {
  return date.slice(0, 7)
}

export function plusMonthsYm(ym: YearMonth, months: number): YearMonth {
  return yearMonth(plusMonths(`${ym}-01`, months))
}

/** Monate von [from] bis [to] (ganze Kalendermonate). */
export function monthsBetween(from: YearMonth, to: YearMonth): number {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 * 12 + m2) - (y1 * 12 + m1)
}

/** Heutiges Datum in der Zeitzone des Browsers. */
export function todayLocal(now: Date = new Date()): IsoDate {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function maxDate(a: IsoDate | null, b: IsoDate | null): IsoDate | null {
  if (a == null) return b
  if (b == null) return a
  return a > b ? a : b
}
