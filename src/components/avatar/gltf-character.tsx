"use client"

import { useFrame, useLoader } from "@react-three/fiber"
import { Component, useEffect, useMemo, useRef, type ReactNode } from "react"
import { AnimationMixer, Box3, Vector3, type Group, type Mesh, type Object3D } from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js"
import { BLINK_TARGETS, mouthToMorphWeights } from "@/lib/voice/morph-targets"
import { MOUTH_REST, type MouthShape } from "@/lib/voice/visemes"
import type { AvatarActivity } from "./tutor-avatar"

type MorphMesh = Mesh & {
  morphTargetDictionary: Record<string, number>
  morphTargetInfluences: number[]
}

function isMorphMesh(o: Object3D): o is MorphMesh {
  const m = o as Partial<MorphMesh>
  return !!m.morphTargetDictionary && !!m.morphTargetInfluences
}

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt))
}

/** Write blend-shape weights onto the model (Three.js objects are mutated per frame by design). */
function applyMorphWeights(meshes: MorphMesh[], weights: Record<string, number>, blinkWeight: number) {
  for (const mesh of meshes) {
    const dict = mesh.morphTargetDictionary
    for (const [name, w] of Object.entries(weights)) {
      const idx = dict[name]
      if (idx !== undefined) mesh.morphTargetInfluences[idx] = w
    }
    for (const name of BLINK_TARGETS) {
      const idx = dict[name]
      if (idx !== undefined) mesh.morphTargetInfluences[idx] = blinkWeight
    }
  }
}

/** Target height (world units) of the framed region, matching the procedural head's framing. */
const FRAME_HEIGHT = 2.7

/**
 * A GLTF/GLB tutor with blend shapes. Lip-sync drives Oculus/RPM viseme or ARKit morph
 * targets; blinks use eyeBlink* targets; an "idle" animation clip plays if present.
 * Tall (full-body) models are framed head-and-shoulders automatically.
 */
export function GltfCharacter({
  url,
  getMouth,
  activity,
}: {
  url: string
  getMouth: () => MouthShape
  activity: AvatarActivity
}) {
  const gltf = useLoader(GLTFLoader, url)
  const scene = useMemo(() => clone(gltf.scene), [gltf])
  const root = useRef<Group>(null)
  const mouthState = useRef({ ...MOUTH_REST })
  const blink = useRef({ next: 2, until: 0 })

  // Three.js objects are mutated every frame, so keep them in a ref rather than memoised values
  const morph = useRef<{ meshes: MorphMesh[]; names: Set<string> }>({ meshes: [], names: new Set() })
  useEffect(() => {
    const meshes: MorphMesh[] = []
    const names = new Set<string>()
    scene.traverse((o) => {
      if (!isMorphMesh(o)) return
      meshes.push(o)
      for (const k of Object.keys(o.morphTargetDictionary)) names.add(k)
    })
    morph.current = { meshes, names }
  }, [scene])

  const framing = useMemo(() => {
    // precise: measure real vertices (morph-target bounds would inflate the box)
    const box = new Box3().setFromObject(scene, true)
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    const isTall = size.y > size.x * 1.6
    const frameH = isTall ? size.y * 0.32 : size.y // head & shoulders for full-body models
    const scale = FRAME_HEIGHT / Math.max(frameH, 1e-3)
    const frameCenterY = isTall ? box.max.y - frameH / 2 : center.y
    return {
      scale,
      position: [-center.x * scale, -frameCenterY * scale, -center.z * scale] as [number, number, number],
    }
  }, [scene])

  const mixer = useMemo(() => {
    if (gltf.animations.length === 0) return null
    const m = new AnimationMixer(scene)
    const clip = gltf.animations.find((a) => /idle/i.test(a.name)) ?? gltf.animations[0]
    m.clipAction(clip).play()
    return m
  }, [gltf, scene])

  useEffect(
    () => () => {
      mixer?.stopAllAction()
    },
    [mixer]
  )

  useFrame((state, dt) => {
    mixer?.update(dt)
    const t = state.clock.elapsedTime

    const target = getMouth()
    const m = mouthState.current
    m.open = damp(m.open, target.open, 28, dt)
    m.wide = damp(m.wide, target.wide, 28, dt)
    m.round = damp(m.round, target.round, 28, dt)
    const { meshes, names } = morph.current
    const weights = mouthToMorphWeights(m, names)

    if (t > blink.current.next) {
      blink.current.until = t + 0.12
      blink.current.next = t + 2 + Math.random() * 3.5
    }
    const blinkWeight = t < blink.current.until ? 1 : 0

    applyMorphWeights(meshes, weights, blinkWeight)

    if (root.current) {
      const tilt = activity === "thinking" ? 0.12 : 0
      const lean = activity === "listening" ? 0.08 : 0
      root.current.rotation.z = damp(root.current.rotation.z, tilt + Math.sin(t * 0.7) * 0.02, 4, dt)
      root.current.rotation.x = damp(root.current.rotation.x, lean, 6, dt)
      root.current.rotation.y = damp(root.current.rotation.y, state.pointer.x * 0.2, 3, dt)
    }
  })

  return (
    <group ref={root}>
      <group scale={framing.scale} position={framing.position}>
        <primitive object={scene} />
      </group>
    </group>
  )
}

/** Falls back to the procedural avatar if a model fails to load or parse. */
export class ModelErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
