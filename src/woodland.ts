import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { generatePlant, growthOf, random } from './plants'
import type { Plant, RenderStyle } from './plants'

const tileSize = 44
const tileReach = 4
const terrainSteps = 24
const TAU = Math.PI * 2

type WoodlandOptions = {
  seed: number
  plants: Plant[]
  style: RenderStyle
  foliage: boolean
  populate: boolean
  wooded?: boolean
  ground: string
  density: number
  spacing?: number
  coverage?: number
  canopy?: number
  fungi?: number
  grass?: number
  variation?: number
}
type Tile = { root: T.Group; own: T.BufferGeometry[]; x: number; z: number; near: boolean }
type TileCoordinate = { x: number; z: number; distance: number }
type Habitat = { canopy: number; moisture: number; elevation: number }
type Site = { x: number; z: number; priority: number; seed: number; habitat: Habitat }

const defaults: WoodlandOptions = {
  seed: 0, plants: [], style: 'realistic', foliage: true, populate: false, ground: '#647849', density: 1,
}
const treeArchitectures = new Set(['Tree', 'Conifer', 'Palm'])
const keyOf = (x: number, z: number) => `${x}:${z}`
const clamp = T.MathUtils.clamp
const mix = T.MathUtils.lerp
const contrast = new T.Color('#95985a')
const shadowMoss = new T.Color('#38492e')
const emptyMask = new T.Color('#29382e')
const dryTrail = new T.Color('#9d885d')
const matrix = new T.Matrix4()
const position = new T.Vector3()
const rotation = new T.Quaternion()
const scale = new T.Vector3()
const yaw = new T.Vector3(0, 1, 0)

function hash(x: number, z: number, salt: number) {
  let k = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x3744a9fd) ^ salt
  k = Math.imul(k ^ k >>> 16, 0x45d9f3b)
  k = Math.imul(k ^ k >>> 16, 0x45d9f3b)
  return (k ^ k >>> 16) >>> 0
}

function noise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z)
  const fx = x - ix, fz = z - iz
  const a = fx * fx * (3 - 2 * fx), b = fz * fz * (3 - 2 * fz)
  return mix(
    mix(hash(ix, iz, seed), hash(ix + 1, iz, seed), a),
    mix(hash(ix, iz + 1, seed), hash(ix + 1, iz + 1, seed), a), b,
  ) / 4294967295
}

function smooth(low: number, high: number, value: number) {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}

function field(x: number, z: number, scale: number, seed: number) {
  return noise(x * scale, z * scale, seed) * .61
    + noise(z * scale * 2.13, -x * scale * 2.13, seed ^ 0x3443) * .27
    + noise(x * scale * 4.37, z * scale * 4.37, seed ^ 0x5631) * .12
}

function pathDistance(x: number, z: number) {
  return Math.abs(x - Math.sin(z * .023) * 9 - Math.sin(z * .048 + .2) * 3.5)
}

function distantTree(conifer: boolean) {
  const top = conifer
    ? new T.ConeGeometry(.48, .78, 5).translate(0, .61, 0)
    : new T.IcosahedronGeometry(.5, 0).scale(1, .75, 1).translate(0, .64, 0)
  const base = new T.CylinderGeometry(.033, .052, .62, 4).translate(0, .31, 0)
  const crown = top.index ? top.toNonIndexed() : top
  const trunk = base.toNonIndexed()
  const result = mergeGeometries([crown, trunk])
  top.dispose()
  if (crown !== top) crown.dispose()
  base.dispose()
  trunk.dispose()
  return result
}

/** Seeded continuous hills and vegetation, streamed around a moving camera. */
export class Woodland {
  private options: WoodlandOptions = defaults
  private fingerprint = ''
  private tiles = new Map<string, Tile>()
  private reusablePlants = new Map<string, T.BufferGeometry>()
  private pending: TileCoordinate[] = []
  private center = ''
  private ground = new T.Color(defaults.ground)
  private horizon = new T.Group()
  private horizonTrees = [distantTree(false), distantTree(true)]
  private horizonMaterial = new T.MeshStandardMaterial({ roughness: 1 })
  private treeIndices: number[] = []
  private smallIndices: number[] = []
  private fungiIndices: number[] = []
  private floorMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  private grassMaterial = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .91 })
  private grassUniform = { value: 0 }
  private windUniform = { value: 1 }
  private grassShape: T.BufferGeometry
  private root: T.Group
  private plantMaterial: T.MeshStandardMaterial

  constructor(root: T.Group, plantMaterial: T.MeshStandardMaterial) {
    this.root = root
    this.plantMaterial = plantMaterial
    this.horizon.name = 'Distant woodland'
    this.root.add(this.horizon)
    const positions = [
      -.043, 0, 0, .043, 0, 0, -.025, .36, .045,
      .043, 0, 0, .023, .36, .045, -.025, .36, .045,
      -.025, .36, .045, .023, .36, .045, .057, .73, .125,
      -.018, 0, -.07, .014, 0, .051, .066, .52, .16,
      -.033, 0, .043, .038, 0, -.038, -.115, .56, .13,
    ]
    this.grassShape = new T.BufferGeometry()
    this.grassShape.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    this.grassShape.computeVertexNormals()
    this.grassMaterial.vertexColors = false
    this.floorMaterial.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 woodlandGround;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwoodlandGround = position.xz;')
      shader.fragmentShader = `
        varying vec2 woodlandGround;
        float woodlandHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float woodlandNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3. - 2. * f);
          return mix(mix(woodlandHash(i), woodlandHash(i + vec2(1., 0.)), u.x),
            mix(woodlandHash(i + vec2(0., 1.)), woodlandHash(i + 1.), u.x), u.y);
        }
      ` + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float terrainGrain = woodlandNoise(woodlandGround * 17.)
          + woodlandNoise(woodlandGround * 4.5) * .54
          + woodlandNoise(woodlandGround * 1.3) * .27;
        diffuseColor.rgb *= .76 + terrainGrain * .26;
      `)
    }
    this.grassMaterial.onBeforeCompile = shader => {
      shader.uniforms.grassTime = this.grassUniform
      shader.uniforms.grassWind = this.windUniform
      shader.vertexShader = 'uniform float grassTime; uniform float grassWind;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 origin = instanceMatrix[3].xz;
          float gust = sin(grassTime * 1.85 + dot(origin, vec2(.36, .19)))
            + .42 * sin(grassTime * 3.5 + origin.y * .91);
          transformed.x += gust * position.y * position.y * grassWind * .21;
          transformed.z += gust * position.y * position.y * grassWind * .12;
        #endif
      `)
    }
  }

  animate(time: number, wind: number) {
    this.grassUniform.value = time
    this.windUniform.value = wind
  }

  configure(options: WoodlandOptions) {
    const fingerprint = JSON.stringify(options)
    if (this.fingerprint === fingerprint) return
    this.clear()
    this.fingerprint = fingerprint
    this.options = options
    this.ground.set(options.ground === 'grass' ? defaults.ground : options.ground)
    this.treeIndices = []
    this.smallIndices = []
    this.fungiIndices = []
    options.plants.forEach((plant, index) => {
      const { architecture } = growthOf(plant)
      if (treeArchitectures.has(architecture)) this.treeIndices.push(index)
      else if (architecture === 'Fungus') this.fungiIndices.push(index)
      else this.smallIndices.push(index)
    })
  }

  heightAt(x: number, z: number) {
    const { populate, wooded = populate, seed } = this.options
    const rolling = (noise(x * .016, z * .016, seed) - .5) * 8.2
    const local = (noise(x * .061, z * .061, seed ^ 37631) - .5) * 1.95
    const ridges = Math.sin(x * .034 + z * .023) * Math.sin(z * .035) * 2.4
    const nearTrail = wooded ? 1 - Math.exp(-Math.pow(pathDistance(x, z) / 9, 2)) * .33 : 1
    return (rolling + local + ridges) * nearTrail * (wooded ? 1 : .21)
  }

  private habitatAt(x: number, z: number): Habitat {
    const { seed } = this.options
    const elevation = this.heightAt(x, z)
    const bendX = x + 28 * (noise(x * .011, z * .011, seed ^ 0xf40c) - .5)
    const bendZ = z + 28 * (noise(x * .011, z * .011, seed ^ 0xe6a3) - .5)
    const stands = field(bendX, bendZ, .017, seed ^ 0xd61)
    const disturbance = field(bendX, bendZ, .044, seed ^ 0x148d)
    return {
      canopy: smooth(.30, .65, stands) * (1 - .81 * smooth(.55, .77, disturbance)),
      moisture: clamp(field(x, z, .027, seed ^ 0x26d7) * .73 + .25 - elevation * .051, 0, 1),
      elevation,
    }
  }

  clear() {
    this.tiles.forEach(tile => this.removeTile(tile))
    this.tiles.clear()
    this.reusablePlants.forEach(geometry => geometry.dispose())
    this.reusablePlants.clear()
    this.pending = []
    this.center = ''
    this.clearHorizon()
  }

  private clearHorizon() {
    for (const child of this.horizon.children) {
      if (child instanceof T.InstancedMesh) child.dispose()
      else if (child instanceof T.Mesh) child.geometry.dispose()
    }
    this.horizon.clear()
  }

  private extendHorizon(tx: number, tz: number, detailed: Set<string>) {
    this.clearHorizon()
    if (!this.options.wooded) return
    const radius = 750
    const x0 = (tx + .5) * tileSize, z0 = (tz + .5) * tileSize
    const floor = new T.PlaneGeometry(radius * 2, radius * 2, 100, 100)
    floor.rotateX(-Math.PI / 2).translate(x0, 0, z0)
    const points = floor.getAttribute('position')
    const tones = new Float32Array(points.count * 3)
    const tint = new T.Color()
    const { seed, density, populate, plants, foliage, canopy = 72 } = this.options
    const coverage = clamp((this.options.coverage ?? 0) / 100, 0, 1)
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i)
      points.setY(i, this.heightAt(x, z) - 1.4)
      tint.copy(this.ground).lerp(shadowMoss, field(x, z, .035, seed) * .42).toArray(tones, i * 3)
    }
    floor.computeVertexNormals()
    floor.setAttribute('color', new T.BufferAttribute(tones, 3))
    this.horizon.add(new T.Mesh(floor, this.floorMaterial))
    if (!populate || !foliage || !canopy || !this.treeIndices.length) return

    const step = mix(22, 10, coverage)
    const treeCells: { x: number; z: number; height: number; width: number; turn: number; tint: string }[][] = [[], []]
    for (let iz = Math.floor((z0 - radius) / step); iz * step < z0 + radius; iz++) {
      for (let ix = Math.floor((x0 - radius) / step); ix * step < x0 + radius; ix++) {
        const rng = random(hash(ix, iz, seed ^ 0x8c5221))
        const x = (ix + rng()) * step, z = (iz + rng()) * step
        if (Math.hypot(x - x0, z - z0) > radius || detailed.has(keyOf(Math.floor(x / tileSize), Math.floor(z / tileSize)))) continue
        const habitat = field(x, z, .017, seed)
        if (rng() > Math.min(.98, (.21 + habitat * .64 + .48 * coverage) * density * canopy / 72)) continue
        const specimen = plants[this.treeIndices[Math.floor(rng() * this.treeIndices.length)]]
        const conifer = growthOf(specimen).architecture === 'Conifer'
        const size = .86 + rng() * .28
        treeCells[Number(conifer)].push({
          x, z, height: specimen.height * size, width: specimen.spread * size,
          turn: rng() * TAU, tint: specimen.leaf,
        })
      }
    }
    for (const [index, cells] of treeCells.entries()) {
      if (!cells.length) continue
      const trees = new T.InstancedMesh(this.horizonTrees[index], this.horizonMaterial, cells.length)
      trees.name = 'Distant canopy'
      cells.forEach((tree, i) => {
        position.set(tree.x, this.heightAt(tree.x, tree.z) - 1.45, tree.z)
        scale.set(tree.width, tree.height, tree.width)
        rotation.setFromAxisAngle(yaw, tree.turn)
        trees.setMatrixAt(i, matrix.compose(position, rotation, scale))
        trees.setColorAt(i, tint.set(tree.tint).lerp(shadowMoss, .22))
      })
      this.horizon.add(trees)
    }
  }

  update(camera: T.PerspectiveCamera) {
    const tx = Math.floor(camera.position.x / tileSize), tz = Math.floor(camera.position.z / tileSize)
    const center = keyOf(tx, tz)
    let changed = false
    if (center !== this.center) {
      const entering = !this.center
      this.center = center
      const next = new Set<string>()
      const reach = this.options.wooded ? tileReach : 3
      this.pending = []
      for (let z = -reach; z <= reach; z++) {
        for (let x = -reach; x <= reach; x++) {
          const distance = Math.hypot(x, z)
          if (distance > reach + .55) continue
          const key = keyOf(tx + x, tz + z)
          next.add(key)
          if (!this.tiles.has(key)) this.pending.push({ x: tx + x, z: tz + z, distance })
        }
      }
      this.tiles.forEach((tile, key) => {
        if (next.has(key)) {
          const near = Math.hypot(tile.x - tx, tile.z - tz) <= 1.45
          if (near === tile.near) return
          tile.near = near
          tile.root.children.forEach(object => {
            if (!(object instanceof T.InstancedMesh) || typeof object.userData.specimen !== 'number') return
            object.geometry = this.getPlantGeometry(object.userData.specimen, near)
            object.castShadow = near
            object.computeBoundingSphere()
          })
        } else {
          this.removeTile(tile)
          this.tiles.delete(key)
        }
        changed = true
      })
      this.extendHorizon(tx, tz, next)
      const heading = camera.getWorldDirection(new T.Vector3())
      const priority = (tile: TileCoordinate) => tile.distance
        - ((tile.x - tx) * heading.x + (tile.z - tz) * heading.z) * .65
      this.pending.sort((a, b) => priority(a) - priority(b))
      // Fill the camera's immediate neighborhood before yielding to the next frame.
      if (entering) {
        for (let i = 0; i < 5 && this.pending.length; i++) this.appendTile(this.pending.shift()!)
        changed = true
      }
    }
    if (this.pending.length) {
      this.appendTile(this.pending.shift()!)
      changed = true
    }
    return changed
  }

  private removeTile(tile: Tile) {
    tile.root.removeFromParent()
    tile.root.traverse(item => {
      if (item instanceof T.InstancedMesh) item.dispose()
    })
    tile.own.forEach(geometry => geometry.dispose())
  }

  private appendTile(coordinate: TileCoordinate) {
    const { x: tx, z: tz } = coordinate
    const tile = new T.Group()
    tile.name = `Terrain ${tx}, ${tz}`
    const x0 = tx * tileSize, z0 = tz * tileSize
    const r = random(hash(tx, tz, this.options.seed))
    const floor = this.makeFloor(x0, z0)
    tile.add(floor)
    const near = coordinate.distance <= 1.45
    if (this.options.populate) this.addPlants(tile, tx, tz, near)
    if (coordinate.distance <= 3) this.addGrass(tile, x0, z0, r, coordinate.distance)
    this.root.add(tile)
    this.tiles.set(keyOf(tx, tz), { root: tile, own: [floor.geometry], x: tx, z: tz, near })
  }

  private makeFloor(x0: number, z0: number) {
    const geometry = new T.PlaneGeometry(tileSize, tileSize, terrainSteps, terrainSteps)
    geometry.rotateX(-Math.PI / 2)
    geometry.translate(x0 + tileSize / 2, 0, z0 + tileSize / 2)
    const locations = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    const colors = new Float32Array(locations.count * 3)
    const color = new T.Color()
    const normal = new T.Vector3()
    const { seed, populate, wooded = populate } = this.options
    for (let i = 0; i < locations.count; i++) {
      const x = locations.getX(i), z = locations.getZ(i)
      const height = this.heightAt(x, z)
      locations.setY(i, height)
      normal.set(this.heightAt(x - .45, z) - this.heightAt(x + .45, z), .90,
        this.heightAt(x, z - .45) - this.heightAt(x, z + .45)).normalize()
      normals.setXYZ(i, normal.x, normal.y, normal.z)
      const terrainTone = noise(x * .093, z * .093, seed ^ 8619)
      color.copy(this.ground)
        .lerp(contrast, noise(x * .114, z * .114, seed) * .29)
        .lerp(shadowMoss, (1 - terrainTone) ** 2 * .51)
        .multiplyScalar(.77 + noise(x * .38, z * .38, seed ^ 798) * .39)
      if (wooded) {
        const habitat = this.habitatAt(x, z)
        color.lerp(shadowMoss, habitat.canopy * habitat.moisture * .29)
        const edge = pathDistance(x, z) + (noise(x * .18, z * .29, seed ^ 9702) - .5) * 2
        color.lerp(dryTrail, (1 - clamp((edge - .37) / 2.25, 0, 1)) ** 1.7 * .81)
      }
      color.toArray(colors, i * 3)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    geometry.computeBoundingSphere()
    const ground = new T.Mesh(geometry, this.floorMaterial)
    ground.name = 'Terrain surface'
    ground.receiveShadow = true
    return ground
  }

  private getPlantGeometry(index: number, near: boolean) {
    const key = `${index}:${near}`
    const existing = this.reusablePlants.get(key)
    if (existing) return existing
    const { style, foliage, plants } = this.options
    const plant = plants[index]
    const growth = growthOf(plant)
    const profile = near ? plant : {
      ...plant, branches: Math.min(9, plant.branches),
      growth: {
        ...growth, tiers: Math.min(3, growth.tiers), roots: 0,
        leafSize: Math.max(growth.leafSize, plant.spread * .071),
      },
    }
    const geometry = generatePlant(profile, near ? .15 : .18, foliage, near ? style : 'poly')
    this.reusablePlants.set(key, geometry)
    return geometry
  }

  private addPlants(tile: T.Group, tx: number, tz: number, near: boolean) {
    const { density, plants, seed } = this.options
    if (!plants.length || density <= 0) return
    const canopy = clamp(this.options.canopy ?? 62, 0, 100)
    const fungi = clamp(this.options.fungi ?? 8, 0, 100 - canopy)
    const understory = 100 - canopy - fungi
    const coverage = clamp((this.options.coverage ?? 0) / 100, 0, 1)
    const pools = [
      { indices: this.treeIndices, weight: canopy, layer: 'tree' },
      { indices: this.smallIndices, weight: understory, layer: 'understory' },
      { indices: this.fungiIndices, weight: fungi, layer: 'fungi' },
    ].filter(pool => pool.weight > 0 && pool.indices.length > 0)
    if (!pools.length) return
    const matrices = new Map<number, T.Matrix4[]>()
    const place = ({ x, z, seed: siteSeed, habitat }: Site) => {
      const r = random(siteSeed ^ 0xcc54)
      const localPools = pools.map(pool => ({
        ...pool,
        support: pool.weight * (pool.layer === 'tree' ? .58 + .72 * habitat.canopy
          : pool.layer === 'fungi' ? .47 + .49 * habitat.moisture + .43 * habitat.canopy
          : .71 + .47 * (1 - habitat.canopy)),
      }))
      let draw = r() * localPools.reduce((sum, pool) => sum + pool.support, 0)
      const chosen = localPools.find(pool => (draw -= pool.support) < 0) ?? localPools[localPools.length - 1]
      const isTree = chosen.layer === 'tree'
      // A patch's favored species can recur locally. Seeded preferences avoid
      // making botanical claims about the user's hand-built specimens.
      const species = chosen.indices.map(index => {
        const identity = plants[index].seed
        const affinity = .12 + .76 * (hash(identity, 13, seed) / 4294967295)
        const altitude = -3.9 + 7.8 * (hash(identity, 29, seed) / 4294967295)
        const fitness = Math.exp(-4.2 * (habitat.moisture - affinity) ** 2 - .043 * (habitat.elevation - altitude) ** 2)
        const colony = field(x, z, .031, seed ^ identity) ** 2.3
        return { index, weight: .08 + fitness * (.28 + 2.5 * colony) }
      })
      draw = r() * species.reduce((sum, entry) => sum + entry.weight, 0)
      const plantIndex = (species.find(entry => (draw -= entry.weight) < 0) ?? species[species.length - 1]).index
      const plant = plants[plantIndex]
      const threshold = isTree ? mix(5.1 + plant.spread * .1, 2.6 + plant.spread * .05, coverage) : 1.9
      if (pathDistance(x, z) < threshold) return
      const size = 1 + (r() - .5) * (this.options.variation ?? 35) / 100 * (isTree ? 1.12 : 1.32)
      position.set(x, habitat.elevation - .02, z)
      rotation.setFromAxisAngle(yaw, r() * TAU)
      scale.setScalar(size)
      const placement = new T.Matrix4().compose(position, rotation, scale)
      const list = matrices.get(plantIndex) ?? []
      list.push(placement)
      matrices.set(plantIndex, list)
    }
    // Priority thinning over globally jittered proposals provides hard-core
    // spacing without relying on generation order or neighboring tiles.
    const spacing = Math.max(0, this.options.spacing ?? 4.2)
    const step = Math.max(3.5, spacing * .80)
    const reach = Math.ceil(spacing / step)
    const minDistanceSquared = spacing * spacing
    const x0 = tx * tileSize, z0 = tz * tileSize
    const x1 = x0 + tileSize, z1 = z0 + tileSize
    const proposals = new Map<string, Site | null>()
    const proposalAt = (x: number, z: number) => {
      const key = keyOf(x, z)
      const cached = proposals.get(key)
      if (cached !== undefined) return cached
      const siteSeed = hash(x, z, seed ^ 0x51c309e)
      const r = random(siteSeed)
      const wx = (x + r()) * step, wz = (z + r()) * step
      const habitat = this.habitatAt(wx, wz)
      const recruitment = mix((.17 + habitat.canopy * .77) * (.69 + habitat.moisture * .45), .68 + habitat.canopy * .30, coverage)
      const passes = pathDistance(wx, wz) > 1.9 && r() < Math.min(.97, recruitment * density * 1.35)
      const site = passes ? { x: wx, z: wz, seed: siteSeed, habitat, priority: r() } : null
      proposals.set(key, site)
      return site
    }
    for (let z = Math.floor(z0 / step); z * step < z1; z++) {
      for (let x = Math.floor(x0 / step); x * step < x1; x++) {
        const site = proposalAt(x, z)
        if (!site || site.x < x0 || site.x >= x1 || site.z < z0 || site.z >= z1) continue
        let kept = true
        for (let dz = -reach; kept && dz <= reach; dz++) {
          for (let dx = -reach; dx <= reach; dx++) {
            if (!dx && !dz) continue
            const other = proposalAt(x + dx, z + dz)
            if (!other || other.priority < site.priority) continue
            if (other.priority === site.priority && (dx < 0 || (!dx && dz < 0))) continue
            if ((other.x - site.x) ** 2 + (other.z - site.z) ** 2 >= minDistanceSquared) continue
            kept = false
            break
          }
        }
        if (kept) place(site)
      }
    }
    for (const [index, list] of matrices) {
      const group = new T.InstancedMesh(this.getPlantGeometry(index, near), this.plantMaterial, list.length)
      group.name = 'Plant ' + plants[index].name
      group.userData.specimen = index
      list.forEach((transform, i) => group.setMatrixAt(i, transform))
      group.computeBoundingSphere()
      group.receiveShadow = true
      group.castShadow = near
      tile.add(group)
    }
  }

  private addGrass(tile: T.Group, x0: number, z0: number, r: () => number, distance: number) {
    const { populate, wooded = populate, seed } = this.options
    const placements: { x: number; z: number; size: number; color: T.Color }[] = []
    const turf = clamp(this.options.grass ?? 100, 0, 100) / 100
    if (!turf) return
    const count = (wooded ? 1650 : 2780) * turf / Math.max(1, distance * .83)
    for (let i = 0; i < count; i++) {
      const x = x0 + r() * tileSize, z = z0 + r() * tileSize
      const patch = noise(x * .29, z * .30, seed ^ 7831)
      const habitat = wooded ? this.habitatAt(x, z) : null
      const shade = habitat ? 1 - habitat.canopy * .42 : 1
      if (r() > (.49 + patch * .5) * shade) continue
      if (wooded && pathDistance(x, z) < 1.5 + r() * 1.75) continue
      const size = .23 + r() ** 1.65 * (.47 + patch * .38)
      const color = this.ground.clone()
        .lerp(contrast, r() * .39)
        .lerp(emptyMask, r() * .51)
        .multiplyScalar(.83 + r() * .45)
      placements.push({ x, z, size, color })
    }
    const grass = new T.InstancedMesh(this.grassShape, this.grassMaterial, placements.length)
    grass.name = 'Grasses'
    placements.forEach(({ x, z, size, color }, i) => {
      position.set(x, this.heightAt(x, z) - .015, z)
      rotation.setFromAxisAngle(yaw, r() * TAU)
      scale.set(size * (.74 + r() * .78), size, size)
      matrix.compose(position, rotation, scale)
      grass.setMatrixAt(i, matrix)
      grass.setColorAt(i, color)
    })
    grass.computeBoundingSphere()
    grass.receiveShadow = true
    tile.add(grass)
  }
}

