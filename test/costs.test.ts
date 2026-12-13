// Dieselben Fälle wie CostOverviewTest in der App, dazu Kosten pro km und Datumsrechnung.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byGroup, costPerKm, items, monthTotal, monthlyFixedCents, nextDate, occurrences, sortedForList, start, summary, total,
  type CostItem, type ExpenseInterval, type ExpenseLike,
} from '../src/calc/costs.ts'
import { plusMonths } from '../src/calc/dates.ts'

const today = '2026-12-08'
const expense = (date: string, cents: number, interval: ExpenseInterval = 'NONE', end: string | null = null, category = 'INSURANCE'): ExpenseLike =>
  ({ date, category, amountCents: cents, interval, endDate: end })

test('Monate addieren wie java.time', () => {
  assert.equal(plusMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(plusMonths('2024-01-31', 1), '2024-02-29')
  assert.equal(plusMonths('2026-11-15', 3), '2027-02-15')
  assert.equal(plusMonths('2026-03-31', -1), '2026-02-28')
})

test('einmalig zählt erst, wenn fällig', () => {
  assert.deepEqual(occurrences(expense('2026-11-03', 500), today), ['2026-11-03'])
  assert.deepEqual(occurrences(expense('2026-12-20', 500), today), [])
})

test('monatlich behält den Tag vom Beginn', () => {
  assert.deepEqual(occurrences(expense('2026-08-31', 100, 'MONTHLY'), today), ['2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30'])
})

test('wiederkehrend endet am Enddatum', () => {
  assert.deepEqual(occurrences(expense('2025-01-15', 100, 'QUARTERLY', '2025-10-14'), today), ['2025-01-15', '2025-04-15', '2025-07-15'])
  assert.deepEqual(occurrences(expense('2025-01-15', 100, 'YEARLY', '2024-12-31'), today), [])
})

test('Zahlungen aus Tankbuch, Werkstatt und Ausgaben bis heute', () => {
  const list = items(
    [{ date: '2026-11-02', totalPriceCents: 7_000 }, { date: '2026-12-24', totalPriceCents: 6_000 }],
    [{ date: '2026-10-10', costCents: 32_000 }, { date: '2026-10-11', costCents: 0 }],
    [expense('2026-01-01', 40_000, 'YEARLY')],
    today,
  )
  assert.equal(list.length, 3)
  assert.equal(total(list), 79_000)
  assert.deepEqual(byGroup(list), [
    { group: 'INSURANCE', cents: 40_000 }, { group: 'service', cents: 32_000 }, { group: 'fuel', cents: 7_000 },
  ])
})

test('Monatssumme enthält wiederkehrende Zahlung', () => {
  const list = items([], [], [expense('2026-01-05', 2_500, 'MONTHLY')], today)
  assert.equal(monthTotal(list, '2026-12'), 2_500)
  assert.equal(total(list), 12 * 2_500)
})

test('Zeitraum und Durchschnitt pro Monat', () => {
  const list: CostItem[] = [
    { date: '2024-12-01', group: 'fuel', cents: 10_000 },
    { date: '2026-10-15', group: 'fuel', cents: 6_000 },
    { date: '2026-12-01', group: 'service', cents: 3_000 },
  ]
  const year = summary(list, 'last12', today)
  assert.equal(year.totalCents, 9_000)
  assert.equal(year.perMonthCents, 3_000)
  const all = summary(list, 'all', today)
  assert.equal(all.totalCents, 19_000)
  assert.equal(all.perMonthCents, 760)
  assert.equal(all.months.length, 12)
  assert.deepEqual(all.months[9], { month: '2026-10', cents: 6_000 })
  assert.equal(summary([], 'all', today).perMonthCents, null)
})

test('Fixkosten nur aus laufenden wiederkehrenden', () => {
  assert.equal(monthlyFixedCents([
    expense('2026-01-01', 48_000, 'YEARLY'),
    expense('2026-01-01', 9_000, 'QUARTERLY'),
    expense('2025-01-01', 5_000, 'MONTHLY', '2026-06-30'),
    expense('2026-12-01', 99_999),
  ], today), 7_000)
})

test('nächster Zahltag und Reihenfolge der Liste', () => {
  const yearly = expense('2025-03-01', 100, 'YEARLY')
  assert.equal(nextDate(yearly, today), '2027-03-01')
  assert.equal(nextDate(expense('2025-03-01', 100, 'YEARLY', '2027-02-28'), today), null)
  assert.equal(nextDate(expense('2026-12-01', 100), today), null)
  const oneTime = expense('2026-12-05', 100)
  const ended = expense('2026-01-01', 100, 'MONTHLY', '2026-03-31')
  assert.deepEqual(sortedForList([oneTime, ended, yearly], today), [yearly, oneTime, ended])
})

// Dieselben Fälle wie CostCalculatorTest in der App.
const seg = (startKm: number, endKm: number, costCents: number) => ({ startKm, endKm, costCents })
const pt = (date: string, km: number, purchase = false) => ({ date, km, purchase })

test('pro km seit Kauf: Sprit aus dem Tankbuch, Sonstiges seit Kauf', () => {
  const r = costPerKm(
    [seg(102_000, 102_600, 7_200), seg(102_600, 103_000, 4_800)],
    [
      { date: '2024-06-01', group: 'service', cents: 50_000 },
      { date: '2025-03-15', group: 'service', cents: 90_000 },
      { date: '2025-01-01', group: 'INSURANCE', cents: 48_000 },
      { date: '2026-01-01', group: 'INSURANCE', cents: 48_000 },
      { date: '2026-12-01', group: 'fuel', cents: 12_000 },
    ],
    [pt('2024-09-01', 85_000, true), pt('2026-12-01', 102_000), pt('2026-12-10', 103_000)],
    103_000,
  )
  assert.equal(r.fuelCents, 12)
  assert.equal(r.otherCents, 10)
  assert.equal(r.totalCents, 22)
  assert.equal(r.since, '2024-09-01')
  assert.equal(r.sinceIsPurchase, true)
  assert.equal(r.distanceKm, 18_000)
})

test('pro km ohne Kauf: frühester km-Stand, auch vom Werkstattbesuch', () => {
  const r = costPerKm([], [
    { date: '2025-01-10', group: 'service', cents: 30_000 },
    { date: '2025-03-15', group: 'service', cents: 110_000 },
  ], [pt('2026-12-01', 103_000), pt('2025-03-15', 92_000)], 103_000)
  assert.equal(r.otherCents, 10)
  assert.equal(r.sinceIsPurchase, false)
  assert.equal(r.since, '2025-03-15')
  assert.equal(r.fuelCents, null)
  assert.equal(r.totalCents, null)
})

test('pro km: zu wenig Strecke ergibt nichts', () => {
  const r = costPerKm([seg(1_000, 1_050, 900)], [{ date: '2026-12-01', group: 'service', cents: 10_000 }], [pt('2026-12-01', 1_000)], 1_099)
  assert.equal(r.fuelCents, null)
  assert.equal(r.otherCents, null)
  assert.equal(r.distanceKm, null)
})

test('pro km: ohne sonstige Kosten ist Sonstiges 0 Cent', () => {
  const r = costPerKm([seg(1_000, 1_500, 6_000)], [], [pt('2026-11-01', 1_000)], 1_500)
  assert.equal(r.fuelCents, 12)
  assert.equal(r.otherCents, 0)
  assert.equal(r.totalCents, 12)
})

test('Startpunkt: jüngster Kauf gewinnt', () => {
  assert.deepEqual(start([pt('2020-01-01', 10_000, true), pt('2024-09-01', 85_000, true), pt('2019-01-01', 5_000)]), pt('2024-09-01', 85_000, true))
  assert.equal(start([]), null)
})
