import { daysBetween, plusMonths, type IsoDate } from './dates.ts'

/** Fälligkeitsstatus: Gelb nur für „soon“, Grün nur für „ok“. Reihenfolge = Dringlichkeit. */
export type DueStatus = 'ok' | 'soon' | 'overdue'

const RANK: Record<DueStatus, number> = { ok: 0, soon: 1, overdue: 2 }
export const rank = (s: DueStatus): number => RANK[s]

export const SOON_DAYS = 60
export const SOON_KM = 1_000

export function statusForDate(due: IsoDate, today: IsoDate, soonDays = SOON_DAYS): DueStatus {
  const days = daysBetween(today, due)
  if (days < 0) return 'overdue'
  return days <= soonDays ? 'soon' : 'ok'
}

export function statusForKm(remainingKm: number, soonKm = SOON_KM): DueStatus {
  if (remainingKm < 0) return 'overdue'
  return remainingKm <= soonKm ? 'soon' : 'ok'
}

export interface ServiceDue {
  dueDate: IsoDate | null
  remainingKm: number | null
  status: DueStatus
}

/** Wartung mit Intervall in km und/oder Monaten: fällig ist, was zuerst erreicht wird (wie DueCalculator). */
export function nextService(
  lastDoneDate: IsoDate | null,
  lastDoneKm: number | null,
  intervalMonths: number | null,
  intervalKm: number | null,
  currentKm: number | null,
  today: IsoDate,
): ServiceDue | null {
  const dueDate = lastDoneDate != null && intervalMonths != null ? plusMonths(lastDoneDate, intervalMonths) : null
  const remainingKm = lastDoneKm != null && intervalKm != null && currentKm != null ? lastDoneKm + intervalKm - currentKm : null
  if (dueDate == null && remainingKm == null) return null
  const statuses: DueStatus[] = []
  if (dueDate != null) statuses.push(statusForDate(dueDate, today))
  if (remainingKm != null) statuses.push(statusForKm(remainingKm))
  const status = statuses.reduce((a, b) => (rank(b) > rank(a) ? b : a))
  return { dueDate, remainingKm, status }
}
