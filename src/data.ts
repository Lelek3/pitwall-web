import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ExpenseInterval } from './calc/costs.ts'
import type { IsoDate } from './calc/dates.ts'

/** Zeilen, wie die App sie abgleicht (Spaltennamen wie in Room). Die Web-Ansicht liest nur. */
export interface Vehicle {
  id: string; name: string; fuelType: string; make: string | null; model: string | null; variant: string | null
  licensePlate: string | null; firstRegistration: IsoDate | null; accentPalette: string; archived: boolean
}
export interface FuelEntry {
  id: string; vehicleId: string; date: IsoDate; odometerKm: number; liters: number; totalPriceCents: number
  pricePerLiterTenthCents: number; grade: string; isFullTank: boolean; station: string | null
  receiptPhotoUri: string | null; note: string | null; createdAt: number
}
export interface OdometerReading { vehicleId: string; date: IsoDate; odometerKm: number; source: string }
export interface ServiceItem {
  id: string; vehicleId: string; name: string; intervalKm: number | null; intervalMonths: number | null
  lastDoneDate: IsoDate | null; lastDoneKm: number | null
}
export interface ServiceRecord {
  id: string; vehicleId: string; date: IsoDate; odometerKm: number | null; workshop: string | null
  positions: string | null; costCents: number; invoiceUri: string | null
}
export interface ServiceRecordItem { serviceRecordId: string; serviceItemId: string }
export interface Deadline { id: string; vehicleId: string; type: string; dueDate: IsoDate; title: string | null }
export interface Expense {
  id: string; vehicleId: string; date: IsoDate; category: string; amountCents: number; interval: ExpenseInterval
  endDate: IsoDate | null; note: string | null
}
export interface DocumentRow {
  id: string; vehicleId: string; type: string; fileUri: string; title: string | null; mimeType: string | null; createdAt: number
}

export interface AllData {
  vehicles: Vehicle[]
  fuel: FuelEntry[]
  odometer: OdometerReading[]
  serviceItems: ServiceItem[]
  serviceRecords: ServiceRecord[]
  serviceRecordItems: ServiceRecordItem[]
  deadlines: Deadline[]
  expenses: Expense[]
  documents: DocumentRow[]
}

/** Projekt-Adresse und öffentlicher Schlüssel; bleiben im Browser, nicht im Code. */
export interface Project { url: string; key: string }

const PROJECT = 'pitwall-project'
const PAGE = 1000

export function savedProject(): Project | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROJECT) ?? 'null') as Project | null
    return p?.url && p?.key ? p : null
  } catch {
    return null
  }
}

export function saveProject(p: Project): void {
  localStorage.setItem(PROJECT, JSON.stringify(p))
}

export function forgetProject(): void {
  localStorage.removeItem(PROJECT)
}

export type ProjectProblem = 'url' | 'key-empty' | 'key-secret'

/** Wie SyncRules in der App: nur https://<ref>.supabase.co oder die bloße Projekt-ID. */
export function normalizeUrl(input: string): string | null {
  const text = input.trim().replace(/\/+$/, '')
  if (/^[a-z0-9]{20}$/.test(text)) return `https://${text}.supabase.co`
  const m = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(text) ?? /^([a-z0-9]{20})\.supabase\.co$/.exec(text)
  return m ? `https://${m[1]}.supabase.co` : null
}

/** Geheime Schlüssel gehören nie in den Browser. */
export function keyProblem(key: string): ProjectProblem | null {
  const k = key.trim()
  if (k === '') return 'key-empty'
  if (k.startsWith('sb_secret_')) return 'key-secret'
  if (k.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
      if (payload.role === 'service_role') return 'key-secret'
    } catch {
      /* kein lesbares JWT: der Server entscheidet */
    }
  }
  return null
}

export function client(p: Project): SupabaseClient {
  return createClient(p.url, p.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pitwall-auth' } })
}

async function all<T>(sb: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from(table).select(columns).order('id').range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as T[]))
    if (data.length < PAGE) return rows
  }
}

export async function loadAll(sb: SupabaseClient): Promise<AllData> {
  const [vehicles, fuel, odometer, serviceItems, serviceRecords, serviceRecordItems, deadlines, expenses, documents] = await Promise.all([
    all<Vehicle>(sb, 'vehicles', 'id,name,fuelType,make,model,variant,licensePlate,firstRegistration,accentPalette,archived'),
    all<FuelEntry>(sb, 'fuel_entries', 'id,vehicleId,date,odometerKm,liters,totalPriceCents,pricePerLiterTenthCents,grade,isFullTank,station,receiptPhotoUri,note,createdAt'),
    all<OdometerReading>(sb, 'odometer_readings', 'id,vehicleId,date,odometerKm,source'),
    all<ServiceItem>(sb, 'service_items', 'id,vehicleId,name,intervalKm,intervalMonths,lastDoneDate,lastDoneKm'),
    all<ServiceRecord>(sb, 'service_records', 'id,vehicleId,date,odometerKm,workshop,positions,costCents,invoiceUri'),
    all<ServiceRecordItem>(sb, 'service_record_items', 'id,serviceRecordId,serviceItemId'),
    all<Deadline>(sb, 'deadlines', 'id,vehicleId,type,dueDate,title'),
    all<Expense>(sb, 'expenses', 'id,vehicleId,date,category,amountCents,interval,endDate,note'),
    all<DocumentRow>(sb, 'documents', 'id,vehicleId,type,fileUri,title,mimeType,createdAt'),
  ])
  return { vehicles, fuel, odometer, serviceItems, serviceRecords, serviceRecordItems, deadlines, expenses, documents }
}

/** Kurzlebiger Link (5 Minuten) auf eine Datei im privaten Bucket; `null`, wenn sie (noch) nicht hochgeladen ist. */
export async function fileLink(sb: SupabaseClient, userId: string, path: string): Promise<string | null> {
  const { data, error } = await sb.storage.from('files').createSignedUrl(`${userId}/${path}`, 300)
  return error || !data ? null : data.signedUrl
}
