import './style.css'
import { catalogue, botanicalNames, category, wildPlant } from './catalogue'
import { architectures, bladeShapes, expandLSystem, growthOf, parseLSystem, random, species } from './plants'
import type { BranchRecord, Growth, Organ, Plant, RenderStyle } from './plants'
import { defaultLighting, Stage, thumbnail } from './stage'
import { ForestAudio } from './atmosphere'
import { defaultForest, woodlandEnvironment, readCollection, seed, studioEnvironment, uid, writeCollection } from './project'
import type { ForestSettings, Mode, Placement, SavedPlant } from './project'

const icons = import.meta.glob<string>('../node_modules/lucide-static/icons/{sprout,trees,leaf,bookmark,dices,sliders-horizontal,focus,rotate-3d,move,mouse,expand,grid-3x3,check,plus,x,undo-2,redo-2,sun,trash-2,palette,mouse-pointer-2,shuffle,download,image,box,volume-2,volume-x,wind,folder,search,crosshair,flower-2,layers,copy,pencil,eye,person-standing,link,refresh-ccw}.svg', { eager: true, query: '?raw', import: 'default' })
const icon = (name: string) => (icons[`../node_modules/lucide-static/icons/${name}.svg`] ?? '').replace('<svg', '<svg aria-hidden="true" focusable="false"')
const byId = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const button = (text: string, key: string, glyph: string, cls = 'secondary') => `<button type="button" class="${cls}" id="${key}">${icon(glyph)}<span>${text}</span></button>`
const iconButton = (text: string, key: string, glyph: string, pressed?: boolean) => `<button type="button" class="icon-button" id="${key}" title="${text}" aria-label="${text}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}>${icon(glyph)}</button>`
const clone = <T,>(value: T): T => structuredClone(value)

interface ThemeDef { label: string; dark: boolean; swatch: [string, string, string]; vars: Record<string, string> }
const THEME_VARS = ['--shell', '--panel', '--field', '--surface', '--line', '--edge', '--ink', '--text', '--muted', '--olive', '--selected', '--amber', '--blue', '--danger', '--scene-0', '--scene-1', '--scene-2'] as const
const THEMES: Record<string, ThemeDef> = {
  verdant: { label: 'Verdant (default)', dark: true, swatch: ['#282828', '#a9b665', '#d4be98'], vars: {} },
  gruvbox: { label: 'Gruvbox Dark', dark: true, swatch: ['#282828', '#b8bb26', '#ebdbb2'], vars: { '--shell': '#1d1d1d', '--panel': '#282828', '--field': '#242424', '--surface': '#3c3836', '--line': '#3c3836', '--edge': '#504945', '--ink': '#ebdbb2', '--text': '#d5c4a1', '--muted': '#a89984', '--olive': '#b8bb26', '--selected': '#3f4423', '--amber': '#fabd2f', '--blue': '#83a598', '--danger': '#fb4934', '--scene-0': '#3b3a2e', '--scene-1': '#282828', '--scene-2': '#1d1d1d' } },
  catppuccin: { label: 'Catppuccin Mocha', dark: true, swatch: ['#1e1e2e', '#cba6f7', '#cdd6f4'], vars: { '--shell': '#181825', '--panel': '#1e1e2e', '--field': '#1e1e2e', '--surface': '#313244', '--line': '#313244', '--edge': '#45475a', '--ink': '#cdd6f4', '--text': '#cdd6f4', '--muted': '#a6adc8', '--olive': '#cba6f7', '--selected': '#3b3654', '--amber': '#f9e2af', '--blue': '#89b4fa', '--danger': '#f38ba8', '--scene-0': '#33304d', '--scene-1': '#1e1e2e', '--scene-2': '#141420' } },
  'catppuccin-latte': { label: 'Catppuccin Latte', dark: false, swatch: ['#eff1f5', '#8839ef', '#4c4f69'], vars: { '--shell': '#e6e9ef', '--panel': '#eff1f5', '--field': '#eff1f5', '--surface': '#ccd0da', '--line': '#ccd0da', '--edge': '#bcc0cc', '--ink': '#4c4f69', '--text': '#4c4f69', '--muted': '#8c8fa1', '--olive': '#8839ef', '--selected': '#ddd3f5', '--amber': '#df8e1d', '--blue': '#1e66f5', '--danger': '#d20f39', '--scene-0': '#e3e0f0', '--scene-1': '#eff1f5', '--scene-2': '#dde1ea' } },
  everforest: { label: 'Everforest Dark', dark: true, swatch: ['#2d353b', '#a7c080', '#d3c6aa'], vars: { '--shell': '#232a2e', '--panel': '#2d353b', '--field': '#2d353b', '--surface': '#3d484d', '--line': '#3d484d', '--edge': '#4b585f', '--ink': '#d3c6aa', '--text': '#d8c9a3', '--muted': '#859289', '--olive': '#a7c080', '--selected': '#3d4a3a', '--amber': '#dbbc7f', '--blue': '#7fbbb3', '--danger': '#e67e80', '--scene-0': '#35413c', '--scene-1': '#2d353b', '--scene-2': '#22282c' } },
  'everforest-light': { label: 'Everforest Light', dark: false, swatch: ['#f3ead3', '#8da101', '#5c6a72'], vars: { '--shell': '#e9e2cb', '--panel': '#f3ead3', '--field': '#f3ead3', '--surface': '#e5ddc5', '--line': '#e5ddc5', '--edge': '#c9c2ab', '--ink': '#5c6a72', '--text': '#434f55', '--muted': '#93a1a1', '--olive': '#8da101', '--selected': '#e7e9cb', '--amber': '#dfa000', '--blue': '#3a94c5', '--danger': '#f85552', '--scene-0': '#e9e4cd', '--scene-1': '#f3ead3', '--scene-2': '#e2dabf' } },
  'rose-pine': { label: 'Rosé Pine', dark: true, swatch: ['#191724', '#c4a7e7', '#e0def4'], vars: { '--shell': '#13111d', '--panel': '#191724', '--field': '#191724', '--surface': '#26233a', '--line': '#26233a', '--edge': '#403d52', '--ink': '#e0def4', '--text': '#e0def4', '--muted': '#908caa', '--olive': '#c4a7e7', '--selected': '#2e2a4a', '--amber': '#f6c177', '--blue': '#9ccfd8', '--danger': '#eb6f92', '--scene-0': '#262038', '--scene-1': '#191724', '--scene-2': '#13111d' } },
  'tokyo-night': { label: 'Tokyo Night', dark: true, swatch: ['#1a1b26', '#7aa2f7', '#c0caf5'], vars: { '--shell': '#16161e', '--panel': '#1a1b26', '--field': '#1a1b26', '--surface': '#24283b', '--line': '#24283b', '--edge': '#3b4261', '--ink': '#c0caf5', '--text': '#c0caf5', '--muted': '#565f89', '--olive': '#7aa2f7', '--selected': '#2c3150', '--amber': '#e0af68', '--blue': '#bb9af7', '--danger': '#f7768e', '--scene-0': '#232742', '--scene-1': '#1a1b26', '--scene-2': '#12131d' } },
  dracula: { label: 'Dracula', dark: true, swatch: ['#282a36', '#bd93f9', '#f8f8f2'], vars: { '--shell': '#21222c', '--panel': '#282a36', '--field': '#282a36', '--surface': '#343746', '--line': '#44475a', '--edge': '#6272a4', '--ink': '#f8f8f2', '--text': '#f8f8f2', '--muted': '#6272a4', '--olive': '#bd93f9', '--selected': '#3d3555', '--amber': '#f1fa8c', '--blue': '#8be9fd', '--danger': '#ff5555', '--scene-0': '#353849', '--scene-1': '#282a36', '--scene-2': '#1e1f29' } },
  nord: { label: 'Nord', dark: true, swatch: ['#2e3440', '#88c0d0', '#d8dee9'], vars: { '--shell': '#242933', '--panel': '#2e3440', '--field': '#2e3440', '--surface': '#434c5e', '--line': '#3b4252', '--edge': '#4c566a', '--ink': '#d8dee9', '--text': '#d8dee9', '--muted': '#7b88a1', '--olive': '#88c0d0', '--selected': '#3a4a5a', '--amber': '#ebcb8b', '--blue': '#81a1c1', '--danger': '#bf616a', '--scene-0': '#3b4252', '--scene-1': '#2e3440', '--scene-2': '#232833' } },
  solarized: { label: 'Solarized Dark', dark: true, swatch: ['#002b36', '#859900', '#93a1a1'], vars: { '--shell': '#00151c', '--panel': '#002b36', '--field': '#002b36', '--surface': '#073642', '--line': '#073642', '--edge': '#586e75', '--ink': '#93a1a1', '--text': '#93a1a1', '--muted': '#586e75', '--olive': '#859900', '--selected': '#0b3f3a', '--amber': '#b58900', '--blue': '#268bd2', '--danger': '#dc322f', '--scene-0': '#073642', '--scene-1': '#002b36', '--scene-2': '#00151c' } },
  onedark: { label: 'One Dark', dark: true, swatch: ['#282c34', '#61afef', '#abb2bf'], vars: { '--shell': '#21252b', '--panel': '#282c34', '--field': '#282c34', '--surface': '#3e4451', '--line': '#3e4451', '--edge': '#4b5263', '--ink': '#abb2bf', '--text': '#abb2bf', '--muted': '#5c6370', '--olive': '#61afef', '--selected': '#2f3a4d', '--amber': '#e5c07b', '--blue': '#61afef', '--danger': '#e06c75', '--scene-0': '#2f3642', '--scene-1': '#282c34', '--scene-2': '#1c1f26' } },
  kanagawa: { label: 'Kanagawa', dark: true, swatch: ['#1f1f28', '#dca561', '#dcd7ba'], vars: { '--shell': '#181820', '--panel': '#1f1f28', '--field': '#1f1f28', '--surface': '#2a2a37', '--line': '#2a2a37', '--edge': '#363646', '--ink': '#dcd7ba', '--text': '#dcd7ba', '--muted': '#727169', '--olive': '#dca561', '--selected': '#3a2c22', '--amber': '#ff9e3b', '--blue': '#7fb4ca', '--danger': '#e46876', '--scene-0': '#2a2430', '--scene-1': '#1f1f28', '--scene-2': '#16161e' } },
}
let currentTheme = 'verdant'
function applyTheme(name: string, save = true) {
  const theme = THEMES[name] ?? THEMES.verdant
  const root = document.documentElement
  for (const key of THEME_VARS) root.style.removeProperty(key)
  for (const [key, value] of Object.entries(theme.vars)) root.style.setProperty(key, value)
  root.style.colorScheme = theme.dark ? 'dark' : 'light'
  root.dataset.theme = name in THEMES ? name : 'verdant'
  currentTheme = name in THEMES ? name : 'verdant'
  if (save) { try { localStorage.setItem('verdant.theme', currentTheme) } catch { /* Session preference still works. */ } }
  document.querySelectorAll<HTMLButtonElement>('[data-theme-pick]').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.themePick === currentTheme)))
}
function renderThemeMenu() {
  byId('theme-menu').innerHTML = Object.entries(THEMES).map(([name, theme]) =>
    `<button type="button" class="theme-option" data-theme-pick="${name}" aria-pressed="${name === currentTheme}">
      <span class="theme-swatches"><i style="background:${theme.swatch[0]}"></i><i style="background:${theme.swatch[1]}"></i><i style="background:${theme.swatch[2]}"></i></span>
      <span>${theme.label}</span></button>`).join('')
}

let collection = readCollection()
let mode: Mode = 'studio'
let plant = clone(catalogue[0])
let baseline = clone(plant)
let selected = 'preset-0'
try {
  const shared = location.hash.match(/#p=([A-Za-z0-9_-]+)/)
  if (shared) {
    const padded = shared[1] + '='.repeat((4 - shared[1].length % 4) % 4)
    const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
    const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0)))) as Plant
    if (decoded && typeof decoded.height === 'number' && typeof decoded.seed === 'number' && typeof decoded.form === 'string') {
      plant = decoded
      baseline = clone(plant)
      selected = 'shared'
    }
  }
} catch { /* A malformed link falls back to the opening oak. */ }
if (selected !== 'shared') {
  try {
    const saved = JSON.parse(localStorage.getItem('verdant.session.v1') ?? 'null') as Plant | null
    if (saved && typeof saved.height === 'number' && typeof saved.seed === 'number' && typeof saved.form === 'string') {
      plant = saved
      baseline = clone(plant)
      selected = 'session'
    }
  } catch { /* Session restore is best-effort. */ }
}
let library = 'presets'
let style: RenderStyle = 'realistic'
try {
  const prior = localStorage.getItem('verdant.render-style')
  if (prior === 'realistic' || prior === 'ultra') style = prior
} catch { /* The current session can still change the render style. */ }
let lighting = { ...defaultLighting }
let otherLighting = { ...defaultLighting, elevation: 30, azimuth: -43, tone: '#fff0ce' }
let environment = clone(studioEnvironment)
let otherEnvironment = clone(woodlandEnvironment)
let forest = { ...defaultForest }
let snapshotPool: Plant[] | undefined
let generated: SavedPlant[] = []
let generatedKey = ''
let selectedForest = ''
let placements: Placement[] = []
const excluded = new Set<string>()
let brush: Plant | undefined
let placing = false
try {
  const savedForest = JSON.parse(localStorage.getItem('verdant.forest-session.v1') ?? 'null') as Record<string, unknown> | null
  if (savedForest && typeof (savedForest.forest as ForestSettings | undefined)?.seed === 'number') {
    forest = { ...defaultForest, ...(savedForest.forest as ForestSettings) }
    placements = Array.isArray(savedForest.placements) ? savedForest.placements as Placement[] : []
    selectedForest = typeof savedForest.selectedForest === 'string' ? savedForest.selectedForest : ''
    if (Array.isArray(savedForest.excluded)) for (const id of savedForest.excluded as string[]) excluded.add(id)
    if (savedForest.brush) brush = savedForest.brush as Plant
    if (Array.isArray(savedForest.snapshotPool)) snapshotPool = savedForest.snapshotPool as Plant[]
    if (savedForest.environment) environment = { ...environment, ...(savedForest.environment as typeof environment) }
    if (savedForest.otherEnvironment) otherEnvironment = { ...otherEnvironment, ...(savedForest.otherEnvironment as typeof otherEnvironment) }
    if (savedForest.lighting) lighting = { ...lighting, ...(savedForest.lighting as typeof lighting) }
    if (savedForest.otherLighting) otherLighting = { ...otherLighting, ...(savedForest.otherLighting as typeof otherLighting) }
    if (savedForest.style === 'poly' || savedForest.style === 'realistic' || savedForest.style === 'ultra') style = savedForest.style
  }
} catch { /* Forest session restore is best-effort. */ }
let selectedOrgan = ''
let isolated = false
let foliage = true
let guides = true
let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
let silent = true
const audio = new ForestAudio()
let stage: Stage | undefined
let nextFrame = 0
let reframe = false
let sceneDirty = true
let thumbFrame = 0
let toastTimer = 0
let saveAction: { kind: 'plant'; plant: Plant } | { kind: 'forest' } | { kind: 'organ'; organ: Organ } | undefined
let busy = false
const thumbs = new Map<string, string>()
let growthT = 1
let growthAnim = 0
let compareMode = 0
let lastSessionSave = 0
let lastForestSave = 0
let selectedBranchId = ''
let graftKind: Organ['kind'] | '' = ''
let draggingBranch = false
let switchWarned = false
let inspectorOpen = false
let wireframe = false
let handlesOn = true
try { handlesOn = localStorage.getItem('verdant.handles') !== '0' } catch { /* Default visible. */ }

let resetOnNew = false
try { resetOnNew = localStorage.getItem('verdant.reset-on-new') === '1' } catch { /* Default off: reseeding keeps your edits. */ }
let varySeed = false
try { varySeed = localStorage.getItem('verdant.vary-seed') === '1' } catch { /* Default off: placements are identical copies. */ }

function clearUserMods() {
  plant.branchMods = undefined
  if (plant.organs) plant.organs = plant.organs.filter(organ => organ.branch === undefined)
}

function setHandles(enabled: boolean) {
  handlesOn = enabled
  stage?.setHandlesVisible(enabled)
  document.getElementById('handles')?.setAttribute('aria-pressed', String(enabled))
  try { localStorage.setItem('verdant.handles', enabled ? '1' : '0') } catch { /* Session preference still works. */ }
}
let traySuppressClick = false

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="workspace">
  <section class="viewport" id="viewport" aria-label="3D viewport">
    <div class="viewport-canvas">
      <div id="render-host"></div>
      <div id="webgl-error" hidden>Enable WebGL 2 to view the scene.</div>
      <div class="float-brand">
        <span class="brand-mark">${icon('sprout')}</span>
        <div class="float-heading"><h1 id="scene-title">English Oak</h1><p id="scene-subtitle"></p></div>
        <div class="float-actions">
          <nav class="modes" aria-label="Workspace">
            <button type="button" data-mode="studio" aria-pressed="true">${icon('sprout')}<span>Studio</span></button>
            <button type="button" data-mode="forest" aria-pressed="false">${icon('trees')}<span>Forest</span></button>
          </nav>
          <button type="button" class="secondary" id="inspector-toggle" aria-pressed="false">${icon('sliders-horizontal')}<span>Tree</span></button>
          ${button('Randomize', 'random-top', 'dices', 'secondary')}
          ${button('Reset', 'reset-plant', 'refresh-ccw', 'secondary')}
          <details class="export-menu" id="export-menu">
            <summary class="secondary" aria-label="Export">${icon('download')}<span>Export</span></summary>
            <div class="export-options">
              <button type="button" data-export="png">${icon('image')}<span>Save render</span><small>PNG</small></button>
              <button type="button" data-export="strip">${icon('image')}<span>Growth strip</span><small>PNG</small></button>
              <button type="button" data-export="glb">${icon('box')}<span>Save 3D object</span><small>GLB</small></button>
              <button type="button" data-export="obj" id="obj-export">${icon('box')}<span>Save as Wavefront</span><small>OBJ</small></button>
            </div>
          </details>
          ${button('Save', 'top-action', 'bookmark', 'primary')}
          ${button('Share', 'share', 'link', 'secondary')}
        </div>
      </div>
      <div class="theme-picker">
        <button type="button" class="secondary" id="theme-toggle" aria-pressed="false" title="Color theme">${icon('palette')}<span>Theme</span></button>
        <div class="theme-menu" id="theme-menu" hidden></div>
        <button type="button" class="secondary forest-only" id="forest-only" aria-pressed="false" title="Only my placed trees — no wild scatter" hidden>My trees only</button>
      </div>
      <div class="forest-actions" id="forest-actions" hidden>
        <div class="forest-actions-head"><strong id="forest-actions-name"></strong><button type="button" id="forest-actions-close" aria-label="Clear selection">${icon('x')}</button></div>
        <p id="forest-actions-meta"></p>
        <div class="forest-actions-row">
          <button type="button" class="primary big-btn" id="forest-edit">${icon('pencil')}<span>Edit in Studio</span></button>
          <button type="button" class="secondary big-btn" id="forest-place" aria-pressed="false">${icon('crosshair')}<span>Place a copy</span></button>
          <button type="button" class="secondary big-btn" id="forest-save">${icon('bookmark')}<span>Save plant</span></button>
        </div>
        <label class="check-row forest-vary"><span>Vary seed each placement</span><input type="checkbox" id="vary-seed"></label>
      </div>
      <aside class="inspector" id="inspector" aria-label="Plant controls" hidden>
        <div class="inspector-head"><strong id="inspector-title">Tree</strong><button type="button" id="inspector-close" aria-label="Close controls">${icon('x')}</button></div>
        <div id="inspector-content"></div>
      </aside>
      <div class="parts-tray" id="parts-tray" aria-label="Plant parts — click to plant, drag the tray to browse"></div>
      <div class="growth-ui" id="growth-ui">
        <input id="growth-scrub" type="range" min="0" max="1000" step="1" value="1000" aria-label="Growth timeline — scrub to replay growth from trunk to crown">
        <button type="button" id="growth-label" class="growth-label-btn" aria-pressed="false" title="Play growth from seed to mature tree">▶ Mature tree · 100%</button>
        ${iconButton('Undo', 'undo', 'undo-2')}
        ${iconButton('Redo', 'redo', 'redo-2')}
        <label class="seed-token" for="seed">Seed <input id="seed" type="number" min="0" max="4294967295" aria-label="Scene seed"></label>
        <label class="seed-token reset-toggle" title="When on, reseeding discards your branch bends and grafted organs first"><input type="checkbox" id="reset-on-new"> Reset on reseed</label>
        ${iconButton('Reseed', 'seed-reroll', 'dices')}
        ${iconButton('Frame scene', 'frame', 'focus')}
        ${iconButton('Compare with original', 'compare', 'layers', false)}
        ${iconButton('Sound', 'audio', 'volume-x', false)}
        ${iconButton('Buds and handles', 'handles', 'eye', true)}
        <button type="button" id="scene-status" class="scene-status-mini" aria-pressed="false" title="View the model as its triangles"></button>
        <div class="quality-switch" role="group" aria-label="Render quality">
          <button type="button" data-style="poly" title="Low Poly">Low</button><button type="button" data-style="realistic" title="Realistic">Real</button><button type="button" data-style="ultra" title="Ultra">Ultra</button>
        </div>
      </div>
      <div class="branch-chip" id="branch-chip" hidden>
        <div class="branch-chip-head"><strong id="branch-title">Branch</strong><button type="button" id="branch-close" aria-label="Close branch details">${icon('x')}</button></div>
        <p id="branch-meta"></p>
        <canvas id="branch-graph" width="214" height="64" aria-label="Branch lineage graph — click a point to select that branch"></canvas>
        <p class="branch-hint" id="branch-hint">Drag the glowing tip to bend this branch.</p>
        <div class="branch-actions">
          <button type="button" class="secondary" id="bend-all">Apply bend to all</button>
          <button type="button" class="secondary" id="bend-reset">Reset bend</button>
        </div>
        <div class="graft-row" role="group" aria-label="Graft a component">
          <span>Graft:</span>
          <button type="button" class="secondary" data-graft="Leaf" aria-pressed="false">Leaf</button>
          <button type="button" class="secondary" data-graft="Flower" aria-pressed="false">Flower</button>
          <button type="button" class="secondary" data-graft="Fruit" aria-pressed="false">Fruit</button>
          <button type="button" class="secondary" data-graft="Cap" aria-pressed="false">Cap</button>
        </div>
        <p class="branch-hint" id="graft-hint" hidden>Click a branch to graft there. Growth controls and grafts are saved with the plant.</p>
      </div>
      <div class="handle-hint" id="handle-hint" hidden></div>
      <div class="viewport-strip" id="placement-hint" hidden role="status">Click the terrain to plant <span></span><button type="button" id="stop-place" aria-label="Stop placing">${icon('x')}</button></div>
    </div>
  </section>
</main>
<div id="toast" role="status" hidden></div>`

function toast(message: string) {
  const el = byId('toast')
  el.textContent = message
  el.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { el.hidden = true }, 3000)
}

function persist(next: typeof collection) {
  try { writeCollection(next) } catch { toast('Browser storage is unavailable or full.'); return false }
  collection = next
  return true
}

function fmtTris(n: number) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

function growthStageLabel(t: number) {
  if (t <= 0) return 'Seed'
  if (t < .06) return 'Trunk & roots'
  if (t < .3) return 'First branches'
  if (t < .65) return 'Branching out'
  if (t < .92) return 'Crown & branchlets'
  if (t < 1) return 'Leaves & tips'
  return 'Mature tree'
}

function paintGrowthUI() {
  const scrub = byId<HTMLInputElement>('growth-scrub')
  scrub.value = String(Math.round(growthT * 1000))
  scrub.style.setProperty('--progress', `${growthT * 100}%`)
  const label = byId<HTMLButtonElement>('growth-label')
  label.textContent = `${growthAnim ? '❚❚' : '▶'} ${growthStageLabel(growthT)} · ${Math.round(growthT * 100)}%`
  label.setAttribute('aria-pressed', String(Boolean(growthAnim)))
  label.title = growthAnim ? 'Pause growth' : 'Play growth from seed to mature tree'
}

function stopGrowthAnim() {
  if (growthAnim) cancelAnimationFrame(growthAnim)
  growthAnim = 0
  paintGrowthUI()
}

function playGrowth() {
  stopGrowthAnim()
  if (growthT >= .999) { growthT = 0; stage?.setGrowth(0) }
  const start = performance.now() - growthT * 4000
  const step = (now: number) => {
    growthT = Math.min(1, (now - start) / 4000)
    stage?.setGrowth(growthT)
    paintGrowthUI()
    if (growthT < 1) growthAnim = requestAnimationFrame(step)
    else stopGrowthAnim()
  }
  growthAnim = requestAnimationFrame(step)
}

function selectedRecord(): BranchRecord | undefined {
  return stage?.branchById(selectedBranchId)
}

function renderBranchChip() {
  const chip = byId('branch-chip')
  const record = selectedRecord()
  chip.hidden = !record || mode !== 'studio'
  document.querySelectorAll<HTMLButtonElement>('[data-graft]').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.graft === graftKind)))
  byId('graft-hint').hidden = !graftKind
  if (!record) return
  byId('branch-title').textContent = record.label
  const bent = record.offset.some(value => Math.abs(value) > .0005)
  byId('branch-meta').textContent =
    `${record.parent} · ${record.kind}${record.depth > 1 ? ` · generation ${record.depth}` : ''} · ${record.length.toFixed(2)} m · ${Math.round(record.angleDeg)}°` +
    `\nAppears at ${Math.round(record.born * 100)}% of growth` +
    (bent ? `\nBent by [${record.offset.map(value => value.toFixed(2)).join(', ')}]` : '')
  byId<HTMLButtonElement>('bend-reset').disabled = !bent
  byId<HTMLButtonElement>('bend-all').disabled = !bent
  byId('branch-hint').textContent = record.index < 0
    ? 'The trunk frames everything else. Bend a branch instead.'
    : 'Drag the glowing tip to bend this branch.'
  drawBranchGraph(record)
}

function drawBranchGraph(selected: BranchRecord) {
  const canvas = byId<HTMLCanvasElement>('branch-graph')
  const ctx = canvas.getContext('2d')
  if (!ctx || !stage) return
  const records = stage.branches()
  const W = canvas.width
  const H = canvas.height
  ctx.clearRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(166,174,131,.25)'
  ctx.beginPath()
  ctx.moveTo(8, H - 10)
  ctx.lineTo(W - 8, H - 10)
  ctx.stroke()
  const maxY = Math.max(.01, plant.height)
  const px = (record: BranchRecord) => 8 + record.born * (W - 16)
  const py = (record: BranchRecord) => H - 10 - (record.tip[1] / maxY) * (H - 18)
  for (const record of records) {
    ctx.strokeStyle = 'rgba(166,174,131,.45)'
    ctx.beginPath()
    ctx.moveTo(8, H - 10)
    ctx.lineTo(px(record), py(record))
    ctx.stroke()
  }
  for (const record of records) {
    const isSel = record.id === selected.id
    ctx.beginPath()
    ctx.arc(px(record), py(record), isSel ? 5 : 3, 0, Math.PI * 2)
    ctx.fillStyle = record.id === 'trunk' ? '#e8b07a' : isSel ? '#ffd166' : '#a6ae83'
    ctx.fill()
    if (isSel) { ctx.strokeStyle = '#ffd166'; ctx.stroke() }
  }
  ctx.fillStyle = 'rgba(166,174,131,.8)'
  ctx.font = '9px sans-serif'
  ctx.fillText('born →', 8, H - 1)
  ctx.fillText('height ↑', W - 44, 10)
}

const plantSnap = () => JSON.stringify(plant)
let past: string[] = []
let future: string[] = []
let pendingSnap: string | undefined
let witnessOn = false

function paintHistoryButtons() {
  const undo = document.getElementById('undo') as HTMLButtonElement | null
  const redo = document.getElementById('redo') as HTMLButtonElement | null
  if (undo) undo.disabled = !past.length
  if (redo) redo.disabled = !future.length
}

function pushPast(state: string) {
  past.push(state)
  if (past.length > 80) past.shift()
  future = []
  pendingSnap = undefined
  paintHistoryButtons()
}

function restorePlant(json: string) {
  plant = JSON.parse(json) as Plant
  renderEditor(true)
  renderLibrary()
  schedule(true)
}

function undoPlant() {
  if (!past.length || activePointers.size) return
  future.push(plantSnap())
  restorePlant(past.pop()!)
  paintHistoryButtons()
}

function redoPlant() {
  if (!future.length || activePointers.size) return
  past.push(plantSnap())
  restorePlant(future.pop()!)
  paintHistoryButtons()
}

function encodePlant(value: Plant) {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const presetRows = catalogue.map((specimen, i) => ({ id: `preset-${i}`, plant: specimen }))
function getGenerated() {
  const key = `${forest.seed}:${forest.count}:${forest.canopy}:${forest.fungi}`
  if (key === generatedKey) return generated
  generatedKey = key
  const rng = random(forest.seed)
  generated = Array.from({ length: forest.count }, (_, i) => {
    const n = Math.floor(rng() * 4294967296)
    const f = i / Math.max(forest.count, 1)
    const type = f >= forest.canopy / 100 ? 'plant' : 'tree'
    let specimen = wildPlant(n, type)
    if (type === 'plant') {
      const fungi = f < (forest.canopy + forest.fungi) / 100
      for (let j = 1; j <= 80 && (category(specimen) === 'Fungi') !== fungi; j++) specimen = wildPlant((n + 7949 * j) >>> 0, 'plant')
    }
    specimen.name += ` ${String(i + 1).padStart(2, '0')}`
    return { id: `wild-${i}`, plant: specimen }
  })
  return generated
}
function sourceRows() {
  if (forest.source === 'wild') return getGenerated()
  return forest.source === 'saved' ? collection.plants : presetRows
}
function activePool() {
  return snapshotPool ?? sourceRows().filter(item => !excluded.has(item.id)).map(item => item.plant)
}
function libraryRows() {
  if (library === 'generated') return getGenerated()
  if (library === 'saved') return collection.plants
  return presetRows
}

function queueThumbs() {
  if (!stage || thumbFrame) return
  const tray = byId('parts-tray')
  if (!tray) return
  const panel = tray.getBoundingClientRect()
  const target = [...tray.querySelectorAll<HTMLElement>('[data-thumb]')].find(el => {
    if (thumbs.has(el.dataset.thumb!)) return false
    const box = el.getBoundingClientRect()
    return box.right > panel.left + 24 && box.left < panel.right - 24
  })
  if (!target) return
  thumbFrame = window.setTimeout(() => {
    thumbFrame = 0
    const entry = presetRows.find(item => item.id === target.dataset.thumb)
    if (entry) {
      try {
        const src = thumbnail(entry.plant)
        thumbs.set(entry.id, src)
        const image = new Image()
        image.src = src
        image.alt = ''
        target.replaceChildren(image)
      } catch {
        thumbs.set(entry.id, '')
      }
    }
    if (target.isConnected) queueThumbs()
  }, 55)
}
function renderLibrary() {
  const tray = byId('parts-tray')
  const scroll = tray.scrollLeft
  const presetToken = (specimen: Plant, i: number) => {
    const art = thumbs.get(`preset-${i}`)
    return `<button type="button" class="tray-token" data-tray-preset="${i}" aria-pressed="${selected === `preset-${i}`}" title="Plant ${esc(specimen.name)}">
      <span class="row-swatch" data-thumb="preset-${i}" style="--specimen:${specimen.leaf}">${art ? `<img src="${art}" alt="">` : icon(category(specimen) === 'Trees' ? 'trees' : 'leaf')}</span>
      <span><strong>${esc(specimen.name)}</strong><small>${growthOf(specimen).architecture} · ${specimen.height.toFixed(specimen.height < 1 ? 2 : 1)} m</small></span></button>`
  }
  tray.innerHTML = `
    <button type="button" class="tray-token wild" data-tray-wild="tree" title="Grow a random tree">${icon('dices')}<span><strong>Wild tree seed</strong><small>random tree</small></span></button>
    <button type="button" class="tray-token wild" data-tray-wild="plant" title="Grow a random plant">${icon('dices')}<span><strong>Wild plant seed</strong><small>random plant</small></span></button>
    ${catalogue.map(presetToken).join('')}
    ${collection.plants.map(item => `<span class="tray-token">
      <button type="button" class="tray-main" data-tray-saved="${esc(item.id)}" aria-pressed="${selected === item.id}"><span class="row-swatch" style="--specimen:${item.plant.leaf}">${icon('leaf')}</span><span><strong>${esc(item.plant.name)}</strong><small>saved</small></span></button>
      <button type="button" class="row-action tray-delete" data-tray-delete="${esc(item.id)}" aria-label="Remove ${esc(item.plant.name)}" title="Remove">${icon('trash-2')}</button></span>`).join('')}
    ${collection.forests.map(item => `<span class="tray-token">
      <button type="button" class="tray-main" data-tray-forest="${esc(item.id)}" aria-pressed="${selectedForest === item.id}"><span class="row-swatch">${icon('trees')}</span><span><strong>${esc(item.name)}</strong><small>${item.placements.length} placed · ${item.settings?.placement === 'manual' ? 'manual' : 'random'}</small></span></button>
      <button type="button" class="row-action tray-delete" data-tray-forest-delete="${esc(item.id)}" aria-label="Remove ${esc(item.name)}" title="Remove forest">${icon('trash-2')}</button></span>`).join('')}
    <button type="button" class="tray-token danger" data-clear-saved title="Remove all saved plants and forests, clear the session, and return to the English Oak">${icon('trash-2')}<span><strong>Clear saved</strong><small>${collection.plants.length + collection.forests.length ? `${collection.plants.length} plants · ${collection.forests.length} forests` : 'reset workspace'}</small></span></button>
    ${mode === 'forest' && brush ? `<span class="tray-token tray-brush"><span><strong>${esc(brush.name)}</strong><small>selected — actions top-right</small></span></span>` : ''}`
  tray.scrollLeft = scroll
  queueThumbs()
  renderForestActions()
}

function renderForestActions() {
  const card = byId('forest-actions')
  const show = mode === 'forest' && Boolean(brush)
  card.hidden = !show
  if (!show || !brush) return
  byId('forest-actions-name').textContent = brush.name
  byId('forest-actions-meta').textContent = placing
    ? `${growthOf(brush).architecture} · ${brush.height.toFixed(1)} m — click the ground to plant a copy there.`
    : `${growthOf(brush).architecture} · ${brush.height.toFixed(1)} m — edit it, place copies, or save it.`
  const place = byId<HTMLButtonElement>('forest-place')
  place.setAttribute('aria-pressed', String(placing))
  byId<HTMLInputElement>('vary-seed').checked = varySeed
  place.querySelector('span')!.textContent = placing ? 'Stop placing' : 'Place a copy'
}

function fieldset(id: string, name: string, body: string, open = true) {
  return `<details class="control-section" data-section="${id}" ${open ? 'open' : ''}><summary class="section-title">${name}</summary><div class="section-body">${body}</div></details>`
}
function slider(key: string, name: string, value: number, min: number, max: number, step: number, unit = '', decimals = 0) {
  return `<div class="slider-row"><label for="control-${key}">${name}</label>
    <div class="slider-value"><input id="value-${key}" data-range="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="any" value="${value.toFixed(decimals)}" aria-label="${name} value"><span>${unit.trim()}</span></div>
    <input id="control-${key}" data-key="${key}" data-decimals="${decimals}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="--progress:${(value - min) / (max - min) * 100}%"></div>`
}
function select(key: string, title: string, value: string, options: (string | [string, string])[]) {
  return `<label class="form-row"><span>${title}</span><select data-key="${key}" aria-label="${title}">${options.map(option => {
    const [id, label] = typeof option === 'string' ? [option, option] : option
    return `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(label)}</option>`
  }).join('')}</select></label>`
}
function color(key: string, title: string, value: string) {
  return `<label class="color-input"><span>${title}</span><input data-key="${key}" type="color" value="${value}" aria-label="${title}"></label>`
}
function check(key: string, title: string, value: boolean) {
  return `<label class="check-row"><span>${title}</span><input data-key="${key}" type="checkbox" ${value ? 'checked' : ''}></label>`
}

const DEFAULT_LS_TEXT = `axiom: F
rules:
F -> FF+[+F-F]-[-F+F]
angle: 25
iterations: 5`

function serializeLSystem(): string {
  const ls = plant.lsystem
  if (!ls) return DEFAULT_LS_TEXT
  const rules = Object.entries(ls.rules).map(([from, to]) => `${from} -> ${to}`).join('\n')
  return `axiom: ${ls.axiom}\nrules:\n${rules}\nangle: ${ls.angle}\niterations: ${ls.iterations}`
}

function renderLSystem() {
  return fieldset('lsystem', 'L-System', `
    <label class="form-row"><span>Specification</span><textarea id="ls-text" rows="8" spellcheck="false" aria-label="L-system specification">${esc(serializeLSystem())}</textarea></label>
    <p class="hint-note">Classic form: axiom, rules (A -&gt; …), angle in degrees, iterations. Turtle symbols: F/G draw, f move, + − yaw, &amp; ^ pitch, \\ / roll, | turn, [ ] branch, X leafy tip. Grown to your Height, then bend, graft, and scale it like any tree.${plant.lsystem ? ' An L-system is currently driving this plant.' : ''}</p>
    <div class="action-row">
      <button type="button" class="secondary" id="ls-grow">${icon('sprout')} Grow L-system</button>
      ${plant.lsystem ? `<button type="button" class="secondary" id="ls-exit">${icon('x')} Exit to procedural</button>` : ''}
    </div>`)
}

function renderForm() {
  const g = growthOf(plant)
  return fieldset('structure', 'Structure', `
    ${select('growth.architecture', 'Architecture', g.architecture, [...architectures])}
    <div class="sliders">
      ${slider('plant.size', 'Overall size', plant.size ?? 1, .2, 3, .01, ' ×', 2)}
      ${slider('plant.height', 'Height', plant.height, .06, 40, .01, ' m', 2)}
      ${slider('plant.spread', 'Spread', plant.spread, .06, 24, .01, ' m', 2)}
      ${slider('plant.trunk', 'Stem thickness', plant.trunk, .005, 3.5, .005, ' m', 3)}
      ${slider('plant.branches', 'Stems / branches', plant.branches, 1, 29, 1)}
      ${slider('plant.density', 'Foliage density', plant.density, 0, 100, 1, '%')}
    </div>`)
    + fieldset('habit', 'Growth habit', `<div class="sliders">
      ${slider('growth.tiers', 'Branchlets / tiers', g.tiers, 1, 12, 1)}
      ${slider('growth.curl', 'Curl', g.curl, 0, 1.7, .01, '', 2)}
      ${slider('growth.lean', 'Lean', g.lean, 0, 1.3, .01, '', 2)}
      ${slider('growth.taper', 'Taper', g.taper, 0, 1, .01, '', 2)}
      ${slider('growth.roots', 'Surface roots', g.roots, 0, 13, 1)}
    </div>`, false)
    + fieldset('foliage', 'Leaves and bark', `
      ${color('plant.leaf', 'Foliage', plant.leaf)}${color('plant.bark', 'Bark / stem', plant.bark)}
      ${(plant.palette ?? []).map((tint, i) => `<div class="palette-color">${color('palette.' + i, 'Foliage ' + (i + 2), tint)}<button type="button" class="row-action" data-remove-color="${i}" aria-label="Remove foliage color">${icon('x')}</button></div>`).join('')}
      <button class="secondary" type="button" id="add-color">${icon('plus')} Add foliage color</button>
      <div class="sliders">${slider('growth.leafSize', 'Blade length', g.leafSize, .008, 2.8, .005, ' m', 2)}${slider('growth.leafWidth', 'Blade width', g.leafWidth, .04, 1.9, .01, ' ×', 2)}</div>`, false)
    + fieldset('reproduction', 'Flowers and fruit', `<div class="sliders">
      ${slider('growth.flowers', 'Flower coverage', g.flowers, 0, 100, 1, '%')}
      ${slider('growth.petals', 'Petals', g.petals, 3, 18, 1)}
      ${slider('growth.bloomSize', 'Flower size', g.bloomSize, .008, 1.4, .005, ' m', 2)}
      ${slider('growth.fruit', 'Fruit coverage', g.fruit, 0, 100, 1, '%')}
      ${slider('growth.fruitSize', 'Fruit size', g.fruitSize, .005, .9, .005, ' m', 2)}
      </div>${color('growth.bloom', 'Flower color', g.bloom)}${color('growth.fruitColor', 'Fruit color', g.fruitColor)}`, false)
}

function renderOrgans() {
  const components = plant.organs ?? []
  if (!components.some(item => item.id === selectedOrgan)) selectedOrgan = components[0]?.id ?? ''
  const item = components.find(item => item.id === selectedOrgan)
  return fieldset('organ-stack', 'Components', `
    <div class="action-row"><button class="secondary" type="button" data-add-organ="Leaf">${icon('leaf')} Leaf</button><button class="secondary" type="button" data-add-organ="Flower">${icon('flower-2')} Flower</button><button class="secondary" type="button" data-add-organ="Fruit">Fruit</button><button class="secondary" type="button" data-add-organ="Cap">Cap</button></div>
    ${collection.organs.length ? select('component.template', 'Saved component', '', [['', 'Choose a component'], ...collection.organs.map(o => [o.id, o.name] as [string, string])]) : ''}
    <div class="organ-stack">${components.map(o => `<button type="button" class="secondary organ-card" data-organ="${esc(o.id)}" aria-pressed="${o.id === selectedOrgan}"><i style="background:${o.color}"></i><span>${esc(o.name)}</span><small>${o.branch !== undefined ? `Branch ${o.branch + 1}` : o.location}</small></button>`).join('')}</div>`)
    + (item ? fieldset('organ-editor', item.name, `
        ${select('organ.kind', 'Organ', item.kind, ['Leaf', 'Flower', 'Fruit', 'Cap'])}
        ${select('organ.shape', 'Blade profile', item.shape, [...bladeShapes])}
        ${select('organ.location', 'Attachment', item.location, ['Tips', 'Sides', 'Base'])}
        ${color('organ.color', 'Color', item.color)}
        <div class="sliders">${slider('organ.size', 'Length', item.size, .006, 2.2, .005, ' m', 2)}
        ${slider('organ.width', 'Width', item.width, .05, 2.2, .01, ' ×', 2)}
        ${slider('organ.quantity', 'Count per site', item.quantity, 1, 16, 1)}
        ${slider('organ.curl', 'Curl', item.curl, 0, 1.4, .01, '', 2)}</div>
        ${style !== 'ultra' ? '<p class="hint-note">Blade profile and curl are drawn in Ultra detail.</p>' : ''}
        ${item.branch !== undefined ? `<p class="hint-note">Attached only to branch ${item.branch + 1}.</p>` : ''}
        <div class="action-row organ-actions">
          <button type="button" class="secondary" id="isolate-organ" aria-pressed="${isolated}">${icon('eye')} Isolate</button>
          <button type="button" class="secondary" id="save-organ">${icon('bookmark')} Save</button>
          <button type="button" class="secondary" id="duplicate-organ" title="Duplicate component" aria-label="Duplicate component">${icon('copy')}</button>
          <button type="button" class="secondary" id="remove-organ" title="Remove component" aria-label="Remove component">${icon('trash-2')}</button>
        </div>`) : '<div class="library-empty">Add a component to set its shape and attachment.</div>')
}

function renderDistribution() {
  return fieldset('distribution', 'Population', `
    ${select('forest.source', 'Source', forest.source, [['presets', 'Presets'], ['saved', 'Saved plants'], ['wild', 'Procedural set']])}
    ${select('forest.placement', 'Planting', forest.placement, [['random', 'Habitat distribution'], ['manual', 'Manual only']])}
    <p class="hint-note">${forest.placement === 'manual'
      ? 'Manual only: just your placed specimens grow here, plus terrain and grass.'
      : 'Habitat distribution: seeded wild trees stream in around the camera as you move, chosen by canopy, moisture, and elevation.'}</p>
    <div class="sliders">
      ${slider('forest.count', forest.source === 'wild' ? 'Generated varieties' : 'Population density', forest.count, 1, 145, 1)}
      ${forest.source === 'wild' ? slider('forest.population', 'Population density', forest.population, 1, 145, 1) : ''}
      ${slider('forest.coverage', 'Forest coverage', forest.coverage, 0, 100, 1, '%')}
      ${slider('forest.spacing', 'Minimum spacing', forest.spacing, 1.3, 15, .1, ' m', 1)}
      ${slider('forest.variation', 'Scale variation', forest.variation, 0, 100, 1, '%')}
    </div>
    <div class="action-row"><button class="secondary" type="button" id="new-wild">${icon('shuffle')} Generate wild set</button></div>
    <div class="action-row">
      <button class="secondary" type="button" id="new-random-forest">${icon('dices')} New random forest</button>
      <button class="secondary" type="button" id="new-placed-forest">${icon('crosshair')} New placed forest</button>
    </div>
    <p class="hint-note">Start random-only, or start placed-only and click ground to plant. Press Save (top) any time to snapshot this forest as a new tray entry.</p>
    <div class="action-row">
      <button class="secondary" type="button" id="clear-placements">${icon('trash-2')} Clear placements</button>
      <button class="secondary" type="button" id="reset-forest">${icon('refresh-ccw')} Reset forest</button>
    </div>`)
    + fieldset('mix', 'Species mix', `<div class="sliders">
      ${slider('forest.canopy', 'Canopy trees', forest.canopy, 0, 100, 1, '%')}
      ${slider('forest.fungi', 'Fungi', forest.fungi, 0, 100, 1, '%')}
    </div><output class="scene-status" id="understory-ratio">Understory ${Math.max(0, 100 - forest.canopy - forest.fungi)}%</output>`)
    + fieldset('planting', 'Placed specimens', placements.length
      ? `<div class="placement-list">${placements.map(p => `<div class="form-row"><span>${esc(p.plant.name)}</span><button type="button" class="row-action" data-remove-placement="${esc(p.id)}" aria-label="Remove placed ${esc(p.plant.name)}">${icon('trash-2')}</button></div>`).join('')}</div>`
      : '<div class="library-empty">Select a plant, then use Place.</div>', false)
}

function renderEnvironment() {
  return fieldset('environment', 'Environment', `
    ${select('scene.sky', 'Sky', environment.sky, ['Studio', 'Daylight', 'Dawn', 'Overcast', 'Night'])}
    ${mode === 'studio' ? select('scene.ground', 'Ground', environment.ground, [['Island', 'Specimen stand'], ['Field', 'Grass field'], ['None', 'None']]) : ''}
    ${color('scene.skyTint', 'Sky tint', environment.skyTint)}
    ${color('scene.groundTint', 'Ground tint', environment.groundTint)}
    <div class="sliders">${slider('scene.fog', 'Volumetric fog', environment.fog, 0, 100, 1, '%')}
    ${slider('scene.grass', 'Grass density', environment.grass, 0, 100, 1, '%')}
    ${slider('scene.wind', 'Wind', environment.wind, 0, 100, 1, '%')}</div>
    ${check('scene.wildlife', 'Birds and butterflies', environment.wildlife)}
    ${mode === 'studio' ? `${check('scene.neighbor', 'Neighbor tree (shade)', environment.neighbor ?? false)}<div class="sliders">${slider('scene.shade', 'Shade strength', environment.shade ?? 55, 0, 100, 1, '%')}${slider('scene.slope', 'Ground slope', environment.slope ?? 0, 0, 100, 1, '%')}</div>` : ''}`)
    + fieldset('lighting', 'Light', `
      <div class="sliders">${slider('light.intensity', 'Sun', lighting.intensity, 0, 6, .1, '', 1)}
      ${slider('light.ambient', 'Ambient', lighting.ambient, 0, 4, .1, '', 1)}
      ${slider('light.elevation', 'Elevation', lighting.elevation, 2, 85, 1, '°')}
      ${slider('light.azimuth', 'Direction', lighting.azimuth, -180, 180, 1, '°')}</div>
      ${color('light.tone', 'Sun color', lighting.tone)}${check('light.shadows', 'Shadows', lighting.shadows)}`, false)
}

function renderEditor(preserve = false) {
  const el = byId('inspector-content')
  const scroll = el.scrollTop
  const open = new Map([...el.querySelectorAll<HTMLDetailsElement>('details')].map(detail => [detail.dataset.section, detail.open]))
  el.innerHTML = mode === 'studio'
    ? renderLSystem() + renderForm() + renderOrgans() + renderEnvironment()
      + `<div class="inspector-tools">${iconButton('Foliage', 'foliage', 'leaf', foliage)}${iconButton('Guides', 'guides', 'grid-3x3', guides)}${iconButton('Scale witness (1.7 m)', 'witness', 'person-standing', witnessOn)}${iconButton('Reset plant', 'reset', 'undo-2')}</div>`
    : renderDistribution() + renderEnvironment()
      + `<div class="inspector-tools">${button(placing ? 'Stop placing' : 'Place plant', 'place', 'crosshair')}${iconButton('Reset woodland', 'reset', 'undo-2')}</div>`
  if (preserve) {
    el.querySelectorAll<HTMLDetailsElement>('details').forEach(detail => {
      if (open.has(detail.dataset.section)) detail.open = open.get(detail.dataset.section)!
    })
    el.scrollTop = scroll
  }
  byId('inspector').hidden = !inspectorOpen
  byId('inspector-title').textContent = mode === 'studio' ? 'Tree' : 'Woodland'
  const toggle = byId<HTMLButtonElement>('inspector-toggle')
  toggle.setAttribute('aria-pressed', String(inspectorOpen))
  toggle.querySelector('span')!.textContent = mode === 'studio' ? 'Tree' : 'Woodland'
}

function refreshButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-mode], [data-style]').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.mode === mode || el.dataset.style === style)))
  byId('top-action').querySelector('span')!.textContent = 'Save'
  byId('top-action').title = mode === 'studio' ? 'Save plant' : 'Save forest'
  byId('obj-export').hidden = mode === 'forest'
  byId('share').style.visibility = mode === 'forest' ? 'hidden' : 'visible'
  const forestOnly = byId<HTMLButtonElement>('forest-only')
  forestOnly.hidden = mode !== 'forest'
  forestOnly.setAttribute('aria-pressed', String(forest.placement === 'manual'))
  paintHistoryButtons()
}

function draw() {
  nextFrame = 0
  if (!sceneDirty) return
  sceneDirty = false
  const part = isolated ? plant.organs?.find(item => item.id === selectedOrgan) : undefined
  byId('scene-title').textContent = mode === 'studio' ? part?.name ?? plant.name : collection.forests.find(item => item.id === selectedForest)?.name ?? 'Woodland'
  byId('scene-subtitle').textContent = mode === 'studio'
    ? part ? part.kind : botanicalNames.get(plant.name) || species[plant.form].latin || growthOf(plant).architecture
    : `${activePool().length} varieties · ${placements.length} placed`
  byId<HTMLInputElement>('seed').value = String(mode === 'studio' ? plant.seed : forest.seed)
  if (stage) {
    stage.setStyle(style)
    stage.setView(mode, environment, motion)
    stage.applyLight(lighting)
    if (mode === 'studio') stage.plant(plant, reframe, foliage, part)
    else stage.grove(activePool(), forest, reframe, foliage, placements)
    const tris = stage.stats()
    byId('scene-status').textContent = mode === 'studio'
      ? `${fmtTris(tris)} triangles`
      : `${fmtTris(tris)} triangles · spacing ${forest.spacing.toFixed(1)} m`
    byId('scene-status').title = mode === 'forest' ? 'Toggle wireframe on the forest trees' : 'View the model as its triangles'
    const forestOnlyBtn = byId<HTMLButtonElement>('forest-only')
    forestOnlyBtn.hidden = mode !== 'forest'
    forestOnlyBtn.setAttribute('aria-pressed', String(forest.placement === 'manual'))
    const studioScene = mode === 'studio' && !part
    byId('growth-ui').hidden = Boolean(part)
    byId('viewport').classList.toggle('is-forest', mode === 'forest')
    if (studioScene) {
      stage.setGrowth(growthT)
      stage.setHandlesVisible(handlesOn)
      const ghostPlant = compareMode === 2
        ? { ...plant, seed: (plant.seed ^ 0x5bd1e995) >>> 0, env: undefined }
        : baseline
      stage.updateGhost(ghostPlant, compareMode > 0, compareMode === 2)
      const now = performance.now()
      if (now - lastSessionSave > 800) {
        lastSessionSave = now
        try { localStorage.setItem('verdant.session.v1', JSON.stringify(plant)) } catch { /* Session restore is best-effort. */ }
      }
      const record = selectedRecord()
      if (record) stage.showBranch(record)
      else if (selectedBranchId) selectedBranchId = ''
      renderBranchChip()
    } else {
      selectedBranchId = ''
      renderBranchChip()
      const now = performance.now()
      if (now - lastForestSave > 800) {
        lastForestSave = now
        try {
          localStorage.setItem('verdant.forest-session.v1', JSON.stringify({
            forest, placements, selectedForest, excluded: [...excluded], brush, snapshotPool,
            environment, otherEnvironment, lighting, otherLighting, style,
          }))
        } catch { /* Forest session restore is best-effort. */ }
      }
    }
  }
  reframe = false
}
function schedule(next = false) {
  sceneDirty = true
  reframe ||= next
  if (!nextFrame) nextFrame = requestAnimationFrame(draw)
}
function sync(shouldFrame = false) {
  refreshButtons()
  renderLibrary()
  renderEditor()
  schedule(shouldFrame)
}
function switchMode(next: Mode) {
  if (next === mode) return
  const previous = environment
  environment = otherEnvironment
  otherEnvironment = previous
  const previousLighting = lighting
  lighting = otherLighting
  otherLighting = previousLighting
  mode = next
  library = mode === 'studio' ? 'presets' : forest.source === 'wild' ? 'generated' : forest.source
  inspectorOpen = false
  isolated = false
  setPlacing(false, false)
  sync(true)
}
function installPlant(specimen: Plant, id = '') {
  plant = clone(specimen)
  baseline = clone(specimen)
  selected = id
  selectedOrgan = ''
  isolated = false
  selectedBranchId = ''
  graftKind = ''
  past = []
  future = []
  pendingSnap = undefined
  stopGrowthAnim()
  growthT = 1
  paintGrowthUI()
  renderLibrary()
  renderEditor()
  schedule(true)
}
function setPlacing(value: boolean, update = true) {
  placing = value && mode === 'forest'
  if (placing && !brush) brush = clone(activePool()[0] ?? catalogue[0])
  byId('viewport').classList.toggle('is-placing', placing)
  byId('placement-hint').hidden = !placing
  byId('placement-hint').querySelector('span')!.textContent = brush?.name ?? ''
  if (!placing) stage?.showPlacement(null)
  if (update) { renderLibrary(); renderEditor(true) }
}

function makeOrgan(kind: Organ['kind']): Organ {
  const growth = growthOf(plant)
  return {
    id: uid(), name: kind, kind, location: 'Tips', shape: 'Oval', color: kind === 'Leaf' ? plant.leaf : kind === 'Fruit' ? growth.fruitColor : growth.bloom,
    size: kind === 'Leaf' ? growth.leafSize : kind === 'Fruit' ? growth.fruitSize : growth.bloomSize,
    width: .75, quantity: kind === 'Flower' ? 6 : 3, curl: .48,
  }
}
function addOrgan(item: Organ) {
  pushPast(plantSnap())
  if (!plant.growth && !switchWarned) {
    switchWarned = true
    toast('Components use the composite generator — this legacy preset’s shape may shift.')
  }
  plant.growth ??= { ...growthOf(plant) }
  const part = { ...item, id: uid() }
  plant.organs = [...(plant.organs ?? []), part]
  selectedOrgan = part.id
  renderEditor(true)
  schedule()
}

function confirmRemoval(name: string, action: () => void) {
  action()
  toast(`Removed ${name}.`)
}
function clearSavedLibrary() {
  if (!persist({ plants: [], forests: [], organs: collection.organs })) return
  try { localStorage.removeItem('verdant.session.v1'); localStorage.removeItem('verdant.forest-session.v1') } catch { /* Nothing to clear. */ }
  snapshotPool = undefined
  selectedForest = ''
  placements = []
  excluded.clear()
  forest = { ...defaultForest }
  if (mode === 'forest') switchMode('studio')
  installPlant(catalogue[0], 'preset-0')
  toast('Saved plants and forests cleared — back to the English Oak.')
}

function openSave(action: NonNullable<typeof saveAction>, name: string) {
  saveAction = action
  if (action.kind === 'plant') {
    const entry = { id: uid(), plant: { ...clone(action.plant), name: action.plant.name || name } }
    if (!persist({ ...collection, plants: [...collection.plants, entry] })) return
    if (mode === 'studio' && action.plant === plant) {
      plant = clone(entry.plant)
      baseline = clone(plant)
      selected = entry.id
    }
    toast(`Saved ${entry.plant.name} to the tray.`)
  } else if (action.kind === 'organ') {
    const entry = { ...clone(action.organ), id: uid(), name: action.organ.name || name }
    if (!persist({ ...collection, organs: [...collection.organs, entry] })) return
    toast(`Saved component ${entry.name}.`)
  } else {
    // Every Save snapshots a new forest; forests are never overwritten.
    let n = collection.forests.length + 1
    let forestName = `Woodland ${n}`
    while (collection.forests.some(entry => entry.name === forestName)) forestName = `Woodland ${++n}`
    const entry = {
      id: uid(), name: forestName, mode: 'forest' as const,
      settings: clone(forest), plants: clone(activePool()), placements: clone(placements),
      environment: clone(environment), lighting: clone(lighting), style,
    }
    if (!persist({ ...collection, forests: [...collection.forests, entry] })) return
    selectedForest = entry.id
    toast(`Saved ${entry.name} to the tray.`)
  }
  renderLibrary()
  renderEditor(true)
  schedule()
}
function resetForest() {
  forest = { ...defaultForest, seed: seed() }
  placements = []
  snapshotPool = undefined
  selectedForest = ''
  excluded.clear()
  setPlacing(false, false)
  sync(true)
  toast('Forest reset — fresh random seed, no placed copies. Saved forests in the tray are untouched.')
}

function loadForest(id: string) {
  const entry = collection.forests.find(item => item.id === id)
  if (!entry) return
  selectedForest = entry.id
  forest = { ...defaultForest, ...entry.settings }
  placements = clone(entry.placements)
  snapshotPool = clone(entry.plants)
  environment = { ...woodlandEnvironment, ...entry.environment }
  lighting = { ...defaultLighting, ...entry.lighting }
  style = entry.style
  excluded.clear()
  brush = snapshotPool[0]
  setPlacing(false, false)
  sync(true)
}
function reseed() {
  if (mode === 'studio') {
    pushPast(plantSnap())
    if (resetOnNew) { clearUserMods(); toast('Branch bends and grafts discarded for the new seed.') }
    plant.seed = seed()
  }
  else {
    forest.seed = seed()
    snapshotPool = undefined
    if (forest.source === 'wild') renderLibrary()
  }
  schedule()
}

function establishStage() {
  try { stage = new Stage(byId('render-host')) } catch (error) {
    console.error(error)
    byId('webgl-error').hidden = false
  }
}
establishStage()
renderThemeMenu()
try { applyTheme(localStorage.getItem('verdant.theme') || 'verdant', false) } catch { applyTheme('verdant', false) }
sync(true)

byId('parts-tray').addEventListener('scroll', queueThumbs, { passive: true })

// The tray is a physical strip: drag it, flick it, or shift-scroll through it. No visible scrollbar.
{
  const tray = byId('parts-tray')
  let downX = 0
  let downLeft = 0
  let lastX = 0
  let lastT = 0
  let velocity = 0
  let dragging = false
  let momentum = 0
  const stopMomentum = () => { if (momentum) cancelAnimationFrame(momentum); momentum = 0 }
  tray.addEventListener('pointerdown', event => {
    stopMomentum()
    downX = lastX = event.clientX
    downLeft = tray.scrollLeft
    lastT = performance.now()
    velocity = 0
    dragging = true
  })
  tray.addEventListener('pointermove', event => {
    if (!dragging) return
    const dx = event.clientX - downX
    if (Math.abs(dx) > 6 && tray.hasPointerCapture(event.pointerId) === false) tray.setPointerCapture(event.pointerId)
    if (Math.abs(dx) > 6) {
      tray.scrollLeft = downLeft - dx
      const now = performance.now()
      const dt = Math.max(1, now - lastT)
      velocity = (event.clientX - lastX) / dt
      lastX = event.clientX
      lastT = now
    }
  })
  const release = (event: PointerEvent) => {
    if (!dragging) return
    dragging = false
    const moved = Math.abs(event.clientX - downX) > 6
    if (moved) traySuppressClick = true
    if (!moved || Math.abs(velocity) < .02) return
    const step = () => {
      tray.scrollLeft -= velocity * 16
      velocity *= .93
      if (Math.abs(velocity) > .02) momentum = requestAnimationFrame(step)
      else momentum = 0
    }
    momentum = requestAnimationFrame(step)
  }
  tray.addEventListener('pointerup', release)
  tray.addEventListener('pointercancel', release)
  tray.addEventListener('wheel', event => {
    const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : 0
    if (event.shiftKey || delta) {
      if (Math.abs(delta) > .5 || event.shiftKey) {
        tray.scrollLeft += delta || event.deltaX
        event.preventDefault()
      }
    }
  }, { passive: false })
}

function editInput(input: HTMLInputElement | HTMLSelectElement) {
  const key = input.dataset.key
  if (!key) return
  const [group, prop] = key.split('.')
  const range = input instanceof HTMLInputElement && input.type === 'range'
  const value = range ? Number(input.value) : input instanceof HTMLInputElement && input.type === 'checkbox' ? input.checked : input.value
  if (range) {
    input.style.setProperty('--progress', `${(Number(value) - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100}%`)
    byId<HTMLInputElement>(`value-${key}`).value = Number(value).toFixed(Number(input.dataset.decimals))
  }
  if (group === 'light') {
    Object.assign(lighting, { [prop]: value })
    stage?.applyLight(lighting)
    return
  }
  if (group === 'scene') {
    Object.assign(environment, { [prop]: value })
    if (prop === 'wind') audio.setWindLevel(Number(value) / 100)
    if (prop === 'sky') {
      if (value === 'Dawn') Object.assign(lighting, { elevation: 13, azimuth: -38, tone: '#ffd6a1' })
      else if (value === 'Night') Object.assign(lighting, { elevation: 32, azimuth: -18, tone: '#b0c4ff' })
      else Object.assign(lighting, { elevation: 43, azimuth: -33, tone: '#fff0bf' })
      renderEditor(true)
    }
  } else if (group === 'plant') {
    Object.assign(plant, { [prop]: value })
  } else if (group === 'growth') {
    if (!plant.growth && !switchWarned) {
      switchWarned = true
      toast('Growth controls switch this legacy preset to the composite generator — its shape may shift.')
    }
    plant.growth = { ...growthOf(plant), [prop]: value } as Growth
  } else if (group === 'palette') {
    if (plant.palette) plant.palette[Number(prop)] = String(value)
  } else if (group === 'forest') {
    Object.assign(forest, { [prop]: value })
    if (prop === 'canopy' || prop === 'fungi') {
      const other = prop === 'canopy' ? 'fungi' : 'canopy'
      forest[other] = Math.min(forest[other], 100 - forest[prop])
      const control = byId<HTMLInputElement>(`control-forest.${other}`)
      control.value = String(forest[other])
      control.style.setProperty('--progress', `${forest[other]}%`)
      byId<HTMLInputElement>(`value-forest.${other}`).value = String(forest[other])
      byId('understory-ratio').textContent = `Understory ${100 - forest.canopy - forest.fungi}%`
    }
    if (['source', 'canopy', 'fungi', 'count'].includes(prop)) snapshotPool = undefined
    if (prop === 'source') {
      excluded.clear()
      library = value === 'wild' ? 'generated' : String(value)
      if (value === 'wild') { forest.canopy = 100; forest.fungi = 0 }
      renderLibrary()
      renderEditor(true)
    }
    if (range) return
  } else if (group === 'organ') {
    const item = plant.organs?.find(o => o.id === selectedOrgan)
    if (item) Object.assign(item, { [prop]: value })
    if (!range && prop !== 'color') renderEditor(true)
  } else if (group === 'component' && value) {
    const item = collection.organs.find(o => o.id === value)
    if (item) addOrgan(item)
  }
  schedule(group === 'scene' && prop === 'ground' || group === 'plant' && ['height', 'spread'].includes(prop))
}
byId('inspector-content').addEventListener('input', event => {
  const input = event.target as HTMLInputElement
  if (input.type === 'range' || input.type === 'color') editInput(input)
})
byId('inspector-content').addEventListener('change', event => {
  const input = event.target as HTMLInputElement | HTMLSelectElement
  if (input instanceof HTMLInputElement && input.dataset.range) {
    const control = byId<HTMLInputElement>(`control-${input.dataset.range}`)
    if (Number.isFinite(input.valueAsNumber)) control.valueAsNumber = input.valueAsNumber
    control.dispatchEvent(new Event('input', { bubbles: true }))
    control.dispatchEvent(new Event('change', { bubbles: true }))
    return
  }
  if (input.type === 'range') {
    if (input.dataset.key?.startsWith('forest.')) {
      if (library === 'generated') renderLibrary()
      schedule()
    }
  } else if (input.type !== 'color') editInput(input)
})
byId('parts-tray').addEventListener('change', event => {
  const input = event.target as HTMLInputElement
  const id = input.dataset.pool
  if (!id) return
  if (input.checked) excluded.delete(id)
  else excluded.add(id)
  snapshotPool = undefined
  schedule()
})
byId<HTMLInputElement>('growth-scrub').addEventListener('input', event => {
  stopGrowthAnim()
  growthT = Number((event.currentTarget as HTMLInputElement).value) / 1000
  stage?.setGrowth(growthT)
  paintGrowthUI()
})
// Editing history: capture state when a control gesture begins, commit it when the control commits.
{
  const box = byId('inspector-content')
  box.addEventListener('pointerdown', () => { pendingSnap = plantSnap() })
  box.addEventListener('focusin', () => { pendingSnap ??= plantSnap() })
  box.addEventListener('change', () => {
    if (pendingSnap && pendingSnap !== plantSnap()) pushPast(pendingSnap)
    pendingSnap = undefined
  })
  // Show the data: hovering a control lights up the branches it governs.
  const highlightFor = (key: string | undefined) => {
    if (!stage || !key) return
    const all = stage.branches().filter(record => record.index >= 0)
    const trunk = stage.branches().find(record => record.id === 'trunk')
    let records: BranchRecord[] = []
    if (key.startsWith('organ.')) {
      const organ = plant.organs?.find(item => item.id === selectedOrgan)
      records = organ?.branch !== undefined ? all.filter(record => record.index === organ.branch) : all
    } else if (key === 'growth.roots' || key === 'plant.trunk') records = trunk ? [trunk] : []
    else if (key.startsWith('plant.') || key.startsWith('growth.')) records = all
    stage.showHighlight(records)
  }
  const keyOf = (event: Event) => (event.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key
  box.addEventListener('pointerover', event => highlightFor(keyOf(event)))
  box.addEventListener('focusin', event => highlightFor(keyOf(event)))
  box.addEventListener('pointerleave', () => stage?.showHighlight([]))
  box.addEventListener('focusout', event => {
    if (!box.contains(event.relatedTarget as Node | null)) stage?.showHighlight([])
  })
}
byId<HTMLCanvasElement>('branch-graph').addEventListener('click', event => {
  if (!stage) return
  const canvas = event.currentTarget as HTMLCanvasElement
  const rect = canvas.getBoundingClientRect()
  const born = (event.clientX - rect.left) / rect.width
  let best: BranchRecord | undefined
  let bestDist = Infinity
  for (const record of stage.branches()) {
    const dist = Math.abs(record.born - born)
    if (dist < bestDist) { bestDist = dist; best = record }
  }
  if (best) {
    selectedBranchId = best.id
    stage.showBranch(best)
    renderBranchChip()
  }
})
{
  const toggle = byId<HTMLInputElement>('reset-on-new')
  toggle.checked = resetOnNew
  toggle.addEventListener('change', () => {
    resetOnNew = toggle.checked
    try { localStorage.setItem('verdant.reset-on-new', resetOnNew ? '1' : '0') } catch { /* Session preference still works. */ }
  })
  const vary = byId<HTMLInputElement>('vary-seed')
  vary.checked = varySeed
  vary.addEventListener('change', () => {
    varySeed = vary.checked
    try { localStorage.setItem('verdant.vary-seed', varySeed ? '1' : '0') } catch { /* Session preference still works. */ }
  })
}
// Forest tiles stream in over several frames; keep the triangle count from going stale at "0".
window.setInterval(() => {
  if (mode === 'forest' && stage && !document.hidden) {
    byId('scene-status').textContent = `${fmtTris(stage.stats())} triangles · spacing ${forest.spacing.toFixed(1)} m`
  }
}, 600)
byId<HTMLInputElement>('seed').addEventListener('change', event => {
  const value = (Number((event.currentTarget as HTMLInputElement).value) || 0) >>> 0
  if (mode === 'studio') {
    pushPast(plantSnap())
    if (resetOnNew) clearUserMods()
    plant.seed = value
  }
  else { forest.seed = value; snapshotPool = undefined; renderLibrary() }
  schedule()
})

async function download(format: 'png' | 'strip' | 'glb' | 'obj') {
  byId<HTMLDetailsElement>('export-menu').open = false
  if (busy || !stage) return
  if (nextFrame) { cancelAnimationFrame(nextFrame); draw() }
  const name = (byId('scene-title').textContent ?? 'Verdant').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const id = mode === 'studio' ? plant.seed : forest.seed
  busy = true
  toast(`Preparing ${format.toUpperCase()}…`)
  try {
    const file = format === 'png' ? await stage.renderImage()
      : format === 'strip' ? await stage.renderGrowthStrip()
      : await stage.exportObject(format)
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name}-${id}-${style}.${format === 'strip' ? 'png' : format}`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 15000)
    toast(`${format.toUpperCase()} downloaded.`)
  } catch (error) {
    console.error(error)
    toast('Export failed.')
  } finally { busy = false }
}

document.addEventListener('click', event => {
  const target = event.target as Element
  const menu = byId<HTMLDetailsElement>('export-menu')
  if (!menu.contains(target)) menu.open = false
  if (!target.closest('.theme-picker')) {
    byId('theme-menu').hidden = true
    byId('theme-toggle').setAttribute('aria-pressed', 'false')
  }
  const el = target.closest<HTMLButtonElement>('button')
  if (!el) return
  if (traySuppressClick) { traySuppressClick = false; return }
  const d = el.dataset
  if (d.mode) switchMode(d.mode as Mode)
  if (d.style) {
    style = d.style as RenderStyle
    try { localStorage.setItem('verdant.render-style', style) } catch { /* Session preference still works. */ }
    refreshButtons(); schedule()
  }
  if (d.themePick) applyTheme(d.themePick)
  if (d.export) void download(d.export as 'png' | 'strip' | 'glb' | 'obj')
  if (d.trayWild) {
    const specimen = wildPlant(seed(), d.trayWild === 'tree' ? 'tree' : 'plant')
    if (mode === 'studio') installPlant(specimen)
    else { brush = specimen; selected = ''; renderLibrary(); toast(`${specimen.name} ready — Place, then click the ground.`) }
  }
  if (d.trayPreset !== undefined) {
    const specimen = catalogue[Number(d.trayPreset)]
    if (specimen) {
      if (mode === 'studio') installPlant(specimen, `preset-${d.trayPreset}`)
      else { selected = `preset-${d.trayPreset}`; brush = clone(specimen); renderLibrary() }
    }
  }
  if (d.traySaved) {
    const item = collection.plants.find(entry => entry.id === d.traySaved)
    if (item) {
      if (mode === 'studio') installPlant(item.plant, item.id)
      else { selected = item.id; brush = clone(item.plant); renderLibrary() }
    }
  }
  if (d.trayDelete) {
    const item = collection.plants.find(entry => entry.id === d.trayDelete)
    if (item) confirmRemoval(item.plant.name, () => {
      if (persist({ ...collection, plants: collection.plants.filter(entry => entry.id !== item.id) })) {
        if (selected === item.id) selected = ''
        renderLibrary(); schedule()
      }
    })
  }
  if (d.trayForestDelete) {
    const item = collection.forests.find(entry => entry.id === d.trayForestDelete)
    if (item) confirmRemoval(item.name, () => {
      if (persist({ ...collection, forests: collection.forests.filter(entry => entry.id !== item.id) })) {
        if (selectedForest === item.id) selectedForest = ''
        renderLibrary(); schedule()
      }
    })
  }
  if (d.trayForest) loadForest(d.trayForest)
  if (d.clearSaved !== undefined) clearSavedLibrary()
  if (d.graft) {
    graftKind = graftKind === d.graft ? '' : d.graft as Organ['kind']
    renderBranchChip()
    if (graftKind) toast(`Graft ${graftKind}: now click a branch.`)
  }
  if (d.addOrgan) addOrgan(makeOrgan(d.addOrgan as Organ['kind']))
  if (d.organ) { selectedOrgan = d.organ; renderEditor(true); if (isolated) schedule(true) }
  if (d.removeColor !== undefined && plant.palette) { plant.palette.splice(Number(d.removeColor), 1); renderEditor(true); schedule() }
  if (d.removePlacement) { placements = placements.filter(p => p.id !== d.removePlacement); renderEditor(true); schedule() }
  const component = plant.organs?.find(item => item.id === selectedOrgan)
  switch (el.id) {
    case 'theme-toggle': {
      const themeMenu = byId('theme-menu')
      themeMenu.hidden = !themeMenu.hidden
      el.setAttribute('aria-pressed', String(!themeMenu.hidden))
      break
    }
    case 'forest-actions-close': brush = undefined; renderLibrary(); break
    case 'forest-edit': if (brush) { const item = clone(brush); switchMode('studio'); installPlant(item) } break
    case 'forest-place': setPlacing(!placing); break
    case 'forest-save': if (brush) openSave({ kind: 'plant', plant: brush }, brush.name); break
    case 'forest-only': {
      forest.placement = forest.placement === 'manual' ? 'random' : 'manual'
      refreshButtons()
      renderEditor(true)
      schedule()
      toast(forest.placement === 'manual'
        ? 'Only your placed trees now — wild scatter off.'
        : 'Wild scatter back on around the camera.')
      break
    }
    case 'ls-grow': {
      const parsed = parseLSystem(byId<HTMLTextAreaElement>('ls-text').value)
      if ('error' in parsed) { toast(parsed.error); break }
      const expanded = expandLSystem(parsed.spec)
      if (!expanded) { toast('That grows too large — reduce iterations or simplify the rules.'); break }
      const fCount = [...expanded].filter(c => c === 'F' || c === 'G').length
      if (fCount > 140000) { toast(`Too many segments (${fCount.toLocaleString()}) — reduce iterations.`); break }
      pushPast(plantSnap())
      plant.lsystem = parsed.spec
      plant.form = 'wild'
      plant.growth = { ...growthOf(plant) }
      plant.branchMods = undefined
      renderEditor(true)
      schedule(true)
      toast(`L-system grown: ${fCount.toLocaleString()} segments, scaled to ${plant.height.toFixed(1)} m. Bend, graft, and scale it like any tree.`)
      break
    }
    case 'ls-exit':
      if (plant.lsystem) {
        pushPast(plantSnap())
        delete plant.lsystem
        plant.branchMods = undefined
        renderEditor(true)
        schedule(true)
        toast('Back to the procedural model.')
      }
      break
    case 'inspector-toggle': inspectorOpen = !inspectorOpen; renderEditor(true); break
    case 'inspector-close': inspectorOpen = false; renderEditor(true); break
    case 'seed-reroll': reseed(); break
    case 'handles': setHandles(!handlesOn); break
    case 'reset-plant': {
      if (mode === 'forest') { resetForest(); break }
      pushPast(plantSnap())
      plant = clone(baseline)
      isolated = false
      selectedBranchId = ''
      graftKind = ''
      renderLibrary()
      renderEditor(true)
      schedule(true)
      toast('Reset to the baseline plant.')
      break
    }
    case 'random-top': {
      const specimen = wildPlant(seed(), 'tree')
      if (mode === 'studio') installPlant(specimen)
      else { brush = specimen; selected = ''; renderLibrary(); toast(`${specimen.name} ready — Place, then click the ground.`) }
      break
    }
    case 'undo': undoPlant(); break
    case 'redo': redoPlant(); break
    case 'witness':
      witnessOn = !witnessOn
      stage?.setWitness(witnessOn)
      el.setAttribute('aria-pressed', String(witnessOn))
      break
    case 'share': {
      const url = `${location.origin}${location.pathname}#p=${encodePlant(plant)}`
      history.replaceState(null, '', url)
      if (navigator.clipboard) {
        void navigator.clipboard.writeText(url)
          .then(() => toast('Link copied — this exact tree is encoded in the URL.'))
          .catch(() => toast('The tree link is in the address bar.'))
      } else toast('The tree link is in the address bar.')
      break
    }
    case 'add-color':
      plant.palette = [...(plant.palette ?? []), '#bb9564']
      renderEditor(true); schedule()
      break
    case 'isolate-organ': isolated = !isolated; renderEditor(true); schedule(true); break
    case 'save-organ': if (component) openSave({ kind: 'organ', organ: component }, component.name); break
    case 'duplicate-organ': if (component) addOrgan(component); break
    case 'remove-organ':
      plant.organs = plant.organs?.filter(item => item.id !== selectedOrgan)
      isolated = false; renderEditor(true); schedule(true)
      break
    case 'top-action':
      if (mode === 'studio') openSave({ kind: 'plant', plant }, plant.name)
      else openSave({ kind: 'forest' }, collection.forests.find(p => p.id === selectedForest)?.name ?? 'New Woodland')
      break
    case 'random-tree': case 'random-plant': installPlant(wildPlant(seed(), el.id === 'random-tree' ? 'tree' : 'plant')); break
    case 'reroll': reseed(); break
    case 'clear-placements':
      placements = []
      renderEditor(true)
      schedule()
      toast('Placed copies cleared — saved forest snapshots in the tray are untouched.')
      break
    case 'reset-forest': resetForest(); break
    case 'new-random-forest':
      forest = { ...defaultForest, seed: seed(), placement: 'random', source: 'wild' }
      placements = []
      snapshotPool = undefined
      selectedForest = ''
      excluded.clear()
      setPlacing(false, false)
      sync(true)
      toast('New random forest — wild scatter only, nothing placed yet.')
      break
    case 'new-placed-forest':
      forest = { ...defaultForest, seed: seed(), placement: 'manual', source: 'presets' }
      placements = []
      snapshotPool = undefined
      selectedForest = ''
      excluded.clear()
      sync(true)
      setPlacing(true)
      toast('New placed forest — pick a tray tree, then click the ground to plant it.')
      break
    case 'new-wild':
      forest = { ...forest, source: 'wild', placement: 'random', seed: seed(), canopy: 100, fungi: 0 }
      selectedForest = ''; snapshotPool = undefined; excluded.clear()
      library = 'generated'; sync()
      break
    case 'reset':
      if (mode === 'studio') {
        plant = clone(baseline); isolated = false; selectedBranchId = ''; graftKind = ''
        renderLibrary(); renderEditor(true); schedule(true)
      } else resetForest()
      break
    case 'plant-brush': case 'place': case 'place-view': setPlacing(!placing); break
    case 'stop-place': setPlacing(false); break
    case 'save-brush': if (brush) openSave({ kind: 'plant', plant: brush }, brush.name); break
    case 'edit-brush': if (brush) { const item = clone(brush); switchMode('studio'); installPlant(item) } break
    case 'compare': {
      compareMode = (compareMode + 1) % 3
      el.setAttribute('aria-pressed', String(compareMode > 0))
      el.title = ['Compare with original', 'Comparing: baseline ghost', 'Comparing: seed sibling (wireframe)'][compareMode]
      schedule()
      break
    }
    case 'growth-label': growthAnim ? stopGrowthAnim() : playGrowth(); break
    case 'scene-status':
      wireframe = !wireframe
      stage?.setWireframe(wireframe)
      el.setAttribute('aria-pressed', String(wireframe))
      break
    case 'branch-close': selectedBranchId = ''; stage?.showBranch(undefined); renderBranchChip(); break
    case 'bend-reset': {
      const record = selectedRecord()
      if (record && plant.branchMods) { pushPast(plantSnap()); delete plant.branchMods[record.id]; schedule() }
      break
    }
    case 'bend-all': {
      const record = selectedRecord()
      if (record && stage) {
        pushPast(plantSnap())
        plant.branchMods ??= {}
        for (const branch of stage.branches()) {
          if (branch.index >= 0) plant.branchMods[branch.id] = [...record.offset] as BranchRecord['offset']
        }
        toast(`${record.label}’s bend applied to every branch.`)
        schedule()
      }
      break
    }
    case 'frame': stage?.frame(); break
    case 'foliage': foliage = !foliage; el.setAttribute('aria-pressed', String(foliage)); schedule(); break
    case 'guides': guides = !guides; stage?.showGrid(guides); el.setAttribute('aria-pressed', String(guides)); break
    case 'audio':
      void audio.setEnabled(silent).then(() => {
        silent = !silent; el.setAttribute('aria-pressed', String(!silent)); el.innerHTML = icon(silent ? 'volume-x' : 'volume-2')
        if (!silent) audio.setWindLevel(environment.wind / 100)
      }).catch(() => toast('Audio is unavailable.'))
      break
  }
})

const host = byId('render-host')
let pointerStart = [0, 0]
type DragSession =
  | { type: 'tip'; id: string }
  | { type: 'param'; kind: string; center: [number, number, number]; startValue: number; axis: [number, number]; ratio: number }
const activePointers = new Map<number, DragSession>()
let dragSnapshot: string | undefined

function beginDragSession() {
  if (!activePointers.size) {
    dragSnapshot = plantSnap()
    stage?.setPreviewDetail(.35)
    stage?.setControlsEnabled(false)
  }
  draggingBranch = true
}

function endPointerDrag(pointerId: number) {
  if (!activePointers.delete(pointerId)) return
  if (activePointers.size) return
  draggingBranch = false
  stage?.setControlsEnabled(true)
  stage?.setPreviewDetail(1)
  if (dragSnapshot && dragSnapshot !== plantSnap()) pushPast(dragSnapshot)
  dragSnapshot = undefined
  schedule()
}

function hideHandleHint() {
  byId('handle-hint').hidden = true
  host.style.cursor = ''
}

host.addEventListener('pointerdown', event => {
  pointerStart = [event.clientX, event.clientY]
  if (mode === 'studio' && !isolated && stage) {
    const viaBud = stage.pickBud(event.clientX, event.clientY)
    const tip = stage.tipAt(event.clientX, event.clientY) ?? viaBud
    if (tip && tip.index >= 0) {
      beginDragSession()
      activePointers.set(event.pointerId, { type: 'tip', id: tip.id })
      selectedBranchId = tip.id
      if (viaBud) stage.showBranch(tip)
      renderBranchChip()
      event.stopPropagation()
      host.setPointerCapture(event.pointerId)
      return
    }
    const handle = stage.pickParamHandle(event.clientX, event.clientY)
    if (handle) {
      beginDragSession()
      activePointers.set(event.pointerId, { type: 'param', kind: handle.kind, center: handle.point, startValue: handle.startValue, axis: handle.axis, ratio: handle.ratio })
      event.stopPropagation()
      host.setPointerCapture(event.pointerId)
    }
  }
}, { capture: true })

host.addEventListener('pointermove', event => {
  if (placing && !event.buttons) stage?.showPlacement(stage.groundPoint(event.clientX, event.clientY))
  const session = activePointers.get(event.pointerId)
  if (session && stage) {
    if (session.type === 'tip') {
      const record = stage.branchById(session.id)
      if (!record) return
      const target = stage.dragTipPoint(event.clientX, event.clientY, record)
      if (!target) return
      const offset: [number, number, number] = [
        record.offset[0] + target.x - record.tip[0],
        record.offset[1] + target.y - record.tip[1],
        record.offset[2] + target.z - record.tip[2],
      ]
      plant.branchMods = { ...(plant.branchMods ?? {}), [record.id]: offset }
      schedule()
      return
    }
    const target = stage.dragLocalPoint(event.clientX, event.clientY, session.center)
    if (!target) return
    if (session.kind === 'top') {
      plant.height = Math.min(40, Math.max(.06, session.startValue * target.y / Math.max(.01, session.center[1])))
    } else if (session.kind === 'crown') {
      const radial = Math.hypot(target.x, target.z)
      const startRadial = Math.max(.001, Math.hypot(session.center[0], session.center[2]))
      plant.spread = Math.min(24, Math.max(.06, session.startValue * radial / startRadial))
    } else if (session.kind === 'size') {
      const radial = Math.hypot(target.x, target.z)
      const startRadial = Math.max(.001, Math.hypot(session.center[0], session.center[2]))
      plant.size = Math.min(3, Math.max(.2, session.startValue * radial / startRadial))
    } else {
      const dist = Math.hypot(target.x - session.axis[0], target.z - session.axis[1])
      plant.trunk = Math.min(3.5, Math.max(.005, dist / Math.max(.01, session.ratio)))
    }
    schedule()
    return
  }
  if (mode === 'studio' && !isolated && stage && event.pointerType === 'mouse' && !event.buttons) {
    const hint = byId('handle-hint')
    const handle = stage.pickParamHandle(event.clientX, event.clientY)
    if (handle) {
      host.style.cursor = handle.kind === 'top' ? 'ns-resize' : handle.kind === 'size' ? 'nwse-resize' : 'ew-resize'
      hint.textContent = handle.kind === 'top'
        ? `Height — drag · now ${plant.height.toFixed(2)} m`
        : handle.kind === 'crown'
          ? `Spread — drag · now ${plant.spread.toFixed(2)} m`
          : handle.kind === 'size'
            ? `Overall size — drag · now ${(plant.size ?? 1).toFixed(2)}×`
            : `Stem thickness — drag · now ${plant.trunk.toFixed(3)} m`
      hint.hidden = false
      return
    }
    const bud = stage.pickBud(event.clientX, event.clientY)
    if (bud) {
      host.style.cursor = 'grab'
      hint.textContent = `${bud.label} — drag to bend, click to inspect`
      hint.hidden = false
      return
    }
    hideHandleHint()
  }
})
host.addEventListener('pointerup', event => endPointerDrag(event.pointerId))
host.addEventListener('pointercancel', event => endPointerDrag(event.pointerId))
host.addEventListener('pointerleave', () => { stage?.showPlacement(null); hideHandleHint() })
host.addEventListener('pointerleave', () => stage?.showPlacement(null))

function graftOnto(record: BranchRecord) {
  if (!graftKind) return
  const organ = makeOrgan(graftKind)
  if (record.index >= 0) {
    organ.branch = record.index
    organ.name = `${organ.kind} · ${record.label}`
  } else {
    organ.location = 'Base'
    organ.name = `${organ.kind} · Base`
  }
  graftKind = ''
  addOrgan(organ)
  selectedBranchId = record.id
  renderBranchChip()
  toast(`Grafted ${organ.kind} on ${record.label}.`)
}

host.addEventListener('click', event => {
  if (mode === 'studio') {
    if (isolated || draggingBranch || Math.hypot(pointerStart[0] - event.clientX, pointerStart[1] - event.clientY) > 6) return
    const record = stage?.pickBud(event.clientX, event.clientY) ?? stage?.pickBranch(event.clientX, event.clientY)
    if (graftKind) {
      if (record) graftOnto(record)
      else toast('Click a branch to graft there — Esc closes the chip only when no graft is chosen.')
      return
    }
    selectedBranchId = record?.id ?? ''
    stage?.showBranch(record)
    stage?.showHighlight([])
    if (record?.id === 'trunk') { inspectorOpen = true; renderEditor(true) }
    renderBranchChip()
    return
  }
  if (Math.hypot(pointerStart[0] - event.clientX, pointerStart[1] - event.clientY) > 6) return
  if (!placing) {
    const specimen = stage?.pickPlant(event.clientX, event.clientY, activePool())
    if (specimen) {
      brush = clone(specimen)
      selected = libraryRows().find(item => item.plant.seed === specimen.seed && item.plant.name === specimen.name)?.id ?? ''
      renderLibrary()
    }
    return
  }
  if (!brush) return
  const point = stage?.groundPoint(event.clientX, event.clientY)
  if (!point) { toast('Aim at the ground to place a specimen.'); return }
  const specimen = clone(brush)
  if (varySeed) specimen.seed = seed()
  placements = [...placements, { id: uid(), x: point.x, z: point.z, angle: random(seed())() * 6.283, plant: specimen }]
  renderEditor(true); schedule()
})
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'BracketLeft', 'BracketRight'])
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    const target = event.target as HTMLElement | null
    const typing = Boolean(target?.closest('textarea,[contenteditable]')) ||
      (target instanceof HTMLInputElement && target.type !== 'range') ||
      target instanceof HTMLTextAreaElement
    if (!typing) {
      event.preventDefault()
      if (event.shiftKey) redoPlant(); else undoPlant()
      return
    }
  }
  if (event.key.toLowerCase() === 'h' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const target = event.target as HTMLElement | null
    const typing = Boolean(target?.closest('input,textarea,select,[contenteditable]'))
    if (!typing && mode === 'studio') { setHandles(!handlesOn); return }
  }
  if (event.key === 'Escape') {
    const menu = byId<HTMLDetailsElement>('export-menu')
    if (menu.open) { menu.open = false; menu.querySelector('summary')!.focus() }
    if (placing) setPlacing(false)
    if (graftKind) { graftKind = ''; renderBranchChip() }
  }
  if (mode !== 'forest' || !movementKeys.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return
  if ((event.target as Element | null)?.closest('input, textarea, select, dialog, [contenteditable]')) return
  event.preventDefault()
  stage?.setMovement(event.code, true)
})
document.addEventListener('keyup', event => stage?.setMovement(event.code, false))
document.addEventListener('focusin', event => {
  if ((event.target as Element | null)?.closest('input, textarea, select, dialog, [contenteditable]')) stage?.clearMovement()
})
window.addEventListener('blur', () => stage?.clearMovement())
document.addEventListener('visibilitychange', () => { if (document.hidden) stage?.clearMovement() })
