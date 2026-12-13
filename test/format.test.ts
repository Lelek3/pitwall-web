import test from 'node:test'
import assert from 'node:assert/strict'
import { consumption, date, euros, km, monthShort, monthYear, pricePerLiter } from '../src/calc/format.ts'

test('deutsches Zahlenformat mit schmalem Leerzeichen', () => {
  assert.equal(km(187_400), '187.400\u202Fkm')
  assert.equal(euros(14_200), '142,00\u202F€')
  assert.equal(euros(7_438, false), '74\u202F€')
  assert.equal(consumption(6.85), '6,9\u202FL/100\u202Fkm')
  assert.equal(pricePerLiter(1729), '1,729\u202F€')
  assert.equal(date('2026-12-13'), '13.12.2026')
  assert.equal(monthYear('2027-01'), 'Januar 2027')
  assert.equal(monthShort('2026-09'), 'Sept')
})
