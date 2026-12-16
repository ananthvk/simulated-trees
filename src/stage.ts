import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { generateOrgan, generatePlant, generatePlantDetailed, generateTerrain, growthOf, terrainHeight } from './plants'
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

export interface ParamHandleHit {
  kind: 'top' | 'crown' | 'trunk' | 'size'
  point: [number, number, number]
  startValue: number
  axis: [number, number]
  ratio: number
}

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
  private distanceFog = new T.Fog(0xffffff, 280, 440)
  private fogColorTmp = new T.Color()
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
  private ghostWireMaterial = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .35, depthWrite: false, wireframe: true })
  private ghostMesh: T.Mesh | undefined
  private ghostKey = ''
  private detail: PlantDetail | undefined
  private specimenMesh: T.Mesh | undefined
  private tipHandle: T.Mesh | undefined
  private growth = 1
  private previewDetail = 1
  private spreadVal = 1
  private trunkVal = .2
  private rawHeight = 1
  private rawSpread = 1
  private rawTrunk = .2
  private rawSize = 1
  private handlesGroup = new T.Group()
  private highlightGroup = new T.Group()
  private envGroup = new T.Group()
  private neighborGroup = new T.Group()
  private neighborKey = ''
  private witnessGroup = new T.Group()
  private witnessOn = false
  private buds: T.Mesh[] = []
  private paramHandles: T.Mesh[] = []
  private rings: { mat: T.LineBasicMaterial; threshold: number }[] = []
  private budMaterial = new T.MeshBasicMaterial({ color: '#ffe3a3', transparent: true, opacity: .75, depthTest: false })
  private topMaterial = new T.MeshBasicMaterial({ color: '#ffd166', depthTest: false })
  private crownMaterial = new T.MeshBasicMaterial({ color: '#8ecae6', depthTest: false })
  private trunkMaterial = new T.MeshBasicMaterial({ color: '#e8b07a', depthTest: false })
  private sizeMaterial = new T.MeshBasicMaterial({ color: '#a6e08a', depthTest: false })
  private highlightMaterial = new T.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: .5, depthTest: false })
  private envMaterial = new T.MeshStandardMaterial({ color: '#6c5138', roughness: 1 })
  private witnessMaterial = new T.MeshStandardMaterial({ color: '#cfc4ae', roughness: .9 })

  constructor(host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    this.renderer.setClearColor(0x000000, 0)
    this.scene.fog = this.distanceFog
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
    this.witnessGroup.visible = false
    this.buildWitness()
    this.scene.add(this.distantGround, this.world, this.specimen, this.ghostGroup, this.overlay, this.highlightGroup, this.handlesGroup, this.envGroup, this.neighborGroup, this.witnessGroup, this.island, this.grid, this.sun, this.sun.target, this.sky, fill, this.placementCursor)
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
        if (this.buds.length) {
          const pulse = 1 + .22 * Math.sin(time / 280)
          for (const bud of this.buds) if (bud.visible) bud.scale.setScalar(pulse)
        }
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
    // Endpoint distance fog: the horizon (430 units) always dissolves into haze,
    // with the Volumetric fog slider pulling the fog wall closer.
    const fogAmt = this.environment.fog / 100
    this.distanceFog.near = T.MathUtils.lerp(280, 45, fogAmt)
    this.distanceFog.far = T.MathUtils.lerp(440, 300, fogAmt)
    this.distanceFog.color.set(this.environment.skyTint).lerp(this.fogColorTmp.set(this.environment.groundTint), .45)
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
    const distance = Math.max(this.height * 2.6, this.spreadVal * 2.1, .8)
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
    // Tree rings: each ring lights up when the growth timeline passes its life stage.
    this.rings = []
    const fractions = [.18, .36, .54, .72, .9]
    const thresholds = [.12, .3, .5, .7, .88]
    fractions.forEach((fraction, index) => {
      const mat = new T.LineBasicMaterial({ color: '#a6ae83', transparent: true, opacity: .18, depthWrite: false })
      this.rings.push({ mat, threshold: thresholds[index] })
      const geometry = new T.BufferGeometry().setFromPoints(Array.from({ length: 121 }, (_, i) => {
        const a = i / 120 * Math.PI * 2
        const x = Math.sin(a) * radius * fraction
        const z = Math.cos(a) * radius * fraction
        return new T.Vector3(x, terrainHeight(x, z, radius) + radius * .008 + .02, z)
      }))
      this.grid.add(new T.Line(geometry, mat))
    })
    const ticks: T.Vector3[] = []
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2
      const end = i % 18 === 0 ? .97 : i % 6 === 0 ? .94 : .92
      for (const r of [.9, end]) {
        const x = Math.sin(a) * radius * r
        const z = Math.cos(a) * radius * r
        ticks.push(new T.Vector3(x, terrainHeight(x, z, radius) + radius * .008 + .02, z))
      }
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
    if (mode === 'studio') { this.foliageMaterial.wireframe = false; this.foliageMaterial.needsUpdate = true }
    const tilt = -((environment.slope ?? 0) / 100) * .14
    this.island.rotation.z = tilt
    this.grid.rotation.z = tilt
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
    for (const ring of this.rings) {
      const lit = this.growth >= ring.threshold
      ring.mat.opacity = lit ? .9 : .18
      ring.mat.color.set(lit ? '#d3e58f' : '#a6ae83')
    }
    for (const bud of this.buds) bud.visible = (bud.userData.born as number) <= this.growth + .02
    this.dirty = true
  }

  getGrowth() {
    return this.growth
  }

  setWireframe(enabled: boolean) {
    this.wireframeOn = enabled
    // Forest plants are instanced meshes sharing foliageMaterial; the studio specimen swaps to a clone instead.
    this.foliageMaterial.wireframe = enabled && this.forest
    this.foliageMaterial.needsUpdate = true
    if (this.specimenMesh && this.wireframeMaterial && !this.forest) {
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

  updateGhost(plant: Plant | undefined, enabled: boolean, wireframe = false) {
    if (!enabled || !plant || this.forest) {
      this.ghostGroup.visible = false
      this.dirty = true
      return
    }
    const key = JSON.stringify(plant) + ':' + this.style
    if (key !== this.ghostKey) {
      this.ghostKey = key
      clear(this.ghostGroup)
      const ghost = new T.Mesh(generatePlant(plant, 1, true, this.style), wireframe ? this.ghostWireMaterial : this.ghostMaterial)
      ghost.name = 'Ghost'
      ghost.position.y = this.specimenMesh?.position.y ?? 0
      this.ghostGroup.add(ghost)
      this.ghostMesh = ghost
    } else if (this.ghostMesh) {
      this.ghostMesh.material = wireframe ? this.ghostWireMaterial : this.ghostMaterial
      this.ghostMesh.position.y = this.specimenMesh?.position.y ?? 0
    }
    this.ghostGroup.visible = true
    this.dirty = true
  }

  private buildWitness() {
    // A 1.7 m human, built from primitives: the scale reference you feel in your body.
    const part = (geo: T.BufferGeometry, x: number, y: number, z: number, rz = 0) => {
      const mesh = new T.Mesh(geo, this.witnessMaterial)
      mesh.position.set(x, y, z)
      mesh.rotation.z = rz
      mesh.castShadow = true
      this.witnessGroup.add(mesh)
    }
    part(new T.CylinderGeometry(.055, .07, .82, 8), -.1, .41, 0)
    part(new T.CylinderGeometry(.055, .07, .82, 8), .1, .41, 0)
    part(new T.CylinderGeometry(.13, .16, .62, 10), 0, 1.13, 0)
    part(new T.SphereGeometry(.115, 14, 10), 0, 1.58, 0)
    part(new T.CylinderGeometry(.04, .045, .58, 7), -.22, 1.12, 0, .18)
    part(new T.CylinderGeometry(.04, .045, .58, 7), .22, 1.12, 0, -.18)
  }

  setWitness(enabled: boolean) {
    this.witnessOn = enabled
    this.witnessGroup.visible = enabled && !this.forest
    this.dirty = true
  }

  setPreviewDetail(detail: number) {
    this.previewDetail = detail
    this.dirty = true
  }

  setHandlesVisible(enabled: boolean) {
    this.handlesGroup.visible = enabled
    this.dirty = true
  }

  private rebuildHandles() {
    clear(this.handlesGroup)
    this.buds = []
    this.paramHandles = []
    if (!this.detail || !this.specimenMesh || this.forest) return
    this.handlesGroup.position.copy(this.specimenMesh.position)
    const h = Math.max(.05, this.height)
    for (const record of this.detail.branches) {
      if (record.index < 0) continue
      const radius = T.MathUtils.clamp(Math.max(record.radius * 1.7, h * .013), h * .004, h * .016)
      const bud = new T.Mesh(new T.SphereGeometry(radius, 12, 9), this.budMaterial)
      bud.position.set(record.tip[0], record.tip[1], record.tip[2])
      bud.renderOrder = 60
      bud.userData.branchId = record.id
      bud.userData.born = record.born
      bud.visible = record.born <= this.growth + .02
      this.buds.push(bud)
      this.handlesGroup.add(bud)
    }
    const records = this.detail.branches
    const top = records.reduce((a, b) => (b.tip[1] > a.tip[1] ? b : a), records[0])
    const crown = records.reduce((a, b) => (Math.hypot(b.tip[0], b.tip[2]) > Math.hypot(a.tip[0], a.tip[2]) ? b : a), records[0])
    const trunk = records.find(record => record.id === 'trunk')
    const handleRadius = T.MathUtils.clamp(h * .02, .01, h * .045)
    const addParam = (kind: ParamHandleHit['kind'], point: [number, number, number], mat: T.Material, axis: [number, number], ratio: number) => {
      const handle = new T.Mesh(new T.SphereGeometry(handleRadius, 16, 12), mat)
      handle.position.set(point[0], point[1], point[2])
      handle.renderOrder = 61
      handle.userData.kind = kind
      handle.userData.point = point
      handle.userData.axis = axis
      handle.userData.ratio = ratio
      this.paramHandles.push(handle)
      this.handlesGroup.add(handle)
    }
    if (top) addParam('top', top.tip, this.topMaterial, [top.base[0], top.base[2]], 1)
    if (crown) addParam('crown', crown.tip, this.crownMaterial, [0, 0], 1)
    if (trunk) {
      const axisPoint = trunk.points[Math.min(3, trunk.points.length - 1)]
      const toward = new T.Vector3(.59, 0, .8).normalize()
      const point: [number, number, number] = [
        axisPoint[0] + toward.x * trunk.radius,
        axisPoint[1],
        axisPoint[2] + toward.z * trunk.radius,
      ]
      addParam('trunk', point, this.trunkMaterial, [axisPoint[0], axisPoint[2]], trunk.radius / Math.max(.001, this.trunkVal))
    }
    const basePoint = records[0].base
    const towardSize = new T.Vector3(.59, 0, .8).normalize()
    const sizePoint: [number, number, number] = [
      basePoint[0] + towardSize.x * (this.spreadVal * .16 + h * .02),
      basePoint[1] + h * .02,
      basePoint[2] + towardSize.z * (this.spreadVal * .16 + h * .02),
    ]
    addParam('size', sizePoint, this.sizeMaterial, [0, 0], 1)
  }

  pickBud(clientX: number, clientY: number): BranchRecord | undefined {
    if (!this.buds.length || this.forest || !this.handlesGroup.visible) return undefined
    const hits = this.pointerCaster(clientX, clientY).intersectObjects(this.buds, false)
    const hit = hits.find(item => item.object.visible)
    if (!hit) return undefined
    return this.branchById(hit.object.userData.branchId as string)
  }

  pickParamHandle(clientX: number, clientY: number): ParamHandleHit | undefined {
    if (!this.paramHandles.length || this.forest || !this.handlesGroup.visible) return undefined
    const hits = this.pointerCaster(clientX, clientY).intersectObjects(this.paramHandles, false)
    const hit = hits.find(item => item.object.visible)
    if (!hit) return undefined
    const kind = hit.object.userData.kind as ParamHandleHit['kind']
    return {
      kind,
      point: hit.object.userData.point,
      startValue: kind === 'top' ? this.rawHeight : kind === 'crown' ? this.rawSpread : kind === 'size' ? this.rawSize : this.rawTrunk,
      axis: hit.object.userData.axis,
      ratio: hit.object.userData.ratio,
    }
  }

  dragLocalPoint(clientX: number, clientY: number, local: [number, number, number]): T.Vector3 | undefined {
    const origin = this.specimenMesh?.position ?? new T.Vector3()
    const world = new T.Vector3(local[0], local[1], local[2]).add(origin)
    const normal = new T.Vector3()
    this.camera.getWorldDirection(normal)
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, world)
    const out = new T.Vector3()
    if (!this.pointerRay(clientX, clientY).intersectPlane(plane, out)) return undefined
    return out.sub(origin)
  }

  showHighlight(records: BranchRecord[]) {
    clear(this.highlightGroup)
    if (!records.length || !this.specimenMesh) { this.dirty = true; return }
    this.highlightGroup.position.copy(this.specimenMesh.position)
    for (const record of records) {
      const points = record.points.map(([x, y, z]) => new T.Vector3(x, y, z))
      const tube = new T.Mesh(
        new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, Math.max(record.radius * 1.7, this.height * .006), 7),
        this.highlightMaterial,
      )
      tube.renderOrder = 55
      this.highlightGroup.add(tube)
    }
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
    const sizeMul = plant.size ?? 1
    this.rawHeight = plant.height
    this.rawSpread = plant.spread
    this.rawTrunk = plant.trunk
    this.rawSize = sizeMul
    this.height = plant.height * sizeMul
    this.spreadVal = plant.spread * sizeMul
    this.trunkVal = plant.trunk * sizeMul
    this.radius = Math.max(this.spreadVal * .61, this.height * .38)
    if (this.island.visible) this.makeIsland(this.radius, 77241, false)
    if (this.world.visible) this.woodland.configure({ seed: 77241, plants: [], style: this.style, foliage: leafy, populate: false, wooded: false, ground: this.environment.groundTint, density: 0, grass: this.environment.grass })
    clear(this.specimen)
    clear(this.overlay)
    clear(this.highlightGroup)
    clear(this.envGroup)
    this.tipHandle = undefined
    this.detail = undefined
    this.specimenMesh = undefined
    let specimen: T.Mesh
    const activeMaterial = this.wireframeOn && this.wireframeMaterial ? this.wireframeMaterial : this.foliageMaterial
    // A neighbor tree opposite the sun shades the specimen; the generator reshapes growth away from it.
    const neighborOn = !organ && (this.environment.neighbor ?? false)
    const az = T.MathUtils.degToRad(this.lighting.azimuth)
    const shadeDir: [number, number] = [-Math.sin(az), -Math.cos(az)]
    const genPlant: Plant = neighborOn
      ? { ...plant, env: { shade: shadeDir, strength: ((this.environment.shade ?? 55) / 100) * .85 } }
      : plant
    if (organ) {
      specimen = new T.Mesh(generateOrgan(organ, plant.seed, this.style), activeMaterial)
    } else {
      this.detail = generatePlantDetailed(genPlant, this.previewDetail, leafy, this.style)
      specimen = new T.Mesh(this.detail.geometry, activeMaterial)
    }
    specimen.name = organ?.name ?? plant.name
    specimen.position.y = this.groundHeight(0, 0)
    specimen.castShadow = true
    specimen.receiveShadow = true
    this.specimenMesh = specimen
    this.specimen.add(specimen)
    this.setGrowth(this.growth)
    if (!organ) {
      this.envGroup.position.copy(specimen.position)
      if (growthOf(plant).architecture === 'Vine') {
        // A vine negotiates with a support: pole and rungs at the center it helixes around.
        const pole = new T.Mesh(new T.CylinderGeometry(plant.spread * .03, plant.spread * .045, plant.height * 1.05, 7), this.envMaterial)
        pole.position.y = plant.height * .52
        pole.castShadow = true
        this.envGroup.add(pole)
        for (const [fraction, turn] of [[.38, 0], [.66, .7], [.92, 1.9]] as const) {
          const rung = new T.Mesh(new T.CylinderGeometry(plant.spread * .016, plant.spread * .016, plant.spread * .62, 6), this.envMaterial)
          rung.rotation.z = Math.PI / 2
          rung.rotation.y = turn
          rung.position.y = plant.height * fraction
          rung.castShadow = true
          this.envGroup.add(rung)
        }
      }
      const wx = this.radius * .62
      const wz = this.radius * .3
      this.witnessGroup.position.set(wx, this.groundHeight(wx, wz), wz)
      this.witnessGroup.visible = this.witnessOn
      if (neighborOn) {
        const nKey = `${this.style}:${Math.round(this.radius * 2)}:${Math.round(this.height)}`
        if (nKey !== this.neighborKey) {
          this.neighborKey = nKey
          clear(this.neighborGroup)
          const nh = Math.max(plant.height * 1.3, this.radius * 1.9)
          const neighborPlant: Plant = {
            form: 'oak', name: 'Neighbor', seed: 777, height: nh, spread: nh * .55, branches: 11,
            density: 80, trunk: nh * .045, leaf: '#4c6b3c', bark: '#5d4630',
            growth: { ...growthOf({ form: 'oak' } as Plant), architecture: 'Tree', tiers: 5 },
          }
          const mesh = new T.Mesh(generatePlant(neighborPlant, .45, true, 'poly'), this.foliageMaterial)
          mesh.castShadow = true
          mesh.receiveShadow = true
          this.neighborGroup.add(mesh)
        }
        const dist = this.radius * 1.25 + plant.height * .3
        const nx = shadeDir[0] * dist
        const nz = shadeDir[1] * dist
        this.neighborGroup.position.set(nx, this.groundHeight(nx, nz), nz)
      }
      this.neighborGroup.visible = neighborOn
      this.rebuildHandles()
    } else {
      this.witnessGroup.visible = false
    }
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
    this.witnessGroup.visible = false
    this.neighborGroup.visible = false
    clear(this.envGroup)
    clear(this.handlesGroup)
    clear(this.highlightGroup)
    this.buds = []
    this.paramHandles = []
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
    const add = (root: T.Object3D) => root.traverse(object => {
      if (object instanceof T.Mesh) triangles += object.geometry.attributes.position.count / 3 * (object instanceof T.InstancedMesh ? object.count : 1)
    })
    add(this.specimen)
    if (this.forest) add(this.world)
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
    const themed = getComputedStyle(document.documentElement)
    const sceneVar = (name: string, fallback: string) => themed.getPropertyValue(name).trim() || fallback
    const backdrop = context.createRadialGradient(.49, .44, 0, .49, .44, .69)
    backdrop.addColorStop(0, sceneVar('--scene-0', '#354131'))
    backdrop.addColorStop(.55, sceneVar('--scene-1', '#222e25'))
    backdrop.addColorStop(1, sceneVar('--scene-2', '#101713'))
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

  async renderGrowthStrip() {
    const previous = this.growth
    const stages = [.18, .45, .72, 1]
    const cell = 512
    const canvas = document.createElement('canvas')
    canvas.width = cell * stages.length
    canvas.height = cell
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is unavailable.')
    const themed = getComputedStyle(document.documentElement)
    const sceneVar = (name: string, fallback: string) => themed.getPropertyValue(name).trim() || fallback
    const backdrop = context.createRadialGradient(cell * stages.length / 2, cell * .44, 0, cell * stages.length / 2, cell * .44, cell * 1.6)
    backdrop.addColorStop(0, sceneVar('--scene-0', '#354131'))
    backdrop.addColorStop(.6, sceneVar('--scene-1', '#1d261e'))
    backdrop.addColorStop(1, sceneVar('--scene-2', '#101713'))
    context.fillStyle = backdrop
    context.fillRect(0, 0, canvas.width, canvas.height)
    try {
      for (let i = 0; i < stages.length; i++) {
        this.setGrowth(stages[i])
        const blob = await this.renderImage()
        const bitmap = await createImageBitmap(blob)
        const scale = Math.max(cell / bitmap.width, cell / bitmap.height)
        const w = bitmap.width * scale
        const h = bitmap.height * scale
        context.drawImage(bitmap, i * cell + (cell - w) / 2, (cell - h) / 2, w, h)
        bitmap.close()
      }
    } finally {
      this.setGrowth(previous)
    }
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The growth strip could not be encoded.')), 'image/png'))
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
