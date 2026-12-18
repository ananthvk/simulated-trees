import * as T from 'three'

export type Form = 'oak' | 'pine' | 'cherry' | 'fern' | 'grass' | 'daisy' | 'wild'
export type RenderStyle = 'poly' | 'realistic' | 'ultra'
export const architectures = ['Tree', 'Conifer', 'Palm', 'Shrub', 'Herb', 'Fern', 'Grass', 'Vine', 'Creeper', 'Succulent', 'Fungus'] as const
export type Architecture = typeof architectures[number]
export const bladeShapes = ['Oval', 'Lance', 'Lobed', 'Serrated', 'Needle', 'Round', 'Heart'] as const
export interface Organ {
  id: string
  name: string
  kind: 'Leaf' | 'Flower' | 'Fruit' | 'Cap'
  shape: typeof bladeShapes[number]
  location: 'Tips' | 'Sides' | 'Base'
  color: string
  size: number
  width: number
  quantity: number
  curl: number
  /** When set, this organ only attaches to the branch/stem with this index. */
  branch?: number
}

export interface LSystemSpec {
  axiom: string
  rules: Record<string, string>
  angle: number
  iterations: number
}

/** Bend applied to one branch: the curve is offset by this × t², so the tip moves by exactly this vector. */
export type BranchOffset = [number, number, number]

export interface BranchRecord {
  id: string
  index: number
  kind: 'Trunk' | 'Branch' | 'Stem' | 'Frond' | 'Mushroom' | 'Arm'
  label: string
  parent: string
  depth: number
  base: [number, number, number]
  tip: [number, number, number]
  naturalTip: [number, number, number]
  points: [number, number, number][]
  radius: number
  length: number
  angleDeg: number
  offset: BranchOffset
  /** Vertex range [start, end) this branch emitted in the merged geometry. */
  vertexStart: number
  vertexEnd: number
  /** Fraction of total vertices emitted before this branch (growth order). */
  born: number
}

export interface PlantDetail {
  geometry: T.BufferGeometry
  branches: BranchRecord[]
  totalVertices: number
}
export interface Growth {
  architecture: Architecture
  tiers: number
  curl: number
  lean: number
  taper: number
  roots: number
  leafSize: number
  leafWidth: number
  flowers: number
  petals: number
  bloomSize: number
  bloom: string
  fruit: number
  fruitSize: number
  fruitColor: string
}
export interface Plant {
  form: Form
  name: string
  seed: number
  height: number
  spread: number
  branches: number
  density: number
  trunk: number
  leaf: string
  bark: string
  growth?: Growth
  organs?: Organ[]
  palette?: string[]
  /** Per-branch tip bends, keyed by BranchRecord.id. Absent = natural curve. */
  branchMods?: Record<string, BranchOffset>
  /** Environment pressure: a neighbor in this horizontal direction (unit x,z) shades growth. */
  env?: { shade: [number, number]; strength: number }
  /** Uniform overall size multiplier (1 = natural size). Applied inside generation. */
  size?: number
  /** When set, generation uses this L-system instead of the procedural model. */
  lsystem?: LSystemSpec
}

/** Returns the plant with height/spread/trunk (and absolute organ sizes) scaled by `size`. */
export function plantAtSize(plant: Plant): Plant {
  const s = plant.size ?? 1
  if (s === 1) return plant
  return {
    ...plant,
    height: plant.height * s,
    spread: plant.spread * s,
    trunk: plant.trunk * s,
    growth: plant.growth ? {
      ...plant.growth,
      leafSize: plant.growth.leafSize * s,
      bloomSize: plant.growth.bloomSize * s,
      fruitSize: plant.growth.fruitSize * s,
    } : plant.growth,
    organs: plant.organs?.map(organ => ({ ...organ, size: organ.size * s })),
  }
}

const tuple = (p: T.Vector3): BranchOffset => [p.x, p.y, p.z]
function modOffset(plant: Plant, id: string): T.Vector3 {
  const mod = plant.branchMods?.[id]
  return mod ? v(mod[0], mod[1], mod[2]) : v(0, 0, 0)
}

export const species: Record<Form, { latin: string; type: string }> = {
  oak: { latin: 'Quercus robur', type: 'Tree' },
  pine: { latin: 'Pinus sylvestris', type: 'Tree' },
  cherry: { latin: 'Prunus serrulata', type: 'Tree' },
  fern: { latin: 'Dryopteris filix-mas', type: 'Plant' },
  grass: { latin: 'Nassella tenuissima', type: 'Grass' },
  daisy: { latin: 'Leucanthemum vulgare', type: 'Flower' },
  wild: { latin: '', type: 'Tree' },
}

export const presets: Plant[] = [
  { form: 'oak', name: 'English Oak', seed: 42817, height: 7.2, spread: 6.4, branches: 9, density: 76, trunk: .58, leaf: '#739048', bark: '#705439' },
  { form: 'pine', name: 'Alpine Pine', seed: 31456, height: 8.4, spread: 4.2, branches: 12, density: 72, trunk: .38, leaf: '#4b724d', bark: '#6c4c36' },
  { form: 'cherry', name: 'Cherry Blossom', seed: 12186, height: 6.5, spread: 7, branches: 8, density: 81, trunk: .51, leaf: '#d8849b', bark: '#65483f' },
  { form: 'fern', name: 'Woodland Fern', seed: 7614, height: 1.9, spread: 3.3, branches: 10, density: 75, trunk: .16, leaf: '#709c43', bark: '#57763c' },
  { form: 'grass', name: 'Meadow Grass', seed: 57912, height: 1.5, spread: 2, branches: 17, density: 73, trunk: .13, leaf: '#84994f', bark: '#b9a36f' },
  { form: 'daisy', name: 'Wild Daisy', seed: 2511, height: 1.7, spread: 1.8, branches: 12, density: 70, trunk: .14, leaf: '#f8edcd', bark: '#587937' },
]

export function random(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6D2B79F5) | 0
    let n = Math.imul(state ^ (state >>> 15), 1 | state)
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

export function growthOf(plant: Plant): Growth {
  const defaults: Record<Form, Architecture> = { oak: 'Tree', pine: 'Conifer', cherry: 'Tree', wild: 'Tree', fern: 'Fern', grass: 'Grass', daisy: 'Herb' }
  return plant.growth ?? {
    architecture: defaults[plant.form], tiers: 5, curl: .38, lean: .16, taper: .58, roots: 6,
    leafSize: .24, leafWidth: .62, flowers: plant.form === 'cherry' ? 72 : plant.form === 'daisy' ? 100 : 0,
    petals: 6, bloomSize: .12, bloom: plant.form === 'cherry' || plant.form === 'daisy' ? plant.leaf : '#e3a9ac',
    fruit: 0, fruitSize: .08, fruitColor: '#bc4a32',
  }
}

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const up = v(0, 1, 0)
const golden = Math.PI * (3 - Math.sqrt(5))
const tau = Math.PI * 2
const lobe = new T.IcosahedronGeometry(1, 0).getAttribute('position')
const stone = new T.IcosahedronGeometry(1, 1).getAttribute('position')
const leafShape = [
  v(0, 0, 0), v(-.42, .30, .08), v(0, .48, .22),
  v(-.42, .30, .08), v(0, 1, 0), v(0, .48, .22),
  v(0, .48, .22), v(0, 1, 0), v(.42, .30, .08),
  v(0, 0, 0), v(0, .48, .22), v(.42, .30, .08),
]

type BranchSeed = Omit<BranchRecord, 'vertexStart' | 'vertexEnd' | 'born' | 'naturalTip'> & { naturalTip?: [number, number, number] }

class MeshData {
  positions: number[] = []
  colors: number[] = []
  records: BranchRecord[] = []
  private current: BranchRecord | undefined
  private smooth: { offset: number; a: T.Vector3; b: T.Vector3; c: T.Vector3 }[] = []
  readonly realistic: boolean
  readonly ultra: boolean

  constructor(style: RenderStyle) {
    this.realistic = style !== 'poly'
    this.ultra = style === 'ultra'
  }

  /** Start attributing emitted triangles to a branch record (consumes no RNG). */
  beginBranch(seed: BranchSeed) {
    this.endBranch()
    const record: BranchRecord = {
      ...seed,
      naturalTip: seed.naturalTip ?? seed.tip,
      vertexStart: this.positions.length / 3,
      vertexEnd: this.positions.length / 3,
      born: 0,
    }
    this.records.push(record)
    this.current = record
  }

  endBranch() {
    if (this.current) this.current.vertexEnd = this.positions.length / 3
    this.current = undefined
  }

  finishRecords() {
    this.endBranch()
    const total = this.positions.length / 3
    for (const record of this.records) record.born = total ? record.vertexStart / total : 0
    return total
  }

  triangle(a: T.Vector3, b: T.Vector3, c: T.Vector3, color: T.Color, normals?: [T.Vector3, T.Vector3, T.Vector3]) {
    if (normals) this.smooth.push({ offset: this.positions.length, a: normals[0], b: normals[1], c: normals[2] })
    for (const p of [a, b, c]) {
      this.positions.push(p.x, p.y, p.z)
      this.colors.push(color.r, color.g, color.b)
    }
  }

  tube(points: T.Vector3[], start: number, end: number, color: T.Color, rng: () => number, sides = 7) {
    const ring = points.map((point, i) => {
      const tangent = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize()
      const side = v(0, 0, 1).cross(tangent).normalize()
      const other = tangent.clone().cross(side)
      const radius = T.MathUtils.lerp(start, end, i / (points.length - 1))
      return Array.from({ length: sides }, (_, j) => {
        const a = j * tau / sides
        const r = radius * (.88 + .24 * rng())
        return point.clone().addScaledVector(side, r * Math.cos(a)).addScaledVector(other, r * Math.sin(a))
      })
    })
    const grain = Array.from({ length: sides }, () => .62 + rng() * .66)
    const shade = new T.Color()
    for (let i = 0; i < ring.length - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        shade.copy(color).multiplyScalar(grain[j] * (.91 + rng() * .2))
        if (this.realistic) {
          const sample = (level: number, f: number) => {
            const left = ring[level][j].clone().sub(points[level])
            const right = ring[level][k].clone().sub(points[level])
            const normal = left.clone().lerp(right, f).normalize()
            const grainDepth = 1 - .065 * Math.sin(f * Math.PI) ** 2
            const vertex = points[level].clone().addScaledVector(normal, T.MathUtils.lerp(left.length(), right.length(), f) * grainDepth)
            return { vertex, normal }
          }
          for (let n = 0; n < 3; n++) {
            const aa = sample(i, n / 3), bb = sample(i, (n + 1) / 3)
            const cc = sample(i + 1, n / 3), dd = sample(i + 1, (n + 1) / 3)
            const strip = shade.clone().multiplyScalar([.93, .73, 1.10][n])
            this.triangle(aa.vertex, bb.vertex, cc.vertex, strip, [aa.normal, bb.normal, cc.normal])
            this.triangle(bb.vertex, dd.vertex, cc.vertex, strip, [bb.normal, dd.normal, cc.normal])
            if (i === ring.length - 2) this.triangle(cc.vertex, dd.vertex, points[i + 1], strip)
          }
          continue
        }
        this.triangle(ring[i][j], ring[i][k], ring[i + 1][j], shade)
        this.triangle(ring[i][k], ring[i + 1][k], ring[i + 1][j], shade)
        if (i === ring.length - 2) this.triangle(ring[i + 1][j], ring[i + 1][k], points[i + 1], shade)
      }
    }
  }

  poly(point: T.Vector3, scale: T.Vector3, color: T.Color, rng: () => number, shape = lobe) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(rng() * .55, rng() * tau, rng() * .55))
    const shade = new T.Color()
    for (let i = 0; i < shape.count; i += 3) {
      const vertex = (j: number) => new T.Vector3().fromBufferAttribute(shape, j).multiply(scale).applyQuaternion(q).add(point)
      shade.copy(color).multiplyScalar(.83 + rng() * .29)
      this.triangle(vertex(i), vertex(i + 1), vertex(i + 2), shade)
    }
  }

  leaf(point: T.Vector3, direction: T.Vector3, length: number, width: number, color: T.Color, twist = 0,
    shape: Organ['shape'] = 'Oval', bend = .5, intricate = this.ultra) {
    const q = new T.Quaternion().setFromUnitVectors(up, direction.clone().normalize())
    q.multiply(new T.Quaternion().setFromAxisAngle(up, twist))
    const shaded = color.clone().multiplyScalar(.81)
    if (intricate) {
      const steps = 13
      const vertex = (x: number, y: number, z: number) => v(x * width, y * length, z * width).applyQuaternion(q).add(point)
      const rows = Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps
        const envelope = Math.sin(t * Math.PI)
        const profile = shape === 'Needle' ? envelope * .17
          : shape === 'Lance' ? envelope ** 1.3 * (1.04 - t * .38)
          : shape === 'Lobed' ? envelope * (.64 + Math.cos(i * 2.85) * .26)
          : shape === 'Serrated' ? envelope * (i % 2 ? .64 : .95)
          : shape === 'Round' ? envelope ** .59
          : shape === 'Heart' ? envelope ** .63 * (1.19 - t * .62) : envelope
        const breadth = profile * .55
        const ridge = bend * (Math.sin(t * Math.PI * .86) * .48 + t * t * .38)
        return { t, breadth, ridge }
      })
      const middle = color.clone().multiplyScalar(1.22)
      const marker = Math.min(.021, .07 / steps)
      for (let i = 0; i < steps; i++) {
        const a = rows[i], b = rows[i + 1]
        for (const side of [-1, 1]) {
          const rimA = vertex(side * a.breadth, a.t, a.ridge - a.breadth * .57)
          const rimB = vertex(side * b.breadth, b.t, b.ridge - b.breadth * .57)
          const ridgeA = vertex(0, a.t, a.ridge), ridgeB = vertex(0, b.t, b.ridge)
          const tint = (side === -1 ? color : shaded).clone().multiplyScalar(.92 + Math.sin(i * .9) * .07)
          if (i) this.triangle(ridgeA, rimA, ridgeB, tint)
          if (i < steps - 1) this.triangle(rimA, rimB, ridgeB, tint)
          if (!intricate || side > 0 || i === 0 || i === steps - 1) continue
          const veinA = vertex(marker, a.t, a.ridge + .004), veinB = vertex(marker * .70, b.t, b.ridge + .004)
          this.triangle(vertex(0, a.t, a.ridge + .004), veinA, veinB, middle)
          this.triangle(vertex(0, a.t, a.ridge + .004), veinB, vertex(0, b.t, b.ridge + .004), middle)
        }
      }
      return
    }
    if (this.realistic) {
      const vertex = (x: number, y: number, z: number) => v(x * width, y * length, z * width).applyQuaternion(q).add(point)
      const rows = [
        [0, 0, 0], [.21, .20, .16], [.54, .44, .32], [.40, .69, .35], [.22, .85, .25], [0, 1, .03],
      ]
      for (let i = 0; i < rows.length - 1; i++) {
        const [w, y, ridge] = rows[i]
        const [w2, y2, ridge2] = rows[i + 1]
        const a = vertex(0, y, ridge), b = vertex(0, y2, ridge2)
        for (const side of [-1, 1]) {
          const c = vertex(side * w, y, ridge * .27), d = vertex(side * w2, y2, ridge2 * .27)
          const tint = side === -1 ? color : shaded
          if (w) this.triangle(a, c, b, tint)
          if (w2) this.triangle(c, d, b, tint)
        }
      }
      return
    }
    const vertices = leafShape.map(p => v(p.x * width, p.y * length, p.z * width).applyQuaternion(q).add(point))
    for (let i = 0; i < vertices.length; i += 3)
      this.triangle(vertices[i], vertices[i + 1], vertices[i + 2], i < 6 ? color : shaded)
  }

  geometry() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    const normals = geometry.getAttribute('normal')
    for (const { offset, a, b, c } of this.smooth) {
      const index = offset / 3
      normals.setXYZ(index, a.x, a.y, a.z)
      normals.setXYZ(index + 1, b.x, b.y, b.z)
      normals.setXYZ(index + 2, c.x, c.y, c.z)
    }
    return geometry
  }
}

function tree(p: Plant, mesh: MeshData, rng: () => number, detail: number, leafy: boolean) {
  const h = p.height
  const w = p.spread
  const pine = p.form === 'pine'
  const cherry = p.form === 'cherry'
  const wildShape = p.form === 'wild' ? random(p.seed ^ 0x47ad908a) : undefined
  const crownStart = wildShape ? .16 + wildShape() * .43 : .27
  const crownTaper = wildShape ? .04 + wildShape() * .33 : .24
  const boughLift = wildShape ? .13 + wildShape() * .31 : .32
  const crownBulge = wildShape ? .54 + wildShape() * .56 : .75
  const wood = new T.Color(p.bark)
  const leaf = new T.Color(p.leaf)
  const palette = [leaf, ...(p.palette ?? []).map(tint => new T.Color(tint))]
  const stemLean = (rng() - .5) * h * .16
  const bend = (rng() - .5) * h * .095
  const stem = (t: number) => v(stemLean * t + Math.sin(t * 6.7) * h * .035 * t, t * h, bend * t + Math.sin(t * 8) * h * .025 * t)
  const foliageSeed = () => Math.floor(rng() * 4294967296)
  const foliage = (center: T.Vector3, radius: number, squash: number) => {
    const rng = random(foliageSeed())
    if (!leafy) return
    const baseColor = palette[Math.abs(Math.floor(center.x * 6 + center.y * 8 + center.z * 4)) % palette.length]
    if (mesh.realistic) {
      const count = Math.round((34 + p.density * 1.50) * detail)
      const leaves = Array.from({ length: count }, () => {
        const angle = rng() * tau
        const y = rng() * 2 - 1
        const r = Math.cbrt(rng())
        const hor = Math.sqrt(1 - y * y) * r
        const position = center.clone().add(v(Math.cos(angle) * hor * radius, y * r * radius * squash, Math.sin(angle) * hor * radius))
        const tint = baseColor.clone().offsetHSL((rng() - .5) * .055, (rng() - .5) * .086, (rng() - .47) * .135)
          .multiplyScalar(.79 + rng() * .3 + Math.max(0, y) * .18)
        const size = radius * (.15 + rng() * .21) / Math.cbrt(detail)
        const direction = v(Math.cos(angle) + (rng() - .5), (rng() - .35) * 1.3, Math.sin(angle) + (rng() - .5))
        return { position, tint, size, direction, twist: rng() * tau }
      })
      for (const { position, tint, size, direction, twist } of leaves) {
        mesh.leaf(position, direction, size, size * (pine ? .22 : .84), tint, twist)
        if (pine) mesh.leaf(position, direction.clone().add(v(.3, .4, -.2)), size * .82, size * .16, tint, twist + 1.3)
        if (cherry) mesh.leaf(position, direction.clone().negate(), size * .54, size * .62, tint, twist)
      }
      return
    }
    const count = Math.round((pine ? 14 + p.density * .37 : 12 + p.density * .87) * detail)
    const core = baseColor.clone().multiplyScalar(.42 + rng() * .27)
    const coreRadius = radius * (.20 + p.density * .0049)
    mesh.poly(center, v(coreRadius, coreRadius * squash, coreRadius), core, rng)
    for (let i = 0; i < count; i++) {
      const angle = rng() * tau
      const y = rng() * 2 - 1
      const r = Math.cbrt(rng())
      const hor = Math.sqrt(1 - y * y) * r
      const at = center.clone().add(v(Math.cos(angle) * hor * radius, y * r * radius * squash, Math.sin(angle) * hor * radius))
      const tint = baseColor.clone().offsetHSL((rng() - .48) * (cherry ? .078 : .094), (rng() - .5) * .10, (rng() - .45) * .17)
      tint.multiplyScalar(.72 + rng() * .40 + Math.max(0, y) * .19)
      const size = radius * (.092 + rng() * .164) / Math.cbrt(detail)
      mesh.poly(at, v(size, size * (.48 + .36 * rng()), size * (.67 + .4 * rng())), tint, rng)
      if (detail > .7 && i % 2 === 0)
        mesh.leaf(at, v(rng() - .5, rng() * .75, rng() - .5), size * 2, size, tint, rng() * tau)
    }
  }
  const trunkTop = pine ? .99 : .93
  const trunkPoints = Array.from({ length: 15 }, (_, i) => stem(i * trunkTop / 14))
  mesh.beginBranch({
    id: 'trunk', index: -1, kind: 'Trunk', label: 'Trunk', parent: 'Ground', depth: 0,
    base: tuple(trunkPoints[0]), tip: tuple(trunkPoints[trunkPoints.length - 1]),
    points: trunkPoints.map(tuple), radius: p.trunk * .62,
    length: trunkPoints[trunkPoints.length - 1].y, angleDeg: 0, offset: [0, 0, 0],
  })
  mesh.tube(trunkPoints, p.trunk * .62, .014, wood, rng, 12)
  mesh.endBranch()
  for (let i = 0; i < 7; i++) {
    const angle = i * tau / 7 + rng() * .43
    const reach = p.trunk * (1.2 + rng() * 1.15)
    const radial = v(Math.cos(angle), 0, Math.sin(angle))
    mesh.tube([v(0, p.trunk * .9, 0), radial.clone().multiplyScalar(reach * .44).setY(p.trunk * .25), radial.multiplyScalar(reach).setY(.015)], p.trunk * .29, .015, wood, rng)
  }
  const phase = rng() * tau
  if (pine) {
    const tiers = Math.round(2 + p.branches * .46)
    for (let i = 0; i < tiers; i++) {
      const t = i / Math.max(1, tiers - 1)
      const arms = i < tiers * .55 ? 5 : 4
      for (let j = 0; j < arms; j++) {
        const angle = phase + i * golden + j * tau / arms + (rng() - .5) * .31
        const radial = v(Math.cos(angle), 0, Math.sin(angle))
        const side = v(-radial.z, 0, radial.x)
        const base = stem(.25 + t * .66 + (rng() - .5) * .025)
        const reach = w * (.47 - t * .39) * (.84 + rng() * .30)
        const armId = `arm-${i}-${j}`
        const bend = modOffset(p, armId)
        const elbow = base.clone().addScaledVector(radial, reach * .56).add(v(0, -.07 * reach, 0)).addScaledVector(bend, .25)
        const tip = base.clone().addScaledVector(radial, reach).add(v(0, .20 * reach, 0)).add(bend)
        const needleRadius = Math.max(w * .055, reach * .30)
        mesh.beginBranch({
          id: armId, index: i * 10 + j, kind: 'Arm', label: `Tier ${i + 1} arm ${j + 1}`, parent: 'Trunk', depth: 1,
          base: tuple(base), tip: tuple(tip), points: [base, elbow, tip].map(tuple),
          radius: p.trunk * .20 * (1 - t * .79), length: reach,
          angleDeg: T.MathUtils.radToDeg(Math.atan2(radial.z, radial.x)), offset: tuple(bend),
        })
        mesh.tube([base, elbow, tip], p.trunk * .20 * (1 - t * .79), .004, wood, rng, 6)
        for (let k = 0; k < 3; k++) {
          const sideOffset = (k - 1) * reach * .24
          const needle = elbow.clone().lerp(tip, k === 1 ? .96 : .29)
            .addScaledVector(side, sideOffset).add(v(0, needleRadius * .29, 0))
          foliage(needle, needleRadius * (.90 + rng() * .25), .53)
        }
        mesh.endBranch()
      }
    }
    foliage(stem(.985), w * .11, 1.16)
    foliage(stem(.944), w * .16, .90)
    return
  }
  for (let i = 0; i < p.branches; i++) {
    const t = i / Math.max(1, p.branches - 1)
    const angle = i * golden + phase + (rng() - .5) * .44
    const radial = v(Math.cos(angle), 0, Math.sin(angle))
    const lateral = v(-radial.z, 0, radial.x)
    const start = stem(crownStart + t * (.80 - crownStart))
    const shadeAmt = p.env ? Math.max(0, radial.x * p.env.shade[0] + radial.z * p.env.shade[1]) * p.env.strength : 0
    const reach = w * (.45 - t * crownTaper) * (.83 + rng() * .27) * (1 - .45 * shadeAmt)
    const lift = h * (boughLift - t * boughLift * .5625) * (.80 + rng() * .38)
    const bend = modOffset(p, `branch-${i}`)
    const at = (f: number) => start.clone().addScaledVector(radial, reach * f)
      .addScaledVector(lateral, Math.sin(f * 3.7) * reach * .16).add(v(0, lift * (f ** .79), 0)).addScaledVector(bend, f * f)
    const radius = p.trunk * .36 * (1 - t * .67)
    const boughPoints = Array.from({ length: 6 }, (_, j) => at(j / 5))
    mesh.beginBranch({
      id: `branch-${i}`, index: i, kind: 'Branch', label: `Branch ${i + 1}`, parent: 'Trunk', depth: 1,
      base: tuple(start), tip: tuple(at(1)), points: boughPoints.map(tuple), radius,
      length: reach, angleDeg: T.MathUtils.radToDeg(Math.atan2(radial.z, radial.x)), offset: tuple(bend),
    })
    mesh.tube(boughPoints, radius, .010, wood, rng)
    const offshoots = 6
    for (let j = 0; j < offshoots; j++) {
      const f = .31 + j * (.69 / (offshoots - 1))
      const origin = at(f)
      const sign = j % 2 ? 1 : -1
      const fan = reach * .37 * (1.19 - .68 * f) * (.77 + rng() * .5)
      const tip = origin.clone().addScaledVector(lateral, sign * fan).addScaledVector(radial, reach * (.04 + .16 * rng()))
      tip.y += h * (.045 + rng() * .074)
      const middle = origin.clone().lerp(tip, .56).add(v(0, -.05, 0))
      mesh.tube([origin, middle, tip], radius * (.43 - .20 * f), .006, wood, rng, 5)
      const size = w * (.106 + rng() * .051) * (1 - t * .19)
      const direction = tip.clone().sub(middle).normalize()
      foliage(tip, size, crownBulge)
      if (j % 2 === 0) {
        const bud = tip.clone().addScaledVector(direction, size * .72).add(v(0, size * .38, 0))
        mesh.tube([middle, tip, bud], radius * .11, .003, wood, rng, 4)
        foliage(bud, size * .72, crownBulge)
      }
    }
    mesh.endBranch()
  }
  foliage(stem(.90), w * .16, .90)
}

function understory(p: Plant, mesh: MeshData, rng: () => number, leafy: boolean) {
  const h = p.height
  const w = p.spread
  const foliage = new T.Color(p.leaf)
  const palette = [foliage, ...(p.palette ?? []).map(tint => new T.Color(tint))]
  const stem = new T.Color(p.bark)
  const count = Math.max(3, Math.round(p.branches * (p.form === 'grass' ? 1 + p.density / 35 : 1)))
  for (let i = 0; i < count; i++) {
    const angle = golden * i + rng() * .30
    const radial = v(Math.sin(angle), 0, Math.cos(angle))
    const side = v(-radial.z, 0, radial.x)
    const rise = h * (.48 + rng() * .52)
    const shadeAmt = p.env ? Math.max(0, radial.x * p.env.shade[0] + radial.z * p.env.shade[1]) * p.env.strength : 0
    const reach = w * (.13 + rng() * .37) * (1 - .45 * shadeAmt)
    const bend = modOffset(p, `stem-${i}`)
    const out = (t: number) => radial.clone().multiplyScalar(reach * t ** 1.55).setY(rise * (p.form === 'fern' ? Math.sin(t * 2.05) : t)).addScaledVector(bend, t * t)
    const tint = palette[i % palette.length].clone().offsetHSL((rng() - .5) * .13, (rng() - .5) * .18, (rng() - .5) * .21)
    const points = Array.from({ length: 10 }, (_, j) => out(j / 9))
    mesh.beginBranch({
      id: `stem-${i}`, index: i, kind: 'Stem', label: `Stem ${i + 1}`, parent: 'Ground', depth: 1,
      base: tuple(points[0]), tip: tuple(points[points.length - 1]), points: points.map(tuple),
      radius: p.trunk * .16, length: Math.hypot(reach, rise),
      angleDeg: T.MathUtils.radToDeg(Math.atan2(radial.z, radial.x)), offset: tuple(bend),
    })
    if (p.form === 'grass') {
      for (let j = 0; leafy && j < points.length - 1; j++) {
        const width = p.trunk * .47 * (1 - j / 9)
        const topWidth = p.trunk * .47 * (1 - (j + 1) / 9)
        const a = points[j], b = points[j + 1]
        const left = a.clone().addScaledVector(side, -width)
        const right = a.clone().addScaledVector(side, width)
        const leftTop = b.clone().addScaledVector(side, -topWidth)
        const rightTop = b.clone().addScaledVector(side, topWidth)
        mesh.triangle(left, a, b, tint)
        mesh.triangle(left, b, leftTop, tint)
        const shade = tint.clone().multiplyScalar(.75)
        mesh.triangle(a, right, rightTop, shade)
        mesh.triangle(a, rightTop, b, shade)
      }
      if (i % 6 === 0) {
        const tip = points[9].clone().add(v(0, rise * .23, 0))
        mesh.tube([points[7], points[9], tip], .012, .003, stem, rng, 5)
        const seedHead = random(Math.floor(rng() * 4294967296))
        if (leafy) mesh.poly(tip, v(.033, h * .10, .033), stem, seedHead)
      }
    } else {
      mesh.tube(points, p.trunk * (p.form === 'fern' ? .16 : .105), .003, stem, rng, 5)
      const pairs = Math.round(3 + p.density * (p.form === 'fern' ? .15 : .04))
      for (let j = 0; leafy && j < pairs; j++) {
        const t = .16 + j / pairs * (p.form === 'fern' ? .81 : .57)
        const size = Math.sin(t * Math.PI) ** .75 * w * (p.form === 'fern' ? .16 : .095)
        for (const sign of [-1, 1]) {
          const direction = side.clone().multiplyScalar(sign).addScaledVector(radial, .52).add(v(0, .22, 0))
          mesh.leaf(out(t), direction, size, size * .49, p.form === 'fern' ? tint : stem, sign * 1.25)
        }
      }
      if (p.form === 'daisy') {
        const blossom = random(Math.floor(rng() * 4294967296))
        if (!leafy) { mesh.endBranch(); continue }
        const tip = out(1)
        const radius = h * (.08 + .065 * blossom())
        const petals = Math.round(7 + p.density * .115)
        for (let j = 0; j < petals; j++) {
          const a = j * tau / petals
          const direction = v(Math.sin(a), -.14 + blossom() * .31, Math.cos(a))
          mesh.leaf(tip, direction, radius * (1.31 + blossom() * .29), radius * .51, tint, -1.57)
        }
        mesh.poly(tip.clone().add(v(0, radius * .07, 0)), v(radius * .44, radius * .26, radius * .44), new T.Color('#e7a634'), blossom, stone)
      }
    }
    mesh.endBranch()
  }
}

function attachOrgan(mesh: MeshData, organ: Organ, at: T.Vector3, normal: T.Vector3, rng: () => number, detail: number) {
  const color = new T.Color(organ.color)
  const size = organ.size * (.77 + rng() * .39)
  const count = Math.max(1, Math.round(organ.quantity * Math.max(.30, Math.sqrt(detail))))
  for (let j = 0; j < count; j++) {
    const a = j * golden + rng() * .17
    const direction = normal.clone().add(v(Math.sin(a) * .78, .12 + rng() * .24, Math.cos(a) * .78)).normalize()
    const tint = color.clone().multiplyScalar(.81 + rng() * .34)
    if (organ.kind === 'Leaf' || organ.kind === 'Flower') {
      if (organ.kind === 'Flower') direction.set(Math.cos(a), .35 + organ.curl * .45, Math.sin(a))
      mesh.leaf(at, direction, size, size * organ.width, tint, organ.kind === 'Flower' ? -1.57 : rng() * tau, organ.shape, organ.curl, mesh.ultra || detail > .65)
    } else {
      const radius = size * (.23 + rng() * .22)
      const center = at.clone().addScaledVector(direction, size * .72 * j / count)
      mesh.poly(center, v(radius * organ.width, radius * (organ.kind === 'Cap' ? .38 : 1), radius), tint, rng, mesh.realistic ? stone : lobe)
    }
  }
  if (organ.kind === 'Flower') mesh.poly(at.clone().add(v(0, size * .09, 0)), v(size * .19, size * .17, size * .19), new T.Color('#dabb5f'), rng)
}

export function generateOrgan(organ: Organ, seed: number, style: RenderStyle) {
  const data = new MeshData(style)
  attachOrgan(data, organ, v(0, 0, 0), v(0, organ.kind === 'Leaf' ? 1 : .22, .12), random(seed), 1)
  return data.geometry()
}

function composite(p: Plant, mesh: MeshData, detail: number, leafy: boolean) {
  const g = growthOf(p)
  const rng = random(p.seed)
  const h = p.height, w = p.spread
  const wood = new T.Color(p.bark), leaf = new T.Color(p.leaf), bloom = new T.Color(g.bloom), fruit = new T.Color(g.fruitColor)
  const { architecture } = g
  const tall = architecture === 'Tree' || architecture === 'Conifer' || architecture === 'Palm'
  const palette = [leaf, ...(p.palette ?? []).map(tint => new T.Color(tint))]
  const leafFrom = (r: () => number) => palette[Math.floor(r() * palette.length)].clone()
  const phase = rng() * tau
  const base = (t: number) => v(h * t * (g.lean * .44 * Math.cos(phase) + Math.sin(t * 5 + phase) * g.curl * .10),
    h * t, h * t * (g.lean * .44 * Math.sin(phase) + Math.cos(t * 4 + phase) * g.curl * .10))
  const flower = (at: T.Vector3, seed: number) => {
    const r = random(seed)
    const size = g.bloomSize * (.75 + r() * .45)
    const count = Math.round(g.petals)
    for (let j = 0; j < count; j++) {
      const a = j * tau / count + phase
      const direction = v(Math.cos(a), .12 + r() * .65, Math.sin(a))
      mesh.leaf(at, direction, size, size * .82, bloom.clone().multiplyScalar(.83 + r() * .24), -Math.PI / 2)
    }
    mesh.poly(at.clone().add(v(0, size * .14, 0)), v(size * .27, size * .21, size * .27), new T.Color('#d5a45c'), r)
  }
  const organs = (at: T.Vector3, r: () => number, location: Organ['location'], forceBloom = false, branchIndex?: number) => {
    if (p.organs?.length) {
      for (const organ of p.organs) {
        if (organ.branch !== undefined && organ.branch !== branchIndex) continue
        if (organ.location === location) attachOrgan(mesh, organ, at, v(at.x, .78, at.z).normalize(), r, detail)
      }
    }
    if ((forceBloom && g.flowers > 0) || r() * 100 < g.flowers) flower(at, Math.floor(r() * 4294967296))
    if (r() * 100 < g.fruit) {
      const s = g.fruitSize * (.73 + r() * .48)
      mesh.poly(at.clone().add(v(0, -s * .28, 0)), v(s * .80, s, s * .82), fruit, r)
    }
  }
  const cluster = (center: T.Vector3, radius: number, seed: number, branchIndex?: number) => {
    if (!leafy) return
    const r = random(seed)
    const n = Math.max(2, Math.round((12 + p.density * (mesh.ultra ? .68 : mesh.realistic ? 1.05 : .57)) * detail))
    for (let j = 0; j < n; j++) {
      const a = r() * tau
      const y = r() * 2 - 1
      const d = Math.sqrt(1 - y * y) * Math.cbrt(r()) * radius
      const at = center.clone().add(v(Math.cos(a) * d, y * radius * .66, Math.sin(a) * d))
      const shade = leafFrom(r).offsetHSL((r() - .5) * .10, (r() - .5) * .14, (r() - .5) * .18)
      const length = g.leafSize * (.52 + r() * 1.05) / Math.max(.5, Math.cbrt(detail))
      if (mesh.realistic || architecture === 'Conifer') {
        mesh.leaf(at, v(Math.cos(a), y * .75 + .16, Math.sin(a)), length, length * g.leafWidth, shade, r() * tau, architecture === 'Conifer' ? 'Needle' : 'Oval', .43, mesh.ultra && detail > .12)
      } else {
        mesh.poly(at, v(length * g.leafWidth, length * .38, length * .68), shade, r)
      }
    }
    organs(center, r, 'Tips', false, branchIndex)
  }
  if (tall) {
    const trunkPoints = Array.from({ length: 15 }, (_, j) => base(j / 15))
    mesh.beginBranch({
      id: 'trunk', index: -1, kind: 'Trunk', label: 'Trunk', parent: 'Ground', depth: 0,
      base: tuple(trunkPoints[0]), tip: tuple(trunkPoints[trunkPoints.length - 1]),
      points: trunkPoints.map(tuple), radius: p.trunk * .56,
      length: trunkPoints[trunkPoints.length - 1].y, angleDeg: 0, offset: [0, 0, 0],
    })
    mesh.tube(trunkPoints, p.trunk * .56, p.trunk * (architecture === 'Palm' ? .29 : .035), wood, rng, 10)
    mesh.endBranch()
  }
  for (let i = 0; i < g.roots; i++) {
    const a = i * golden + phase
    const length = Math.min(w * .27, p.trunk * (1 + rng() * 2.3))
    const x = Math.cos(a) * length, z = Math.sin(a) * length
    mesh.tube([base(.025), v(x * .55, .017, z * .55), v(x, .004, z)], p.trunk * .22, .002, wood, rng, 4)
  }
  if (leafy) {
    const count = Math.max(1, Math.round(Math.min(p.branches, 8) * detail))
    for (let i = 0; i < count; i++) {
      const a = i * golden + phase
      organs(v(Math.cos(a) * p.trunk * 2, .02, Math.sin(a) * p.trunk * 2), random(p.seed ^ i), 'Base')
    }
  }
  for (let i = 0; i < p.branches; i++) {
    const a = i * golden + phase + (rng() - .5) * .28
    const radial = v(Math.cos(a), 0, Math.sin(a))
    const side = v(-radial.z, 0, radial.x)
    const f = i / Math.max(1, p.branches - 1)
    const r = random(Math.floor(rng() * 4294967296))
    const shadeAmt = p.env && architecture !== 'Fungus'
      ? Math.max(0, radial.x * p.env.shade[0] + radial.z * p.env.shade[1]) * p.env.strength : 0
    const reach = w * (.23 + r() * .25) * (1 - .45 * shadeAmt)
    const rise = h * (.48 + r() * .48)
    if (architecture === 'Fungus') {
      const at = radial.clone().multiplyScalar(reach * (i ? .83 : .07))
      const bend = modOffset(p, `branch-${i}`)
      const tip = at.clone().add(v(r() * g.lean * h, rise, 0)).add(bend)
      const cap = Math.min(w * .31, g.leafSize * (1.15 + r() * .65))
      const stalkPoints = [at, at.clone().lerp(tip, .48).addScaledVector(side, h * g.curl * .07), tip]
      mesh.beginBranch({
        id: `branch-${i}`, index: i, kind: 'Mushroom', label: `Mushroom ${i + 1}`, parent: 'Ground', depth: 1,
        base: tuple(at), tip: tuple(tip), points: stalkPoints.map(tuple), radius: p.trunk * .45,
        length: rise, angleDeg: T.MathUtils.radToDeg(Math.atan2(radial.z, radial.x)), offset: tuple(bend),
      })
      mesh.tube(stalkPoints, p.trunk * .45, p.trunk * .28, wood, r, 8)
      if (leafy) {
        const rim = Array.from({ length: 24 }, (_, j) => {
          const theta = j * tau / 24
          const diameter = cap * (.94 + r() * .13)
          return tip.clone().add(v(Math.cos(theta) * diameter, -cap * .11, Math.sin(theta) * diameter))
        })
        const peak = tip.clone().add(v(0, cap * (.23 + g.taper * .62), 0))
        const inner = rim.map(point => point.clone().lerp(peak, .52).add(v(0, cap * .15, 0)))
        for (let j = 0; j < rim.length; j++) {
          const k = (j + 1) % rim.length
          const tint = leafFrom(r).multiplyScalar(.78 + r() * .38)
          mesh.triangle(rim[j], inner[j], rim[k], tint)
          mesh.triangle(inner[j], inner[k], rim[k], tint)
          mesh.triangle(peak, inner[k], inner[j], tint)
          mesh.triangle(tip, rim[j], rim[k], wood.clone().multiplyScalar(j % 2 ? .76 : 1.06))
          if (r() * 100 < g.flowers) mesh.poly(inner[j].clone().lerp(rim[j], r()), v(cap * .07, cap * .03, cap * .08), bloom, r)
        }
        organs(peak, r, 'Tips', false, i)
      }
      mesh.endBranch()
      continue
    }
    if (tall && architecture !== 'Palm') {
      const start = base(.23 + f * .66)
      const length = reach * (1 - f * g.taper * .9)
      const bend = modOffset(p, `branch-${i}`)
      const at = (t: number) => start.clone().addScaledVector(radial, length * t).addScaledVector(side, Math.sin(t * 4) * length * g.curl * .36)
        .add(v(0, (architecture === 'Conifer' ? .075 : .30) * h * t * (1 - f * .60), 0))
        .add(v(-(p.env?.shade[0] ?? 0) * shadeAmt * length * .16 * t, 0, -(p.env?.shade[1] ?? 0) * shadeAmt * length * .16 * t))
        .addScaledVector(bend, t * t)
      const branchPoints = Array.from({ length: 6 }, (_, j) => at(j / 5))
      mesh.beginBranch({
        id: `branch-${i}`, index: i, kind: 'Branch', label: `Branch ${i + 1}`, parent: 'Trunk', depth: 1,
        base: tuple(start), tip: tuple(at(1)), points: branchPoints.map(tuple),
        radius: p.trunk * (.24 - f * .15), length,
        angleDeg: T.MathUtils.radToDeg(Math.atan2(radial.z, radial.x)), offset: tuple(bend),
      })
      mesh.tube(branchPoints, p.trunk * (.24 - f * .15), .003, wood, r, 6)
      for (let j = 0; j < g.tiers; j++) {
        const t = .33 + j / Math.max(1, g.tiers - 1) * .67
        const from = at(t)
        const tip = from.clone().addScaledVector(side, (j % 2 ? 1 : -1) * length * (.16 + r() * .35))
          .addScaledVector(radial, length * .13).add(v(0, h * r() * .085, 0))
        mesh.tube([from, from.clone().lerp(tip, .54), tip], p.trunk * .065 * (1 - t * .49), .002, wood, r, 4)
        if (leafy) organs(from.clone().lerp(tip, .46), random(p.seed ^ (i << 12) ^ j), 'Sides', false, i)
        cluster(tip, Math.min(w * .18, (architecture === 'Conifer' ? length * .28 : reach * .43) * (.72 + r() * .60)),
          Math.floor(r() * 4294967296), i)
      }
      mesh.endBranch()
      continue
    }
    const palm = architecture === 'Palm'
    const vine = architecture === 'Vine'
    const creeper = architecture === 'Creeper'
    const fern = architecture === 'Fern'
    const grass = architecture === 'Grass'
    const succulent = architecture === 'Succulent'
    const root = palm ? base(.93) : radial.clone().multiplyScalar(reach * .12)
    const bend = modOffset(p, `branch-${i}`)
    const at = (t: number) => {
      const dragged = (p2: T.Vector3) => p2.addScaledVector(bend, t * t)
      if (creeper) {
        const direction = a + Math.sin(t * Math.PI * 1.4) * g.curl
        return dragged(v(Math.cos(direction) * reach * t, rise * (Math.sin(t * Math.PI * 2.7) ** 2 * .55 + .10 * t), Math.sin(direction) * reach * t))
      }
      if (vine) {
        const twist = a + t * tau * (.40 + g.curl * 1.45)
        const radius = w * (.10 + t * .34)
        return dragged(v(Math.cos(twist) * radius, rise * t, Math.sin(twist) * radius))
      }
      const y = palm ? h * .19 * Math.sin(t * 3.7) : (fern || grass || succulent ? rise * Math.sin(t * (1.40 + .92 * g.curl)) : rise * t)
      return dragged(root.clone().addScaledVector(radial, reach * t ** (1.26 + g.taper)).addScaledVector(side, Math.sin(t * 4.8) * reach * g.curl * .18).add(v(0, y, 0)))
    }
    const points = Array.from({ length: 13 }, (_, j) => at(j / 12))
    mesh.beginBranch({
      id: `branch-${i}`, index: i, kind: palm ? 'Frond' : 'Stem', label: palm ? `Frond ${i + 1}` : `Stem ${i + 1}`,
      parent: palm ? 'Trunk' : 'Ground', depth: 1,
      base: tuple(points[0]), tip: tuple(points[points.length - 1]), points: points.map(tuple),
      radius: p.trunk * (palm ? .15 : .32), length: Math.hypot(reach, rise),
      angleDeg: T.MathUtils.radToDeg(Math.atan2(radial.z, radial.x)), offset: tuple(bend),
    })
    mesh.tube(points, p.trunk * (palm ? .15 : .32), .002, wood, r, palm ? 5 : 6)
    if (!leafy) { mesh.endBranch(); continue }
    const leaves = Math.max(1, Math.round(g.tiers * (1 + p.density * .023) * Math.max(.43, detail)))
    for (let j = 0; j < leaves; j++) {
      const t = .20 + j / Math.max(1, leaves - 1) * .79
      const where = at(t)
      const size = g.leafSize * Math.max(.14, (1 - t * g.taper)) * (.56 + r() * .7)
      const tint = leafFrom(r).offsetHSL((r() - .5) * .10, 0, (r() - .5) * .16)
      for (const sign of fern || palm ? [-1, 1] : [j % 2 ? -1 : 1]) {
        const direction = side.clone().multiplyScalar(sign * (grass ? .42 : 1)).addScaledVector(radial, .30).add(v(0, grass ? 1.15 : .22, 0))
        if (succulent) {
          const center = where.clone().addScaledVector(direction, size * .48)
          mesh.poly(center, v(size * g.leafWidth * .44, size * .33, size * .70), tint, r, mesh.realistic ? stone : lobe)
        } else {
          mesh.leaf(where, direction, size, size * g.leafWidth, tint, sign * 1.35)
        }
      }
      if (j % 3 === 0) organs(where, r, 'Sides', false, i)
    }
    organs(at(1), r, 'Tips', architecture === 'Herb', i)
    mesh.endBranch()
  }
}

export function parseLSystem(text: string): { spec: LSystemSpec } | { error: string } {
  let axiom = ''
  let angle = 25
  let iterations = 5
  const rules: Record<string, string> = {}
  let inRules = false
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\/\/.*$/, '').replace(/#.*$/, '').trim()
    if (!line) continue
    const axiomMatch = line.match(/^(?:axiom|initial|start)\s*:\s*(.+)$/i)
    if (axiomMatch) { axiom = axiomMatch[1].replace(/\s+/g, ''); continue }
    const angleMatch = line.match(/^(?:angle|delta)\s*:\s*([\d.]+)/i)
    if (angleMatch) { angle = Number(angleMatch[1]); continue }
    const iterMatch = line.match(/^(?:iterations?|steps?|depth|n)\s*:\s*(\d+)/i)
    if (iterMatch) { iterations = Number(iterMatch[1]); continue }
    if (/^rules?\s*:?\s*$/i.test(line)) { inRules = true; continue }
    const ruleMatch = line.match(/^([A-Za-z])\s*(?:->|=>|=)\s*(.+)$/)
    if (ruleMatch) { rules[ruleMatch[1]] = ruleMatch[2].replace(/\s+/g, ''); continue }
    if (!axiom && !inRules) axiom = line.replace(/\s+/g, '')
  }
  if (!axiom) return { error: 'No axiom found — add a line like "axiom: F".' }
  if (!Number.isFinite(angle) || angle <= 0 || angle > 180) return { error: 'Angle must be between 1 and 180 degrees.' }
  if (!Number.isFinite(iterations) || iterations < 0 || iterations > 12) return { error: 'Iterations must be between 0 and 12.' }
  return { spec: { axiom, rules, angle, iterations } }
}

export function expandLSystem(spec: LSystemSpec, cap = 400000): string | null {
  let current = spec.axiom
  for (let i = 0; i < spec.iterations; i++) {
    let next = ''
    for (const ch of current) {
      next += spec.rules[ch] ?? ch
      if (next.length > cap) return null
    }
    current = next
  }
  return current
}

let lsystemCache: { key: string; expanded: string } | undefined
function expandedLSystem(spec: LSystemSpec): string {
  const key = JSON.stringify(spec)
  if (lsystemCache?.key === key) return lsystemCache.expanded
  const expanded = expandLSystem(spec) ?? spec.axiom
  lsystemCache = { key, expanded }
  return expanded
}

function lsystem(p: Plant, mesh: MeshData, detail: number, leafy: boolean) {
  const spec = p.lsystem!
  const expanded = expandedLSystem(spec)
  const stepAngle = T.MathUtils.degToRad(spec.angle)
  const wood = new T.Color(p.bark)
  const leafColor = new T.Color(p.leaf)
  const rng = random(p.seed)

  interface Run { points: T.Vector3[]; depth: number; id: string }
  interface Tip { point: T.Vector3; dir: T.Vector3; run: Run }
  const runs: Run[] = []
  const tips: Tip[] = []
  let pos = v(0, 0, 0)
  let heading = v(0, 1, 0)
  let left = v(1, 0, 0)
  let upVec = v(0, 0, 1)
  let depth = 0
  const stack: { pos: T.Vector3; heading: T.Vector3; left: T.Vector3; up: T.Vector3 }[] = []
  let segments = 0
  const newRun = (): Run => {
    const run: Run = { points: [pos.clone()], depth, id: `ls-${runs.length}` }
    runs.push(run)
    return run
  }
  let current = newRun()
  const rotate = (axis: T.Vector3, rad: number) => {
    heading.applyAxisAngle(axis, rad).normalize()
    left.applyAxisAngle(axis, rad).normalize()
    upVec.applyAxisAngle(axis, rad).normalize()
  }
  for (let i = 0; i < expanded.length && segments <= 140000; i++) {
    const ch = expanded[i]
    if (ch === 'F' || ch === 'G') {
      pos = pos.clone().addScaledVector(heading, 1)
      current.points.push(pos.clone())
      segments++
    } else if (ch === 'f') {
      pos = pos.clone().addScaledVector(heading, 1)
      current = newRun()
    } else if (ch === '+') rotate(upVec, stepAngle)
    else if (ch === '-') rotate(upVec, -stepAngle)
    else if (ch === '&') rotate(left, stepAngle)
    else if (ch === '^') rotate(left, -stepAngle)
    else if (ch === '\\') rotate(heading, stepAngle)
    else if (ch === '/') rotate(heading, -stepAngle)
    else if (ch === '|') rotate(upVec, Math.PI)
    else if (ch === '[') {
      stack.push({ pos: pos.clone(), heading: heading.clone(), left: left.clone(), up: upVec.clone() })
      depth++
      current = newRun()
    } else if (ch === ']') {
      tips.push({ point: pos.clone(), dir: heading.clone(), run: current })
      const state = stack.pop()
      if (state) { pos = state.pos; heading = state.heading; left = state.left; upVec = state.up }
      depth = Math.max(0, depth - 1)
      current = newRun()
    } else if (ch === 'X') {
      tips.push({ point: pos.clone(), dir: heading.clone(), run: current })
    }
  }
  tips.push({ point: pos.clone(), dir: heading.clone(), run: current })

  // Normalize the unit-space walk to the plant's target height, centered on its base.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
  const scan = (pt: T.Vector3) => {
    minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x)
    minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y)
    minZ = Math.min(minZ, pt.z); maxZ = Math.max(maxZ, pt.z)
  }
  for (const run of runs) for (const pt of run.points) scan(pt)
  if (!Number.isFinite(minY)) return
  const yExtent = Math.max(.0001, maxY - minY)
  const scale = p.height / yExtent
  const cx = (minX + maxX) / 2
  const cz = (minZ + maxZ) / 2
  const norm = (pt: T.Vector3) => v((pt.x - cx) * scale, (pt.y - minY) * scale, (pt.z - cz) * scale)
  const growth = growthOf(p)
  const tubeSides = mesh.realistic ? 8 : 6

  runs.forEach((run, runIndex) => {
    if (run.points.length < 2) return
    const rawPoints = run.points.map(norm)
    const cumulative = [0]
    for (let i = 1; i < rawPoints.length; i++) cumulative.push(cumulative[i - 1] + rawPoints[i].distanceTo(rawPoints[i - 1]))
    const total = Math.max(.0001, cumulative[cumulative.length - 1])
    const bend = modOffset(p, run.id)
    const points = rawPoints.map((pt, i) => pt.clone().addScaledVector(bend, (cumulative[i] / total) ** 2))
    const startR = Math.max(.004, p.trunk * .55 * .72 ** run.depth)
    const endR = Math.max(.002, p.trunk * .55 * .72 ** (run.depth + 1))
    const dir = rawPoints[rawPoints.length - 1].clone().sub(rawPoints[0])
    mesh.beginBranch({
      id: run.id, index: run.depth === 0 && runIndex === 0 ? -1 : runIndex,
      kind: run.depth === 0 ? 'Trunk' : 'Branch',
      label: run.depth === 0 ? `Run ${runIndex + 1}` : `Branch ${runIndex + 1} (depth ${run.depth})`,
      parent: run.depth === 0 ? 'Ground' : `Depth ${run.depth - 1}`, depth: run.depth,
      base: tuple(points[0]), tip: tuple(points[points.length - 1]), points: points.map(tuple),
      radius: startR, length: total,
      angleDeg: T.MathUtils.radToDeg(Math.atan2(dir.z, dir.x)), offset: tuple(bend),
    })
    mesh.tube(points, startR, endR, wood, rng, tubeSides)
    mesh.endBranch()
  })

  if (!leafy) return
  const leafRng = random(p.seed ^ 0x1234abcd)
  const leafSize = growth.leafSize || p.height * .035
  const leafWidth = growth.leafWidth || .62
  if (p.organs?.length && runs[0]) {
    const basePoint = norm(runs[0].points[0])
    for (const organ of p.organs) {
      if (organ.location === 'Base') attachOrgan(mesh, organ, basePoint, v(0, 1, 0), leafRng, detail)
    }
  }
  for (const tip of tips) {
    const bend = modOffset(p, tip.run.id)
    const at = norm(tip.point).add(bend)
    const count = Math.max(2, Math.round((3 + p.density * .09) * detail))
    for (let j = 0; j < count; j++) {
      const a = leafRng() * tau
      const direction = v(Math.cos(a), leafRng() * .9 + .25, Math.sin(a)).lerp(tip.dir, .35).normalize()
      const size = leafSize * (.6 + leafRng() * .8)
      const tint = leafColor.clone().offsetHSL((leafRng() - .5) * .08, (leafRng() - .5) * .1, (leafRng() - .5) * .14)
      mesh.leaf(at.clone().addScaledVector(direction, size * .3), direction, size, size * leafWidth, tint, leafRng() * tau)
    }
    if (p.organs?.length) {
      const runIndex = runs.indexOf(tip.run)
      for (const organ of p.organs) {
        if (organ.location !== 'Tips') continue
        if (organ.branch !== undefined && organ.branch !== runIndex) continue
        attachOrgan(mesh, organ, at, tip.dir, leafRng, detail)
      }
    }
  }
}

export function generatePlantDetailed(input: Plant, detail = 1, leafy = true, style: RenderStyle = 'poly'): PlantDetail {
  const plant = plantAtSize(input)
  const data = new MeshData(style)
  const rng = random(plant.seed)
  if (plant.lsystem) lsystem(plant, data, detail, leafy)
  else if (plant.growth || plant.organs?.length) composite(plant, data, detail, leafy)
  else if (species[plant.form].type === 'Tree') tree(plant, data, rng, detail, leafy)
  else understory(plant, data, rng, leafy)
  const totalVertices = data.finishRecords()
  return { geometry: data.geometry(), branches: data.records, totalVertices }
}

export function generatePlant(plant: Plant, detail = 1, leafy = true, style: RenderStyle = 'poly') {
  return generatePlantDetailed(plant, detail, leafy, style).geometry
}

export function terrainHeight(x: number, z: number, radius: number) {
  const rim = Math.min(1, Math.max(0, (radius - Math.hypot(x, z)) / (radius * .23)))
  return ((Math.sin(x * 1.55 + z * .69) + Math.cos(z * 1.32 - x * .89)) * radius * .014
    + Math.sin(x * 3.6 + z * 2.7) * radius * .008) * rim
}

export function generateTerrain(radius: number, seed: number, forest: boolean, style: RenderStyle, ground = '#515e34', grass = 100) {
  const rng = random(seed)
  const data = new MeshData(style)
  const steps = 84
  const rings = 16
  const rim = Array.from({ length: steps }, (_, i) => {
    const a = i / steps * tau
    return 1 + Math.sin(a * 5 + .3) * .018 + Math.sin(a * 9) * .014 + (rng() - .5) * .021
  })
  const point = (ring: number, i: number) => {
    const a = (i + (ring % 2) * .49) / steps * tau
    const r = radius * ring / rings * rim[i % steps]
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    return v(x, terrainHeight(x, z, radius), z)
  }
  const moss = new T.Color(ground)
  const soil = new T.Color('#4a3d29')
  const normal = (p: T.Vector3) => {
    const d = .025
    return v(terrainHeight(p.x - d, p.z, radius) - terrainHeight(p.x + d, p.z, radius), 2 * d,
      terrainHeight(p.x, p.z - d, radius) - terrainHeight(p.x, p.z + d, radius)).normalize()
  }
  for (let j = 0; j < steps; j++) {
    const edge = [point(rings, j), point(rings, j + 1)]
    let upper = edge
    for (let k = 1; k <= 4; k++) {
      const lower = edge.map((p, i) => p.clone().multiplyScalar(1 - k * .014 - (k === 4 ? .033 : 0))
        .setY(-radius * (.035 * k + .012 * Math.sin(j + i))))
      const tint = soil.clone().multiplyScalar(.58 + rng() * .66).offsetHSL((rng() - .5) * .035, 0, 0)
      data.triangle(upper[0], upper[1], lower[0], tint)
      data.triangle(upper[1], lower[1], lower[0], tint)
      upper = lower
    }
    data.triangle(upper[0], upper[1], v(0, -radius * .15, 0), soil)
    for (let k = 0; k < rings; k++) {
      const a = point(k, j), b = point(k + 1, j), c = point(k + 1, j + 1), d = point(k, j + 1)
      const patch = Math.sin(b.x * 1.4 + b.z * 1.4) * Math.cos(b.z - b.x)
      const tint = moss.clone().offsetHSL(patch * .031, 0, 0).multiplyScalar((data.realistic ? .90 + rng() * .12 : .75 + rng() * .36) + patch * .24)
      data.triangle(a, c, b, tint, data.realistic ? [normal(a), normal(c), normal(b)] : undefined)
      if (k) {
        const shade = tint.clone().multiplyScalar(data.realistic ? .94 + rng() * .12 : .85 + rng() * .30)
        data.triangle(a, d, c, shade, data.realistic ? [normal(a), normal(d), normal(c)] : undefined)
      }
    }
  }
  const sample = (ratio: number) => {
    const a = rng() * tau
    const r = Math.sqrt(rng()) * radius * ratio
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    return v(x, terrainHeight(x, z, radius), z)
  }
  for (let i = 0; i < (forest ? 3300 : 1700) * grass / 100; i++) {
    const root = sample(.979)
    const tall = radius * (.009 + rng() ** 2 * .037) * (forest ? .77 : 1)
    const tint = moss.clone().offsetHSL((rng() - .5) * .18, (rng() - .5) * .34, -.055 + rng() * .16)
    for (let j = 0; j < 3; j++) {
      const a = rng() * tau
      data.leaf(root, v(Math.cos(a) * .67, 1, Math.sin(a) * .67), tall * (.61 + rng() * .65), tall * (.15 + rng() * .20), tint, a, 'Lance', .55, false)
    }
  }
  for (let i = 0; i < (forest ? 145 : 77); i++) {
    const at = sample(.96)
    const size = radius * (.004 + rng() ** 3 * .054)
    const tint = new T.Color(i % 5 ? '#727467' : '#99907c').multiplyScalar(.57 + rng() * .71)
    data.poly(at, v(size * 1.35, size * (.45 + rng() * .33), size * .93), tint, rng, stone)
  }
  return data.geometry()
}
