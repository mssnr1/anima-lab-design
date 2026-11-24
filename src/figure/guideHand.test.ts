import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { guideHands, handDistance, handGeometry, handPlacement } from './guideHand'

describe('guide hand', () => {
  it('is one closed smooth body with the fingertips at the top', () => {
    const g = handGeometry()
    const pos = g.getAttribute('position')
    expect(pos.count).toBeGreaterThan(2000)
    g.computeBoundingBox()
    const box = g.boundingBox!
    expect(box.max.y).toBeGreaterThan(-0.002)
    expect(box.max.y).toBeLessThan(0.003)
    // Every edge is shared by two faces: no holes or loose flaps.
    const index = g.getIndex()!.array
    const count = new Map<string, number>()
    for (let t = 0; t < index.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = index[t + e], b = index[t + ((e + 1) % 3)]
        const key = a < b ? `${a}_${b}` : `${b}_${a}`
        count.set(key, (count.get(key) ?? 0) + 1)
      }
    const open = [...count.values()].filter((c) => c !== 2).length
    expect(open / count.size).toBeLessThan(0.01)
  })

  it('stretches two fingers apart and curls the others', () => {
    // Between the stretched fingers, near the tips, is free space; the fingers themselves are solid.
    expect(handDistance(new THREE.Vector3(0, -0.01, 0))).toBeGreaterThan(0.005)
    expect(handDistance(new THREE.Vector3(0.017, -0.012, 0))).toBeLessThan(0)
    expect(handDistance(new THREE.Vector3(-0.017, -0.012, 0))).toBeLessThan(0)
    // The curled fingers do not reach as far up.
    expect(handDistance(new THREE.Vector3(-0.034, -0.03, 0))).toBeGreaterThan(0)
  })

  it('lays the palm against the skin with the tips at the given point', () => {
    const m = handPlacement({ at: [0.06, 1.59, 0.057], normal: [0.85, 0, 0.52], fingers: [-0.3, 0.15, 0.94] })
    const tip = new THREE.Vector3(0, 0, 0).applyMatrix4(m)
    expect(tip.distanceTo(new THREE.Vector3(0.06, 1.59, 0.057))).toBeLessThan(0.012)
    const palm = new THREE.Vector3(0, 0, -1).transformDirection(m)
    expect(palm.dot(new THREE.Vector3(0.85, 0, 0.52).normalize())).toBeLessThan(-0.99)
  })

  it('mirrors the hand to the right side and pulls both the same way', () => {
    const hands = guideHands([{ at: [0.06, 1.59, 0.057], normal: [0.85, 0, 0.52], fingers: [-0.3, 0.15, 0.94], pull: [0, -0.004, 0] }], { line: '#000', fill: '#fff' })
    expect(hands.group.children.length).toBe(2)
    hands.update(1, 1)
    const [l, r] = hands.group.children
    expect(l.position.y).toBeCloseTo(-0.004)
    expect(r.position.y).toBeCloseTo(-0.004)
    expect(r.scale.x).toBe(-1)
    hands.update(0, 0)
    expect(hands.group.visible).toBe(false)
  })
})
