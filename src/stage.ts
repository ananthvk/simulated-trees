import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { generatePlant, generateTerrain, random, species, terrainHeight } from './plants'
import type { Plant, RenderStyle } from './plants'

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

export interface Forest {
  seed: number
  count: number
  radius: number
  variation: number
  placement: 'even' | 'random'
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
    this.scene.add(this.specimen, this.island, this.grid, this.sun, this.sun.target, this.sky, fill)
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

    this.renderer.setAnimationLoop(() => {
      this.controls.update()
      if (this.dirty) {
        this.renderer.render(this.scene, this.camera)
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
    this.sun.intensity = lighting.intensity
    this.sun.color.set(lighting.tone)
    this.sky.intensity = lighting.ambient
    const polar = T.MathUtils.degToRad(90 - lighting.elevation)
    const azimuth = T.MathUtils.degToRad(lighting.azimuth)
    const target = this.height * .30
    this.sun.target.position.set(0, target, 0)
    this.sun.position.setFromSphericalCoords(Math.max(12, this.radius * 2.9), polar, azimuth)
    this.sun.position.y += target
    const extent = this.radius * 1.55 + this.height * .48
    const shadowCam = this.sun.shadow.camera
    shadowCam.left = -extent
    shadowCam.right = extent
    shadowCam.top = extent
    shadowCam.bottom = -extent
    shadowCam.far = extent * 5 + 20
    shadowCam.updateProjectionMatrix()
    this.sun.castShadow = lighting.shadows
    this.invalidate()
  }

  showGrid(enabled: boolean) {
    this.grid.visible = enabled
    this.dirty = true
  }

  setOrbit(enabled: boolean) {
    this.controls.autoRotate = enabled
  }

  frame() {
    const y = this.forest ? this.height * .23 : this.height * .48
    this.controls.target.set(0, y, 0)
    const distance = Math.max(this.height * 2.95, this.radius * (this.forest ? 4.18 : 4.12))
    const angle = this.forest ? .56 : .22
    const direction = new T.Vector3(.59, angle, .80).normalize()
    if (this.forest) direction.set(.56, .69, .73).normalize()
    this.camera.position.copy(direction.multiplyScalar(distance)).add(this.controls.target)
    this.controls.minDistance = Math.max(.6, this.radius * .39)
    this.controls.maxDistance = distance * 3
    this.controls.update()
    this.dirty = true
  }

  private makeIsland(radius: number, seed: number, forest: boolean) {
    const key = `${radius}:${seed}:${forest}:${this.style}`
    if (this.islandKey === key) return
    this.islandKey = key
    this.shadow.removeFromParent()
    clear(this.island)
    const terrain = new T.Mesh(generateTerrain(radius, seed, forest, this.style), material)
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
    this.renderer.toneMappingExposure = style === 'realistic' ? 1.02 : 1.10
    this.sun.shadow.normalBias = style === 'realistic' ? .021 : .036
    this.sun.shadow.intensity = style === 'realistic' ? .69 : .82
  }

  plant(plant: Plant, reframe: boolean, leafy: boolean) {
    this.forest = false
    this.height = plant.height
    this.radius = Math.max(plant.spread * .61, plant.height * .38)
    this.makeIsland(this.radius, 77241, false)
    clear(this.specimen)
    const specimen = new T.Mesh(generatePlant(plant, 1, leafy, this.style), material)
    specimen.name = plant.name
    specimen.position.y = terrainHeight(0, 0, this.radius)
    specimen.castShadow = true
    specimen.receiveShadow = true
    this.specimen.add(specimen)
    this.applyLight(this.lighting)
    if (reframe) this.frame()
  }

  grove(plants: Plant[], settings: Forest, reframe: boolean, leafy: boolean) {
    this.forest = true
    this.radius = settings.radius
    this.height = Math.max(2, ...plants.map(plant => plant.height))
    this.makeIsland(this.radius, settings.seed, true)
    clear(this.specimen)
    let varieties = 0
    if (plants.length) {
      const rng = random(settings.seed)
      const rotation = rng() * Math.PI * 2
      const placements: T.Matrix4[][] = plants.map(() => [])
      const spread = Math.min(settings.radius * .87, settings.radius - 1.1)
      const scattered = settings.placement === 'random'
      for (let i = 0; i < settings.count; i++) {
        const a = scattered ? rng() * Math.PI * 2 : i * 2.399963 + rotation + (rng() - .5) * .44
        const r = scattered ? Math.sqrt(rng()) * spread
          : Math.sqrt((i + .55) / settings.count) * spread * (.89 + rng() * .14)
        const x = Math.cos(a) * r, z = Math.sin(a) * r
        const type = scattered ? Math.floor(rng() * plants.length) : i % plants.length
        const plant = plants[type]
        const scale = (species[plant.form].type === 'Tree' ? .63 : .93) * (1 + (rng() - .5) * settings.variation * .019)
        const placement = new T.Object3D()
        placement.position.set(x, terrainHeight(x, z, settings.radius), z)
        placement.rotation.y = rng() * Math.PI * 2
        placement.scale.setScalar(scale)
        placement.updateMatrix()
        placements[type].push(placement.matrix)
      }
      const cost = placements.reduce((sum, matrices, i) => {
        const plant = plants[i]
        if (species[plant.form].type !== 'Tree') return sum
        return sum + matrices.length * plant.branches * (plant.density + 25) * (this.style === 'realistic' ? 220 : 125)
      }, 0)
      const detail = Math.max(.06, Math.min(.40, 2_800_000 / cost))
      for (const [i, matrices] of placements.entries()) {
        if (!matrices.length) continue
        varieties++
        const batch = new T.InstancedMesh(generatePlant(plants[i], detail, leafy, this.style), material, matrices.length)
        batch.name = plants[i].name
        matrices.forEach((matrix, j) => batch.setMatrixAt(j, matrix))
        batch.castShadow = true
        batch.receiveShadow = true
        this.specimen.add(batch)
      }
    }
    this.applyLight(this.lighting)
    if (reframe) this.frame()
    return varieties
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
      renderer.render(this.scene, this.camera)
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
    model.name = this.forest ? 'Forest Plot' : 'Plant Specimen'
    if (this.forest) {
      const terrain = this.island.children.find(child => child.name === 'Terrain')
      if (terrain) model.add(terrain.clone())
    }
    for (const source of this.specimen.children) {
      if (source instanceof T.InstancedMesh) {
        const matrix = new T.Matrix4()
        for (let i = 0; i < source.count; i++) {
          const specimen = new T.Mesh(source.geometry, source.material)
          specimen.name = `${source.name} ${i + 1}`
          source.getMatrixAt(i, matrix)
          matrix.decompose(specimen.position, specimen.quaternion, specimen.scale)
          model.add(specimen)
        }
      } else if (source instanceof T.Mesh) {
        const specimen = source.clone()
        specimen.position.y = 0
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

export function thumbnail(plant: Plant, backdrop: string) {
  thumbnailRenderer ??= new T.WebGLRenderer({ alpha: true, antialias: true })
  const renderer = thumbnailRenderer
  renderer.setSize(242, 170)
  renderer.setClearColor(new T.Color(backdrop), 1)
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
  const aspect = 242 / 170
  const camera = new T.OrthographicCamera(-view / 2 * aspect, view / 2 * aspect, view / 2, -view / 2, .01, 100)
  camera.position.copy(center).add(new T.Vector3(6, 2.8, 12))
  camera.lookAt(center)
  renderer.render(scene, camera)
  const image = renderer.domElement.toDataURL('image/webp', .88)
  mesh.geometry.dispose()
  return image
}
