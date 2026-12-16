import './style.css'
import { catalogue, botanicalNames, category, wildPlant } from './catalogue'
import { architectures, bladeShapes, growthOf, random, species } from './plants'
import type { Growth, Organ, Plant, RenderStyle } from './plants'
import { defaultLighting, Stage, thumbnail } from './stage'
import { ForestAudio } from './atmosphere'
import { defaultForest, woodlandEnvironment, readCollection, seed, studioEnvironment, uid, writeCollection } from './project'
import type { Mode, Placement, SavedPlant } from './project'

const icons = import.meta.glob<string>('../node_modules/lucide-static/icons/{sprout,trees,leaf,bookmark,dices,sliders-horizontal,focus,rotate-3d,move,mouse,expand,grid-3x3,check,plus,x,undo-2,sun,trash-2,palette,mouse-pointer-2,shuffle,download,image,box,volume-2,volume-x,wind,folder,search,crosshair,flower-2,layers,copy,pencil,eye}.svg', { eager: true, query: '?raw', import: 'default' })
const icon = (name: string) => (icons[`../node_modules/lucide-static/icons/${name}.svg`] ?? '').replace('<svg', '<svg aria-hidden="true" focusable="false"')
const byId = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const button = (text: string, key: string, glyph: string, cls = 'secondary') => `<button type="button" class="${cls}" id="${key}">${icon(glyph)}<span>${text}</span></button>`
const iconButton = (text: string, key: string, glyph: string, pressed?: boolean) => `<button type="button" class="icon-button" id="${key}" title="${text}" aria-label="${text}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}>${icon(glyph)}</button>`
const clone = <T,>(value: T): T => structuredClone(value)

let collection = readCollection()
let mode: Mode = 'studio'
let plant = clone(catalogue[0])
let baseline = clone(plant)
let selected = 'preset-0'
let library = 'presets'
let filter = 'All'
let query = ''
let editor = 'form'
let style: RenderStyle = 'poly'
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
let selectedOrgan = ''
let isolated = false
let foliage = true
let guides = true
let orbit = false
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

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<header class="topbar">
  <a class="brand" href="./" aria-label="Verdant home"><span class="brand-mark">${icon('sprout')}</span><strong>Verdant</strong></a>
  <div class="top-switches">
    <nav class="modes" aria-label="Workspace">
      <button type="button" data-mode="studio" aria-pressed="true">${icon('sprout')}<span>Plant Studio</span></button>
      <button type="button" data-mode="forest" aria-pressed="false">${icon('trees')}<span>Forest</span></button>
    </nav>
  </div>
  <div class="top-actions">
    <details class="export-menu" id="export-menu">
      <summary class="secondary" aria-label="Export">${icon('download')}<span>Export</span></summary>
      <div class="export-options">
        <button type="button" data-export="png">${icon('image')}<span>Save render</span><small>PNG</small></button>
        <button type="button" data-export="glb">${icon('box')}<span>Save 3D object</span><small>GLB</small></button>
        <button type="button" data-export="obj" id="obj-export">${icon('box')}<span>Save as Wavefront</span><small>OBJ</small></button>
      </div>
    </details>
    ${button('Save plant', 'top-action', 'bookmark', 'primary top-action')}
  </div>
</header>
<main class="workspace">
  <aside class="library panel" aria-labelledby="library-title">
    <div class="panel-heading"><h2 id="library-title">Library</h2></div>
    <div class="library-switch" id="library-tabs"></div>
    <div class="library-search" id="library-search"><label class="search-field">${icon('search')}<input id="search" type="search" placeholder="Search plants" aria-label="Search library"></label></div>
    <div id="library-content"></div>
    <div id="library-selection" class="library-note" hidden></div>
  </aside>
  <section class="viewport" id="viewport" aria-label="3D viewport">
    <div class="viewport-header">
      <div class="viewport-heading"><h1 id="scene-title">English Oak</h1><p id="scene-subtitle"></p></div>
      <div class="viewport-actions">
        ${iconButton('Sound', 'audio', 'volume-x', false)}
        ${iconButton('Scene animation', 'motion', 'wind', motion)}
        ${iconButton('Foliage', 'foliage', 'leaf', true)}
        ${iconButton('Guides', 'guides', 'grid-3x3', true)}
        ${iconButton('Fullscreen', 'fullscreen', 'expand')}
      </div>
    </div>
    <div class="viewport-canvas">
      <div id="render-host"></div>
      <div id="webgl-error" hidden>Enable WebGL 2 to view the scene.</div>
      <div class="orientation" aria-hidden="true"><span class="axis-y">Y</span><span class="axis-z">Z</span><span class="axis-x">X</span><i></i><i></i><i></i><b></b></div>
      <div class="viewport-strip" id="placement-hint" hidden role="status">Click the terrain to plant <span></span><button type="button" id="stop-place" aria-label="Stop placing">${icon('x')}</button></div>
    </div>
    <div class="viewport-bottom">
      <div class="render-switch" role="group" aria-label="Render style">
        <button type="button" data-style="poly">Low Poly</button><button type="button" data-style="realistic">Realistic</button><button type="button" data-style="ultra">Ultra</button>
      </div>
      <div class="scene-tools" role="group" aria-label="Camera controls">${iconButton('Place selected plant', 'place-view', 'crosshair', false)}${iconButton('Auto-orbit', 'orbit', 'rotate-3d', false)}${iconButton('Frame scene', 'frame', 'focus')}</div>
    </div>
  </section>
  <aside class="settings panel" aria-labelledby="settings-title">
    <div class="panel-heading"><h2 id="settings-title">Plant</h2></div>
    <div class="settings-switch" id="editor-tabs"></div>
    <div class="settings-content" id="editor"></div>
    <div class="settings-footer" id="editor-footer"></div>
  </aside>
</main>
<footer class="statusbar">
  <div class="status-scene"><span id="scene-status"></span></div>
  <div class="status-controls"><span>${icon('mouse-pointer-2')} Drag to orbit</span><span>${icon('mouse')} Scroll to zoom</span><span id="pan-hint">${icon('move')} Right-drag to pan</span><span id="move-hint" hidden>WASD to move · [ ] to change height</span></div>
  <label class="status-seed" for="seed">Seed <input id="seed" type="number" min="0" max="4294967295" aria-label="Scene seed"></label>
</footer>
<div id="toast" role="status" hidden></div>
<dialog id="save-dialog"><form id="save-form">
  <div class="dialog-title"><h2 id="save-title">Save plant</h2><button type="button" class="secondary close-dialog" aria-label="Close">${icon('x')}</button></div>
  <label class="name-label">Name<input id="save-name" maxlength="60" required autocomplete="off"></label>
  <button type="submit" class="primary">${icon('bookmark')} Save to library</button>
</form></dialog>
<dialog id="confirm-dialog"><form id="confirm-form">
  <div class="dialog-title"><h2>Remove from library?</h2><button type="button" class="secondary close-dialog" aria-label="Close">${icon('x')}</button></div>
  <p id="confirm-copy"></p><button type="submit" class="primary">${icon('trash-2')} Remove</button>
</form></dialog>`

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
  if (!stage || thumbFrame || library !== 'presets') return
  const target = [...byId('library-content').querySelectorAll<HTMLElement>('[data-thumb]')].find(el => {
    if (thumbs.has(el.dataset.thumb!)) return false
    const box = el.getBoundingClientRect()
    const panel = byId('library-content').getBoundingClientRect()
    return box.top < panel.bottom + 30 && box.bottom > panel.top - 30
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
  const views = mode === 'studio'
    ? [['presets', 'Presets'], ['saved', `Saved ${collection.plants.length}`]]
    : [['presets', 'Presets'], ['saved', 'Saved'], ['generated', 'Generated'], ['forests', 'Forests']]
  byId('library-tabs').innerHTML = views.map(([value, label]) => `<button type="button" data-library="${value}" aria-pressed="${library === value}">${label}</button>`).join('')
  byId<HTMLInputElement>('search').placeholder = library === 'forests' ? 'Search forests' : 'Search plants'
  const field = byId('library-content')
  const scroll = field.scrollTop
  if (library === 'forests') {
    const entries = collection.forests.filter(item => item.name.toLowerCase().includes(query))
    field.innerHTML = entries.length ? `<div class="plant-list">${entries.map(item => `
      <article class="plant-row ${item.id === selectedForest ? 'selected' : ''}">
      <button type="button" class="plant-select" data-load="${esc(item.id)}"><span class="row-swatch">${icon('trees')}</span><span class="plant-caption"><strong>${esc(item.name)}</strong><small>${item.placements.length} placed</small></span></button>
      <button type="button" class="row-action" data-delete-forest="${esc(item.id)}" aria-label="Remove ${esc(item.name)}" title="Remove forest">${icon('trash-2')}</button></article>`).join('')}</div>`
      : '<div class="library-empty">No matching forests.</div>'
  } else {
    const rows = libraryRows().filter(item => (filter === 'All' || category(item.plant) === filter) && item.plant.name.toLowerCase().includes(query))
    field.innerHTML = `<div class="filters">${['All', 'Trees', 'Plants', 'Vines', 'Fungi'].map(value => `<button type="button" data-filter="${value}" aria-pressed="${value === filter}">${value}</button>`).join('')}</div>
      ${rows.length ? `<div class="plant-list ${mode === 'studio' && library === 'presets' ? 'specimen-gallery' : ''}">${rows.map(item => {
        const specimen = item.plant
        const id = esc(item.id)
        const art = thumbs.get(item.id)
        const canExclude = mode === 'forest' && library === forest.source
        return `<article class="plant-row ${item.id === selected ? 'selected' : ''}">
          <button type="button" class="plant-select" data-plant="${id}" aria-pressed="${item.id === selected}">
            <span class="row-swatch" data-thumb="${id}" style="--specimen:${specimen.leaf}">${art ? `<img src="${art}" alt="">` : icon(category(specimen) === 'Trees' ? 'trees' : 'leaf')}</span>
            <span class="plant-caption"><strong>${esc(specimen.name)}</strong><small>${growthOf(specimen).architecture} · ${specimen.height.toFixed(specimen.height < 1 ? 2 : 1)} m</small></span>
          </button>
          ${canExclude ? `<input class="pool-check" data-pool="${id}" type="checkbox" title="Use in forest" aria-label="Use ${esc(specimen.name)} in forest" ${excluded.has(item.id) ? '' : 'checked'}>` : ''}
          ${library === 'saved' ? `<button type="button" class="row-action" data-delete-plant="${id}" aria-label="Remove ${esc(specimen.name)}" title="Remove plant">${icon('trash-2')}</button>` : mode === 'forest' ? `<button type="button" class="row-action" data-save-plant="${id}" aria-label="Save ${esc(specimen.name)}" title="Save plant">${icon('bookmark')}</button>` : ''}
        </article>`
      }).join('')}</div>` : '<div class="library-empty">No matching plants.</div>'}`
  }
  field.scrollTop = scroll
  byId('library-selection').hidden = mode !== 'forest' || !brush
  byId('library-selection').innerHTML = mode === 'forest' && brush ? `<div class="selection-name">${icon('leaf')}<strong>${esc(brush.name)}</strong></div><div class="action-row"><button class="secondary" type="button" id="save-brush">${icon('bookmark')} Save</button><button class="secondary" type="button" id="edit-brush">${icon('pencil')} Edit</button><button class="secondary" type="button" id="plant-brush">${icon('crosshair')} Place</button></div>` : ''
  queueThumbs()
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

function renderForm() {
  const g = growthOf(plant)
  return fieldset('structure', 'Structure', `
    ${select('growth.architecture', 'Architecture', g.architecture, [...architectures])}
    <div class="sliders">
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
    <div class="organ-stack">${components.map(o => `<button type="button" class="secondary organ-card" data-organ="${esc(o.id)}" aria-pressed="${o.id === selectedOrgan}"><i style="background:${o.color}"></i><span>${esc(o.name)}</span><small>${o.location}</small></button>`).join('')}</div>`)
    + (item ? fieldset('organ-editor', item.name, `
        ${select('organ.kind', 'Organ', item.kind, ['Leaf', 'Flower', 'Fruit', 'Cap'])}
        ${select('organ.shape', 'Blade profile', item.shape, [...bladeShapes])}
        ${select('organ.location', 'Attachment', item.location, ['Tips', 'Sides', 'Base'])}
        ${color('organ.color', 'Color', item.color)}
        <div class="sliders">${slider('organ.size', 'Length', item.size, .006, 2.2, .005, ' m', 2)}
        ${slider('organ.width', 'Width', item.width, .05, 2.2, .01, ' ×', 2)}
        ${slider('organ.quantity', 'Count per site', item.quantity, 1, 16, 1)}
        ${slider('organ.curl', 'Curl', item.curl, 0, 1.4, .01, '', 2)}</div>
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
    <div class="sliders">
      ${slider('forest.count', forest.source === 'wild' ? 'Generated varieties' : 'Population density', forest.count, 1, 145, 1)}
      ${forest.source === 'wild' ? slider('forest.population', 'Population density', forest.population, 1, 145, 1) : ''}
      ${slider('forest.coverage', 'Forest coverage', forest.coverage, 0, 100, 1, '%')}
      ${slider('forest.spacing', 'Minimum spacing', forest.spacing, 1.3, 15, .1, ' m', 1)}
      ${slider('forest.variation', 'Scale variation', forest.variation, 0, 100, 1, '%')}
    </div>
    <div class="action-row"><button class="secondary" type="button" id="new-wild">${icon('shuffle')} Generate wild set</button></div>`)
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
    ${check('scene.wildlife', 'Birds and butterflies', environment.wildlife)}`)
    + fieldset('lighting', 'Light', `
      <div class="sliders">${slider('light.intensity', 'Sun', lighting.intensity, 0, 6, .1, '', 1)}
      ${slider('light.ambient', 'Ambient', lighting.ambient, 0, 4, .1, '', 1)}
      ${slider('light.elevation', 'Elevation', lighting.elevation, 2, 85, 1, '°')}
      ${slider('light.azimuth', 'Direction', lighting.azimuth, -180, 180, 1, '°')}</div>
      ${color('light.tone', 'Sun color', lighting.tone)}${check('light.shadows', 'Shadows', lighting.shadows)}`, false)
}

function renderEditor(preserve = false) {
  const el = byId('editor')
  const scroll = el.scrollTop
  const open = new Map([...el.querySelectorAll<HTMLDetailsElement>('details')].map(detail => [detail.dataset.section, detail.open]))
  const panels = mode === 'studio' ? [['form', 'Form', 'sliders-horizontal'], ['organs', 'Advanced', 'layers'], ['scene', 'Scene', 'sun']]
    : [['forest', 'Population', 'trees'], ['scene', 'Scene', 'sun']]
  byId('editor-tabs').innerHTML = panels.map(([value, name, symbol]) => `<button type="button" data-editor="${value}" aria-pressed="${editor === value}">${icon(symbol)}${name}</button>`).join('')
  byId('settings-title').textContent = mode === 'studio' ? 'Plant' : 'Woodland'
  el.innerHTML = editor === 'scene' ? renderEnvironment() : editor === 'organs' ? renderOrgans() : mode === 'forest' ? renderDistribution() : renderForm()
  if (preserve) {
    el.querySelectorAll<HTMLDetailsElement>('details').forEach(detail => {
      if (open.has(detail.dataset.section)) detail.open = open.get(detail.dataset.section)!
    })
    el.scrollTop = scroll
  }
  byId('editor-footer').innerHTML = mode === 'studio'
    ? `<div class="action-row random-specimen">${button('Randomize tree', 'random-tree', 'shuffle')}${button('Randomize plant', 'random-plant', 'shuffle')}</div>${button('Randomize seed', 'reroll', 'dices')}${iconButton('Reset settings', 'reset', 'undo-2')}`
    : `${button(placing ? 'Stop placing' : 'Place plant', 'place', 'crosshair', 'secondary random-specimen')}${button('Regrow forest', 'reroll', 'dices')}${iconButton('Reset settings', 'reset', 'undo-2')}`
}

function refreshButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-mode], [data-style]').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.mode === mode || el.dataset.style === style)))
  byId('top-action').querySelector('span')!.textContent = mode === 'studio' ? 'Save plant' : 'Save forest'
  byId('obj-export').hidden = mode === 'forest'
  byId('place-view').hidden = mode === 'studio'
  byId('pan-hint').hidden = mode === 'forest'
  byId('move-hint').hidden = mode === 'studio'
}

function draw() {
  nextFrame = 0
  if (!sceneDirty) return
  sceneDirty = false
  const part = editor === 'organs' && isolated ? plant.organs?.find(item => item.id === selectedOrgan) : undefined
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
    byId('scene-status').textContent = mode === 'studio' ? `${stage.stats().toLocaleString()} triangles` : `Spacing ${forest.spacing.toFixed(1)} m`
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
  editor = mode === 'studio' ? 'form' : 'forest'
  library = mode === 'studio' ? 'presets' : forest.source === 'wild' ? 'generated' : forest.source
  filter = 'All'
  query = ''
  byId<HTMLInputElement>('search').value = ''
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
  byId('place-view').setAttribute('aria-pressed', String(placing))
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
  plant.growth ??= { ...growthOf(plant) }
  const part = { ...item, id: uid() }
  plant.organs = [...(plant.organs ?? []), part]
  selectedOrgan = part.id
  renderEditor(true)
  schedule()
}

let confirmAction: (() => void) | undefined
function confirmRemoval(name: string, action: () => void) {
  confirmAction = action
  byId('confirm-copy').textContent = name
  byId<HTMLDialogElement>('confirm-dialog').showModal()
}
function openSave(action: NonNullable<typeof saveAction>, name: string) {
  saveAction = action
  const naming = byId<HTMLInputElement>('save-name')
  byId('save-title').textContent = `Save ${action.kind === 'organ' ? 'component' : action.kind}`
  naming.value = name
  byId<HTMLDialogElement>('save-dialog').showModal()
  naming.select()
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
  if (mode === 'studio') plant.seed = seed()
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
sync(true)

byId('library-content').addEventListener('scroll', queueThumbs, { passive: true })
byId<HTMLInputElement>('search').addEventListener('input', event => {
  query = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase()
  renderLibrary()
})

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
    if (prop === 'sky') {
      if (value === 'Dawn') Object.assign(lighting, { elevation: 13, azimuth: -38, tone: '#ffd6a1' })
      else if (value === 'Night') Object.assign(lighting, { elevation: 32, azimuth: -18, tone: '#b0c4ff' })
      else Object.assign(lighting, { elevation: 43, azimuth: -33, tone: '#fff0bf' })
      renderEditor(true)
    }
  } else if (group === 'plant') {
    Object.assign(plant, { [prop]: value })
  } else if (group === 'growth') {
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
      filter = 'All'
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
byId('editor').addEventListener('input', event => {
  const input = event.target as HTMLInputElement
  if (input.type === 'range' || input.type === 'color') editInput(input)
})
byId('editor').addEventListener('change', event => {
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
byId('library-content').addEventListener('change', event => {
  const input = event.target as HTMLInputElement
  const id = input.dataset.pool
  if (!id) return
  if (input.checked) excluded.delete(id)
  else excluded.add(id)
  snapshotPool = undefined
  schedule()
})
byId<HTMLInputElement>('seed').addEventListener('change', event => {
  const value = (Number((event.currentTarget as HTMLInputElement).value) || 0) >>> 0
  if (mode === 'studio') plant.seed = value
  else { forest.seed = value; snapshotPool = undefined; renderLibrary() }
  schedule()
})

async function download(format: 'png' | 'glb' | 'obj') {
  byId<HTMLDetailsElement>('export-menu').open = false
  if (busy || !stage) return
  if (nextFrame) { cancelAnimationFrame(nextFrame); draw() }
  const name = (byId('scene-title').textContent ?? 'Verdant').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const id = mode === 'studio' ? plant.seed : forest.seed
  busy = true
  toast(`Preparing ${format.toUpperCase()}…`)
  try {
    const file = format === 'png' ? await stage.renderImage() : await stage.exportObject(format)
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name}-${id}-${style}.${format}`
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
  const el = target.closest<HTMLButtonElement>('button')
  if (!el) return
  const d = el.dataset
  if (d.mode) switchMode(d.mode as Mode)
  if (d.style) {
    style = d.style as RenderStyle
    try { localStorage.setItem('verdant.render-style', style) } catch { /* Session preference still works. */ }
    refreshButtons(); schedule()
  }
  if (d.export) void download(d.export as 'png' | 'glb' | 'obj')
  if (d.library) { library = d.library; filter = 'All'; renderLibrary() }
  if (d.filter) { filter = d.filter; renderLibrary() }
  if (d.editor) {
    const frame = isolated
    editor = d.editor
    if (editor !== 'organs') isolated = false
    renderEditor()
    if (frame) schedule(true)
  }
  if (d.plant) {
    const item = libraryRows().find(item => item.id === d.plant)
    if (item && mode === 'studio') installPlant(item.plant, item.id)
    else if (item) { selected = item.id; brush = clone(item.plant); setPlacing(placing) }
  }
  if (d.load) loadForest(d.load)
  if (d.savePlant) {
    const item = libraryRows().find(entry => entry.id === d.savePlant)
    if (item) openSave({ kind: 'plant', plant: item.plant }, item.plant.name)
  }
  if (d.deletePlant || d.deleteForest) {
    const id = d.deletePlant ?? d.deleteForest
    const name = collection.plants.find(item => item.id === id)?.plant.name ?? collection.forests.find(item => item.id === id)?.name
    if (name) confirmRemoval(name, () => {
      if (persist({ ...collection, plants: collection.plants.filter(item => item.id !== id), forests: collection.forests.filter(item => item.id !== id) })) {
        if (selectedForest === id) selectedForest = ''
        renderLibrary(); schedule()
      }
    })
  }
  if (d.addOrgan) addOrgan(makeOrgan(d.addOrgan as Organ['kind']))
  if (d.organ) { selectedOrgan = d.organ; renderEditor(true); if (isolated) schedule(true) }
  if (d.removeColor !== undefined && plant.palette) { plant.palette.splice(Number(d.removeColor), 1); renderEditor(true); schedule() }
  if (d.removePlacement) { placements = placements.filter(p => p.id !== d.removePlacement); renderEditor(true); schedule() }
  if (el.classList.contains('close-dialog')) el.closest('dialog')?.close()
  const component = plant.organs?.find(item => item.id === selectedOrgan)
  switch (el.id) {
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
    case 'new-wild':
      forest = { ...forest, source: 'wild', placement: 'random', seed: seed(), canopy: 100, fungi: 0 }
      selectedForest = ''; snapshotPool = undefined; excluded.clear()
      library = 'generated'; filter = 'All'; sync()
      break
    case 'reset':
      if (editor === 'scene') { lighting = { ...defaultLighting }; environment = clone(mode === 'studio' ? studioEnvironment : woodlandEnvironment) }
      else if (mode === 'studio') { plant = clone(baseline); isolated = false }
      else { forest = { ...defaultForest }; snapshotPool = undefined; excluded.clear() }
      renderLibrary(); renderEditor(true); schedule(true)
      break
    case 'plant-brush': case 'place': case 'place-view': setPlacing(!placing); break
    case 'stop-place': setPlacing(false); break
    case 'save-brush': if (brush) openSave({ kind: 'plant', plant: brush }, brush.name); break
    case 'edit-brush': if (brush) { const item = clone(brush); switchMode('studio'); installPlant(item) } break
    case 'frame': stage?.frame(); break
    case 'orbit': orbit = !orbit; stage?.setOrbit(orbit); el.setAttribute('aria-pressed', String(orbit)); break
    case 'foliage': foliage = !foliage; el.setAttribute('aria-pressed', String(foliage)); schedule(); break
    case 'guides': guides = !guides; stage?.showGrid(guides); el.setAttribute('aria-pressed', String(guides)); break
    case 'motion': motion = !motion; el.setAttribute('aria-pressed', String(motion)); schedule(); break
    case 'audio':
      void audio.setEnabled(silent).then(() => {
        silent = !silent; el.setAttribute('aria-pressed', String(!silent)); el.innerHTML = icon(silent ? 'volume-x' : 'volume-2')
      }).catch(() => toast('Audio is unavailable.'))
      break
    case 'fullscreen':
      void (document.fullscreenElement ? document.exitFullscreen() : byId('viewport').requestFullscreen()).catch(() => toast('Fullscreen is unavailable.'))
      break
  }
})

byId('save-form').addEventListener('submit', event => {
  event.preventDefault()
  const input = byId<HTMLInputElement>('save-name')
  const name = input.value.trim()
  if (!name || !saveAction) { input.value = ''; input.reportValidity(); return }
  if (saveAction.kind === 'plant') {
    const entry = { id: uid(), plant: { ...clone(saveAction.plant), name } }
    if (!persist({ ...collection, plants: [...collection.plants, entry] })) return
    if (mode === 'studio') { plant = clone(entry.plant); baseline = clone(plant); selected = entry.id; library = 'saved'; filter = 'All' }
  } else if (saveAction.kind === 'organ') {
    const entry = { ...clone(saveAction.organ), id: uid(), name }
    if (!persist({ ...collection, organs: [...collection.organs, entry] })) return
  } else {
    const previous = collection.forests.find(entry => entry.id === selectedForest && entry.name === name)
    const entry = { id: previous?.id ?? uid(), name, mode: 'forest' as const, settings: clone(forest), plants: clone(activePool()), placements: clone(placements), environment: clone(environment), lighting: clone(lighting), style }
    if (!persist({ ...collection, forests: [...collection.forests.filter(f => f.id !== entry.id), entry] })) return
    selectedForest = entry.id; library = 'forests'
  }
  byId<HTMLDialogElement>('save-dialog').close()
  renderLibrary(); renderEditor(true); schedule()
})
byId('confirm-form').addEventListener('submit', event => {
  event.preventDefault(); confirmAction?.(); byId<HTMLDialogElement>('confirm-dialog').close()
})

const host = byId('render-host')
let pointerStart = [0, 0]
host.addEventListener('pointerdown', event => { pointerStart = [event.clientX, event.clientY] })
host.addEventListener('pointermove', event => {
  if (placing && !event.buttons) stage?.showPlacement(stage.groundPoint(event.clientX, event.clientY))
})
host.addEventListener('pointerleave', () => stage?.showPlacement(null))
host.addEventListener('click', event => {
  if (mode !== 'forest' || Math.hypot(pointerStart[0] - event.clientX, pointerStart[1] - event.clientY) > 6) return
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
  placements = [...placements, { id: uid(), x: point.x, z: point.z, angle: random(seed())() * 6.283, plant: clone(brush) }]
  renderEditor(true); schedule()
})
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'BracketLeft', 'BracketRight'])
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    const menu = byId<HTMLDetailsElement>('export-menu')
    if (menu.open) { menu.open = false; menu.querySelector('summary')!.focus() }
    if (placing) setPlacing(false)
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
