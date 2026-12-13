/** Die sieben Akzentpaletten der App (core/design/Color.kt): accent, soft, tint, onSurface – hell und dunkel. */
type Colors = [string, string, string, string]

const PALETTES: Record<string, { light: Colors; dark: Colors }> = {
  RED: { light: ['#C81E1E', '#FDE2E2', '#FFD6D6', '#C81E1E'], dark: ['#C81E1E', '#3B1618', '#FFD6D6', '#F87171'] },
  BLUE: { light: ['#1D4ED8', '#E0E7FF', '#DBE4FF', '#1D4ED8'], dark: ['#1D4ED8', '#172045', '#DBE4FF', '#8AA8FF'] },
  GREEN: { light: ['#15803D', '#DCFCE7', '#CFF5DC', '#15803D'], dark: ['#15803D', '#12301E', '#CFF5DC', '#4ADE80'] },
  ORANGE: { light: ['#C2410C', '#FFEDD5', '#FFE0C7', '#C2410C'], dark: ['#C2410C', '#3A1D0E', '#FFE0C7', '#FB923C'] },
  VIOLET: { light: ['#6D28D9', '#EDE9FE', '#E2D9FF', '#6D28D9'], dark: ['#6D28D9', '#261A45', '#E2D9FF', '#A78BFA'] },
  PETROL: { light: ['#0F766E', '#CCFBF1', '#C5F2EA', '#0F766E'], dark: ['#0F766E', '#0F2E2B', '#C5F2EA', '#2DD4BF'] },
  GRAPHITE: { light: ['#1F2937', '#E5E7EB', '#D1D5DB', '#1F2937'], dark: ['#2A2A31', '#26262C', '#D1D5DB', '#D1D5DB'] },
}

const dark = window.matchMedia('(prefers-color-scheme: dark)')

/** Setzt die Akzentfarben als CSS-Variablen; folgt Hell/Dunkel des Systems. */
export function applyPalette(name: string | null): void {
  const set = () => {
    const p = PALETTES[name ?? ''] ?? PALETTES.RED
    const [accent, soft, tint, onSurface] = dark.matches ? p.dark : p.light
    const s = document.documentElement.style
    s.setProperty('--accent', accent)
    s.setProperty('--soft', soft)
    s.setProperty('--tint', tint)
    s.setProperty('--on-surface-accent', onSurface)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark.matches ? '#0B0B0F' : '#F3F4F6')
  }
  set()
  dark.onchange = set
}
