"use client"

import { Canvas, useFrame } from "@react-three/fiber"
import { Suspense, useEffect, useRef, useState } from "react"
import type { Group, Mesh, MeshStandardMaterial } from "three"
import type { AvatarConfig } from "@/lib/avatars"
import { MOUTH_REST, type MouthShape } from "@/lib/voice/visemes"
import { GltfCharacter, ModelErrorBoundary } from "./gltf-character"

/** Optional GLB per avatar: drop `public/avatars/<id>.glb` in and it replaces the procedural head. */
const modelUrlFor = (id: string) => `/avatars/${id}.glb`
const modelAvailability = new Map<string, Promise<boolean>>()

function checkModel(id: string): Promise<boolean> {
  let p = modelAvailability.get(id)
  if (!p) {
    p = fetch(modelUrlFor(id), { method: "HEAD" })
      .then((r) => r.ok && !(r.headers.get("content-type") ?? "").includes("text/html"))
      .catch(() => false)
    modelAvailability.set(id, p)
  }
  return p
}

export type AvatarActivity = "idle" | "thinking" | "listening"

type Props = {
  avatar: AvatarConfig
  /** Sampled every frame; return MOUTH_REST when silent. */
  getMouth?: () => MouthShape
  activity?: AvatarActivity
  className?: string
}

const restMouth = () => MOUTH_REST

/**
 * Procedural 3D tutor head (React Three Fiber). Mouth is driven by `getMouth()` (Azure
 * visemes → open/wide/round); eyes blink and follow the pointer; head pose reflects activity.
 * Must be loaded client-side only (`next/dynamic` with `ssr: false`).
 */
export default function TutorAvatar({ avatar, getMouth = restMouth, activity = "idle", className }: Props) {
  const [model, setModel] = useState<{ id: string; available: boolean } | null>(null)

  useEffect(() => {
    let cancelled = false
    checkModel(avatar.id).then((available) => {
      if (!cancelled) setModel({ id: avatar.id, available })
    })
    return () => {
      cancelled = true
    }
  }, [avatar.id])

  const procedural = <Character avatar={avatar} getMouth={getMouth} activity={activity} />
  const useModel = model?.id === avatar.id && model.available

  return (
    <div className={className}>
      <Canvas
        camera={{ position: [0, 0.2, 5.4], fov: 32 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        fallback={<AvatarFallback avatar={avatar} />}
        aria-label={`${avatar.name}, your AI tutor`}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[2.5, 3, 4]} intensity={1.6} />
        <directionalLight position={[-3, 1, 2]} intensity={0.5} color="#c4b5fd" />
        {useModel ? (
          <ModelErrorBoundary key={avatar.id} fallback={procedural}>
            <Suspense fallback={procedural}>
              <GltfCharacter url={modelUrlFor(avatar.id)} getMouth={getMouth} activity={activity} />
            </Suspense>
          </ModelErrorBoundary>
        ) : (
          procedural
        )}
      </Canvas>
    </div>
  )
}

function AvatarFallback({ avatar }: { avatar: AvatarConfig }) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div
        className="flex h-24 w-24 items-center justify-center rounded-full text-3xl font-extrabold text-white shadow-lg"
        style={{ backgroundColor: avatar.headColor }}
      >
        {avatar.name[0]}
      </div>
    </div>
  )
}

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt))
}

function Character({
  avatar,
  getMouth,
  activity,
}: {
  avatar: AvatarConfig
  getMouth: () => MouthShape
  activity: AvatarActivity
}) {
  const root = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const pupils = useRef<Group>(null)
  const mouth = useRef<Mesh>(null)
  const glowMaterials = useRef(new Set<MeshStandardMaterial>())
  const mouthState = useRef({ ...MOUTH_REST })
  const blink = useRef({ next: 2, until: 0 })

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const target = getMouth()
    const m = mouthState.current
    m.open = damp(m.open, target.open, 28, dt)
    m.wide = damp(m.wide, target.wide, 28, dt)
    m.round = damp(m.round, target.round, 28, dt)
    const talking = m.open > 0.05

    if (mouth.current) {
      mouth.current.scale.set(
        1 + m.wide * 0.55 - m.round * 0.45,
        0.18 + m.open * 0.95,
        0.35
      )
    }

    if (root.current) {
      const tiltTarget = activity === "thinking" ? 0.18 : 0
      const leanTarget = activity === "listening" ? 0.12 : talking ? Math.sin(t * 7) * 0.025 : 0
      root.current.position.y = Math.sin(t * 1.6) * 0.045
      root.current.rotation.z = damp(root.current.rotation.z, tiltTarget + Math.sin(t * 0.7) * 0.03, 4, dt)
      root.current.rotation.x = damp(root.current.rotation.x, leanTarget, 6, dt)
      root.current.rotation.y = damp(root.current.rotation.y, state.pointer.x * 0.25, 3, dt)
    }

    if (pupils.current) {
      const lookX = activity === "thinking" ? 0.035 : state.pointer.x * 0.04
      const lookY = activity === "thinking" ? 0.045 : state.pointer.y * 0.03
      pupils.current.position.x = damp(pupils.current.position.x, lookX, 8, dt)
      pupils.current.position.y = damp(pupils.current.position.y, lookY, 8, dt)
    }

    if (eyes.current) {
      if (t > blink.current.next) {
        blink.current.until = t + 0.12
        blink.current.next = t + 2 + Math.random() * 3.5
      }
      const open = activity === "listening" ? 1.12 : 1
      eyes.current.scale.y = t < blink.current.until ? 0.1 : damp(eyes.current.scale.y, open, 18, dt)
    }

    const glowIntensity = talking ? 0.9 + m.open : 0.35 + Math.sin(t * 2) * 0.15
    glowMaterials.current.forEach((mat) => {
      mat.emissiveIntensity = glowIntensity
    })
  })

  const accent = (
    <meshStandardMaterial
      ref={(mat: MeshStandardMaterial | null) => {
        if (!mat) return
        const set = glowMaterials.current
        set.add(mat)
        return () => {
          set.delete(mat)
        }
      }}
      color={avatar.accentColor}
      emissive={avatar.accentColor}
      emissiveIntensity={0.35}
      roughness={0.4}
    />
  )

  return (
    <group ref={root}>
      {/* Body */}
      <mesh position={[0, -1.55, -0.1]} scale={[1, 0.75, 0.85]}>
        <sphereGeometry args={[0.85, 32, 32]} />
        <meshStandardMaterial color={avatar.headColor} roughness={0.6} />
      </mesh>

      {/* Head */}
      <mesh>
        <sphereGeometry args={[1, 48, 48]} />
        <meshStandardMaterial color={avatar.headColor} roughness={0.55} />
      </mesh>

      {/* Muzzle / face patch */}
      <mesh position={[0, -0.25, 0.68]} scale={[1.25, 0.85, 0.75]}>
        <sphereGeometry args={[0.46, 40, 40]} />
        <meshStandardMaterial color={avatar.faceColor} roughness={0.7} />
      </mesh>

      {/* Eyes */}
      <group ref={eyes} position={[0, 0.2, 0]}>
        {[-0.32, 0.32].map((x) => (
          <mesh key={x} position={[x, 0, 0.84]}>
            <sphereGeometry args={[0.17, 24, 24]} />
            <meshStandardMaterial color="#ffffff" roughness={0.2} />
          </mesh>
        ))}
        <group ref={pupils}>
          {[-0.32, 0.32].map((x) => (
            <group key={x} position={[x, 0, 0.98]}>
              <mesh>
                <sphereGeometry args={[0.085, 20, 20]} />
                <meshStandardMaterial color={avatar.eyeColor} roughness={0.1} />
              </mesh>
              <mesh position={[0.03, 0.035, 0.06]}>
                <sphereGeometry args={[0.025, 12, 12]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* Cheeks */}
      {[-0.55, 0.55].map((x) => (
        <mesh
          key={x}
          position={[x, -0.12, 0.8]}
          rotation={[0, x * 1.05, 0]}
          scale={[1, 0.6, 0.25]}
        >
          <sphereGeometry args={[0.12, 16, 16]} />
          <meshStandardMaterial color="#fb7185" transparent opacity={0.45} />
        </mesh>
      ))}

      {/* Mouth (scaled per frame from visemes) */}
      <mesh ref={mouth} position={[0, -0.36, 0.99]} scale={[1, 0.18, 0.35]}>
        <sphereGeometry args={[0.17, 24, 24]} />
        <meshStandardMaterial color="#4c0519" roughness={0.6} />
      </mesh>

      <Accessory avatar={avatar} accent={accent} />
    </group>
  )
}

function Accessory({ avatar, accent }: { avatar: AvatarConfig; accent: React.ReactNode }) {
  const base = <meshStandardMaterial color={avatar.headColor} roughness={0.55} />
  const inner = <meshStandardMaterial color={avatar.faceColor} roughness={0.7} />

  switch (avatar.accessory) {
    case "antenna":
      return (
        <>
          <mesh position={[0, 1.18, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.4, 12]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
          <mesh position={[0, 1.42, 0]}>
            <sphereGeometry args={[0.11, 20, 20]} />
            {accent}
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.98, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.16, 0.16, 0.14, 24]} />
              <meshStandardMaterial color="#94a3b8" />
            </mesh>
          ))}
        </>
      )
    case "twin-antennae":
      return (
        <>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.35, 0.92, 0]} rotation={[0, 0, -s * 0.35]}>
              <mesh position={[0, 0.25, 0]}>
                <cylinderGeometry args={[0.025, 0.025, 0.5, 10]} />
                {base}
              </mesh>
              <mesh position={[0, 0.53, 0]}>
                <sphereGeometry args={[0.09, 16, 16]} />
                {accent}
              </mesh>
            </group>
          ))}
        </>
      )
    case "pointy-ears":
      return (
        <>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.58, 0.82, 0]} rotation={[0, 0, -s * 0.5]}>
              <mesh>
                <coneGeometry args={[0.3, 0.6, 24]} />
                {base}
              </mesh>
              <mesh position={[0, -0.06, 0.16]} scale={[0.6, 0.7, 0.3]}>
                <coneGeometry args={[0.3, 0.6, 24]} />
                {inner}
              </mesh>
            </group>
          ))}
        </>
      )
    case "round-ears":
      return (
        <>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.72, 0.72, 0]}>
              <mesh scale={[1, 1, 0.6]}>
                <sphereGeometry args={[0.3, 24, 24]} />
                {base}
              </mesh>
              <mesh position={[0, 0, 0.12]} scale={[1, 1, 0.4]}>
                <sphereGeometry args={[0.18, 20, 20]} />
                {inner}
              </mesh>
            </group>
          ))}
        </>
      )
    case "horns":
      return (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.45, 0.98, 0]} rotation={[0, 0, -s * 0.3]}>
              <coneGeometry args={[0.14, 0.45, 20]} />
              {accent}
            </mesh>
          ))}
        </>
      )
    case "tufts":
      return (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.6, 0.88, 0]} rotation={[0, 0, -s * 0.75]}>
              <coneGeometry args={[0.16, 0.5, 16]} />
              {base}
            </mesh>
          ))}
          <mesh position={[0, -0.08, 1.08]} rotation={[Math.PI / 2 + 0.3, 0, 0]}>
            <coneGeometry args={[0.07, 0.16, 16]} />
            {accent}
          </mesh>
        </>
      )
  }
}
