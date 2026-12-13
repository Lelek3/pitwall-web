import { average, segments, type ConsumptionSegment } from './consumption.ts'
import { costPerKmCents, items, type CostItem, type ExpenseLike } from './costs.ts'
import { daysBetween, maxDate, type IsoDate } from './dates.ts'
import { nextService, rank, statusForDate, type DueStatus, type ServiceDue } from './due.ts'
import type { FuelLike } from './consumption.ts'

/** Eingaben eines Fahrzeugs; Felder wie in der Datenbank. */
export interface VehicleInput {
  fuel: (FuelLike & { pricePerLiterTenthCents: number })[]
  odometer: { odometerKm: number }[]
  serviceItems: { id: string; name: string; intervalKm: number | null; intervalMonths: number | null; lastDoneDate: IsoDate | null; lastDoneKm: number | null }[]
  serviceRecords: { id: string; date: IsoDate; odometerKm: number | null; costCents: number }[]
  serviceRecordItems: { serviceRecordId: string; serviceItemId: string }[]
  deadlines: { id: string; type: string; dueDate: IsoDate; title: string | null }[]
  expenses: ExpenseLike[]
}

export interface PlanRow<I> { item: I; due: ServiceDue | null }
export interface DeadlineRow<D> { deadline: D; days: number; status: DueStatus }

export interface VehicleOverview<I, D> {
  /** Höchster bekannter km-Stand aus km-Ständen, Tankbuch und Werkstatt (wie observeCurrentKm). */
  currentKm: number | null
  firstKm: number | null
  segments: ConsumptionSegment[]
  avgConsumption: number | null
  /** Ø-Literpreis über alle Tankungen, in Zehntelcent. */
  avgPriceTenthCents: number | null
  fuelTotalCents: number
  costItems: CostItem[]
  costPerKmCents: number | null
  plan: PlanRow<I>[]
  deadlines: DeadlineRow<D>[]
}

const maxOf = (values: (number | null)[]): number | null =>
  values.reduce<number | null>((m, v) => (v == null ? m : m == null || v > m ? v : m), null)
const minOf = (values: (number | null)[]): number | null =>
  values.reduce<number | null>((m, v) => (v == null ? m : m == null || v < m ? v : m), null)

/** „Zuletzt erledigt“: spätester Stand aus der Position selbst und allen Besuchen, bei denen sie abgehakt wurde. */
export function withLastDone<I extends VehicleInput['serviceItems'][number]>(
  list: I[], records: VehicleInput['serviceRecords'], links: VehicleInput['serviceRecordItems'],
): I[] {
  const byId = new Map(records.map((r) => [r.id, r]))
  return list.map((item) => {
    const visits = links.filter((l) => l.serviceItemId === item.id).map((l) => byId.get(l.serviceRecordId)).filter((r) => r != null)
    return {
      ...item,
      lastDoneDate: visits.reduce<IsoDate | null>((m, v) => maxDate(m, v.date), item.lastDoneDate),
      lastDoneKm: maxOf([item.lastDoneKm, ...visits.map((v) => v.odometerKm)]),
    }
  })
}

/** Dringendste zuerst, dann ohne bekannten Termin; sonst nach Name (wie ServicePlan.rows). */
export function planRows<I extends VehicleInput['serviceItems'][number]>(list: I[], currentKm: number | null, today: IsoDate): PlanRow<I>[] {
  return list
    .map((item) => ({ item, due: nextService(item.lastDoneDate, item.lastDoneKm, item.intervalMonths, item.intervalKm, currentKm, today) }))
    .sort((a, b) =>
      (b.due ? rank(b.due.status) : -1) - (a.due ? rank(a.due.status) : -1)
      || (a.due?.dueDate ?? '9999-12-31').localeCompare(b.due?.dueDate ?? '9999-12-31')
      || (a.due?.remainingKm ?? Number.MAX_VALUE) - (b.due?.remainingKm ?? Number.MAX_VALUE)
      || a.item.name.localeCompare(b.item.name, 'de', { sensitivity: 'base' }))
}

export function overview<I extends VehicleInput['serviceItems'][number], D extends VehicleInput['deadlines'][number]>(
  input: VehicleInput & { serviceItems: I[]; deadlines: D[] },
  today: IsoDate,
): VehicleOverview<I, D> {
  const currentKm = maxOf([
    ...input.odometer.map((o) => o.odometerKm), ...input.fuel.map((f) => f.odometerKm), ...input.serviceRecords.map((r) => r.odometerKm),
  ])
  const firstKm = minOf([...input.odometer.map((o) => o.odometerKm), ...input.fuel.map((f) => f.odometerKm)])
  const segs = segments(input.fuel)
  const liters = input.fuel.reduce((s, f) => s + f.liters, 0)
  const fuelTotal = input.fuel.reduce((s, f) => s + f.totalPriceCents, 0)
  const costItems = items(input.fuel, input.serviceRecords, input.expenses, today)
  const totalCosts = costItems.reduce((s, i) => s + i.cents, 0)
  return {
    currentKm,
    firstKm,
    segments: segs,
    avgConsumption: average(segs),
    avgPriceTenthCents: liters > 0 ? Math.round((fuelTotal * 10) / liters) : null,
    fuelTotalCents: fuelTotal,
    costItems,
    costPerKmCents: costPerKmCents(totalCosts, firstKm, currentKm),
    plan: planRows(withLastDone(input.serviceItems, input.serviceRecords, input.serviceRecordItems), currentKm, today),
    deadlines: [...input.deadlines]
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((d) => ({ deadline: d, days: daysBetween(today, d.dueDate), status: statusForDate(d.dueDate, today) })),
  }
}
