import { average, segments, type ConsumptionSegment } from './consumption.ts'
import { costPerKm, items, type CostItem, type CostPerKm, type ExpenseLike, type KmPoint } from './costs.ts'
import { daysBetween, maxDate, type IsoDate } from './dates.ts'
import { nextService, rank, statusForDate, type DueStatus, type ServiceDue } from './due.ts'
import type { FuelLike } from './consumption.ts'

/** Eingaben eines Fahrzeugs; Felder wie in der Datenbank. */
export interface VehicleInput {
  fuel: (FuelLike & { pricePerLiterTenthCents: number })[]
  odometer: { date: IsoDate; odometerKm: number; source: string }[]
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
  segments: ConsumptionSegment[]
  avgConsumption: number | null
  /** Ø-Literpreis über alle Tankungen, in Zehntelcent. */
  avgPriceTenthCents: number | null
  fuelTotalCents: number
  costItems: CostItem[]
  perKm: CostPerKm
  plan: PlanRow<I>[]
  deadlines: DeadlineRow<D>[]
}

const maxOf = (values: (number | null)[]): number | null =>
  values.reduce<number | null>((m, v) => (v == null ? m : m == null || v > m ? v : m), null)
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
  const points: KmPoint[] = [
    ...input.odometer.map((o) => ({ date: o.date, km: o.odometerKm, purchase: o.source === 'PURCHASE' })),
    ...input.fuel.map((f) => ({ date: f.date, km: f.odometerKm, purchase: false })),
    ...input.serviceRecords.flatMap((r) => (r.odometerKm != null ? [{ date: r.date, km: r.odometerKm, purchase: false }] : [])),
  ]
  const currentKm = maxOf(points.map((p) => p.km))
  const segs = segments(input.fuel)
  const liters = input.fuel.reduce((s, f) => s + f.liters, 0)
  const fuelTotal = input.fuel.reduce((s, f) => s + f.totalPriceCents, 0)
  const costItems = items(input.fuel, input.serviceRecords, input.expenses, today)
  return {
    currentKm,
    segments: segs,
    avgConsumption: average(segs),
    avgPriceTenthCents: liters > 0 ? Math.round((fuelTotal * 10) / liters) : null,
    fuelTotalCents: fuelTotal,
    costItems,
    perKm: costPerKm(segs, costItems, points, currentKm),
    plan: planRows(withLastDone(input.serviceItems, input.serviceRecords, input.serviceRecordItems), currentKm, today),
    deadlines: [...input.deadlines]
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((d) => ({ deadline: d, days: daysBetween(today, d.dueDate), status: statusForDate(d.dueDate, today) })),
  }
}
