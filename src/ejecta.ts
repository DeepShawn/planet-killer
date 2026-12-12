import * as T from 'three'

// Molten clasts cool in flight. All motion is relative to the planet's radius.
const capacity = 288
const hot = new T.Color(0xff5c0b),
  cold = new T.Color(0x534037)
const axis = new T.Vector3()
const temp = new T.Object3D()
const tint = new T.Color()
// A short plume of dusty vapor follows the slowest clasts above the lip.
function createPlume() {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(capacity * 3), 3))
  geo.setAttribute('mote', new T.BufferAttribute(new Float32Array(capacity * 3), 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { noise: { value: null as T.Texture | null }, radius: { value: 1 } },
    vertexShader: `
      attribute vec3 mote;
      uniform float radius;
      varying vec3 params;
      void main(){
        params=mote;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=radius*(.16+.38*mote.x)*(.89+5.*mote.z);
      }
    `,
    fragmentShader: `
      varying vec3 params;
      uniform sampler2D noise;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=length(p);
        if(r>.5)discard;
        float t=params.x;
        vec2 q=(p+vec2(.03,.08)*t)*.12+params.y;
        float cloud=texture2D(noise,q).g*.7+texture2D(noise,q*2.7).r*.3;
        float dust=smoothstep(0.,.44,.32-r+(cloud-.35)*.41);
        vec3 ember=vec3(1.32,.54,.16)*(1.+cloud);
        vec3 smoke=mix(vec3(.065,.049,.05),vec3(.67,.54,.4),cloud);
        gl_FragColor=vec4(mix(smoke,ember,exp(-t*11.)),dust*(1.-smoothstep(.07,.64,t))*.8);
      }
    `,
  })
  const plume = new T.Points(geo, material)
  plume.frustumCulled = false
  return plume
}
export class Ejecta {
  readonly plume = createPlume()

  readonly mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true, roughness: 1 }),
    capacity,
  )
  private fragments: {
    p: T.Vector3
    v: T.Vector3
    spin: T.Vector3
    size: number
    age: number
    heat: number
  }[] = []
  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.count = 0
  }
  clear() {
    this.fragments.length = 0
  }
  throwFrom(point: T.Vector3, radius: number, violent: boolean) {
    const count = violent ? 36 : 18
    const tangent = new T.Vector3()
    for (let i = 0; i < count; i++) {
      tangent.randomDirection()
      tangent.addScaledVector(point, -tangent.dot(point)).normalize()
      const p = point
        .clone()
        .addScaledVector(tangent, radius * (0.69 + 0.4 * Math.random()))
        .normalize()
      const speed = (0.38 + 0.85 * Math.random()) * (violent ? 1.45 : 1)
      const v = p
        .clone()
        .multiplyScalar(0.35 + Math.random() * 1.06)
        .addScaledVector(tangent, speed)
      const size = (0.006 + 0.025 * Math.random() ** 2) * (violent ? 1.34 : 1)
      this.fragments.push({
        p,
        v,
        spin: new T.Vector3().randomDirection().multiplyScalar(6 + 17 * Math.random()),
        size,
        age: 0,
        heat: 0.18 + 0.35 * Math.random(),
      })
    }
    if (this.fragments.length > capacity) this.fragments.splice(0, this.fragments.length - capacity)
  }
  tick(dt: number, radius: number) {
    let n = 0,
      m = 0
    const cloud = this.plume.geometry
    this.plume.material.uniforms.radius.value = radius
    for (const f of this.fragments) {
      const step = f.age === 0 ? Math.min(dt, 0.028) : dt
      f.age += step
      const r = f.p.length()
      if (f.age > 1.25 || r < 0.986) continue
      f.v.addScaledVector(f.p, (-step * 2.8) / (r * r * r))
      f.p.addScaledVector(f.v, step)
      if (f.age < 0.64 && f.size > 0.013) {
        cloud.attributes.position.setXYZ(m, f.p.x, f.p.y, f.p.z)
        cloud.attributes.mote.setXYZ(m++, f.age, f.heat, f.size)
      }
      temp.position.copy(f.p)
      temp.quaternion.setFromAxisAngle(axis.copy(f.spin).normalize(), f.spin.length() * f.age)
      const s = f.size * (1 - (f.age / 1.25) ** 3)
      temp.scale.set(s, s * 0.65, s * 1.4)
      temp.updateMatrix()
      this.mesh.setMatrixAt(n, temp.matrix)
      const h = Math.max(0, 1 - f.age / f.heat)
      this.mesh.setColorAt(
        n,
        tint
          .copy(cold)
          .lerp(hot, h)
          .multiplyScalar(1 + 8 * h),
      )
      this.fragments[n++] = f
    }
    cloud.setDrawRange(0, m)
    if (m) {
      cloud.attributes.position.needsUpdate = cloud.attributes.mote.needsUpdate = true
    }
    this.fragments.length = this.mesh.count = n
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.instanceColor!.needsUpdate = true
    }
  }
}
