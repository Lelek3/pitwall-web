import type { IsoDate } from './dates.ts'

/** Was die Verbrauchsrechnung von einer Tankung braucht. */
export interface FuelLike {
  id: string
  date: IsoDate
  odometerKm: number
  liters: number
  totalPriceCents: number
  isFullTank: boolean
  createdAt: number
}

/** Abschnitt zwischen zwei Volltankungen, Teilbetankungen dazwischen eingeschlossen. */
export interface ConsumptionSegment {
  /** Die Volltankung, die den Abschnitt abschließt. */
  endEntryId: string
  endDate: IsoDate
  startKm: number
  endKm: number
  liters: number
  costCents: number
}

export const distanceKm = (s: ConsumptionSegment): number => s.endKm - s.startKm
export const litersPer100Km = (s: ConsumptionSegment): number => (s.liters / distanceKm(s)) * 100

/**
 * Verbrauch voll bis voll (wie ConsumptionCalculator in der App). Tankungen vor der ersten Volltankung zählen nicht;
 * eine Volltankung auf demselben km-Stand wie die vorige schließt den Abschnitt nicht.
 */
export function segments(entries: FuelLike[]): ConsumptionSegment[] {
  const sorted = [...entries].sort(
    (a, b) => a.odometerKm - b.odometerKm || a.date.localeCompare(b.date) || a.createdAt - b.createdAt,
  )
  const result: ConsumptionSegment[] = []
  let start: FuelLike | null = null
  let liters = 0
  let cost = 0
  for (const entry of sorted) {
    if (start == null) {
      if (entry.isFullTank) start = entry
      continue
    }
    liters += entry.liters
    cost += entry.totalPriceCents
    if (entry.isFullTank && entry.odometerKm > start.odometerKm) {
      result.push({
        endEntryId: entry.id, endDate: entry.date, startKm: start.odometerKm, endKm: entry.odometerKm, liters, costCents: cost,
      })
      start = entry
      liters = 0
      cost = 0
    }
  }
  return result
}

/** Ø-Verbrauch nach Strecke gewichtet; `null` ohne abgeschlossenen Abschnitt. */
export function average(list: ConsumptionSegment[]): number | null {
  if (list.length === 0) return null
  const km = list.reduce((sum, s) => sum + distanceKm(s), 0)
  return (list.reduce((sum, s) => sum + s.liters, 0) / km) * 100
}
