// Dieselben Fälle wie ConsumptionCalculatorTest in der App.
import test from 'node:test'
import assert from 'node:assert/strict'
import { average, litersPer100Km, segments, type FuelLike } from '../src/calc/consumption.ts'
import { plusDays } from '../src/calc/dates.ts'

let day = 0
let n = 0
function entry(km: number, liters: number, full: boolean, cents = Math.trunc(liters * 175)): FuelLike {
  return { id: `e${n++}`, date: plusDays('2026-01-01', day++), odometerKm: km, liters, totalPriceCents: cents, isFullTank: full, createdAt: 0 }
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)

test('voll bis voll', () => {
  const a = entry(10_000, 40, true)
  const b = entry(10_600, 42, true)
  const s = segments([a, b])
  assert.equal(s.length, 1)
  assert.equal(s[0].endEntryId, b.id)
  close(litersPer100Km(s[0]), 7)
})

test('Teilbetankungen zählen in den nächsten Abschnitt', () => {
  const a = entry(10_000, 40, true)
  const p = entry(10_300, 15, false, 2_600)
  const b = entry(10_800, 33, true, 5_800)
  const s = segments([b, p, a])
  assert.equal(s.length, 1)
  close(litersPer100Km(s[0]), 6)
  assert.equal(s[0].costCents, 8_400)
})

test('Tankungen vor der ersten Volltankung zählen nicht', () => {
  const s = segments([entry(9_500, 20, false), entry(10_000, 40, true), entry(10_500, 35, true)])
  assert.equal(s.length, 1)
  close(litersPer100Km(s[0]), 7)
})

test('offener Abschnitt am Ende hat keinen Wert', () => {
  assert.equal(segments([entry(10_000, 40, true), entry(10_300, 15, false)]).length, 0)
  assert.equal(average([]), null)
})

test('gleicher km-Stand schließt keinen Abschnitt', () => {
  const s = segments([entry(10_000, 40, true), entry(10_000, 2, true), entry(10_500, 33, true)])
  assert.equal(s.length, 1)
  close(litersPer100Km(s[0]), 7)
})

test('Durchschnitt nach Strecke gewichtet', () => {
  const s = segments([entry(10_000, 40, true), entry(10_100, 10, true), entry(11_000, 54, true)])
  close(average(s)!, 6.4)
})
