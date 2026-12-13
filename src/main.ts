import type { SupabaseClient, Session } from '@supabase/supabase-js'
import './style.css'
import { todayLocal } from './calc/dates.ts'
import type { CostPeriod } from './calc/costs.ts'
import { overview } from './calc/overview.ts'
import {
  client, fileLink, keyProblem, loadAll, normalizeUrl, savedProject, saveProject, type AllData, type Project,
} from './data.ts'
import { h, icon } from './ui/dom.ts'
import * as pages from './ui/pages.ts'
import { applyPalette } from './ui/palette.ts'

const app = document.getElementById('app')!
const VEHICLE = 'pitwall-vehicle'

const ROUTES = [
  { id: 'start', title: 'Start', icon: 'home', render: pages.home },
  { id: 'tankbuch', title: 'Tankbuch', icon: 'fuel', render: pages.fuel },
  { id: 'kosten', title: 'Kosten', icon: 'euro', render: pages.costs },
  { id: 'wartung', title: 'Wartung', icon: 'wrench', render: pages.service },
  { id: 'fristen', title: 'Fristen', icon: 'calendar', render: pages.deadlines },
  { id: 'dokumente', title: 'Dokumente', icon: 'file', render: pages.documents },
] as const

let sb: SupabaseClient | null = null
let session: Session | null = null
let data: AllData | null = null
let costPeriod: CostPeriod = 'last12'
let signingOut = false

/** Abgelaufene Anmeldung (Refresh abgelehnt) führt zurück zur Anmeldung. */
function use(c: SupabaseClient): void {
  sb = c
  c.auth.onAuthStateChange((event, next) => {
    if (c !== sb) return
    session = next
    if (event === 'SIGNED_OUT' && !signingOut) signInView('Die Anmeldung ist abgelaufen. Bitte neu anmelden.')
  })
}

function route(): (typeof ROUTES)[number] {
  const id = location.hash.replace(/^#\/?/, '')
  return ROUTES.find((r) => r.id === id) ?? ROUTES[0]
}

function errorLine(text: string): HTMLElement {
  return h('div', { class: 'error', role: 'alert' }, icon('alert', 18), text)
}

// Anmeldung ------------------------------------------------------------------------------------------------------------

function signInView(message?: string): void {
  applyPalette(null)
  const project = savedProject()
  const url = h('input', { id: 'url', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://….supabase.co', value: project?.url ?? '' })
  const key = h('input', { id: 'key', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'sb_publishable_…', value: project?.key ?? '' })
  const email = h('input', { id: 'email', type: 'email', autocomplete: 'username', required: true })
  const password = h('input', { id: 'password', type: 'password', autocomplete: 'current-password', required: true })
  const error = h('div', {})
  const submit = h('button', { class: 'primary', type: 'submit' }, 'Anmelden')
  const field = (id: string, text: string, input: HTMLElement, hint?: string) =>
    h('label', { class: 'field', for: id }, h('span', { class: 'field-label' }, text), input, hint ? h('span', { class: 'field-hint' }, hint) : null)

  const form = h('form', {
    class: 'card form',
    onsubmit: async (e: Event) => {
      e.preventDefault()
      error.replaceChildren()
      const u = normalizeUrl(url.value)
      if (!u) return error.append(errorLine('Projekt-Adresse prüfen: https://<projekt>.supabase.co oder nur die Projekt-ID.'))
      const problem = keyProblem(key.value)
      if (problem === 'key-empty') return error.append(errorLine('Bitte den öffentlichen Schlüssel („Publishable key“) eintragen.'))
      if (problem === 'key-secret') return error.append(errorLine('Das ist ein geheimer Schlüssel. Hier gehört nur der öffentliche („Publishable key“) hin.'))
      submit.disabled = true
      submit.textContent = 'Anmelden …'
      const p: Project = { url: u, key: key.value.trim() }
      const c = client(p)
      const { data: res, error: err } = await c.auth.signInWithPassword({ email: email.value.trim(), password: password.value })
      password.value = ''
      submit.disabled = false
      submit.textContent = 'Anmelden'
      if (err || !res.session) {
        const status = (err as { status?: number } | null)?.status
        error.append(errorLine(
          status === 400 ? 'E-Mail oder Passwort stimmt nicht.'
            : status === 401 || status === 403 ? 'Der Schlüssel passt nicht zum Projekt.'
              : status === 429 ? 'Zu viele Versuche. Bitte später noch einmal.'
                : 'Anmeldung nicht möglich. Adresse und Verbindung prüfen.',
        ))
        return
      }
      saveProject(p)
      use(c)
      session = res.session
      await loadAndShow()
    },
  },
  h('h1', { class: 'title' }, 'Pitwall'),
  h('p', { class: 'intro' }, 'Melde dich mit demselben Konto an wie in der App. Bearbeiten geht in der App; hier kannst du alles ansehen.'),
  message ? errorLine(message) : null,
  field('url', 'Projekt-Adresse', url),
  field('key', 'Öffentlicher Schlüssel', key, 'Supabase → Project Settings → API Keys → Publishable key'),
  field('email', 'E-Mail', email),
  field('password', 'Passwort', password),
  error,
  submit,
  h('p', { class: 'note' }, 'Adresse, Schlüssel und Anmeldung bleiben nur in diesem Browser. Das Passwort wird nicht gespeichert. Die Daten kommen direkt aus deinem eigenen Supabase-Projekt.'),
  )
  app.replaceChildren(h('main', { class: 'center' }, form))
  ;(project ? email : url).focus()
}

async function signOut(): Promise<void> {
  signingOut = true
  await sb?.auth.signOut({ scope: 'local' })
  signingOut = false
  sb = null
  session = null
  data = null
  signInView()
}

// Daten ----------------------------------------------------------------------------------------------------------------

async function loadAndShow(): Promise<void> {
  app.replaceChildren(h('main', { class: 'center' }, h('div', { class: 'loading', role: 'status' }, 'Daten werden geladen …')))
  try {
    data = await loadAll(sb!)
    render()
  } catch (e) {
    const status = (e as { code?: string; status?: number }).code
    console.warn('Laden fehlgeschlagen', e)
    if (status === 'PGRST301' || status === 'PGRST303') return signInView('Die Anmeldung ist abgelaufen. Bitte neu anmelden.')
    app.replaceChildren(h('main', { class: 'center' }, h('div', { class: 'card form' },
      errorLine('Die Daten ließen sich nicht laden. Verbindung prüfen; ist das Datenbank-Skript eingespielt?'),
      h('button', { class: 'primary', type: 'button', onclick: () => loadAndShow() }, 'Noch einmal'),
      h('button', { class: 'secondary', type: 'button', onclick: () => signOut() }, 'Abmelden'),
    )))
  }
}

async function openFile(path: string): Promise<void> {
  // Fenster sofort öffnen, sonst blockt der Browser das Pop-up nach dem Warten auf den Link.
  const w = window.open('', '_blank')
  const link = sb && session ? await fileLink(sb, session.user.id, path) : null
  if (!link) {
    w?.close()
    alert('Die Datei ist noch nicht in Supabase. Sie wird beim nächsten Abgleich der App hochgeladen.')
    return
  }
  if (w) {
    w.opener = null
    w.location.href = link
  } else {
    location.href = link
  }
}

// Ansicht --------------------------------------------------------------------------------------------------------------

function render(): void {
  if (!data) return
  const vehicles = [...data.vehicles].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'de'))
  if (vehicles.length === 0) {
    applyPalette(null)
    document.title = 'Pitwall'
    app.replaceChildren(h('main', { class: 'center' }, h('div', { class: 'card form' },
      h('h1', { class: 'title' }, 'Noch keine Fahrzeuge'),
      h('p', { class: 'intro' }, 'Leg in der App ein Fahrzeug an und gleiche unter Mehr → Konto und Sync ab. Danach erscheint es hier.'),
      h('button', { class: 'primary', type: 'button', onclick: () => loadAndShow() }, 'Neu laden'),
      h('button', { class: 'secondary', type: 'button', onclick: () => signOut() }, 'Abmelden'),
    )))
    return
  }
  const chosen = localStorage.getItem(VEHICLE)
  const vehicle = vehicles.find((v) => v.id === chosen) ?? vehicles.find((v) => !v.archived) ?? vehicles[0]
  applyPalette(vehicle.accentPalette)
  const of = <T extends { vehicleId: string }>(list: T[]) => list.filter((x) => x.vehicleId === vehicle.id)
  const serviceRecords = of(data.serviceRecords)
  const recordIds = new Set(serviceRecords.map((r) => r.id))
  const today = todayLocal()
  const fuel = of(data.fuel)
  const expenses = of(data.expenses)
  const ov = overview({
    fuel, odometer: of(data.odometer), serviceItems: of(data.serviceItems), serviceRecords,
    serviceRecordItems: data.serviceRecordItems.filter((l) => recordIds.has(l.serviceRecordId)),
    deadlines: of(data.deadlines), expenses,
  }, today)
  const current = route()
  document.title = `${current.title} · ${vehicle.name} · Pitwall`

  const picker = h('select', {
    class: 'vehicle-select', 'aria-label': 'Fahrzeug wählen',
    onchange: (e: Event) => { localStorage.setItem(VEHICLE, (e.target as HTMLSelectElement).value); render() },
  }, vehicles.map((v) => h('option', { value: v.id, selected: v.id === vehicle.id }, v.archived ? `${v.name} (archiviert)` : v.name)))

  const sub = [vehicle.make, vehicle.model, vehicle.variant].filter(Boolean).join(' ')
  const header = h('header', { class: 'top' },
    h('div', { class: 'top-text' },
      h('div', { class: 'eyebrow' }, current.id === 'start' ? 'Mein Fahrzeug' : current.title),
      vehicles.length > 1 ? picker : h('h1', { class: 'title' }, vehicle.name),
      sub || vehicle.licensePlate ? h('div', { class: 'muted' }, [sub, vehicle.licensePlate].filter(Boolean).join(' · ')) : null,
    ),
    h('div', { class: 'top-actions' },
      h('button', { class: 'icon-button', type: 'button', title: 'Neu laden', 'aria-label': 'Neu laden', onclick: () => loadAndShow() }, icon('cloud')),
      h('button', { class: 'icon-button', type: 'button', title: 'Abmelden', 'aria-label': 'Abmelden', onclick: () => signOut() }, icon('logout')),
    ),
  )

  const ctx: pages.Ctx = {
    vehicle, fuel, serviceRecords, expenses, documents: of(data.documents), ov, today,
    openFile: (p) => void openFile(p),
    costPeriod,
    setCostPeriod: (p) => { costPeriod = p; render() },
  }

  const nav = h('nav', { class: 'floating-nav', 'aria-label': 'Bereiche' },
    ROUTES.map((r) => h('a', { href: `#/${r.id}`, class: r.id === current.id ? 'active' : '', 'aria-current': r.id === current.id ? 'page' : undefined },
      icon(r.icon), h('span', {}, r.title))))

  app.replaceChildren(h('main', { class: 'shell' }, header, current.render(ctx)), nav)
}

// Start ----------------------------------------------------------------------------------------------------------------

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0) })

async function start(): Promise<void> {
  const project = savedProject()
  if (!project) return signInView()
  const c = client(project)
  const { data: s } = await c.auth.getSession()
  if (!s.session) return signInView()
  use(c)
  session = s.session
  await loadAndShow()
}

void start()
