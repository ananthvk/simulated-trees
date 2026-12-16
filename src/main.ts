import './style.css'
import { catalogue, botanicalNames, category, wildPlant } from './catalogue'
import { architectures, bladeShapes, growthOf, random, species } from './plants'
import type { BranchRecord, Growth, Organ, Plant, RenderStyle } from './plants'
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
let compare = false
let selectedBranchId = ''
let graftKind: Organ['kind'] | '' = ''
let draggingBranch = false
let dragBranchId = ''
let switchWarned = false
let inspectorOpen = false
let wireframe = false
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
          <details class="export-menu" id="export-menu">
            <summary class="secondary" aria-label="Export">${icon('download')}<span>Export</span></summary>
            <div class="export-options">
              <button type="button" data-export="png">${icon('image')}<span>Save render</span><small>PNG</small></button>
              <button type="button" data-export="glb">${icon('box')}<span>Save 3D object</span><small>GLB</small></button>
              <button type="button" data-export="obj" id="obj-export">${icon('box')}<span>Save as Wavefront</span><small>OBJ</small></button>
            </div>
          </details>
          ${button('Save', 'top-action', 'bookmark', 'primary')}
        </div>
      </div>
      <aside class="inspector" id="inspector" aria-label="Plant controls" hidden>
        <div class="inspector-head"><strong id="inspector-title">Tree</strong><button type="button" id="inspector-close" aria-label="Close controls">${icon('x')}</button></div>
        <div id="inspector-content"></div>
      </aside>
      <div class="parts-tray" id="parts-tray" aria-label="Plant parts — click to plant, drag the tray to browse"></div>
      <div class="growth-ui" id="growth-ui">
        <input id="growth-scrub" type="range" min="0" max="1000" step="1" value="1000" aria-label="Growth timeline — scrub to replay growth from trunk to crown">
        <button type="button" id="growth-label" class="growth-label-btn" aria-pressed="false" title="Play growth from seed to mature tree">▶ Mature tree · 100%</button>
        <label class="seed-token" for="seed">Seed <input id="seed" type="number" min="0" max="4294967295" aria-label="Scene seed"></label>
        ${iconButton('Reseed', 'seed-reroll', 'dices')}
        ${iconButton('Frame scene', 'frame', 'focus')}
        ${iconButton('Compare with original', 'compare', 'layers', false)}
        ${iconButton('Sound', 'audio', 'volume-x', false)}
        <button type="button" id="scene-status" class="scene-status-mini" aria-pressed="false" title="View the model as its triangles"></button>
      </div>
      <div class="branch-chip" id="branch-chip" hidden>
        <div class="branch-chip-head"><strong id="branch-title">Branch</strong><button type="button" id="branch-close" aria-label="Close branch details">${icon('x')}</button></div>
        <p id="branch-meta"></p>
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
    ${collection.forests.map(item => `<button type="button" class="tray-token" data-tray-forest="${esc(item.id)}" aria-pressed="${selectedForest === item.id}"><span class="row-swatch">${icon('trees')}</span><span><strong>${esc(item.name)}</strong><small>${item.placements.length} placed</small></span></button>`).join('')}
    ${mode === 'forest' && brush ? `<span class="tray-token tray-brush"><span><strong>${esc(brush.name)}</strong><small>brush</small></span><span class="action-row"><button class="secondary" type="button" id="save-brush">${icon('bookmark')} Save</button><button class="secondary" type="button" id="edit-brush">${icon('pencil')} Edit</button><button class="secondary" type="button" id="plant-brush">${icon('crosshair')} ${placing ? 'Stop' : 'Place'}</button></span></span>` : ''}`
  tray.scrollLeft = scroll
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
  const el = byId('inspector-content')
  const scroll = el.scrollTop
  const open = new Map([...el.querySelectorAll<HTMLDetailsElement>('details')].map(detail => [detail.dataset.section, detail.open]))
  el.innerHTML = mode === 'studio'
    ? renderForm() + renderOrgans() + renderEnvironment()
      + `<div class="inspector-tools">${iconButton('Foliage', 'foliage', 'leaf', foliage)}${iconButton('Guides', 'guides', 'grid-3x3', guides)}${iconButton('Reset plant', 'reset', 'undo-2')}</div>`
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
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.mode === mode)))
  byId('top-action').querySelector('span')!.textContent = mode === 'studio' ? 'Save plant' : 'Save forest'
  byId('obj-export').hidden = mode === 'forest'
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
      ? `${tris.toLocaleString()} triangles${tris > 750000 ? ' · heavy — drags may stutter, try Realistic' : ''}`
      : `Spacing ${forest.spacing.toFixed(1)} m`
    byId('scene-status').classList.toggle('warn', mode === 'studio' && tris > 750000)
    const studioScene = mode === 'studio' && !part
    byId('growth-ui').hidden = Boolean(part)
    byId('viewport').classList.toggle('is-forest', mode === 'forest')
    if (studioScene) {
      stage.setGrowth(growthT)
      stage.updateGhost(baseline, compare)
      const record = selectedRecord()
      if (record) stage.showBranch(record)
      else if (selectedBranchId) selectedBranchId = ''
      renderBranchChip()
    } else {
      selectedBranchId = ''
      renderBranchChip()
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
    const previous = collection.forests.find(entry => entry.id === selectedForest)
    const entry = {
      id: previous?.id ?? uid(), name: previous?.name ?? name, mode: 'forest' as const,
      settings: clone(forest), plants: clone(activePool()), placements: clone(placements),
      environment: clone(environment), lighting: clone(lighting), style,
    }
    if (!persist({ ...collection, forests: [...collection.forests.filter(f => f.id !== entry.id), entry] })) return
    selectedForest = entry.id
    toast(`Saved ${entry.name} to the tray.`)
  }
  renderLibrary()
  renderEditor(true)
  schedule()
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
  if (traySuppressClick) { traySuppressClick = false; return }
  const d = el.dataset
  if (d.mode) switchMode(d.mode as Mode)
  if (d.export) void download(d.export as 'png' | 'glb' | 'obj')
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
  if (d.trayForest) loadForest(d.trayForest)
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
    case 'inspector-toggle': inspectorOpen = !inspectorOpen; renderEditor(true); break
    case 'inspector-close': inspectorOpen = false; renderEditor(true); break
    case 'seed-reroll': reseed(); break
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
      library = 'generated'; sync()
      break
    case 'reset':
      if (mode === 'studio') { plant = clone(baseline); isolated = false; selectedBranchId = ''; graftKind = '' }
      else { forest = { ...defaultForest }; snapshotPool = undefined; excluded.clear() }
      renderLibrary(); renderEditor(true); schedule(true)
      break
    case 'plant-brush': case 'place': case 'place-view': setPlacing(!placing); break
    case 'stop-place': setPlacing(false); break
    case 'save-brush': if (brush) openSave({ kind: 'plant', plant: brush }, brush.name); break
    case 'edit-brush': if (brush) { const item = clone(brush); switchMode('studio'); installPlant(item) } break
    case 'compare': compare = !compare; el.setAttribute('aria-pressed', String(compare)); schedule(); break
    case 'growth-label': growthAnim ? stopGrowthAnim() : playGrowth(); break
    case 'scene-status':
      wireframe = !wireframe
      stage?.setWireframe(wireframe)
      el.setAttribute('aria-pressed', String(wireframe))
      break
    case 'branch-close': selectedBranchId = ''; stage?.showBranch(undefined); renderBranchChip(); break
    case 'bend-reset': {
      const record = selectedRecord()
      if (record && plant.branchMods) { delete plant.branchMods[record.id]; schedule() }
      break
    }
    case 'bend-all': {
      const record = selectedRecord()
      if (record && stage) {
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
      }).catch(() => toast('Audio is unavailable.'))
      break
  }
})

const host = byId('render-host')
let pointerStart = [0, 0]
host.addEventListener('pointerdown', event => {
  pointerStart = [event.clientX, event.clientY]
  if (mode === 'studio' && !isolated && stage) {
    const tip = stage.tipAt(event.clientX, event.clientY)
    if (tip && tip.index >= 0) {
      draggingBranch = true
      dragBranchId = tip.id
      stage.setControlsEnabled(false)
      event.stopPropagation()
      host.setPointerCapture(event.pointerId)
    }
  }
}, { capture: true })
host.addEventListener('pointermove', event => {
  if (placing && !event.buttons) stage?.showPlacement(stage.groundPoint(event.clientX, event.clientY))
  if (draggingBranch && stage) {
    const record = stage.branchById(dragBranchId)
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
  }
})
function endTipDrag() {
  if (!draggingBranch) return
  draggingBranch = false
  dragBranchId = ''
  stage?.setControlsEnabled(true)
  schedule()
}
host.addEventListener('pointerup', endTipDrag)
host.addEventListener('pointercancel', endTipDrag)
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
    const record = stage?.pickBranch(event.clientX, event.clientY)
    if (graftKind) {
      if (record) graftOnto(record)
      else toast('Click a branch to graft there — Esc closes the chip only when no graft is chosen.')
      return
    }
    selectedBranchId = record?.id ?? ''
    stage?.showBranch(record)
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
  placements = [...placements, { id: uid(), x: point.x, z: point.z, angle: random(seed())() * 6.283, plant: clone(brush) }]
  renderEditor(true); schedule()
})
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'BracketLeft', 'BracketRight'])
document.addEventListener('keydown', event => {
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
