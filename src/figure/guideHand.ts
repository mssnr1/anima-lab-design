import * as THREE from 'three'

/**
 * A stylised hand without an arm, laid on the face to show where the fingers go in an exercise: index and
 * middle finger stretched out in a V, ring and little finger curled into a fist, the thumb tucked over
 * them. The hand is one smooth body (worked out from a distance field, so fingers and palm flow into each
 * other without seams) drawn in the figure's own look: fine bands across it and a soft rim, by night a
 * glow. It ends at the wrist, which fades out. Given for the figure's left side, it is drawn mirrored on
 * the right as well, so both hands work together.
 */
export type GuideHand = {
  /** Where the two fingertips rest, between them, on the skin (world metres, figure's left, +x). */
  at: readonly [number, number, number]
  /** The skin's outward normal there: the palm faces against it. */
  normal: readonly [number, number, number]
  /** Which way the fingers point (from the wrist toward the tips). */
  fingers: readonly [number, number, number]
  /** Where the fingers draw the skin when the exercise works: direction and length in metres. */
  pull?: readonly [number, number, number]
  /** Size against a real hand (a little smaller reads better next to the face). */
  scale?: number
  /** Leave the mirrored right hand out. */
  single?: boolean
}

export type GuideHandOptions = {
  /** Colour of the bands and the rim. */
  line: string
  /** Colour of the body between the bands. */
  fill: string
  /** Add light (the night look) instead of covering what lies behind. */
  glow?: boolean
  /** How strongly the body is filled (0 is bands and rim only). */
  fillAlpha?: number
  /** Distance between the bands, metres. */
  spacing?: number
}

type V3 = readonly [number, number, number]

/** Distance from p to the segment a–b, with the radius running from ra to rb along it (a round cone, roughly). */
function cone(p: THREE.Vector3, a: V3, b: V3, ra: number, rb: number): number {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2]
  const pax = p.x - a[0], pay = p.y - a[1], paz = p.z - a[2]
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)))
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h)
}

function roundBox(p: THREE.Vector3, c: V3, half: V3, r: number): number {
  const qx = Math.abs(p.x - c[0]) - half[0] + r
  const qy = Math.abs(p.y - c[1]) - half[1] + r
  const qz = Math.abs(p.z - c[2]) - half[2] + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/**
 * The hand, in its own frame (metres): fingers along +y with the fingertips' ends at y = 0, the palm facing
 * -z, the thumb's side (and the index finger) toward +x. A left hand with the palm toward the viewer's back.
 */
const TIP_GAP = 0.034
export function handDistance(p: THREE.Vector3): number {
  const k = 0.007
  // Stretched: index and middle finger, spread to a V, slimmer toward the tips.
  const ix = TIP_GAP / 2
  let d = cone(p, [ix - 0.009, -0.078, 0.001], [ix, -0.0078, 0], 0.0088, 0.0076)
  d = smin(d, cone(p, [-ix + 0.011, -0.082, 0.001], [-ix, -0.0081, 0], 0.009, 0.0078), 0.004)
  // The palm, a soft slab below the knuckles.
  d = smin(d, roundBox(p, [-0.006, -0.118, 0.001], [0.038, 0.037, 0.0105], 0.0095), k)
  // Ring and little finger curled into the palm: up and over the knuckle, then back down.
  for (const [x, r, s] of [[-0.016, 0.0084, 1], [-0.034, 0.0074, 0.85]] as const) {
    const top: V3 = [x, -0.075 + 0.006 * s, -0.013]
    d = smin(d, cone(p, [x, -0.086, 0.001], top, r, r), k)
    d = smin(d, cone(p, top, [x + 0.001, -0.094, -0.025], r, r * 0.95), k * 0.6)
  }
  // The thumb, tucked across over the curled fingers.
  const ball: V3 = [0.03, -0.108, -0.02]
  d = smin(d, cone(p, [0.032, -0.142, -0.004], ball, 0.012, 0.0098), k)
  d = smin(d, cone(p, ball, [0.0, -0.093, -0.031], 0.0098, 0.0085), k * 0.6)
  // The wrist, running out below (faded in the shader).
  d = smin(d, cone(p, [-0.005, -0.15, 0.001], [-0.006, -0.215, 0.001], 0.025, 0.023), 0.016)
  return d
}

/** Lowest point of the hand that is drawn: the wrist fades out above it. */
const WRIST_END = -0.205

/**
 * A smooth closed surface where `field` is 0, by surface nets on a grid of `step`: one vertex per cell that
 * the surface passes through, at the mean of its edge crossings, one quad per grid edge that it cuts.
 * Normals come from the field's gradient.
 */
export function surfaceNets(field: (p: THREE.Vector3) => number, min: V3, max: V3, step: number): THREE.BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1
  const ny = Math.ceil((max[1] - min[1]) / step) + 1
  const nz = Math.ceil((max[2] - min[2]) / step) + 1
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const values = new Float32Array(nx * ny * nz)
  const p = new THREE.Vector3()
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) values[at(i, j, k)] = field(p.set(min[0] + i * step, min[1] + j * step, min[2] + k * step))
  const cellVertex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const cell = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k)
  const positions: number[] = []
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1])
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v = corners.map(([a, b, c]) => values[at(i + a, j + b, k + c)])
        if (v.every((x) => x > 0) || v.every((x) => x <= 0)) continue
        let sx = 0, sy = 0, sz = 0, count = 0
        for (const [a, b] of edges) {
          if (v[a] > 0 === v[b] > 0) continue
          const t = v[a] / (v[a] - v[b])
          const ca = corners[a], cb = corners[b]
          sx += ca[0] + (cb[0] - ca[0]) * t
          sy += ca[1] + (cb[1] - ca[1]) * t
          sz += ca[2] + (cb[2] - ca[2]) * t
          count++
        }
        cellVertex[cell(i, j, k)] = positions.length / 3
        positions.push(min[0] + (i + sx / count) * step, min[1] + (j + sy / count) * step, min[2] + (k + sz / count) * step)
      }
  const index: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) index.push(a, c, b, a, d, c)
    else index.push(a, b, c, a, c, d)
  }
  // Each grid edge with a sign change: the four cells around it make a quad, facing out of the body.
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = values[at(i, j, k)], b = values[at(i + 1, j, k)]
        if (a > 0 === b > 0) continue
        quad(cellVertex[cell(i, j - 1, k - 1)], cellVertex[cell(i, j, k - 1)], cellVertex[cell(i, j, k)], cellVertex[cell(i, j - 1, k)], a > 0)
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = values[at(i, j, k)], b = values[at(i, j + 1, k)]
        if (a > 0 === b > 0) continue
        quad(cellVertex[cell(i - 1, j, k - 1)], cellVertex[cell(i - 1, j, k)], cellVertex[cell(i, j, k)], cellVertex[cell(i, j, k - 1)], a > 0)
      }
  for (let k = 0; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = values[at(i, j, k)], b = values[at(i, j, k + 1)]
        if (a > 0 === b > 0) continue
        quad(cellVertex[cell(i - 1, j - 1, k)], cellVertex[cell(i, j - 1, k)], cellVertex[cell(i, j, k)], cellVertex[cell(i - 1, j, k)], a > 0)
      }
  const normals = new Float32Array(positions.length)
  const e = step * 0.5
  const q = new THREE.Vector3()
  const g = new THREE.Vector3()
  for (let v = 0; v < positions.length / 3; v++) {
    q.set(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2])
    g.set(
      field(p.copy(q).setX(q.x + e)) - field(p.copy(q).setX(q.x - e)),
      field(p.copy(q).setY(q.y + e)) - field(p.copy(q).setY(q.y - e)),
      field(p.copy(q).setZ(q.z + e)) - field(p.copy(q).setZ(q.z - e)),
    ).normalize()
    normals.set([g.x, g.y, g.z], v * 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setIndex(index)
  return geometry
}

let shared: THREE.BufferGeometry | null = null
/** The hand's surface, made once (about a tenth of a second) and shared by every hand drawn. */
export function handGeometry(): THREE.BufferGeometry {
  shared ??= surfaceNets(handDistance, [-0.06, WRIST_END - 0.01, -0.048], [0.05, 0.004, 0.024], 0.0016)
  return shared
}

/** Turns the hand's own frame onto the skin: fingertips at `at`, palm against `normal`, fingers along `fingers`. */
export function handPlacement(h: GuideHand, lift = 0.001): THREE.Matrix4 {
  const size = h.scale ?? 0.8
  const n = new THREE.Vector3(...h.normal).normalize()
  const y = new THREE.Vector3(...h.fingers)
  y.addScaledVector(n, -y.dot(n)).normalize()
  // The palm side (-z) faces the skin: +z is the skin's outward normal.
  const x = new THREE.Vector3().crossVectors(y, n).normalize()
  // The fingertips' pads rest on the skin, the fingers' centre lines a finger's radius above it.
  const at = new THREE.Vector3(...h.at).addScaledVector(n, 0.008 * size + lift)
  return new THREE.Matrix4().makeBasis(x, y, n).scale(new THREE.Vector3(size, size, size)).setPosition(at)
}

/** Hands (a mirrored pair, or one) with `update(pull, opacity)`: `pull` 0..1 draws them along `pull`. */
export function guideHands(hands: readonly GuideHand[], o: GuideHandOptions) {
  const geometry = handGeometry()
  const uniforms = {
    uLine: { value: new THREE.Color(o.line) },
    uFill: { value: new THREE.Color(o.fill) },
    uOpacity: { value: 0 },
  }
  const spacing = o.spacing ?? 0.0065
  const color = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.DoubleSide,
    blending: o.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `
      varying vec3 vLocal; varying vec3 vN; varying vec3 vView;
      void main() {
        vLocal = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uLine; uniform vec3 uFill; uniform float uOpacity;
      varying vec3 vLocal; varying vec3 vN; varying vec3 vView;
      void main() {
        // Bands across the hand, about a pixel wide, as the lines run across the figure.
        float s = vLocal.y / ${spacing.toFixed(5)};
        float w = fwidth(s);
        float band = 1.0 - smoothstep(0.2 * w, 0.9 * w, 0.5 - abs(fract(s) - 0.5));
        band *= 1.0 - smoothstep(0.25, 0.5, w);
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), ${o.glow ? '2.0' : '3.0'});
        float fade = smoothstep(${(WRIST_END + 0.02).toFixed(3)}, ${(WRIST_END + 0.07).toFixed(3)}, vLocal.y);
        vec3 col = mix(uFill, uLine, max(band, rim));
        float a = max(${(o.fillAlpha ?? (o.glow ? 0.12 : 0.9)).toFixed(3)}, max(band * ${o.glow ? '0.4' : '0.3'}, rim * ${o.glow ? '0.85' : '0.6'})) * fade * uOpacity;
        gl_FragColor = ${o.glow ? 'vec4(col * a, 1.0)' : 'vec4(col, a)'};
      }`,
  })
  // A pass that only marks depth first, so the hand shows its front alone and not the fingers behind it.
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide })
  const group = new THREE.Group()
  const placed: { holder: THREE.Group; base: THREE.Vector3; pull: THREE.Vector3 }[] = []
  for (const h of hands) {
    const place = handPlacement(h)
    for (const side of h.single ? [1] : [1, -1]) {
      const holder = new THREE.Group()
      const inner = new THREE.Group()
      inner.matrixAutoUpdate = false
      inner.matrix.copy(place)
      const front = new THREE.Mesh(geometry, color)
      const back = new THREE.Mesh(geometry, depth)
      front.renderOrder = 2
      back.renderOrder = 1.9
      inner.add(back, front)
      holder.add(inner)
      // The right hand is the left one in a mirror (which also makes it a right hand).
      if (side < 0) holder.scale.x = -1
      group.add(holder)
      const pull = new THREE.Vector3(...(h.pull ?? [0, 0, 0]))
      placed.push({ holder, base: new THREE.Vector3(), pull: side < 0 ? pull.clone().setX(-pull.x) : pull })
    }
  }
  group.visible = false
  return {
    group,
    /** `pull` 0..1 (how far the fingers have drawn the skin), `opacity` 0..1 (0 hides the hands). */
    update(pull: number, opacity: number) {
      uniforms.uOpacity.value = opacity
      group.visible = opacity > 0.001
      for (const p of placed) p.holder.position.copy(p.base).addScaledVector(p.pull, pull)
    },
    dispose() {
      color.dispose()
      depth.dispose()
    },
  }
}
