import type { Plant, Organ, RenderStyle } from './plants'
import type { Lighting } from './stage'

export type Mode = 'studio' | 'forest'
export type Sky = 'Studio' | 'Daylight' | 'Dawn' | 'Overcast' | 'Night'
export type Ground = 'Island' | 'Field' | 'None'
export interface Environment {
  sky: Sky
  ground: Ground
  skyTint: string
  groundTint: string
  fog: number
  wind: number
  grass: number
  wildlife: boolean
  /** Studio only: a neighboring tree shades the specimen and reshapes its growth. */
  neighbor?: boolean
  shade?: number
  /** Studio only: tilt of the island ground, 0-100. */
  slope?: number
}
export interface ForestSettings {
  seed: number
  count: number
  population: number
  variation: number
  spacing: number
  coverage: number
  canopy: number
  fungi: number
  placement: 'random' | 'manual'
  source: 'presets' | 'saved' | 'wild'
}
export interface Placement {
  id: string
  plant: Plant
  x: number
  z: number
  angle: number
}
export interface SavedPlant { id: string; plant: Plant }
export interface SavedForest {
  id: string
  name: string
  mode: 'forest'
  settings: ForestSettings
  plants: Plant[]
  placements: Placement[]
  environment: Environment
  lighting: Lighting
  style: RenderStyle
}
export interface Collection {
  plants: SavedPlant[]
  forests: SavedForest[]
  organs: Organ[]
}

export const studioEnvironment: Environment = {
  sky: 'Studio', ground: 'Island', skyTint: '#ffffff', groundTint: '#56613b', fog: 0, wind: 19, grass: 64, wildlife: false,
  neighbor: false, shade: 55, slope: 0,
}
export const woodlandEnvironment: Environment = {
  sky: 'Daylight', ground: 'Field', skyTint: '#ffffff', groundTint: '#627345', fog: 14, wind: 36, grass: 100, wildlife: true,
  neighbor: false, shade: 55, slope: 0,
}
export const defaultForest: ForestSettings = {
  seed: 66231, count: 50, population: 50, variation: 35, spacing: 3.8, coverage: 100, canopy: 72, fungi: 8, placement: 'random', source: 'presets',
}
export const seed = () => Math.floor(Math.random() * 4294967296)
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `v-${Date.now()}-${seed()}`
const storageKey = 'verdant.collection.v2'
function readValue(key: string) {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
export function readCollection(): Collection {
  const current = readValue(storageKey)
  if (current && Array.isArray(current.plants) && Array.isArray(current.forests) && Array.isArray(current.organs)) return current
  const legacy = readValue('verdant.specimens.v1')
  return { plants: Array.isArray(legacy) ? legacy.filter(item => item?.plant?.name && item.id) : [], forests: [], organs: [] }
}
export function writeCollection(collection: Collection) {
  localStorage.setItem(storageKey, JSON.stringify(collection))
}
