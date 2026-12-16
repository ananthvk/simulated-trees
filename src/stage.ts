import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { generateOrgan, generatePlant, generatePlantDetailed, generateTerrain, terrainHeight } from './plants'
import type { BranchRecord, Organ, Plant, PlantDetail, RenderStyle } from './plants'
import { Atmosphere } from './atmosphere'
import { Woodland } from './woodland'
import { studioEnvironment } from './project'
import type { Environment, ForestSettings, Mode, Placement } from './project'

export interface Lighting {
  intensity: number
  ambient: number
  elevation: number
  azimuth: number
  tone: string
  shadows: boolean
}

export const defaultLighting: Lighting = {
  intensity: 2.8, ambient: 1.8, elevation: 43, azimuth: -33, tone: '#fff0bf', shadows: true,
}

export type Forest = ForestSettings

const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .94, side: T.DoubleSide })
const clear = (group: T.Group) => {
  group.traverse(object => {
    if (object instanceof T.Mesh) object.geometry.dispose()
    if (object instanceof T.InstancedMesh) object.dispose()
  })
  group.clear()
}

export class Stage {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(35, 1, .05, 450)
  private world = new T.Group()
  private distantGround = new T.Mesh(new T.PlaneGeometry(1100, 1100), new T.MeshStandardMaterial({ roughness: 1 }))
  private foliageMaterial = material.clone()
  private wireframeMaterial: T.MeshStandardMaterial | undefined
  private wireframeOn = false
  private atmosphere = new Atmosphere(this.scene)
  private woodland = new Woodland(this.world, this.foliageMaterial)
  private controls: OrbitControls
  private specimen = new T.Group()
  private island = new T.Group()
  private grid = new T.Group()
  private sun = new T.DirectionalLight()
  private sky = new T.HemisphereLight('#edf6df', '#686447')
  private shadow = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { opacity: { value: .67 } },
      vertexShader: 'varying vec2 coord; void main(){coord = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);}',
      fragmentShader: 'varying vec2 coord; uniform float opacity; void main(){float d = length((coord - .5) * 2.); gl_FragColor = vec4(.011,.019,.014, opacity * (1. - smoothstep(.21, 1., d)));}',
    }),
  )
  private lighting = { ...defaultLighting }
  private islandKey = ''
  private height = 7.2
  private radius = 4
  private forest = false
  private style: RenderStyle = 'poly'
  private dirty = true
  private mode: Mode = 'studio'
  private movement = new Set<string>()
  private forward = new T.Vector3()
  private shift = new T.Vector3()
  private environment = { ...studioEnvironment }
  private lastTime = 0
  private animated = !matchMedia('(prefers-reduced-motion: reduce)').matches
  private guides = true
  private placementCursor = new T.Mesh(new T.RingGeometry(.36, .47, 36), new T.MeshBasicMaterial({ color: '#f1c18c', side: T.DoubleSide, depthWrite: false }))
  private overlay = new T.Group()
  private ghostGroup = new T.Group()
  private ghostMaterial = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .15, depthWrite: false })
  private ghostKey = ''
  private detail: PlantDetail | undefined
  private specimenMesh: T.Mesh | undefined
  private tipHandle: T.Mesh | undefined
  private growth = 1

  constructor(host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.10
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D plant preview')
    host.append(this.renderer.domElement)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.atmosphere.animateMaterial(this.foliageMaterial)
    this.wireframeMaterial = this.foliageMaterial.clone()
    this.wireframeMaterial.wireframe = true
    this.controls.enableDamping = true
    this.controls.dampingFactor = .095
    this.controls.autoRotateSpeed = .74
    this.controls.maxPolarAngle = Math.PI * .49
    this.controls.addEventListener('change', () => { this.dirty = true })

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -.0002
    this.sun.shadow.normalBias = .036
    this.sun.shadow.intensity = .82
    const fill = new T.DirectionalLight('#ccdba4', .83)
    fill.position.set(2, 7, -8)
    this.shadow.rotation.x = -Math.PI / 2
    this.distantGround.rotation.x = -Math.PI / 2
    this.distantGround.visible = false
    this.placementCursor.rotation.x = -Math.PI / 2
    this.placementCursor.visible = false
    this.ghostGroup.visible = false
    this.scene.add(this.distantGround, this.world, this.specimen, this.ghostGroup, this.overlay, this.island, this.grid, this.sun, this.sun.target, this.sky, fill, this.placementCursor)
    this.applyLight(this.lighting)
    this.frame()

    new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = host
      if (!width || !height) return
      this.camera.aspect = width / height
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(width, height)
      this.dirty = true
    }).observe(host)

    this.renderer.setAnimationLoop((time) => {
      const dt = Math.min(.05, Math.max(0, (time - this.lastTime) / 1000))
      this.lastTime = time
      if (document.hidden) return
      this.moveCamera(dt)
      this.controls.update()
      if (this.forest && this.dirty) this.positionSun()
      if (this.world.visible) {
        this.distantGround.position.set(this.camera.position.x, -10, this.camera.position.z)
        this.dirty = this.woodland.update(this.camera) || this.dirty
      }
      if (this.animated) {
        this.woodland.animate(time / 1000, this.environment.wind / 100)
        this.atmosphere.tick(dt, this.camera, this.world.visible ? (x, z) => this.groundHeight(x, z) : undefined)
      }
      if (this.dirty || (this.animated && (this.environment.wind > 0 || this.environment.wildlife))) {
        this.atmosphere.render(this.renderer, this.scene, this.camera)
        this.dirty = false
      }
    })
  }

  private invalidate() {
    this.renderer.shadowMap.needsUpdate = true
    this.dirty = true
  }

  applyLight(lighting: Lighting) {
    this.lighting = { ...lighting }
    const night = this.environment.sky === 'Night'
    this.sun.intensity = lighting.intensity * (night ? .35 : this.environment.sky === 'Overcast' ? .70 : 1)
    this.sun.color.set(lighting.tone)
    this.sky.intensity = lighting.ambient * (night ? .43 : 1)
    this.positionSun()
    const extent = this.mode === 'forest' ? 43 : this.radius * 1.55 + this.height * .48
    const shadowCam = this.sun.shadow.camera
    shadowCam.left = -extent
    shadowCam.right = extent
    shadowCam.top = extent
    shadowCam.bottom = -extent
    shadowCam.far = extent * 5 + 90
    shadowCam.updateProjectionMatrix()
    this.sun.castShadow = lighting.shadows
    this.atmosphere.configure({
      sky: this.environment.sky, tint: this.environment.skyTint, fog: this.environment.fog,
      wind: this.animated ? this.environment.wind : 0, wildlife: this.animated && this.environment.wildlife,
      sun: this.sun.position.clone().sub(this.sun.target.position).normalize(),
    })
    this.invalidate()
  }

  private positionSun() {
    const lighting = this.lighting
    const polar = T.MathUtils.degToRad(90 - lighting.elevation)
    const azimuth = T.MathUtils.degToRad(lighting.azimuth)
    const target = this.height * .30
    this.sun.target.position.set(this.mode === 'forest' ? this.camera.position.x : 0, target, this.mode === 'forest' ? this.camera.position.z : 0)
    this.sun.position.setFromSphericalCoords(Math.max(12, this.radius * 2.9), polar, azimuth)
    this.sun.position.add(this.sun.target.position)
    this.renderer.shadowMap.needsUpdate = true
  }

  showGrid(enabled: boolean) {
    this.guides = enabled
    this.grid.visible = enabled && this.island.visible
    this.dirty = true
  }

  setOrbit(enabled: boolean) {
    this.controls.autoRotate = enabled
  }

  setMovement(code: string, pressed: boolean) {
    if (pressed && this.mode === 'forest') this.movement.add(code)
    else this.movement.delete(code)
  }

  clearMovement() {
    this.movement.clear()
  }

  private moveCamera(dt: number) {
    if (!this.movement.size) return
    const keyed = (positive: string, negative: string) => Number(this.movement.has(positive)) - Number(this.movement.has(negative))
    const ahead = keyed('KeyW', 'KeyS')
    const lateral = keyed('KeyD', 'KeyA')
    const lift = keyed('BracketRight', 'BracketLeft')
    this.camera.getWorldDirection(this.forward)
    this.forward.y = 0
    this.forward.normalize()
    this.shift.set(this.forward.x * ahead - this.forward.z * lateral, lift, this.forward.z * ahead + this.forward.x * lateral)
      .normalize().multiplyScalar(dt * 24)
    this.shift.y = Math.max(this.shift.y, this.groundHeight(this.camera.position.x + this.shift.x, this.camera.position.z + this.shift.z) + 1.6 - this.camera.position.y)
    this.camera.position.add(this.shift)
    this.controls.target.add(this.shift)
    this.dirty = true
  }

  frame() {
    if (this.forest) {
      this.controls.target.set(-20, 7, -16)
      this.camera.position.set(29, 63, 49)
      this.controls.minDistance = 2
      this.controls.maxDistance = 240
      this.controls.update()
      this.dirty = true
      return
    }
    const y = this.height * .48
    this.controls.target.set(0, y, 0)
    const distance = Math.max(this.height * 2.95, this.radius * 4.12)
    const direction = new T.Vector3(.59, this.environment.ground === 'Field' ? .08 : .22, .80).normalize()
    this.camera.position.copy(direction.multiplyScalar(distance)).add(this.controls.target)
    this.controls.minDistance = Math.max(.6, this.radius * .39)
    this.controls.maxDistance = distance * 3
    this.controls.update()
    this.dirty = true
  }

  private makeIsland(radius: number, seed: number, forest: boolean) {
    const key = `${radius}:${seed}:${forest}:${this.style}:${this.environment.groundTint}:${this.environment.grass}`
    if (this.islandKey === key) return
    this.islandKey = key
    this.shadow.removeFromParent()
    clear(this.island)
    const terrain = new T.Mesh(generateTerrain(radius, seed, forest, this.style, this.environment.groundTint, this.environment.grass), this.foliageMaterial)
    terrain.name = 'Terrain'
    terrain.receiveShadow = true
    this.island.add(terrain)
    this.shadow.position.y = -radius * .168
    this.shadow.scale.setScalar(radius * 1.8)
    this.island.add(this.shadow)
    this.grid.children.forEach(child => {
      if (child instanceof T.Line || child instanceof T.LineSegments) {
        child.geometry.dispose()
        child.material.dispose()
      }
    })
    this.grid.clear()
    for (const scale of [1.18, 1.31, 1.50, 1.77, 2.16]) {
      const geometry = new T.BufferGeometry().setFromPoints(Array.from({ length: 121 }, (_, i) => {
        const a = i / 120 * Math.PI * 2
        return new T.Vector3(Math.sin(a) * radius * scale, -radius * .167, Math.cos(a) * radius * scale)
      }))
      this.grid.add(new T.Line(geometry, new T.LineBasicMaterial({
        color: '#a6ae83', transparent: true, opacity: scale === 1.31 ? .42 : .16, depthWrite: false,
      })))
    }
    const ticks: T.Vector3[] = []
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2
      const end = i % 18 === 0 ? 1.49 : i % 6 === 0 ? 1.40 : 1.34
      for (const r of [1.31, end]) ticks.push(new T.Vector3(Math.sin(a) * radius * r, -radius * .166, Math.cos(a) * radius * r))
    }
    this.grid.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(ticks), new T.LineBasicMaterial({
      color: '#b2b789', transparent: true, opacity: .38, depthWrite: false,
    })))
  }

  setStyle(style: RenderStyle) {
    this.style = style
    this.renderer.toneMappingExposure = style === 'poly' ? 1.10 : 1.06
    this.sun.shadow.normalBias = style === 'poly' ? .036 : .021
    this.sun.shadow.intensity = style === 'poly' ? .82 : .69
  }

  setView(mode: Mode, environment: Environment, animated: boolean) {
    if (this.mode !== mode) this.clearMovement()
    this.mode = mode
    this.environment = { ...environment }
    this.animated = animated
    this.forest = mode !== 'studio'
    this.camera.fov = mode === 'forest' ? 54 : 35
    this.camera.far = mode === 'forest' ? 680 : 450
    this.camera.updateProjectionMatrix()
    this.world.visible = mode === 'forest' || environment.ground === 'Field'
    this.distantGround.visible = this.world.visible
    this.distantGround.material.color.set(environment.groundTint).multiplyScalar(.69)
    this.island.visible = !this.world.visible && environment.ground === 'Island'
    this.grid.visible = this.guides && this.island.visible
    if (!this.world.visible) this.woodland.clear()
    this.applyLight(this.lighting)
  }

  private groundHeight(x: number, z: number) {
    if (this.world.visible) return this.woodland.heightAt(x, z)
    return this.island.visible ? terrainHeight(x, z, this.radius) : 0
  }

  private ndc(clientX: number, clientY: number) {
    const { left, top, width, height } = this.renderer.domElement.getBoundingClientRect()
    return new T.Vector2(2 * (clientX - left) / width - 1, 1 - 2 * (clientY - top) / height)
  }

  private pointerRay(clientX: number, clientY: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(this.ndc(clientX, clientY), this.camera)
    return ray.ray
  }

  private pointerCaster(clientX: number, clientY: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(this.ndc(clientX, clientY), this.camera)
    return ray
  }

  setControlsEnabled(enabled: boolean) {
    this.controls.enabled = enabled
  }

  branchById(id: string) {
    return this.detail?.branches.find(record => record.id === id)
  }

  branches() {
    return this.detail?.branches ?? []
  }

  /** Scrub growth: geometry was emitted trunk-first, branch-by-branch, so draw range replays it. */
  setGrowth(t: number) {
    this.growth = T.MathUtils.clamp(t, 0, 1)
    if (this.specimenMesh && this.detail) {
      const count = Math.floor(this.detail.totalVertices * this.growth / 3) * 3
      this.specimenMesh.geometry.setDrawRange(0, count)
    }
    this.dirty = true
  }

  getGrowth() {
    return this.growth
  }

  setWireframe(enabled: boolean) {
    this.wireframeOn = enabled
    if (this.specimenMesh && this.wireframeMaterial) {
      this.specimenMesh.material = enabled ? this.wireframeMaterial : this.foliageMaterial
    }
    this.dirty = true
  }

  pickBranch(clientX: number, clientY: number): BranchRecord | undefined {
    if (!this.specimenMesh || !this.detail || this.forest) return undefined
    const hits = this.pointerCaster(clientX, clientY).intersectObject(this.specimenMesh, false)
    const hit = hits.find(item => item.faceIndex !== null && item.faceIndex !== undefined)
    if (!hit || hit.faceIndex === null || hit.faceIndex === undefined) return undefined
    const vertex = hit.faceIndex * 3
    let found: BranchRecord | undefined
    for (const record of this.detail.branches) {
      if (vertex >= record.vertexStart && vertex < record.vertexEnd) return record
      if (record.vertexStart <= vertex) found = record
    }
    return found
  }

  tipAt(clientX: number, clientY: number): BranchRecord | undefined {
    if (!this.tipHandle || !this.tipHandle.visible) return undefined
    const hits = this.pointerCaster(clientX, clientY).intersectObject(this.tipHandle, false)
    if (!hits.length) return undefined
    const id = this.tipHandle.userData.recordId as string
    return this.branchById(id)
  }

  /** Intersect the pointer ray with the plane through the branch tip, facing the camera. Returns local (plant-space) point. */
  dragTipPoint(clientX: number, clientY: number, record: BranchRecord): T.Vector3 | undefined {
    const origin = this.specimenMesh?.position ?? new T.Vector3()
    const tipWorld = new T.Vector3(record.tip[0], record.tip[1], record.tip[2]).add(origin)
    const normal = new T.Vector3()
    this.camera.getWorldDirection(normal)
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, tipWorld)
    const out = new T.Vector3()
    if (!this.pointerRay(clientX, clientY).intersectPlane(plane, out)) return undefined
    return out.sub(origin)
  }

  showBranch(record: BranchRecord | undefined) {
    clear(this.overlay)
    this.tipHandle = undefined
    if (!record || !this.specimenMesh) { this.dirty = true; return }
    this.overlay.position.copy(this.specimenMesh.position)
    const points = record.points.map(([x, y, z]) => new T.Vector3(x, y, z))
    const curve = new T.CatmullRomCurve3(points)
    const tubeRadius = T.MathUtils.clamp(record.radius * 1.9, this.height * .004, this.height * .03)
    const tube = new T.Mesh(
      new T.TubeGeometry(curve, 24, tubeRadius, 8),
      new T.MeshBasicMaterial({ color: '#f5c86b', transparent: true, opacity: .9, depthTest: false }),
    )
    tube.renderOrder = 50
    const handleRadius = T.MathUtils.clamp(Math.max(record.radius * 3.4, this.height * .024), this.height * .012, this.height * .055)
    const handle = new T.Mesh(
      new T.SphereGeometry(handleRadius, 20, 14),
      new T.MeshBasicMaterial({ color: '#ffd166', depthTest: false }),
    )
    handle.position.set(record.tip[0], record.tip[1], record.tip[2])
    handle.renderOrder = 51
    handle.userData.recordId = record.id
    const baseDot = new T.Mesh(
      new T.SphereGeometry(Math.max(handleRadius * .45, this.height * .008), 14, 10),
      new T.MeshBasicMaterial({ color: '#a6ae83', depthTest: false }),
    )
    baseDot.position.set(record.base[0], record.base[1], record.base[2])
    baseDot.renderOrder = 51
    this.tipHandle = handle
    this.overlay.add(tube, handle, baseDot)
    this.dirty = true
  }

  updateGhost(plant: Plant | undefined, enabled: boolean) {
    if (!enabled || !plant || this.forest) {
      this.ghostGroup.visible = false
      this.dirty = true
      return
    }
    const key = JSON.stringify(plant) + ':' + this.style
    if (key !== this.ghostKey) {
      this.ghostKey = key
      clear(this.ghostGroup)
      const ghost = new T.Mesh(generatePlant(plant, 1, true, this.style), this.ghostMaterial)
      ghost.name = 'Ghost'
      ghost.position.y = this.specimenMesh?.position.y ?? 0
      this.ghostGroup.add(ghost)
    }
    this.ghostGroup.visible = true
    this.dirty = true
  }

  pickPlant(clientX: number, clientY: number, plants: Plant[]) {
    if (!this.forest) return undefined
    const ray = this.pointerRay(clientX, clientY)
    const sphere = new T.Sphere()
    const hit = new T.Vector3()
    const matrix = new T.Matrix4()
    let closest = 150
    let selected: Plant | undefined
    this.world.traverse(object => {
      if (!(object instanceof T.InstancedMesh) || typeof object.userData.specimen !== 'number') return
      const plant = plants[object.userData.specimen]
      if (!plant) return
      if (!object.boundingSphere) object.computeBoundingSphere()
      if (!object.boundingSphere || !ray.intersectsSphere(sphere.copy(object.boundingSphere).applyMatrix4(object.matrixWorld))) return
      if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere()
      if (!object.geometry.boundingSphere) return
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, matrix)
        matrix.premultiply(object.matrixWorld)
        sphere.copy(object.geometry.boundingSphere).applyMatrix4(matrix)
        if (!ray.intersectSphere(sphere, hit)) continue
        const distance = ray.origin.distanceTo(hit)
        if (distance < closest) { closest = distance; selected = plant }
      }
    })
    return selected
  }

  groundPoint(clientX: number, clientY: number) {
    if (this.mode === 'studio') return null
    const ray = this.pointerRay(clientX, clientY)
    const point = new T.Vector3()
    const limit = this.mode === 'forest' ? 105 : 350
    for (let t = .4; t < limit; t += .8) {
      ray.at(t, point)
      if (point.y > this.groundHeight(point.x, point.z)) continue
      let low = t - .8, high = t
      for (let i = 0; i < 8; i++) {
        const mid = (low + high) * .5
        ray.at(mid, point)
        if (point.y > this.groundHeight(point.x, point.z)) low = mid
        else high = mid
      }
      ray.at(high, point)
      if (this.island.visible && Math.hypot(point.x, point.z) > this.radius * .96) return null
      return point
    }
    return null
  }

  showPlacement(point: T.Vector3 | null) {
    this.placementCursor.visible = Boolean(point)
    if (point) this.placementCursor.position.copy(point).y += .04
    this.dirty = true
  }

  plant(plant: Plant, reframe: boolean, leafy: boolean, organ?: Organ) {
    this.forest = false
    this.height = plant.height
    this.radius = Math.max(plant.spread * .61, plant.height * .38)
    if (this.island.visible) this.makeIsland(this.radius, 77241, false)
    if (this.world.visible) this.woodland.configure({ seed: 77241, plants: [], style: this.style, foliage: leafy, populate: false, wooded: false, ground: this.environment.groundTint, density: 0, grass: this.environment.grass })
    clear(this.specimen)
    clear(this.overlay)
    this.tipHandle = undefined
    this.detail = undefined
    this.specimenMesh = undefined
    let specimen: T.Mesh
    const activeMaterial = this.wireframeOn && this.wireframeMaterial ? this.wireframeMaterial : this.foliageMaterial
    if (organ) {
      specimen = new T.Mesh(generateOrgan(organ, plant.seed, this.style), activeMaterial)
    } else {
      this.detail = generatePlantDetailed(plant, 1, leafy, this.style)
      specimen = new T.Mesh(this.detail.geometry, activeMaterial)
    }
    specimen.name = organ?.name ?? plant.name
    specimen.position.y = this.groundHeight(0, 0)
    specimen.castShadow = true
    specimen.receiveShadow = true
    this.specimenMesh = specimen
    this.specimen.add(specimen)
    this.setGrowth(this.growth)
    if (organ) {
      this.height = Math.max(.12, organ.size * 1.4)
      this.radius = Math.max(.14, organ.size * 1.35)
      this.island.visible = false
      this.grid.visible = false
      this.world.visible = false
      this.distantGround.visible = false
      specimen.position.y = 0
    }
    this.applyLight(this.lighting)
    if (reframe) this.frame()
  }

  grove(plants: Plant[], settings: Forest, reframe: boolean, leafy: boolean, manual: Placement[] = []) {
    this.forest = true
    this.radius = 25
    this.height = Math.max(2, ...plants.map(plant => plant.height))
    if (this.world.visible) {
      this.woodland.configure({
        seed: settings.seed, plants, style: this.style, foliage: leafy,
        populate: this.mode === 'forest' && settings.placement !== 'manual', wooded: this.mode === 'forest',
        ground: this.environment.groundTint, density: (settings.source === 'wild' ? settings.population : settings.count) / 50, spacing: settings.spacing,
        canopy: settings.canopy, fungi: settings.fungi, grass: this.environment.grass, variation: settings.variation, coverage: settings.coverage,
      })
    }
    clear(this.specimen)
    for (const item of manual) {
      const specimen = new T.Mesh(generatePlant(item.plant, .34, leafy, this.style), this.foliageMaterial)
      specimen.name = item.plant.name
      specimen.position.set(item.x, this.groundHeight(item.x, item.z), item.z)
      specimen.rotation.y = item.angle
      specimen.castShadow = true
      specimen.receiveShadow = true
      this.specimen.add(specimen)
    }
    this.applyLight(this.lighting)
    if (reframe) this.frame()
  }

  stats() {
    let triangles = 0
    this.specimen.traverse(object => {
      if (object instanceof T.Mesh) triangles += object.geometry.attributes.position.count / 3 * (object instanceof T.InstancedMesh ? object.count : 1)
    })
    return triangles
  }

  async renderImage() {
    const renderer = this.renderer
    const { x: width, y: height } = renderer.getSize(new T.Vector2())
    const ratio = renderer.getPixelRatio()
    const exportRatio = 2048 / Math.max(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * exportRatio)
    canvas.height = Math.round(height * exportRatio)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas image export is unavailable.')

    context.save()
    context.scale(canvas.width, canvas.height)
    const backdrop = context.createRadialGradient(.49, .44, 0, .49, .44, .69)
    backdrop.addColorStop(0, '#354131')
    backdrop.addColorStop(.44, '#222e25')
    backdrop.addColorStop(.76, '#171f1a')
    backdrop.addColorStop(1, '#101713')
    context.fillStyle = backdrop
    context.fillRect(0, 0, 1, 1)
    context.restore()

    try {
      renderer.setDrawingBufferSize(canvas.width, canvas.height, 1)
      this.atmosphere.render(renderer, this.scene, this.camera)
      context.drawImage(renderer.domElement, 0, 0)
    } finally {
      renderer.setDrawingBufferSize(width, height, ratio)
      this.dirty = true
    }
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The PNG could not be encoded.')), 'image/png'))
  }

  async exportObject(format: 'glb' | 'obj') {
    const model = new T.Group()
    model.name = this.forest ? 'Woodland' : 'Plant Specimen'
    if (this.forest) {
      const terrain = this.island.children.find(child => child.name === 'Terrain')
      if (terrain) model.add(terrain.clone())
    }
    const sources = [...this.specimen.children]
    if (this.world.visible && this.forest) this.world.traverse(object => {
      if (object instanceof T.Mesh && (object.name.startsWith('Terrain') || object.name.startsWith('Plant'))) sources.push(object)
    })
    for (const source of sources) {
      if (source instanceof T.InstancedMesh) {
        const matrix = new T.Matrix4()
        for (let i = 0; i < source.count; i++) {
          const specimen = new T.Mesh(source.geometry, source.material)
          specimen.name = `${source.name} ${i + 1}`
          source.getMatrixAt(i, matrix)
          matrix.premultiply(source.matrixWorld).decompose(specimen.position, specimen.quaternion, specimen.scale)
          model.add(specimen)
        }
      } else if (source instanceof T.Mesh) {
        const specimen = source.clone()
        if (this.forest) source.matrixWorld.decompose(specimen.position, specimen.quaternion, specimen.scale)
        else specimen.position.y = 0
        model.add(specimen)
      }
    }
    model.updateMatrixWorld(true)
    if (format === 'obj') {
      const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js')
      return new Blob([new OBJExporter().parse(model)], { type: 'text/plain' })
    }
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
    const data = await new GLTFExporter().parseAsync(model, { binary: true })
    if (!(data instanceof ArrayBuffer)) throw new Error('The GLB could not be encoded.')
    return new Blob([data], { type: 'model/gltf-binary' })
  }
}

let thumbnailRenderer: T.WebGLRenderer | undefined

export function thumbnail(plant: Plant) {
  thumbnailRenderer ??= new T.WebGLRenderer({ alpha: true, antialias: true })
  const renderer = thumbnailRenderer
  renderer.setSize(216, 192)
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.23
  const scene = new T.Scene()
  const mesh = new T.Mesh(generatePlant(plant, .52), material)
  scene.add(mesh, new T.HemisphereLight('#f2f5dd', '#786950', 2.1))
  const light = new T.DirectionalLight('#fff4ce', 3.2)
  light.position.set(-3, 6, 4)
  scene.add(light)
  const box = new T.Box3().setFromObject(mesh)
  const center = box.getCenter(new T.Vector3())
  const size = box.getSize(new T.Vector3())
  const view = Math.max(size.y * 1.14, Math.max(size.x, size.z) * .92)
  const aspect = 216 / 192
  const camera = new T.OrthographicCamera(-view / 2 * aspect, view / 2 * aspect, view / 2, -view / 2, .01, 100)
  camera.position.copy(center).add(new T.Vector3(6, 2.8, 12))
  camera.lookAt(center)
  renderer.render(scene, camera)
  const image = renderer.domElement.toDataURL('image/webp', .88)
  mesh.geometry.dispose()
  return image
}
