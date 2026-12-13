import { monthsBetween, plusMonths, plusMonthsYm, yearMonth, type IsoDate, type YearMonth } from './dates.ts'

export type ExpenseInterval = 'NONE' | 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY'

export const INTERVAL_MONTHS: Record<ExpenseInterval, number> = {
  NONE: 0, MONTHLY: 1, QUARTERLY: 3, HALF_YEARLY: 6, YEARLY: 12,
}

export interface ExpenseLike {
  date: IsoDate
  category: string
  amountCents: number
  interval: ExpenseInterval
  endDate: IsoDate | null
}

/** Kostengruppe: „fuel“, „service“ oder die Ausgaben-Kategorie (z. B. „INSURANCE“). */
export type CostGroup = string

export interface CostItem { date: IsoDate; group: CostGroup; cents: number }
export interface GroupTotal { group: CostGroup; cents: number }
export interface MonthCost { month: YearMonth; cents: number }
export type CostPeriod = 'last12' | 'all'

export interface CostSummary {
  totalCents: number
  /** Durchschnitt pro Monat im Zeitraum; `null` ohne Kosten. */
  perMonthCents: number | null
  byGroup: GroupTotal[]
  /** Die letzten bis zu 12 Monate bis heute. */
  months: MonthCost[]
}

export const CHART_MONTHS = 12
const MAX_OCCURRENCES = 1200

/** Zahltage einer Ausgabe bis [until], immer vom ersten Datum aus gerechnet (wie CostOverview in der App). */
export function occurrences(expense: ExpenseLike, until: IsoDate): IsoDate[] {
  const last = expense.endDate != null && expense.endDate < until ? expense.endDate : until
  if (expense.date > last) return []
  const step = INTERVAL_MONTHS[expense.interval] ?? 0
  if (step === 0) return [expense.date]
  const result: IsoDate[] = []
  for (let i = 0; i < MAX_OCCURRENCES; i++) {
    const d = plusMonths(expense.date, i * step)
    if (d > last) break
    result.push(d)
  }
  return result
}

/** Alle Zahlungen bis [today]: Tankungen, Werkstattbesuche (mit Kosten) und Ausgaben. */
export function items(
  fuel: { date: IsoDate; totalPriceCents: number }[],
  records: { date: IsoDate; costCents: number }[],
  expenses: ExpenseLike[],
  today: IsoDate,
): CostItem[] {
  const result: CostItem[] = []
  for (const f of fuel) if (f.date <= today) result.push({ date: f.date, group: 'fuel', cents: f.totalPriceCents })
  for (const r of records) if (r.date <= today && r.costCents > 0) result.push({ date: r.date, group: 'service', cents: r.costCents })
  for (const e of expenses) for (const d of occurrences(e, today)) result.push({ date: d, group: e.category, cents: e.amountCents })
  return result
}

export const total = (list: CostItem[]): number => list.reduce((s, i) => s + i.cents, 0)

export function monthTotal(list: CostItem[], month: YearMonth): number {
  return total(list.filter((i) => yearMonth(i.date) === month))
}

/** Summen je Gruppe, größte zuerst; Gruppen ohne Kosten fehlen. */
export function byGroup(list: CostItem[]): GroupTotal[] {
  const sums = new Map<CostGroup, number>()
  for (const i of list) sums.set(i.group, (sums.get(i.group) ?? 0) + i.cents)
  return [...sums].map(([group, cents]) => ({ group, cents })).filter((g) => g.cents !== 0).sort((a, b) => b.cents - a.cents)
}

/** Die letzten bis zu 12 Monate bis heute, frühestens ab der ersten Zahlung. */
export function chartMonths(list: CostItem[], today: IsoDate): MonthCost[] {
  if (list.length === 0) return []
  const first = yearMonth(list.reduce((m, i) => (i.date < m ? i.date : m), list[0].date))
  const end = yearMonth(today)
  const earliest = plusMonthsYm(end, -(CHART_MONTHS - 1))
  let m = first > earliest ? first : earliest
  const result: MonthCost[] = []
  while (m <= end) {
    result.push({ month: m, cents: monthTotal(list, m) })
    m = plusMonthsYm(m, 1)
  }
  return result
}

/** „Pro Monat“ = Summe ÷ Monate vom ersten Monat mit Kosten bis zum laufenden Monat, beide eingeschlossen. */
export function summary(list: CostItem[], period: CostPeriod, today: IsoDate): CostSummary {
  const end = yearMonth(today)
  const from = `${plusMonthsYm(end, -(CHART_MONTHS - 1))}-01`
  const inPeriod = period === 'all' ? list : list.filter((i) => i.date >= from)
  const sum = total(inPeriod)
  let perMonth: number | null = null
  if (inPeriod.length > 0) {
    const first = inPeriod.reduce((m, i) => (i.date < m ? i.date : m), inPeriod[0].date)
    perMonth = Math.round(sum / (monthsBetween(yearMonth(first), end) + 1))
  }
  return { totalCents: sum, perMonthCents: perMonth, byGroup: byGroup(inPeriod), months: chartMonths(list, today) }
}

export function isRunning(e: ExpenseLike, today: IsoDate): boolean {
  return e.interval !== 'NONE' && (e.endDate == null || e.endDate >= today)
}

/** Laufende Fixkosten pro Monat (Jahresbeitrag ÷ 12). */
export function monthlyFixedCents(expenses: ExpenseLike[], today: IsoDate): number {
  return Math.round(
    expenses.filter((e) => isRunning(e, today)).reduce((s, e) => s + e.amountCents / INTERVAL_MONTHS[e.interval], 0),
  )
}

/** Nächster Zahltag nach [today] einer laufenden wiederkehrenden Ausgabe, sonst `null`. */
export function nextDate(e: ExpenseLike, today: IsoDate): IsoDate | null {
  if (!isRunning(e, today)) return null
  if (e.date > today) return e.date
  const step = INTERVAL_MONTHS[e.interval]
  for (let i = 1; i < MAX_OCCURRENCES; i++) {
    const d = plusMonths(e.date, i * step)
    if (d > today) return e.endDate == null || d <= e.endDate ? d : null
  }
  return null
}

/** Liste: laufende wiederkehrende zuerst, dann nach Datum, neueste oben. */
export function sortedForList<T extends ExpenseLike>(expenses: T[], today: IsoDate): T[] {
  return [...expenses].sort((a, b) => {
    const ra = isRunning(a, today) ? 0 : 1
    const rb = isRunning(b, today) ? 0 : 1
    return ra - rb || b.date.localeCompare(a.date)
  })
}

export const MIN_DISTANCE_KM = 100

/** Bekannter km-Stand mit Datum; [purchase] = Stand beim Kauf. */
export interface KmPoint { date: IsoDate; km: number; purchase: boolean }

/** Kosten pro km in Cent, getrennt nach Sprit (aus dem Tankbuch) und Sonstigem (seit Kauf bzw. erstem km-Stand). */
export interface CostPerKm {
  fuelCents: number | null
  otherCents: number | null
  since: IsoDate | null
  sinceIsPurchase: boolean
  distanceKm: number | null
  /** Summe beider Teile; nur wenn beide bekannt sind. */
  totalCents: number | null
}

/** Startpunkt: Stand beim Kauf (jüngster), sonst der früheste bekannte km-Stand (wie CostCalculator.start). */
export function start(points: KmPoint[]): KmPoint | null {
  const purchases = points.filter((p) => p.purchase)
  if (purchases.length > 0) return purchases.reduce((a, b) => (b.date > a.date ? b : a))
  if (points.length === 0) return null
  return points.reduce((a, b) => (b.date < a.date || (b.date === a.date && b.km < a.km) ? b : a))
}

/**
 * Wie CostCalculator.costPerKm in der App: Sprit = Kosten der Abschnitte voll bis voll ÷ deren Strecke;
 * Sonstiges = Werkstatt und Ausgaben ab dem Startpunkt ÷ km seitdem.
 */
export function costPerKm(
  segments: { startKm: number; endKm: number; costCents: number }[],
  list: CostItem[],
  points: KmPoint[],
  currentKm: number | null,
): CostPerKm {
  const fuelKm = segments.reduce((s, x) => s + (x.endKm - x.startKm), 0)
  const fuel = fuelKm >= MIN_DISTANCE_KM ? Math.round(segments.reduce((s, x) => s + x.costCents, 0) / fuelKm) : null
  const from = start(points)
  const distance = from != null && currentKm != null ? currentKm - from.km : null
  let other: number | null = null
  if (from != null && distance != null && distance >= MIN_DISTANCE_KM) {
    other = Math.round(total(list.filter((i) => i.group !== 'fuel' && i.date >= from.date)) / distance)
  }
  return {
    fuelCents: fuel,
    otherCents: other,
    since: from?.date ?? null,
    sinceIsPurchase: from?.purchase === true,
    distanceKm: other != null ? distance : null,
    totalCents: fuel != null && other != null ? fuel + other : null,
  }
}
