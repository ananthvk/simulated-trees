import * as T from 'three'

export const skyPresets = ['Studio', 'Daylight', 'Dawn', 'Overcast', 'Night'] as const
export type SkyPreset = typeof skyPresets[number]

export interface AtmosphereSettings {
  sky: SkyPreset
  tint: string
  fog: number
  wind: number
  wildlife: boolean
  sun?: T.Vector3
}

const skyPalettes: Record<SkyPreset, [string, string, string, string, number, number]> = {
  Studio: ['#182029', '#647179', '#182324', '#e7efee', 0, 0],
  Daylight: ['#3979be', '#c4e4f1', '#94a88f', '#fff4d5', .46, 1],
  Dawn: ['#634d83', '#ffc68b', '#9d8472', '#ffe3ac', .53, 1],
  Overcast: ['#8c9ca7', '#d6dcda', '#85917e', '#f5ede0', .79, .20],
  Night: ['#111d3d', '#42556c', '#283241', '#cadbff', .25, .41],
}

const noise = `
float hash(vec2 a) {
  vec3 p = fract(vec3(a.xyx) * .1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
    mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}`

const skyVertex = `
varying vec3 direction;
void main() {
  direction = position;
  vec4 view = viewMatrix * vec4(cameraPosition + position, 1.);
  vec4 clip = projectionMatrix * view;
  gl_Position = clip.xyww;
}`
const skyFragment = `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 ground;
uniform vec3 sunlight;
uniform vec3 sunDirection;
uniform vec3 tint;
uniform float clouds;
uniform float glow;
uniform float night;
uniform float skyTime;
varying vec3 direction;
${noise}
float cloud(vec2 p) {
  return noise(p) * .56 + noise(p * 2.04 + 13.2) * .25 +
    noise(p * 4.08 - 6.2) * .13 + noise(p * 8.24) * .06;
}
void main() {
  vec3 ray = normalize(direction);
  float altitude = max(0., ray.y);
  vec3 color = mix(horizon, zenith, pow(altitude, .54));
  color = mix(color, ground, smoothstep(.02, .56, -ray.y));
  float towardSun = max(0., dot(ray, sunDirection));
  color += sunlight * pow(towardSun, 22.) * glow * .20;
  color += sunlight * pow(towardSun, 160.) * glow * .42;
  color += sunlight * smoothstep(.99976, .99991, towardSun) * glow * 5.5;
  if (clouds > 0. && ray.y > -.015) {
    vec2 p = ray.xz / max(.075, ray.y + .11) * 2.4;
    p += vec2(skyTime * .009, -skyTime * .004);
    float value = cloud(p);
    float shadow = cloud(p + sunDirection.xz * .21);
    float wisps = smoothstep(.69 - clouds * .38, .83 - clouds * .32, value);
    vec3 cloudColor = mix(horizon * .79, sunlight * 1.06, clamp(.26 + (value - shadow) * 4., 0., 1.));
    color = mix(color, cloudColor, wisps * (.84 - night * .43) * smoothstep(0., .11, ray.y));
  }
  if (night > .1 && ray.y > .01) {
    vec2 field = vec2(atan(ray.z, ray.x) / 6.283185, asin(ray.y) / 3.14159) * vec2(392., 248.);
    float star = hash(floor(field));
    vec2 pos = fract(field) - .5;
    color += vec3(.80, .86, 1.) * (1. - smoothstep(.012, .082, length(pos))) * smoothstep(.981, .997, star) * night * 1.2;
  }
  gl_FragColor = vec4(color * tint, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const fogFragment = `
uniform sampler2D sceneTexture;
uniform sampler2D sceneDepth;
uniform mat4 inverseProjection;
uniform mat4 cameraWorld;
uniform vec3 sunDirection;
uniform vec3 fogColor;
uniform vec3 sunlight;
uniform float density;
uniform float fogTime;
varying vec2 screenUV;
${noise}
void main() {
  vec4 linearScene = texture2D(sceneTexture, screenUV);
  float depth = texture2D(sceneDepth, screenUV).x;
  vec4 view = inverseProjection * vec4(screenUV * 2. - 1., depth * 2. - 1., 1.);
  vec3 hit = (cameraWorld * vec4(view.xyz / view.w, 1.)).xyz;
  vec3 eye = cameraWorld[3].xyz;
  vec3 offset = hit - eye;
  float distanceToSurface = length(offset);
  float limit = min(distanceToSurface, 195.);
  vec3 ray = offset / max(.001, distanceToSurface);
  const float steps = 16.;
  float stepLength = limit / steps;
  float extinction = 1.;
  vec3 scattered = vec3(0.);
  float phase = .22 + .62 * pow(max(0., dot(ray, sunDirection)), 5.);
  float jitter = hash(gl_FragCoord.xy);
  for (float i = 0.; i < steps; i++) {
    vec3 p = eye + ray * ((i + jitter) * stepLength);
    float band = .65 + noise(p.xz * .057 + vec2(fogTime * .036, 0.)) * .58;
    float canopyMist = .56 + .44 * exp(-max(p.y - 2., 0.) * .046);
    float localDensity = density * band * canopyMist;
    float transmission = exp(-localDensity * stepLength);
    vec2 canopy = p.xz + sunDirection.xz * max(0., 9.5 - p.y) / max(.14, sunDirection.y);
    float shaft = smoothstep(.48, .76, noise(canopy * .15 + 7.));
    vec3 incoming = fogColor + sunlight * shaft * phase * .94;
    scattered += extinction * (1. - transmission) * incoming;
    extinction *= transmission;
  }
  gl_FragColor = vec4(linearScene.rgb * extinction + scattered, depth < .999999 ? linearScene.a : max(linearScene.a, 1. - extinction));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

interface Creature {
  root: T.Group
  left: T.Mesh
  right: T.Mesh
  age: number
  slot: number
  butterfly: boolean
}

function wing(geometry: T.BufferGeometry, color: T.ColorRepresentation, accent: T.ColorRepresentation) {
  const points = geometry.getAttribute('position')
  const colors: number[] = []
  const a = new T.Color(color), b = new T.Color(accent)
  for (let i = 0; i < points.count; i++) {
    const shade = a.clone().lerp(b, T.MathUtils.clamp(Math.abs(points.getX(i)) * 1.5, 0, 1))
    colors.push(shade.r, shade.g, shade.b)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

function makeCreature(index: number, butterfly: boolean): Creature {
  const positions = butterfly
    ? [.0,0,-.03, .17,0,-.19, .24,0,.025, 0,0,-.03, .24,0,.025, .13,0,.055, 0,0,.046, .13,0,.055, .15,0,.18, 0,0,.046, .15,0,.18, .049,0,.154]
    : [0,0,-.18, .45,0,-.38, 1.05,0,-.21, 0,0,-.18, 1.05,0,-.21, .58,0,.11, 0,0,-.18, .58,0,.11, 0,0,.28]
  const color = butterfly ? ['#efbb59', '#ef8d32', '#80bbef', '#f3c1ab'][index % 4] : '#e9ded0'
  const accent = butterfly ? ['#d88334', '#9c5324', '#3d69a9', '#d1799a'][index % 4] : '#3c352d'
  const outline = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const geometry = wing(outline, color, accent)
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .73, emissive: color, emissiveIntensity: butterfly ? .16 : .045 })
  const left = new T.Mesh(geometry, material)
  const right = new T.Mesh(geometry, material)
  right.scale.x = -1
  const body = new T.Mesh(
    new T.CapsuleGeometry(butterfly ? .024 : .105, butterfly ? .093 : .37, 3, 8),
    new T.MeshStandardMaterial({ color: butterfly ? '#292221' : '#58514a', emissive: '#342b26', emissiveIntensity: .2 }),
  )
  body.rotation.x = Math.PI * .5
  const root = new T.Group()
  root.name = butterfly ? 'Butterfly' : 'Bird'
  root.add(left, right, body)
  return { root, left, right, age: index * 1.618, slot: index, butterfly }
}

function wildlifeCell(slot: number, origin: number, size: number) {
  const first = origin - Math.floor(size / 2)
  return first + ((slot - first) % size + size) % size
}

export class Atmosphere {
  private seconds = { value: 0 }
  private wind = { value: .27 }
  private sunDirection = new T.Vector3(-.28, .55, -.76).normalize()
  private skyMesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  private fauna = new T.Group()
  private creatures: Creature[]
  private resolution = new T.Vector2()
  private fogCamera = new T.Camera()
  private fogScene = new T.Scene()
  private target?: T.WebGLRenderTarget
  private sky: SkyPreset = 'Studio'
  private amount = 0

  constructor(scene: T.Scene) {
    this.skyMesh = new T.Mesh(new T.SphereGeometry(1, 40, 26), new T.ShaderMaterial({
      uniforms: {
        zenith: { value: new T.Color() }, horizon: { value: new T.Color() }, ground: { value: new T.Color() },
        sunlight: { value: new T.Color() }, sunDirection: { value: this.sunDirection }, tint: { value: new T.Color() },
        clouds: { value: 0 }, glow: { value: 0 }, night: { value: 0 }, skyTime: this.seconds,
      },
      vertexShader: skyVertex, fragmentShader: skyFragment, side: T.BackSide,
      depthWrite: false, depthTest: false,
    }))
    this.skyMesh.renderOrder = -2000
    this.skyMesh.frustumCulled = false
    this.skyMesh.name = 'Atmosphere'
    this.fauna.name = 'Wildlife'
    this.creatures = Array.from({ length: 50 }, (_, index) => makeCreature(index % 25, index >= 25))
    this.fauna.add(...this.creatures.map(x => x.root))
    scene.add(this.skyMesh, this.fauna)
    this.fogScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.fogMaterial))
    this.configure({ sky: 'Studio', tint: '#ffffff', fog: 0, wind: 27, wildlife: false })
  }

  private fogMaterial = new T.ShaderMaterial({
    uniforms: {
      sceneTexture: { value: null }, sceneDepth: { value: null }, inverseProjection: { value: new T.Matrix4() },
      cameraWorld: { value: new T.Matrix4() }, sunDirection: { value: this.sunDirection },
      fogColor: { value: new T.Color() }, sunlight: { value: new T.Color() }, density: { value: 0 }, fogTime: this.seconds,
    },
    vertexShader: 'varying vec2 screenUV; void main(){screenUV = uv; gl_Position = vec4(position, 1.);}',
    fragmentShader: fogFragment, depthWrite: false, depthTest: false,
  })

  configure(options: AtmosphereSettings) {
    this.sky = options.sky
    this.amount = options.fog
    this.wind.value = options.wind / 100
    this.fauna.visible = options.wildlife
    const [zenith, horizon, ground, light, clouds, glow] = skyPalettes[options.sky]
    const u = this.skyMesh.material.uniforms
    const fog = this.fogMaterial.uniforms
    u.zenith.value.set(zenith)
    u.horizon.value.set(horizon)
    u.ground.value.set(ground)
    u.sunlight.value.set(light)
    u.tint.value.set(options.tint)
    u.clouds.value = clouds
    u.glow.value = glow
    u.night.value = options.sky === 'Night' ? 1 : 0
    fog.fogColor.value.set(horizon).multiply(u.tint.value).multiplyScalar(options.sky === 'Night' ? .61 : .71)
    fog.sunlight.value.set(light).multiplyScalar(glow)
    fog.density.value = options.fog / 100 * .022
    if (options.sun) this.sunDirection.copy(options.sun).normalize()
    else if (options.sky === 'Dawn') this.sunDirection.set(-.63, .145, -.76).normalize()
    else if (options.sky === 'Night') this.sunDirection.set(-.20, .47, -.86).normalize()
    else this.sunDirection.set(-.28, .55, -.76).normalize()
    this.skyMesh.visible = options.sky !== 'Studio'
  }

  animateMaterial(material: T.MeshStandardMaterial, strength = 1) {
    const previous = material.onBeforeCompile
    const previousKey = material.customProgramCacheKey
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer)
      shader.uniforms.forestTime = this.seconds
      shader.uniforms.forestWind = this.wind
      shader.uniforms.swayStrength = { value: strength }
      shader.vertexShader = `uniform float forestTime; uniform float forestWind; uniform float swayStrength;\n${shader.vertexShader}`
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 site = position;
        #ifdef USE_INSTANCING
          site = (instanceMatrix * vec4(position, 1.)).xyz;
        #endif
        vec3 worldSite = (modelMatrix * vec4(site, 1.)).xyz;
        float crown = max(position.y, 0.);
        float flex = forestWind * swayStrength * crown * (1. - exp(-crown * .92));
        float windPhase = forestTime * 1.20 + dot(worldSite.xz, vec2(.058, .067));
        transformed.x += flex * (.041 * sin(windPhase) + .014 * sin(windPhase * 2.23 + position.y));
        transformed.z += flex * (.036 * sin(windPhase * .74 + 1.19) + .011 * sin(windPhase * 2.73));
      `)
    }
    material.customProgramCacheKey = () => `${previousKey.call(material)}:verdant-wind:${strength}`
    material.needsUpdate = true
  }

  tick(dt: number, camera: T.PerspectiveCamera, heightAt?: (x: number, z: number) => number) {
    this.seconds.value += Math.max(0, dt)
    if (!this.fauna.visible) return
    const time = this.seconds.value
    for (const creature of this.creatures) {
      const { root, left, right, age, butterfly, slot } = creature
      root.visible = Boolean(heightAt) || slot < (butterfly ? 9 : 7)
      if (!root.visible) continue
      let x = 0, z = 0
      if (heightAt) {
        const spacing = butterfly ? 41 : 99
        x = (wildlifeCell(slot % 5, Math.floor(camera.position.x / spacing), 5) + .5) * spacing
        z = (wildlifeCell(Math.floor(slot / 5), Math.floor(camera.position.z / spacing), 5) + .5) * spacing
      }
      const range = heightAt ? 1 : Math.max(.18, Math.min(1, camera.position.length() / 23))
      const spread = heightAt ? (butterfly ? 8 + slot % 7 : 24 + slot % 8 * 3) : (butterfly ? 4 : 8) + age * .6
      const turn = time * (butterfly ? .58 : .29) + age
      x += (Math.cos(turn) * spread + Math.sin(turn * 1.92 + age) * 1.28) * range
      z += (Math.sin(turn) * spread * .78 + Math.sin(age * 7.7) * 7.6) * range
      const elevation = heightAt?.(x, z) ?? 0
      const rise = butterfly ? 1.15 + Math.sin(time * 2.05 + age) * .46 + Math.sin(turn * 3.2) * .62
        : (heightAt ? 12 + slot % 9 * 2.8 : 7.4 + age * .49) + Math.sin(turn * 2.1) * 2.4
      root.position.set(x, elevation + Math.max(.32, rise) * range, z)
      root.rotation.y = Math.atan2(Math.sin(turn), -Math.cos(turn) * .78)
      root.rotation.z = Math.sin(turn * 2.4 + age) * (butterfly ? .38 : .22)
      root.scale.setScalar(Math.max(.38, range) * (heightAt && !butterfly ? 1.08 + slot % 4 * .10 : 1))
      const stroke = Math.sin(time * (butterfly ? 24 : 8.8) + age * 1.8)
      const flap = stroke * (butterfly ? 1.25 : .48) * (butterfly ? 1 : .56 + .44 * Math.sin(turn * 3) ** 2)
      left.rotation.z = flap
      right.rotation.z = -flap
    }
  }

  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
    if (this.sky === 'Studio' || this.amount <= 0 || renderer.getRenderTarget()) {
      renderer.render(scene, camera)
      return
    }
    const { x: width, y: height } = renderer.getDrawingBufferSize(this.resolution)
    if (!width || !height) return
    this.target ??= new T.WebGLRenderTarget(width, height, {
      type: T.HalfFloatType, depthTexture: new T.DepthTexture(width, height, T.UnsignedIntType),
    })
    this.target.setSize(width, height)
    const fog = this.fogMaterial.uniforms
    fog.sceneTexture.value = this.target.texture
    fog.sceneDepth.value = this.target.depthTexture
    fog.inverseProjection.value.copy(camera.projectionMatrixInverse)
    renderer.setRenderTarget(this.target)
    try {
      renderer.render(scene, camera)
      fog.cameraWorld.value.copy(camera.matrixWorld)
    } finally {
      renderer.setRenderTarget(null)
    }
    renderer.render(this.fogScene, this.fogCamera)
  }
}

export class ForestAudio {
  private context?: AudioContext
  private gain?: GainNode
  private breeze?: AudioBufferSourceNode
  private timer = 0
  private playing = false
  private level = .19

  setWindLevel(value: number) {
    this.level = Math.min(1, Math.max(0, value))
    if (this.playing && this.context && this.gain) {
      this.gain.gain.setTargetAtTime(.02 + this.level * .17, this.context.currentTime, .3)
    }
  }

  async setEnabled(enabled: boolean) {
    this.playing = enabled
    if (!enabled) {
      window.clearTimeout(this.timer)
      if (this.context && this.gain) this.gain.gain.setTargetAtTime(0, this.context.currentTime, .12)
      return
    }
    this.context ??= new AudioContext()
    const context = this.context
    if (!this.breeze) {
      const gusts = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
      const data = gusts.getChannelData(0)
      let wind = 0
      for (let i = 0; i < data.length; i++) {
        wind = Math.max(-1, Math.min(1, wind * .997 + (Math.random() - .5) * .123))
        data[i] = wind * Math.min(i / 2400, (data.length - i - 1) / 2400, 1)
      }
      const breeze = context.createBufferSource()
      breeze.buffer = gusts
      breeze.loop = true
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 490
      this.gain = context.createGain()
      this.gain.gain.value = 0
      breeze.connect(filter).connect(this.gain).connect(context.destination)
      breeze.start()
      this.breeze = breeze
    }
    await context.resume()
    if (!this.playing || !this.gain) return
    this.gain.gain.setTargetAtTime(.02 + this.level * .17, context.currentTime, .25)
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.chirp(), 480)
  }

  private chirp() {
    const context = this.context
    if (!context || !this.gain || !this.playing) return
    const notes = 2 + Math.floor(Math.random() * 4)
    const pitch = 1660 + Math.random() * 1100
    for (let i = 0; i < notes; i++) {
      const t = context.currentTime + i * .145
      const voice = context.createOscillator()
      const gain = context.createGain()
      const pan = context.createStereoPanner()
      pan.pan.value = Math.sin(pitch * .039) * .76
      voice.type = 'sine'
      voice.frequency.setValueAtTime(pitch * .89, t)
      voice.frequency.exponentialRampToValueAtTime(pitch * (1.18 + i * .075), t + .038)
      voice.frequency.exponentialRampToValueAtTime(pitch * .83, t + .12)
      gain.gain.setValueAtTime(.0001, t)
      gain.gain.exponentialRampToValueAtTime(.18, t + .022)
      gain.gain.exponentialRampToValueAtTime(.0001, t + .119)
      voice.connect(gain).connect(pan).connect(this.gain)
      voice.start(t)
      voice.stop(t + .12)
      voice.onended = () => { voice.disconnect(); gain.disconnect(); pan.disconnect() }
    }
    this.timer = window.setTimeout(() => this.chirp(), 2400 + Math.random() * 6100)
  }
}
