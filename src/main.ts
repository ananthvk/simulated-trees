import './style.css'
import { Color, SRGBColorSpace } from 'three'
import { defaultLighting, Stage, thumbnail } from './stage'
import type { Forest } from './stage'
import { presets, random, species } from './plants'
import type { Form, Plant, RenderStyle } from './plants'

const icons = import.meta.glob<string>(
  '../node_modules/lucide-static/icons/{sprout,trees,leaf,bookmark,dices,sliders-horizontal,focus,rotate-3d,move,mouse,expand,grid-3x3,check,plus,x,undo-2,sun,trash-2,palette,mouse-pointer-2,shuffle,download,image,box}.svg',
  { eager: true, query: '?raw', import: 'default' },
)
const icon = (name: string) => (icons[`../node_modules/lucide-static/icons/${name}.svg`] ?? '').replace('<svg', '<svg aria-hidden="true" focusable="false"')
const byId = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const randomSeed = () => Math.floor(10000 + Math.random() * 89999)

type SavedPlant = { id: string; plant: Plant }
type Mode = 'studio' | 'forest'
type SettingsTab = 'shape' | 'color' | 'light'
type GeometryKey = 'height' | 'spread' | 'branches' | 'density' | 'trunk'
type Filter = 'All' | 'Trees' | 'Plants' | 'Grass' | 'Flowers'
const STORAGE = 'verdant.specimens.v1'
const STYLE_STORAGE = 'verdant.render-style'
let saved: SavedPlant[] = []
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE) ?? '[]')
  if (Array.isArray(stored)) saved = stored.filter(entry => typeof entry?.id === 'string' && typeof entry?.plant?.name === 'string' && Object.hasOwn(species, entry.plant.form))
} catch { /* The session can still use its library when storage is disabled. */ }

let selected = 'oak'
let plant = { ...presets[0] }
let originalPlant = { ...plant }
let lighting = { ...defaultLighting }
const defaultForest: Forest = { count: 36, radius: 14, variation: 45, seed: 66231, placement: 'even' }
let forest = { ...defaultForest }
const forestSources = new Set(saved.map(entry => entry.id))
let mode: Mode = 'studio'
let library: 'presets' | 'saved' = 'presets'
let category: Filter = 'All'
let tab: SettingsTab = 'shape'
let orbit = false
let grid = true
let foliage = true
let style: RenderStyle = 'poly'
try {
  if (localStorage.getItem(STYLE_STORAGE) === 'realistic') style = 'realistic'
} catch { /* Rendering settings are still available for this session. */ }
let stage: Stage | undefined
let updateFrame = 0
let needsReframe = false
let toastTimeout = 0
let deleteId = ''
let exporting = false

const thumbs = new Map<string, string>()
const tints: Record<Form, string> = {
  oak: '#30392c', pine: '#2a382f', cherry: '#3a302e',
  fern: '#2d382a', grass: '#36392d', daisy: '#3a372e', wild: '#2e382e',
}

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header class="topbar">
    <a class="brand" href="./" aria-label="Verdant home">
      <span class="brand-mark">${icon('sprout')}</span>
      <strong>Verdant<span class="brand-period">.</span></strong>
    </a>
    <div class="top-switches">
      <nav class="modes" aria-label="Workspace">
        <button type="button" data-mode="studio" aria-pressed="true">${icon('sprout')} <span>Plant Studio</span></button>
        <button type="button" data-mode="forest" aria-pressed="false">${icon('trees')} <span>Forest Mode</span></button>
      </nav>
      <div class="render-switch" role="group" aria-label="Render style">
        <button type="button" data-style="poly" aria-pressed="${style === 'poly'}">Low Poly</button>
        <button type="button" data-style="realistic" aria-pressed="${style === 'realistic'}">Realistic</button>
      </div>
    </div>
    <div class="top-actions">
      <details class="export-menu" id="export-menu">
        <summary class="secondary" aria-label="Export">${icon('download')} <span>Export</span></summary>
        <div class="export-options">
          <button type="button" data-export="png">${icon('image')} <span>Save render</span><small>PNG</small></button>
          <button type="button" data-export="glb">${icon('box')} <span>Save 3D object</span><small>GLB</small></button>
          <button type="button" data-export="obj" id="obj-export">${icon('box')} <span>Save as Wavefront</span><small>OBJ</small></button>
        </div>
      </details>
      <button type="button" class="primary top-action" id="top-action">${icon('bookmark')} <span>Save plant</span></button>
    </div>
  </header>
  <main class="workspace">
    <aside class="library panel" aria-labelledby="library-title">
      <div class="panel-heading">
        <h2 id="library-title">Plant library</h2>
      </div>
      <div class="library-switch">
        <button type="button" data-library="presets" aria-pressed="true">Presets</button>
        <button type="button" data-library="saved" aria-pressed="false">${icon('bookmark')} Saved <span id="saved-count">0</span></button>
      </div>
      <div id="library-content"></div>
    </aside>
    <section class="viewport" aria-label="3D viewport" id="viewport">
      <div id="render-host"></div>
      <div class="viewport-heading">
        <h1 id="scene-title"></h1>
        <p id="scene-subtitle"></p>
      </div>
      <div class="viewport-actions">
        <button type="button" class="icon-button" id="foliage-toggle" title="Toggle foliage" aria-label="Toggle foliage" aria-pressed="true">${icon('leaf')}</button>
        <button type="button" class="icon-button" id="grid-toggle" title="Toggle guides" aria-label="Toggle guides" aria-pressed="true">${icon('grid-3x3')}</button>
        <button type="button" class="icon-button" id="fullscreen" title="Fullscreen" aria-label="Fullscreen">${icon('expand')}</button>
      </div>
      <div id="scene-empty" hidden><strong></strong><button type="button" class="scene-button" data-mode="studio">Open Plant Studio</button></div>
      <div id="webgl-error" hidden>Enable WebGL 2 to view the 3D scene.</div>
      <div class="viewport-bottom">
        <div class="orientation" aria-hidden="true"><span class="axis-y">Y</span><span class="axis-z">Z</span><span class="axis-x">X</span><i></i><i></i><i></i><b></b></div>
        <div class="scene-tools" aria-label="Camera controls">
          <button type="button" class="icon-button" id="orbit" title="Auto-orbit" aria-label="Auto-orbit" aria-pressed="false">${icon('rotate-3d')}</button>
          <span></span>
          <button type="button" class="icon-button" id="frame" title="Frame scene" aria-label="Frame scene">${icon('focus')}</button>
        </div>
      </div>
    </section>
    <aside class="settings panel" aria-labelledby="settings-title">
      <div class="panel-heading">
        <h2 id="settings-title">Plant settings</h2>
      </div>
      <div class="settings-switch" id="settings-switch"></div>
      <div class="settings-content" id="settings-content"></div>
      <div class="settings-footer">
        <button type="button" class="secondary random-specimen" id="random-specimen">${icon('shuffle')} <span>Randomize tree</span></button>
        <button type="button" class="secondary" id="randomize">${icon('dices')} <span>Randomize seed</span></button>
        <button type="button" class="secondary reset" id="reset" title="Reset settings" aria-label="Reset settings">${icon('undo-2')}</button>
      </div>
    </aside>
  </main>
  <footer class="statusbar">
    <div class="status-scene"><span id="triangles"></span></div>
    <div class="status-controls"><span>${icon('mouse-pointer-2')} Drag to orbit</span><span>${icon('mouse')} Scroll to zoom</span><span>${icon('move')} Right-drag to pan</span></div>
    <label class="status-seed" for="seed">SEED <input id="seed" type="number" min="0" max="4294967295" aria-label="Scene seed"></label>
  </footer>
  <div id="toast" role="status" hidden></div>
  <dialog id="save-dialog">
    <form id="save-form">
      <div class="dialog-title"><h2>Save specimen</h2><button type="button" class="secondary close-dialog" aria-label="Close">${icon('x')}</button></div>
      <label class="name-label">Plant name<input id="plant-name" maxlength="42" required autocomplete="off"></label>
      <button type="submit" class="primary">${icon('bookmark')} Save to library</button>
    </form>
  </dialog>
  <dialog id="delete-dialog">
    <form id="delete-form">
      <div class="dialog-title"><h2>Remove specimen?</h2><button type="button" class="secondary close-dialog" aria-label="Close">${icon('x')}</button></div>
      <p id="delete-description"></p>
      <button type="submit" class="primary">${icon('trash-2')} Remove specimen</button>
    </form>
  </dialog>`

function toast(message: string) {
  const element = byId('toast')
  element.textContent = message
  element.hidden = false
  window.clearTimeout(toastTimeout)
  toastTimeout = window.setTimeout(() => { element.hidden = true }, 3200)
}

function persist(next: SavedPlant[]) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(next))
    saved = next
    return true
  } catch {
    toast('Browser storage is unavailable. Your library could not be updated.')
    return false
  }
}

function renderLibrary() {
  document.querySelectorAll<HTMLButtonElement>('[data-library]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.library === library))
  })
  byId('saved-count').textContent = String(saved.length)
  const filters: Filter[] = ['All', 'Trees', 'Plants', 'Grass', 'Flowers']
  const filterType = { All: '', Trees: 'Tree', Plants: 'Plant', Grass: 'Grass', Flowers: 'Flower' }
  const entries = library === 'presets' ? presets.map(p => ({ id: p.form, plant: p })) : saved
  const filtered = entries.filter(entry => category === 'All' || species[entry.plant.form].type === filterType[category])
  const empty = library === 'saved' && !saved.length
  byId('library-content').innerHTML = `
    ${empty ? '' : `<div class="filters" aria-label="Plant type">${filters.map(filter => `<button type="button" data-filter="${filter}" aria-pressed="${filter === category}">${filter}</button>`).join('')}</div>`}
    ${filtered.length ? `<div class="plant-grid">${filtered.map(entry => {
      const p = entry.plant
      const id = esc(entry.id)
      const image = thumbs.get(entry.id)
      return `<article class="plant-card ${id === selected && mode === 'studio' ? 'selected' : ''}">
        <button type="button" class="plant-select" data-plant="${id}" aria-pressed="${id === selected && mode === 'studio'}">
          <span class="plant-photo" style="background:${tints[p.form]}">
            ${image ? `<img src="${image}" alt="">` : ''}
            ${id === selected && mode === 'studio' ? `<span class="selected-mark">${icon('check')}</span>` : ''}
          </span>
          <span class="plant-caption"><strong>${esc(p.name)}</strong><small>${species[p.form].type}</small></span>
        </button>
        ${library === 'saved' ? `<button type="button" class="plant-delete" data-delete="${id}" title="Remove ${esc(p.name)}" aria-label="Remove ${esc(p.name)}">${icon('trash-2')}</button>` : ''}
      </article>`
    }).join('')}</div>` : `<div class="library-empty">${icon('bookmark')}<strong>${empty ? 'No saved plants' : 'No matching plants'}</strong></div>`}
  `
}

function slider(key: string, label: string, value: number, min: number, max: number, step: number, unit = '', decimals = 0) {
  return `<label class="slider-row" for="control-${key}">
    <span class="slider-heading"><span>${label}</span><output id="value-${key}" for="control-${key}">${value.toFixed(decimals)}${unit}</output></span>
    <input id="control-${key}" data-value="${key}" data-unit="${unit}" data-decimals="${decimals}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="--progress:${(value - min) / (max - min) * 100}%">
  </label>`
}

const colorSets = {
  oak: ['#739048', '#5b7441', '#a68d3f', '#b06938', '#ad5553'],
  pine: ['#4b724d', '#638a60', '#537b77', '#899650', '#46605e'],
  cherry: ['#d8849b', '#f4b9c5', '#ece3d0', '#b877af', '#c7516d'],
  fern: ['#709c43', '#3d7c4e', '#8fa748', '#bd9b4d', '#527c72'],
  grass: ['#84994f', '#577b43', '#aaad63', '#baa46a', '#af704d'],
  daisy: ['#f8edcd', '#e9c65a', '#e5a0b2', '#a6a6d9', '#ec9565'],
  wild: ['#739048', '#477d72', '#c1a851', '#b96c59', '#9b749a'],
}

function colors() {
  return `<div class="color-field"><div class="slider-heading"><span>${plant.form === 'daisy' ? 'Petal color' : 'Foliage color'}</span><span class="hex" id="leaf-hex">${plant.leaf.toUpperCase()}</span></div>
    <div class="swatches">${colorSets[plant.form].map(color => `<button type="button" title="${color}" aria-label="Set foliage color to ${color}" data-color="${color}" aria-pressed="${color === plant.leaf}" style="--swatch:${color}"></button>`).join('')}
    <label class="custom-swatch" title="Custom foliage color">${icon('plus')}<input type="color" id="leaf-color" value="${plant.leaf}" aria-label="Custom foliage color"></label></div></div>`
}

function renderSettings() {
  const inForest = mode === 'forest'
  byId('settings-title').textContent = inForest ? 'Forest settings' : 'Plant settings'
  const tabs = inForest
    ? [['shape', 'Layout', 'sliders-horizontal'], ['light', 'Lighting', 'sun']]
    : [['shape', 'Structure', 'sliders-horizontal'], ['color', 'Colors', 'palette'], ['light', 'Lighting', 'sun']]
  byId('settings-switch').innerHTML = tabs.map(([key, title, symbol]) =>
    `<button type="button" data-settings="${key}" aria-pressed="${tab === key}">${icon(symbol)}<span>${title}</span></button>`).join('')

  let content: string
  if (tab === 'light') {
    content = `<div class="sliders">
        ${slider('intensity', 'Sun intensity', lighting.intensity, 0, 5, .1, '', 1)}
        ${slider('ambient', 'Ambient light', lighting.ambient, 0, 4, .1, '', 1)}
        ${slider('elevation', 'Sun elevation', lighting.elevation, 5, 85, 1, '°')}
        ${slider('azimuth', 'Sun direction', lighting.azimuth, -180, 180, 1, '°')}
      </div>
      <label class="color-input"><span>Sun color</span><input type="color" id="sun-tone" value="${lighting.tone}"></label>
      <label class="check-row"><span>Cast shadows</span><input type="checkbox" id="shadows" ${lighting.shadows ? 'checked' : ''}></label>`
  } else if (inForest) {
    content = `<h3 class="control-title">DISTRIBUTION</h3>
      <div class="placement-switch" aria-label="Forest placement">
        <button type="button" data-placement="even" aria-pressed="${forest.placement === 'even'}">${icon('grid-3x3')} Even</button>
        <button type="button" data-placement="random" aria-pressed="${forest.placement === 'random'}">${icon('shuffle')} Random</button>
      </div>
      <div class="sliders">
        ${slider('count', 'Specimen count', forest.count, 1, 90, 1)}
        ${slider('radius', 'Plot radius', forest.radius, 4, 25, .5, ' m', 1)}
        ${slider('variation', 'Scale variation', forest.variation, 0, 100, 1, '%')}
      </div>
      <div class="source-list"><h3 class="control-title">SAVED SPECIMENS</h3>
      ${saved.length ? saved.map(entry => `<label class="check-row"><span>${esc(entry.plant.name)}</span><input type="checkbox" data-source="${esc(entry.id)}" ${forestSources.has(entry.id) ? 'checked' : ''}></label>`).join('') : '<p>Saved plants will appear here.</p>'}</div>`
  } else if (tab === 'color') {
    content = `${colors()}
      <label class="color-input"><span>${species[plant.form].type === 'Tree' ? 'Bark color' : 'Stem color'}</span><input type="color" id="bark-color" value="${plant.bark}"></label>`
  } else {
    const isTree = species[plant.form].type === 'Tree'
    const isFlower = plant.form === 'daisy'
    content = `<div class="sliders">
        ${slider('height', isTree ? 'Tree height' : 'Plant height', plant.height, .5, 12, .1, ' m', 1)}
        ${slider('spread', isTree ? 'Canopy width' : 'Plant spread', plant.spread, .6, 12, .1, ' m', 1)}
        ${slider('branches', isTree ? 'Primary branches' : isFlower ? 'Flower stems' : plant.form === 'fern' ? 'Frond count' : 'Blade count', plant.branches, 3, 24, 1)}
        ${slider('density', isFlower ? 'Petal density' : 'Foliage density', plant.density, 5, 100, 1, '%')}
        ${slider('trunk', isTree ? 'Trunk thickness' : 'Stem thickness', plant.trunk, .05, 1.5, .01, ' m', 2)}
      </div><div class="palette-section">${colors()}</div>`
  }
  byId('settings-content').innerHTML = content
}

function sceneLabels() {
  const active = saved.filter(entry => forestSources.has(entry.id))
  byId('scene-title').textContent = mode === 'studio' ? plant.name : 'Forest Plot'
  byId('scene-subtitle').textContent = mode === 'studio' ? species[plant.form].latin : ''
  byId('scene-empty').hidden = mode !== 'forest' || active.length > 0 || !stage
  const empty = byId('scene-empty')
  empty.querySelector('strong')!.textContent = saved.length ? 'Select a saved specimen' : 'Save a plant to start a forest'
  empty.querySelector('button')!.hidden = saved.length > 0
  byId<HTMLInputElement>('seed').value = String(mode === 'studio' ? plant.seed : forest.seed)
  return active
}

function renderScene() {
  updateFrame = 0
  const active = sceneLabels()
  if (stage) {
    stage.setStyle(style)
    if (mode === 'studio') stage.plant(plant, needsReframe, foliage)
    else {
      const varieties = stage.grove(active.map(entry => entry.plant), forest, needsReframe, foliage)
      if (varieties) {
        const countLabel = forest.count === 1 ? 'specimen' : 'specimens'
        byId('scene-subtitle').textContent = `${forest.count} ${countLabel} · ${varieties} ${varieties === 1 ? 'variety' : 'varieties'}`
      }
    }
    byId('triangles').textContent = `${stage.stats().toLocaleString('en')} triangles`
  }
  needsReframe = false
}

function scheduleScene(reframe = false) {
  needsReframe ||= reframe
  if (!updateFrame) updateFrame = requestAnimationFrame(renderScene)
}

function updateMode(next: Mode) {
  const changed = next !== mode
  mode = next
  if (changed) {
    tab = 'shape'
    library = mode === 'forest' ? 'saved' : 'presets'
    category = 'All'
    if (mode === 'studio' && saved.some(entry => entry.id === selected)) library = 'saved'
  }
  document.querySelectorAll<HTMLButtonElement>('.modes button').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode)))
  byId('top-action').innerHTML = mode === 'studio'
    ? `${icon('bookmark')} <span>Save plant</span>`
    : `${icon('sprout')} <span>Regrow forest</span>`
  byId('random-specimen').querySelector('span')!.textContent = mode === 'studio' ? 'Randomize tree' : 'Randomize forest'
  byId('obj-export').hidden = mode === 'forest'
  byId<HTMLDetailsElement>('export-menu').open = false
  renderLibrary()
  renderSettings()
  scheduleScene(changed)
}

function reroll() {
  if (mode === 'studio') plant.seed = randomSeed()
  else forest.seed = randomSeed()
  scheduleScene()
}

function randomizeSpecimen() {
  if (mode === 'forest') {
    forest.placement = 'random'
    renderSettings()
    reroll()
    return
  }
  const seed = randomSeed()
  const rng = random(seed)
  const between = (min: number, max: number, steps: number) =>
    Math.round((min + (max - min) * rng()) * steps) / steps
  const randomColor = (minSat: number, maxSat: number, minLight: number, maxLight: number) =>
    '#' + new Color().setHSL(rng(), between(minSat, maxSat, 100), between(minLight, maxLight, 100), SRGBColorSpace).getHexString()
  plant = {
    form: 'wild',
    name: 'Procedural Tree',
    seed,
    height: between(2.6, 12, 10),
    spread: between(1.9, 12, 10),
    branches: between(3, 24, 1),
    density: between(5, 100, 1),
    trunk: between(.11, 1.30, 100),
    leaf: randomColor(.30, .83, .27, .77),
    bark: randomColor(.12, .65, .20, .52),
  }
  originalPlant = { ...plant }
  selected = ''
  if (tab === 'light') tab = 'shape'
  renderLibrary()
  renderSettings()
  scheduleScene(true)
}

async function downloadScene(format: 'png' | 'glb' | 'obj') {
  const menu = byId<HTMLDetailsElement>('export-menu')
  menu.open = false
  menu.querySelector('summary')!.focus()
  if (exporting) return
  if (!stage) {
    toast('Enable WebGL 2 to export this scene.')
    return
  }
  if (updateFrame) {
    cancelAnimationFrame(updateFrame)
    renderScene()
  }
  const name = (mode === 'studio' ? plant.name : 'Forest Plot').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'verdant'
  const seed = mode === 'studio' ? plant.seed : forest.seed
  const variant = style === 'poly' ? 'low-poly' : 'realistic'
  exporting = true
  toast(`Preparing ${format.toUpperCase()} export…`)
  try {
    const blob = format === 'png' ? await stage.renderImage() : await stage.exportObject(format)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name}-${seed}-${variant}.${format}`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 15000)
    toast(`${format.toUpperCase()} export ready.`)
  } catch (error) {
    console.error(error)
    toast(`Could not export this scene as ${format.toUpperCase()}.`)
  } finally {
    exporting = false
  }
}

function makeThumb(id: string, specimen: Plant) {
  if (!stage || thumbs.has(id)) return
  try {
    thumbs.set(id, thumbnail(specimen, tints[specimen.form]))
  } catch { /* The specimen can still be selected if its thumbnail fails to render. */ }
}

try {
  stage = new Stage(byId('render-host'))
} catch {
  byId('webgl-error').hidden = false
}
sceneLabels()
renderLibrary()
renderSettings()
scheduleScene(true)
const thumbnailQueue = [...presets.map(p => ({ id: p.form, plant: p })), ...saved]
function nextThumb() {
  const entry = thumbnailQueue.shift()
  if (!entry || !stage) return
  makeThumb(entry.id, entry.plant)
  const card = [...document.querySelectorAll<HTMLButtonElement>('.plant-select')].find(button => button.dataset.plant === entry.id)
  const src = thumbs.get(entry.id)
  if (card && src && !card.querySelector('img')) {
    const image = new Image()
    image.alt = ''
    image.src = src
    card.querySelector('.plant-photo')!.prepend(image)
  }
  if (thumbnailQueue.length) window.setTimeout(nextThumb, 12)
}
window.setTimeout(nextThumb, 40)

document.addEventListener('click', event => {
  const exportMenu = byId<HTMLDetailsElement>('export-menu')
  if (!exportMenu.contains(event.target as Node)) exportMenu.open = false
  const button = (event.target as Element).closest<HTMLButtonElement>('button')
  if (!button) return
  const data = button.dataset
  if (data.export) void downloadScene(data.export as 'png' | 'glb' | 'obj')
  if (data.style) {
    style = data.style as RenderStyle
    try {
      localStorage.setItem(STYLE_STORAGE, style)
    } catch { /* The selected style is still used for this session. */ }
    document.querySelectorAll<HTMLButtonElement>('[data-style]').forEach(control =>
      control.setAttribute('aria-pressed', String(control.dataset.style === style)))
    scheduleScene()
  }
  if (data.placement) {
    forest.placement = data.placement as Forest['placement']
    renderSettings()
    byId('settings-content').querySelector<HTMLButtonElement>(`[data-placement="${forest.placement}"]`)?.focus()
    scheduleScene()
  }
  if (data.mode) updateMode(data.mode as Mode)
  if (data.library) {
    library = data.library as typeof library
    category = 'All'
    renderLibrary()
    document.querySelector<HTMLButtonElement>(`[data-library="${library}"]`)?.focus()
  }
  if (data.filter) {
    category = data.filter as Filter
    renderLibrary()
    document.querySelector<HTMLButtonElement>(`[data-filter="${category}"]`)?.focus()
  }
  if (data.settings) {
    tab = data.settings as SettingsTab
    renderSettings()
    document.querySelector<HTMLButtonElement>(`[data-settings="${tab}"]`)?.focus()
  }
  if (data.plant) {
    const source = (library === 'presets' ? presets.find(p => p.form === data.plant) : saved.find(entry => entry.id === data.plant)?.plant)
    if (source) {
      selected = data.plant
      plant = { ...source }
      originalPlant = { ...source }
      updateMode('studio')
      scheduleScene(true)
    }
  }
  if (data.delete) {
    const entry = saved.find(item => item.id === data.delete)
    if (entry) {
      deleteId = entry.id
      byId('delete-description').textContent = `${entry.plant.name} will be removed from your library and forest.`
      byId<HTMLDialogElement>('delete-dialog').showModal()
    }
  }
  if (data.color) {
    plant.leaf = data.color
    refreshLeaf()
    scheduleScene()
  }
  if (button.classList.contains('close-dialog')) button.closest('dialog')?.close()
})

function refreshLeaf() {
  byId('leaf-hex').textContent = plant.leaf.toUpperCase()
  byId<HTMLInputElement>('leaf-color').value = plant.leaf
  document.querySelectorAll<HTMLButtonElement>('[data-color]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.color === plant.leaf)))
}

byId('settings-content').addEventListener('input', event => {
  const input = event.target as HTMLInputElement
  const key = input.dataset.value
  if (key) {
    const value = input.valueAsNumber
    input.style.setProperty('--progress', `${(value - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100}%`)
    byId(`value-${key}`).textContent = `${value.toFixed(Number(input.dataset.decimals))}${input.dataset.unit}`
    if (tab === 'light') {
      lighting[key as 'intensity' | 'ambient' | 'elevation' | 'azimuth'] = value
      stage?.applyLight(lighting)
      return
    }
    if (mode === 'studio') plant[key as GeometryKey] = value
    else forest[key as 'count' | 'radius' | 'variation'] = value
    scheduleScene(key === 'height' || key === 'spread' || key === 'radius')
    return
  }
  if (input.id === 'leaf-color') {
    plant.leaf = input.value
    refreshLeaf()
  } else if (input.id === 'bark-color') {
    plant.bark = input.value
  } else if (input.id === 'sun-tone' || input.id === 'shadows') {
    if (input.id === 'sun-tone') lighting.tone = input.value
    else lighting.shadows = input.checked
    stage?.applyLight(lighting)
    return
  } else if (input.dataset.source) {
    if (input.checked) forestSources.add(input.dataset.source)
    else forestSources.delete(input.dataset.source)
  }
  scheduleScene()
})

byId('top-action').addEventListener('click', () => {
  if (mode === 'forest') {
    reroll()
    return
  }
  const name = byId<HTMLInputElement>('plant-name')
  name.value = plant.name
  byId<HTMLDialogElement>('save-dialog').showModal()
  name.select()
})
byId('save-form').addEventListener('submit', event => {
  event.preventDefault()
  const nameInput = byId<HTMLInputElement>('plant-name')
  const name = nameInput.value.trim()
  if (!name) {
    nameInput.value = ''
    nameInput.reportValidity()
    return
  }
  const id = globalThis.crypto?.randomUUID?.() ?? `plant-${Date.now()}-${randomSeed()}`
  const entry = { id, plant: { ...plant, name } }
  if (!persist([...saved, entry])) return
  plant = { ...entry.plant }
  originalPlant = { ...entry.plant }
  selected = id
  forestSources.add(id)
  makeThumb(id, plant)
  byId<HTMLDialogElement>('save-dialog').close()
  library = 'saved'
  category = 'All'
  renderLibrary()
  scheduleScene()
})
byId('delete-form').addEventListener('submit', event => {
  event.preventDefault()
  if (!persist(saved.filter(entry => entry.id !== deleteId))) return
  if (selected === deleteId) selected = ''
  forestSources.delete(deleteId)
  thumbs.delete(deleteId)
  byId<HTMLDialogElement>('delete-dialog').close()
  renderLibrary()
  renderSettings()
  scheduleScene()
})
byId('randomize').addEventListener('click', reroll)
byId('random-specimen').addEventListener('click', randomizeSpecimen)
byId('export-menu').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  byId<HTMLDetailsElement>('export-menu').open = false
  byId('export-menu').querySelector('summary')!.focus()
})
byId('reset').addEventListener('click', () => {
  if (tab === 'light') {
    lighting = { ...defaultLighting }
    stage?.applyLight(lighting)
  } else if (mode === 'forest') {
    forest = { ...defaultForest }
    forestSources.clear()
    saved.forEach(entry => forestSources.add(entry.id))
    scheduleScene(true)
  } else {
    plant = tab === 'color' ? { ...plant, leaf: originalPlant.leaf, bark: originalPlant.bark } : { ...originalPlant }
    scheduleScene(tab !== 'color')
  }
  renderSettings()
})
byId<HTMLInputElement>('seed').addEventListener('change', event => {
  const input = event.currentTarget as HTMLInputElement
  const seed = Math.min(4294967295, Math.max(0, Math.trunc(input.valueAsNumber || 0)))
  if (mode === 'studio') plant.seed = seed
  else forest.seed = seed
  scheduleScene()
})
byId('grid-toggle').addEventListener('click', () => {
  grid = !grid
  stage?.showGrid(grid)
  byId('grid-toggle').setAttribute('aria-pressed', String(grid))
})
byId('foliage-toggle').addEventListener('click', () => {
  foliage = !foliage
  byId('foliage-toggle').setAttribute('aria-pressed', String(foliage))
  scheduleScene()
})
byId('orbit').addEventListener('click', () => {
  orbit = !orbit
  stage?.setOrbit(orbit)
  byId('orbit').setAttribute('aria-pressed', String(orbit))
})
byId('frame').addEventListener('click', () => stage?.frame())
byId('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await byId('viewport').requestFullscreen()
  } catch {
    toast('Fullscreen is unavailable in this browser.')
  }
})
