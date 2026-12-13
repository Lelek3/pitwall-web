// Dieselben Fälle wie DueCalculatorTest in der App.
import test from 'node:test'
import assert from 'node:assert/strict'
import { nextService, statusForDate, statusForKm } from '../src/calc/due.ts'
import { plusDays } from '../src/calc/dates.ts'

const today = '2026-12-07'

test('Status nach Datum', () => {
  assert.equal(statusForDate(plusDays(today, 61), today), 'ok')
  assert.equal(statusForDate(plusDays(today, 60), today), 'soon')
  assert.equal(statusForDate(today, today), 'soon')
  assert.equal(statusForDate(plusDays(today, -1), today), 'overdue')
})

test('HU Januar 2027 ist bald fällig', () => {
  assert.equal(statusForDate('2027-01-31', today), 'soon')
})

test('Status nach km', () => {
  assert.equal(statusForKm(2_400), 'ok')
  assert.equal(statusForKm(1_000), 'soon')
  assert.equal(statusForKm(-1), 'overdue')
})

test('Wartung: km zuerst erreicht', () => {
  const due = nextService('2026-06-01', 172_000, 12, 15_000, 186_500, today)!
  assert.equal(due.dueDate, '2027-06-01')
  assert.equal(due.remainingKm, 500)
  assert.equal(due.status, 'soon')
})

test('Wartung: Datum zuerst erreicht', () => {
  assert.equal(nextService('2025-11-01', 180_000, 12, 15_000, 182_000, today)!.status, 'overdue')
})

test('Wartung nur mit km-Intervall', () => {
  const due = nextService(null, 150_000, null, 60_000, 187_400, today)!
  assert.equal(due.dueDate, null)
  assert.equal(due.remainingKm, 22_600)
  assert.equal(due.status, 'ok')
})

test('Wartung ohne Daten', () => {
  assert.equal(nextService(null, null, 12, 15_000, 187_400, today), null)
})
