import { Viewport } from './viewport.ts'
import * as T from 'three'
import { Excavation, SIDE } from './excavation.ts'
import { Ejecta } from './ejecta.ts'
import { planets } from './content.ts'
import { globeVertex, globeFragment, starVertex, starFragment } from './shaders.ts'

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
const blend = { transparent: true, blending: T.AdditiveBlending, depthWrite: false }
const texture = (name: string) => {
  const map = new T.TextureLoader().load('./art/' + name)
  map.wrapS = T.RepeatWrapping
  return map
}
function stars() {
  const positions: number[] = [],
    details: number[] = []
  for (let i = 0; i < 2650; i++) {
    positions.push(Math.random() - 0.5, Math.random() - 0.5, -3100)
    details.push(
      i < 38 ? 8 + Math.random() * 21 : 1 + Math.random() ** 4 * 4,
      0.29 + Math.random() * 0.91,
      Math.random() ** 2,
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('details', new T.Float32BufferAttribute(details, 3))
  return new T.Points(
    geo,
    new T.ShaderMaterial({
      ...blend,
      vertexShader: starVertex,
      fragmentShader: starFragment,
      uniforms: { clock: { value: 0 }, density: { value: 1 } },
    }),
  )
}

function glow() {
  return new T.Mesh(
    new T.PlaneGeometry(4, 4),
    new T.ShaderMaterial({
      ...blend,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      uniforms: { air: { value: rgb('#45aeff') }, power: { value: 1 } },
      vertexShader: `varying vec2 v; void main(){ v=uv*4.-2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
      varying vec2 v;
      uniform vec3 air;
      uniform float power;
      void main(){
        if(length(v)<.998) discard;
        float dist=max(length(v)-1.,0.);
        float day=max(dot(normalize(v),normalize(vec2(-.88,.56))),0.);
        vec3 c=air*(.27+.8*day)*(exp(-dist*26.)*.63+exp(-dist*4.2)*.32+exp(-dist*105.)*.56);
        c+=vec3(.50,.75,1.)*exp(-dist*140.)*(day+.14);
        vec2 flare = v-vec2(-.795,.608);
        c+=vec3(.49,.88,1.)*(exp(-length(flare)*5.0)*.66+exp(-length(flare)*16.)+1.5*exp(-length(flare*vec2(1.,20.))*7.));
        gl_FragColor=vec4(c*power,1.);
      }`,
    }),
  )
}
function asteroidBelt() {
  const rock = new T.IcosahedronGeometry(1, 2)
  const pos = rock.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const s =
      0.95 +
      0.13 * Math.sin(3 * x - 5 * y) +
      0.16 * Math.cos(6 * z + 12 * x - 5 * y) +
      0.08 * Math.sin(y * 33)
    pos.setXYZ(i, x * s, y * s, z * s)
  }
  rock.computeVertexNormals()
  const mesh = new T.InstancedMesh(
    rock,
    new T.MeshStandardMaterial({ color: 0x655e62, flatShading: true, roughness: 1 }),
    92,
  )
  mesh.frustumCulled = false
  return mesh
}
function ring(radius: number, width: number, opacity: number) {
  const mesh = new T.Mesh(
    new T.RingGeometry(radius, radius + width, 360),
    new T.MeshBasicMaterial({ color: 0x8abfff, opacity, side: T.DoubleSide, ...blend }),
  )
  mesh.rotation.order = 'ZXY'
  mesh.rotation.set(Math.PI * 0.41, 0, 0.37)
  return mesh
}

// A separate, non-indexed mesh lets each triangular shell fragment separate in 3D.
function fragments() {
  const shell = new T.IcosahedronGeometry(1, 5)
  const p = shell.attributes.position
  const kicks: number[] = []
  for (let i = 0; i < p.count; i += 3) {
    const v = vec()
      .fromBufferAttribute(p, i)
      .add(vec().fromBufferAttribute(p, i + 1))
      .add(vec().fromBufferAttribute(p, i + 2))
      .normalize()
    const speed = 0.55 + Math.random() * 2.55
    for (let j = 0; j < 3; j++) kicks.push(...v.toArray(), speed)
  }
  shell.setAttribute('kick', new T.Float32BufferAttribute(kicks, 4))
  return new T.Mesh(
    shell,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      uniforms: { time: { value: 0 }, base: { value: rgb('#4788ef') } },
      vertexShader: `
      attribute vec4 kick;
      uniform float time;
      varying float k;
      void main(){
        k = kick.w;
        if(k<0.) {gl_Position=vec4(2.,0.,0.,1.);return;}
        vec3 dir = kick.xyz;
        float t = time*(k*4.-6.);
        vec3 local = position-dir;
        vec3 axis = normalize(cross(dir,vec3(0.,1.,0.)));
        local = local*cos(t) + cross(axis,local)*sin(t) + axis*dot(axis,local)*(1.-cos(t));
        vec3 v = dir*(1.+k*(time+sqrt(time)*.58))+local*(1.-time*.6);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }`,
      fragmentShader: `
      uniform float time;
      uniform vec3 base;
      varying float k;
      void main(){
        vec3 c=mix(base*.28,vec3(1.,.30,.025),fract(k*8.));
        c+=vec3(1.,.68,.26)*max(0.,1.-time*3.)*1.8;
        gl_FragColor=vec4(c,1.-smoothstep(.43,1.,time));
      }`,
    }),
  )
}
const starRocks = [
  [-1.13, 0.8, 0.075],
  [-1.33, 0.7, 0.028],
  [1.29, 0.58, 0.048],
  [1.51, 0.76, 0.025],
  [1.33, -0.49, 0.115],
  [1.13, -0.63, 0.044],
  [1.49, -0.29, 0.026],
  [-1.17, -0.73, 0.044],
  [-1.49, -0.82, 0.1],
  [-1.56, -0.64, 0.027],
  [0.55, 1.18, 0.032],
  [-0.83, -1.01, 0.023],
  [0.97, -0.93, 0.025],
  [-0.73, 1.14, 0.019],
]
export class Space extends Viewport {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 9000)
  root = new T.Group()
  sky = stars()
  halo = glow()
  rocks = asteroidBelt()
  shards = fragments()
  ringGroup = new T.Group()
  orbit = new T.Group()
  wave = ring(0.99, 0.013, 0.9)
  private volume = new Excavation()
  private field = new T.Data3DTexture(this.volume.data, SIDE, SIDE, SIDE)
  private ejecta = new Ejecta()
  uniforms = {
    cavities: { value: this.field },
    excavated: { value: false },
    preview: { value: true },
    hits: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
    ray: { value: vec() },
    localToView: { value: new T.Matrix3() },
    depthScale: { value: 0 },
    surface: { value: texture('terran.jpg') },
    cities: { value: texture('cities.png') },
    noiseMap: { value: texture('faults.jpg') },
    clouds: { value: texture('clouds.png') },
    ocean: { value: rgb('#1158dc') },
    air: { value: rgb('#80eaff') },
    kind: { value: 0 },
    seed: { value: 0 },
    clock: { value: 0 },
    wear: { value: 0 },
    flash: { value: 0 },
    impact: { value: vec(0, 0, -5) },
  }
  globe = new T.Mesh(
    new T.SphereGeometry(1, 128, 80),
    new T.ShaderMaterial({
      vertexShader: globeVertex,
      fragmentShader: globeFragment,
      uniforms: this.uniforms,
    }),
  )
  firework = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({ ...blend, color: 0xffac52, size: 3, sizeAttenuation: false }),
  )
  particles: { p: T.Vector3; v: T.Vector3; life: number }[] = []
  debris = Array.from({ length: this.rocks.count }, (_, i) => {
    if (i < starRocks.length) return starRocks[i]
    const x = (Math.random() * 1.45 + 0.88) * (Math.random() < 0.5 ? 1 : -1)
    return [x, 0.42 * x + (Math.random() - 0.5) * 1.95, 0.004 + Math.random() ** 4 * 0.022]
  })
  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    super()
    this.renderer = new T.WebGLRenderer({
      canvas,
      context,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.ejecta.plume.material.uniforms.noise.value = this.uniforms.noiseMap.value
    this.uniforms.noiseMap.value.wrapT = T.RepeatWrapping
    this.field.format = T.RedFormat
    this.field.minFilter = this.field.magFilter = T.LinearFilter
    this.field.needsUpdate = true
    this.camera.position.z = 4200
    this.scene.add(this.sky, this.root)
    this.root.add(
      this.globe,
      this.halo,
      this.shards,
      this.rocks,
      this.wave,
      this.ringGroup,
      this.orbit,
      this.firework,
      this.ejecta.mesh,
      this.ejecta.plume,
    )
    this.firework.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(360 * 3), 3))
    this.firework.frustumCulled = false
    this.halo.position.z = -1.1
    this.wave.rotation.set(0, 0, 0)
    this.wave.material.color.set(0xffa667)
    this.globe.rotation.order = 'ZXY'
    this.globe.rotation.z = -0.31
    this.scene.add(new T.HemisphereLight(0x727fb0, 0x151737, 0.62))
    for (const [color, power, x, y, z] of [
      [0xbce6ff, 3, -4, 4, 0],
      [0x386dff, 3, 4, 0, -2],
      [0xff9e52, 1.2, -2, -3, -1],
    ]) {
      const sun = new T.DirectionalLight(color, power)
      sun.position.set(x, y, z)
      this.scene.add(sun)
    }
    for (const r of [1.44, 1.49]) this.orbit.add(ring(r, 0.003, r === 1.44 ? 0.36 : 0.13))
    for (const [radius, width, opacity] of [
      [1.13, 0.13, 0.11],
      [1.25, 0.013, 0.36],
      [1.28, 0.18, 0.29],
      [1.49, 0.03, 0.47],
      [1.55, 0.03, 0.21],
      [1.62, 0.004, 0.35],
    ]) {
      this.ringGroup.add(ring(radius, width, opacity))
    }
    this.world(0)
  }

  world(index: number) {
    const world = planets[index],
      u = this.uniforms
    this.volume.clear()
    this.ejecta.clear()
    u.excavated.value = false
    u.preview.value = this.home
    for (const h of u.hits.value) h.w = 0
    u.kind.value = ['earth', 'gas', 'ice', 'magma', 'rock'].indexOf(world.kind)
    u.seed.value = index * 0.191
    u.ocean.value = rgb(world.color)
    u.air.value = rgb(world.light)
    u.impact.value.set(0, 0, -5)
    this.halo.material.uniforms.air.value = rgb(world.light).lerp(rgb(world.color), 0.48)
    this.shards.material.uniforms.base.value = rgb(world.color)
    this.ringGroup.visible = !!world.rings
    for (const child of this.ringGroup.children)
      (child as T.Mesh<T.RingGeometry, T.MeshBasicMaterial>).material.color.set(world.light)
    this.orbit.visible = !world.rings && this.home
    this.resetCamera()
    this.globe.rotation.set(this.tilt, this.spin, -0.31)
    this.particles = []
    u.flash.value = 0
  }
  resize(high: boolean) {
    const w = innerWidth,
      h = innerHeight
    const density = Math.min(devicePixelRatio, high ? 1.8 : 1, Math.sqrt((high ? 3e6 : 9e5) / (w * h)))
    this.renderer.setPixelRatio(density)
    this.renderer.setSize(w, h, false)
    this.sky.material.uniforms.density.value = density
    this.sky.scale.set(w, h, 1)
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    this.camera.updateProjectionMatrix()
    this.measure()
  }
  impact(x: number, y: number, critical: boolean, tier: number) {
    this.steady()
    const scale = Math.min(1, 0.992 / Math.hypot(x, y))
    x *= scale
    y *= scale
    const p = vec(x, -y, Math.sqrt(1 - x * x - y * y))
    const inverse = this.globe.quaternion.clone().invert()
    const entry = p.clone().applyQuaternion(inverse)
    const ray = vec(0, 0, -1).applyQuaternion(inverse)
    const hit = this.volume.strike(entry, ray, critical, tier)
    const u = this.uniforms
    this.field.needsUpdate = true
    u.excavated.value = true
    u.impact.value.copy(entry)
    const marks = u.hits.value
    marks.unshift(marks.pop()!.set(entry.x, entry.y, entry.z, 1.35))
    u.flash.value = hit.pierced ? 2 : critical ? 1.5 : 1
    this.shake = hit.pierced ? 7 : critical ? 4 : 2
    this.ejecta.throwFrom(p, hit.radius, critical || hit.pierced)
    if (hit.pierced) {
      this.rememberAxis()
      const back = vec(p.x, p.y, -p.z)
      this.ejecta.throwFrom(back, hit.radius * 0.7, true)
      this.spray(back, 40)
    }
    this.spray(p, critical ? 32 : 16)
    return hit
  }
  intercept(x: number, y: number) {
    this.spray(vec(x, -y, 0.5), 28)
  }
  private spray(p: T.Vector3, n: number) {
    for (let i = 0; i < n; i++) {
      const v = vec()
        .randomDirection()
        .multiplyScalar(0.3 + Math.random() * (n > 50 ? 4 : 1.3))
      this.particles.push({ p: p.clone(), v, life: 0.12 + Math.random() * (n > 50 ? 0.88 : 0.28) })
    }
    if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360)
  }
  explode() {
    // Only remaining crust can break off. Don't reconstruct a solid shell
    // across holes for the first frame of the final explosion.
    const pieces = this.shards.geometry.attributes.kick
    for (let i = 0; i < pieces.count; i += 3) {
      const gone = this.volume.cut(pieces.getX(i), pieces.getY(i), pieces.getZ(i)) > 0
      const speed = Math.abs(pieces.getW(i)) * (gone ? -1 : 1)
      for (let j = 0; j < 3; j++) pieces.setW(i + j, speed)
    }
    pieces.needsUpdate = true
    this.burst = 0
    this.shake = 13
    this.shards.quaternion.copy(this.globe.quaternion)
    this.spray(vec(), 310)
  }
  draw(dt: number, wear: number) {
    this.move(dt)
    const wiggle = () => (this.shaking ? (Math.random() - 0.5) * this.shake * 2 : 0)
    this.root.position.set(this.x - innerWidth / 2 + wiggle(), innerHeight / 2 - this.y + wiggle(), 0)
    this.root.scale.setScalar(this.size)
    this.sky.material.uniforms.clock.value = this.clock
    this.globe.rotation.x = this.tilt
    this.globe.rotation.y = this.spin
    const u = this.uniforms
    this.ejecta.tick(dt, this.size * this.renderer.getPixelRatio())
    this.globe.updateMatrix()
    u.localToView.value.setFromMatrix4(this.globe.matrix)
    u.ray.value.set(0, 0, -1).applyQuaternion(this.globe.quaternion.clone().invert())
    u.depthScale.value = this.size / (this.camera.far - this.camera.near)
    for (const h of u.hits.value) h.w *= Math.exp(-dt * 1.35)
    u.clock.value = this.clock
    u.wear.value = wear
    u.flash.value = Math.max(0, u.flash.value - dt * 4)
    this.globe.visible = this.burst < 0
    this.shards.visible = this.wave.visible = !this.globe.visible
    this.shards.material.uniforms.time.value = this.burst
    this.halo.material.uniforms.power.value = this.globe.visible ? 1 : (1 - this.burst) ** 3
    this.wave.scale.setScalar(1 + Math.max(0, this.burst) * 2.4)
    this.wave.material.opacity = Math.max(0, 1 - this.burst * 1.65)
    this.ringGroup.scale.setScalar(1 + Math.max(0, this.burst) * 4)
    const tmp = new T.Object3D()
    this.debris.forEach(([x, y, s], i) => {
      const t = this.clock * 0.075 + i * 19.1
      tmp.position.set(x + 0.06 * Math.sin(t), y + 0.042 * Math.cos(t), i % 3 === 0 ? 1.4 : -1.6)
      tmp.rotation.set(t * 0.55, i * 92 + t * 0.54, Math.PI * i * 0.723 + t * 0.19)
      tmp.scale.set(s, s * 0.73, s * 0.85)
      tmp.updateMatrix()
      this.rocks.setMatrixAt(i, tmp.matrix)
    })
    this.rocks.instanceMatrix.needsUpdate = true
    this.particles = this.particles.filter((a) => (a.life -= dt) > 0)
    const attr = this.firework.geometry.attributes.position
    this.particles.forEach(({ p, v }, i) => {
      p.addScaledVector(v, dt)
      attr.setXYZ(i, p.x, p.y, p.z)
    })
    attr.needsUpdate = true
    this.firework.geometry.setDrawRange(0, this.particles.length)
    this.renderer.render(this.scene, this.camera)
  }
}
