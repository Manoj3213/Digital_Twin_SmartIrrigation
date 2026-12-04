import React, { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, Line as DreiLine, OrbitControls, Sky } from '@react-three/drei'
import * as THREE from 'three'
import type { PumpStatus, SensorReading } from '@/types/twin'

export interface InspectedPart {
  id: string
  title: string
  status: string
  description: string
  metrics: { label: string; value: string }[]
}

export type CameraPreset = 'overview' | 'solar' | 'awg' | 'tank_pump' | 'field'

interface SceneProps {
  reading: SensorReading | null
  pump: PumpStatus | null
  wireframe: boolean
  showLabels?: boolean
  showWorkflowArrows?: boolean
  cameraPreset?: CameraPreset
  cameraPresetTick?: number
  onSelectPart: (part: InspectedPart) => void
}

const CAMERA_TARGETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [0.8, 7.2, 14.5], target: [-0.4, 1.1, 0.2] },
  solar: { pos: [-6.0, 4.9, 7.4], target: [-6.0, 1.55, -0.2] },
  awg: { pos: [-3.15, 3.2, 5.2], target: [-3.15, 1.25, -0.35] },
  tank_pump: { pos: [0.35, 4.1, 7.2], target: [0.05, 1.65, 0.25] },
  field: { pos: [5.0, 4.5, 7.2], target: [4.85, 0.55, 0.0] },
}

function socColor(pct: number): string {
  if (pct < 20) return '#ef4444'
  if (pct < 60) return '#f59e0b'
  return '#22c55e'
}

/** Smoothly glides camera when user picks a CameraPreset */
const CameraRig: React.FC<{ preset: CameraPreset; tick?: number }> = ({ preset, tick = 0 }) => {
  const { camera } = useThree()
  const controlsRef = useRef<any>(null)
  const animRef = useRef(false)
  const goalPos = useRef(new THREE.Vector3(...CAMERA_TARGETS.overview.pos))
  const goalTarget = useRef(new THREE.Vector3(...CAMERA_TARGETS.overview.target))

  useEffect(() => {
    const cfg = CAMERA_TARGETS[preset] ?? CAMERA_TARGETS.overview
    goalPos.current.set(...cfg.pos)
    goalTarget.current.set(...cfg.target)
    animRef.current = true
  }, [preset, tick])

  useFrame((_, delta) => {
    if (!animRef.current) return
    const alpha = 1 - Math.exp(-6.5 * Math.min(delta, 0.1))
    camera.position.lerp(goalPos.current, alpha)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(goalTarget.current, alpha)
      controlsRef.current.update()
    }
    if (camera.position.distanceTo(goalPos.current) < 0.05) {
      camera.position.copy(goalPos.current)
      if (controlsRef.current) {
        controlsRef.current.target.copy(goalTarget.current)
        controlsRef.current.update()
      }
      animRef.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.07}
      minDistance={3.5}
      maxDistance={28}
      maxPolarAngle={Math.PI / 2.08}
      onStart={() => {
        animRef.current = false
      }}
    />
  )
}

/** Animated golden sunlight beams hitting the 3 solar panels */
const SunlightRays: React.FC<{ active: boolean }> = ({ active }) => {
  const groupRef = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!groupRef.current || !active) return
    const t = clock.getElapsedTime()
    groupRef.current.children.forEach((ray, i) => {
      const phase = (t * 0.85 + i * 0.16) % 1
      ray.position.y = 5.6 - phase * 2.6
      ray.position.x = -7.8 + (i % 3) * 0.9 + phase * 0.75
    })
  })
  if (!active) return null
  return (
    <group ref={groupRef}>
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh
          key={i}
          position={[-7.6 + (i % 3) * 0.9, 4.6, -2.9 + Math.floor(i / 3) * 1.4]}
          rotation={[0.22, 0, -0.28]}
        >
          <cylinderGeometry args={[0.025, 0.025, 1.05, 6]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.62} />
        </mesh>
      ))}
    </group>
  )
}

/** Animated energy pulses flowing along electrical conduit cables */
const CablePulses: React.FC<{ curves: THREE.QuadraticBezierCurve3[]; active: boolean }> = ({ curves, active }) => {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || !active) return
    const t = clock.getElapsedTime()
    ref.current.children.forEach((mesh, idx) => {
      const c = curves[idx]
      if (c) mesh.position.copy(c.getPoint((t * 0.42 + idx * 0.19) % 1))
    })
  })
  if (!active) return null
  return (
    <group ref={ref}>
      {curves.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.052, 8, 8]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
      ))}
    </group>
  )
}

/** Animated directional arrows for air intake and water pipelines */
const AnimatedFlowArrows: React.FC<{
  start: [number, number, number]
  end: [number, number, number]
  color: string
  count?: number
  speed?: number
  active: boolean
}> = ({ start, end, color, count = 4, speed = 0.65, active }) => {
  const ref = useRef<THREE.Group>(null)
  const quat = useMemo(() => {
    const dir = new THREE.Vector3(end[0] - start[0], end[1] - start[1], end[2] - start[2]).normalize()
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  }, [start, end])

  useFrame(({ clock }) => {
    if (!ref.current || !active) return
    const t = clock.getElapsedTime()
    ref.current.children.forEach((m, i) => {
      const p = (t * speed + i / count) % 1
      m.position.set(
        start[0] + (end[0] - start[0]) * p,
        start[1] + (end[1] - start[1]) * p,
        start[2] + (end[2] - start[2]) * p,
      )
    })
  })

  if (!active) return null
  return (
    <group ref={ref}>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i} quaternion={quat}>
          <coneGeometry args={[0.072, 0.21, 8]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

/** Condensation droplets forming on serpentine cooling coils and draining into tank */
const CondenserDroplets: React.FC<{ active: boolean }> = ({ active }) => {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || !active) return
    const t = clock.getElapsedTime()
    ref.current.children.forEach((m, i) => {
      if (i < 8) {
        const p = (t * 1.15 + i * 0.14) % 1
        m.position.set(-3.1 + (i % 4) * 0.2, 1.55 - p * 0.8, -0.58 + Math.floor(i / 4) * 0.36)
      } else {
        const p = (t * 1.25 + (i - 8) * 0.25) % 1
        m.position.set(-2.2 + p * 1.25, 0.78 - p * 0.08, -0.4)
      }
    })
  })
  if (!active) return null
  return (
    <group ref={ref}>
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.044, 8, 8]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.55} />
        </mesh>
      ))}
    </group>
  )
}

/** Dripping emitter droplets near plants + 2 rotating sprinkler heads */
const FieldIrrigationEffects: React.FC<{ active: boolean }> = ({ active }) => {
  const dripRef = useRef<THREE.Group>(null)
  const sp1Ref = useRef<THREE.Group>(null)
  const sp2Ref = useRef<THREE.Group>(null)

  useFrame(({ clock }, delta) => {
    if (!active) return
    const t = clock.getElapsedTime()
    if (dripRef.current) {
      dripRef.current.children.forEach((d, i) => {
        const row = i % 4
        const col = Math.floor(i / 4)
        const p = (t * 1.9 + i * 0.11) % 1
        d.position.set(2.85 + col * 1.08, 0.22 - p * 0.15, -1.8 + row * 1.2)
      })
    }
    if (sp1Ref.current) sp1Ref.current.rotation.y += delta * 6.5
    if (sp2Ref.current) sp2Ref.current.rotation.y -= delta * 6.5
  })

  if (!active) return null
  return (
    <>
      <group ref={dripRef}>
        {Array.from({ length: 20 }).map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.038, 6, 6]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
        ))}
      </group>
      {[
        { ref: sp1Ref, pos: [4.95, 0.88, -1.8] as [number, number, number] },
        { ref: sp2Ref, pos: [6.05, 0.88, 1.8] as [number, number, number] },
      ].map((sp, idx) => (
        <group key={idx} ref={sp.ref} position={sp.pos}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.025, 0.5, 8]} />
            <meshStandardMaterial color="#0284c7" metalness={0.7} />
          </mesh>
          {[-0.55, -0.3, 0.3, 0.55].map((x, j) => (
            <mesh key={j} position={[x, -0.06, 0]}>
              <sphereGeometry args={[0.045, 6, 6]} />
              <meshBasicMaterial color="#7dd3fc" transparent opacity={0.85} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  )
}

const PrototypeAssembly: React.FC<Omit<SceneProps, 'cameraPreset' | 'cameraPresetTick'>> = ({
  reading,
  pump,
  wireframe,
  showLabels = true,
  showWorkflowArrows = true,
  onSelectPart,
}) => {
  const ledRef = useRef<THREE.Mesh>(null)
  const fanRef = useRef<THREE.Group>(null)
  const motorImpellerRef = useRef<THREE.Group>(null)
  const cropsRef = useRef<THREE.Group>(null)
  const waterSurfaceRef = useRef<THREE.Mesh>(null)

  const solarTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/solar/MultiCrystalline.png')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(4, 2)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const grassTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/soil/gazon_realistic.jpg')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(12, 10)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const concreteTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/solar/Concrete_Aggregate_Smoke.jpg')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(4, 3)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const metalTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/solar/Metal_Rough.jpg')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const soilTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/soil/soil_realistic.jpg')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(6, 5)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const solarW = reading?.solar_power_w ?? 95
  const batteryPct = reading?.battery_level_pct ?? 75
  const tankPct = reading?.tank_level_pct ?? 55
  const soilPct = reading?.soil_moisture_pct ?? null
  const soilCond = (reading?.soil_condition || '').toUpperCase()
  const tempC = reading?.temperature_c ?? 29
  const humidityPct = reading?.humidity_pct ?? 68
  const awhActive = reading?.awh_active ?? true
  const pumpOn = pump?.is_on ?? false
  const lowTankWarn = tankPct <= 15

  // Electrical cable conduits (Solar -> Charge Controller -> Battery -> AWG / Pump / IoT Mast)
  const cableCurves = useMemo(() => {
    const makeCurve = (a: [number, number, number], b: [number, number, number]) =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(...a),
        new THREE.Vector3((a[0] + b[0]) / 2, 0.16, (a[2] + b[2]) / 2 + 0.3),
        new THREE.Vector3(...b),
      )
    return [
      makeCurve([-6.8, 0.95, -2.0], [-5.45, 0.85, -0.35]), // Solar -> Charge Controller
      makeCurve([-5.45, 0.6, -0.35], [-5.65, 0.6, 2.05]),  // Charge Controller -> Battery
      makeCurve([-5.15, 0.55, 2.05], [-3.25, 0.5, -0.4]),   // Battery -> AWG Condenser
      makeCurve([-5.15, 0.42, 2.05], [0.9, 0.42, 1.35]),    // Battery -> Electric Water Pump
      makeCurve([-5.15, 0.35, 2.05], [-1.85, 0.85, 3.25]),   // Battery -> IoT Sensor Hub
    ]
  }, [])

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()
    if (ledRef.current) {
      const mat = ledRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = Math.sin(t * 7) > 0 ? 1 : 0.2
    }
    if (fanRef.current && awhActive) fanRef.current.rotation.x += delta * 13
    if (motorImpellerRef.current && pumpOn) motorImpellerRef.current.rotation.x += delta * 16
    if (waterSurfaceRef.current) {
      waterSurfaceRef.current.position.y = 0.2 + tankFillHeight + Math.sin(t * 2.4) * 0.015
    }
    if (cropsRef.current) {
      cropsRef.current.children.forEach((child, i) => {
        child.rotation.z = Math.sin(t * 1.4 + i * 0.35) * 0.03
      })
    }
  })

  const tankFillHeight = Math.max(0.1, (tankPct / 100) * 2.45)
  const batteryFillHeight = Math.max(0.08, (batteryPct / 100) * 1.05)

  const isDry = soilCond === 'DRY SOIL' || (soilPct !== null && soilPct < 30)
  const isVeryWet = soilCond === 'VERY WET SOIL' || (soilPct !== null && soilPct >= 75)
  const isMoist = soilCond === 'MOIST SOIL' || (soilPct !== null && soilPct >= 50)
  const soilTint = isDry ? '#b45309' : isVeryWet ? '#2e1f16' : isMoist ? '#5c4033' : '#85583a'
  const soilRoughness = isVeryWet ? 0.2 : isMoist ? 0.6 : 0.94
  const plantColor = isDry ? '#eab308' : isVeryWet ? '#15803d' : '#16a34a'

  return (
    <group>
      {/* Realistic Meadow Farm Ground + Concrete Prototype Pad */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[42, 32]} />
        <meshStandardMaterial map={grassTex} color="#dbe7d0" roughness={0.95} wireframe={wireframe} />
      </mesh>
      <mesh position={[-2.9, 0.03, 0.2]} receiveShadow>
        <boxGeometry args={[11.2, 0.08, 8.2]} />
        <meshStandardMaterial map={concreteTex} color="#d1d5db" roughness={0.88} wireframe={wireframe} />
      </mesh>

      {/* Electrical Conduit Cables + Animated Power Flow */}
      {cableCurves.map((curve, idx) => (
        <DreiLine key={idx} points={curve.getPoints(20)} color="#f59e0b" lineWidth={2.4} />
      ))}
      <CablePulses curves={cableCurves} active={solarW > 5 || batteryPct > 15} />

      {/* 1. SOLAR POWER GENERATION UNIT (3 High-Efficiency PV Panels + Sunlight + Charge Controller + Battery) */}
      <SunlightRays active={solarW > 10} />
      <group
        position={[-6.9, 0, -2.1]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'solar-unit',
            title: '3-Panel High-Efficiency Solar PV Array',
            status: solarW > 15 ? `Generating ${solarW.toFixed(1)} W` : 'Night / Low Irradiance',
            description: 'Three monocrystalline PV panels on galvanized truss racking feeding the MPPT controller.',
            metrics: [
              { label: 'Live Solar Output', value: `${solarW.toFixed(1)} W` },
              { label: 'Array Rating', value: '3 × 50W (150W)' },
            ],
          })
        }}
      >
        {[-1.35, 0, 1.35].map((zOff, idx) => (
          <group key={idx} position={[0, 0, zOff]}>
            <mesh position={[0, 0.95, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.095, 1.85, 12]} />
              <meshStandardMaterial map={metalTex} color="#64748b" metalness={0.78} roughness={0.28} />
            </mesh>
            <group position={[0, 1.88, 0]} rotation={[0.42, 0.24, 0]}>
              <mesh castShadow>
                <boxGeometry args={[1.95, 0.06, 1.12]} />
                <meshStandardMaterial map={solarTex} roughness={0.16} metalness={0.5} wireframe={wireframe} />
              </mesh>
              <mesh position={[0, -0.04, 0]}>
                <boxGeometry args={[2.01, 0.03, 1.18]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} />
              </mesh>
            </group>
          </group>
        ))}
        {showLabels && (
          <Html position={[0, 3.05, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-amber-300 shadow">
              Solar Array · {solarW.toFixed(0)} W
            </div>
          </Html>
        )}
      </group>

      {/* MPPT Solar Charge Controller */}
      <group
        position={[-5.45, 0, -0.35]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'charge-controller',
            title: 'MPPT Solar Charge Controller',
            status: solarW > 10 ? 'Charging Battery & Bus Active' : 'Battery Discharge Mode',
            description: 'Tracks maximum power point, protects battery from overcharge, and distributes DC power.',
            metrics: [
              { label: 'PV Input', value: `${solarW.toFixed(1)} W` },
              { label: 'Battery SoC', value: `${batteryPct.toFixed(1)}%` },
            ],
          })
        }}
      >
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[0.46, 1.32, 0.4]} />
          <meshStandardMaterial color="#1e293b" metalness={0.45} />
        </mesh>
        <mesh position={[0.24, 1.06, 0]}>
          <planeGeometry args={[0.24, 0.14]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
        {showLabels && (
          <Html position={[0, 1.65, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded bg-slate-900/85 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200 shadow">
              Charge Controller
            </div>
          </Html>
        )}
      </group>

      {/* High-Capacity Battery Storage Unit */}
      <group
        position={[-5.65, 0, 2.05]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'battery',
            title: 'High-Capacity LiFePO4 Battery Bank',
            status: batteryPct < 20 ? 'Low Battery Reserve' : 'Healthy Charge',
            description: 'Multi-cell storage unit powering the AWG condenser, water pump, and IoT sensors.',
            metrics: [
              { label: 'Battery Level', value: `${batteryPct.toFixed(1)}%` },
              { label: 'Capacity', value: '600 Wh · 12.8V' },
            ],
          })
        }}
      >
        <mesh position={[0, 0.62, 0]} castShadow>
          <boxGeometry args={[1.1, 1.24, 0.85]} />
          <meshStandardMaterial color="#0f172a" transparent opacity={0.4} />
        </mesh>
        <mesh position={[0, 0.1 + batteryFillHeight / 2, 0]}>
          <boxGeometry args={[0.92, batteryFillHeight, 0.7]} />
          <meshStandardMaterial color={socColor(batteryPct)} emissive={socColor(batteryPct)} emissiveIntensity={0.28} />
        </mesh>
        {/* Copper Battery Terminals */}
        {[-0.28, 0.28].map((zT, idx) => (
          <mesh key={idx} position={[0, 1.28, zT]}>
            <cylinderGeometry args={[0.045, 0.045, 0.08, 10]} />
            <meshStandardMaterial color={idx === 0 ? '#ef4444' : '#334155'} metalness={0.8} />
          </mesh>
        ))}
        {showLabels && (
          <Html position={[0, 1.48, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shadow">
              Battery · {batteryPct.toFixed(0)}%
            </div>
          </Html>
        )}
      </group>

      {/* 2. ATMOSPHERIC WATER HARVESTING UNIT (Fan + Filter + Chamber + Cooling Coils + Peltier + Tray + Outlet) */}
      <group
        position={[-3.15, 0, -0.4]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'awh',
            title: 'Atmospheric Water Generator (AWG & Condenser)',
            status: awhActive ? `Condensing (${reading?.awh_rate_lph ?? 0} L/hr)` : 'Standby',
            description: 'Intake fan draws humid air through filtration onto chilled serpentine condenser coils to harvest water.',
            metrics: [
              { label: 'Air Temp / RH', value: `${tempC}°C / ${humidityPct}%` },
              { label: 'Condenser Plate', value: `${reading?.condenser_temp_c ?? 10}°C` },
              { label: 'Harvested Today', value: `${reading?.water_collected_liters ?? 0} L` },
            ],
          })
        }}
      >
        {/* Transparent Moisture Collection Chamber */}
        <mesh position={[0, 1.15, 0]} castShadow>
          <boxGeometry args={[1.7, 1.9, 1.35]} />
          <meshStandardMaterial color="#bae6fd" transparent opacity={0.24} metalness={0.4} roughness={0.15} wireframe={wireframe} />
        </mesh>
        {/* Refrigeration / Peltier Cooling Mechanism Base */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[1.76, 0.34, 1.4]} />
          <meshStandardMaterial map={metalTex} color="#334155" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh position={[0.45, 0.52, 0.35]} castShadow>
          <cylinderGeometry args={[0.18, 0.18, 0.38, 16]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} />
        </mesh>
        {/* Large Air Intake Shroud & Spinning Fan */}
        <mesh position={[-0.88, 1.3, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.48, 0.48, 0.15, 22]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} />
        </mesh>
        <group ref={fanRef} position={[-0.94, 1.3, 0]}>
          {[0, Math.PI / 3, (2 * Math.PI) / 3].map((ang, idx) => (
            <mesh key={idx} rotation={[ang, 0, 0]}>
              <boxGeometry args={[0.03, 0.78, 0.12]} />
              <meshStandardMaterial color={awhActive ? '#38bdf8' : '#64748b'} />
            </mesh>
          ))}
        </group>
        {/* Dual-Stage Air Filtration Unit */}
        <mesh position={[-0.5, 1.3, 0]}>
          <boxGeometry args={[0.09, 1.25, 1.05]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.9} />
        </mesh>
        {/* Serpentine Cooling Condenser Coils */}
        {[-0.12, 0.08, 0.28, 0.48].map((xOff, idx) => (
          <mesh key={idx} position={[xOff, 1.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.34, 0.045, 8, 20]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.85} roughness={0.18} />
          </mesh>
        ))}
        {/* Condensation Collection Tray + Outlet Pipe to Tank */}
        <mesh position={[0.15, 0.68, 0]} rotation={[0, 0, -0.07]}>
          <boxGeometry args={[1.25, 0.06, 0.96]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} />
        </mesh>
        <mesh position={[1.22, 0.72, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 1.25, 12]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.55} />
        </mesh>
        {showLabels && (
          <Html position={[0, 2.5, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-sky-300 shadow">
              AWG Condenser · {awhActive ? 'ACTIVE' : 'IDLE'}
            </div>
          </Html>
        )}
      </group>
      <AnimatedFlowArrows start={[-4.55, 1.32, -0.4]} end={[-2.6, 1.32, -0.4]} color="#38bdf8" count={4} speed={0.8} active={awhActive} />
      <CondenserDroplets active={awhActive} />

      {/* 3. WATER COLLECTION TANK + LEVEL SENSOR + OVERFLOW DRAINAGE */}
      <group
        position={[-0.75, 0, -0.4]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'tank',
            title: 'Large Transparent Water Storage Tank',
            status: lowTankWarn ? `LOW WATER WARNING (${tankPct.toFixed(1)}%)` : `${tankPct.toFixed(1)}% Full`,
            description: 'Stores harvested water with ultrasonic level sensor, inlet/outlet pipes, and overflow drain.',
            metrics: [
              { label: 'Volume', value: `${reading?.water_tank_liters ?? 0} / ${reading?.tank_capacity_liters ?? 50} L` },
              { label: 'Tank Level', value: `${tankPct.toFixed(1)}%` },
            ],
          })
        }}
      >
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[1.3, 1.36, 0.16, 26]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        <mesh position={[0, 1.45, 0]} castShadow>
          <cylinderGeometry args={[1.18, 1.18, 2.65, 28]} />
          <meshStandardMaterial color="#bae6fd" transparent opacity={0.24} roughness={0.1} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 0.18 + tankFillHeight / 2, 0]}>
          <cylinderGeometry args={[1.1, 1.1, tankFillHeight, 26]} />
          <meshStandardMaterial color={lowTankWarn ? '#f59e0b' : '#0ea5e9'} transparent opacity={0.8} roughness={0.15} />
        </mesh>
        {/* Rippling Water Cap */}
        <mesh ref={waterSurfaceRef} position={[0, 0.2 + tankFillHeight, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.09, 24]} />
          <meshStandardMaterial color="#7dd3fc" transparent opacity={0.65} />
        </mesh>
        {/* Internal Water-Level Sensor Probe */}
        <mesh position={[0.48, 1.48, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 2.45, 8]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
        <mesh position={[0.48, 2.84, 0]}>
          <boxGeometry args={[0.26, 0.16, 0.22]} />
          <meshStandardMaterial color="#0284c7" />
        </mesh>
        {/* Overflow Outlet & Drainage System */}
        <mesh position={[0, 2.55, -1.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.55, 8]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
        <mesh position={[0, 1.3, -1.6]}>
          <cylinderGeometry args={[0.055, 0.055, 2.55, 8]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
        <mesh position={[0, 0.05, -1.6]}>
          <cylinderGeometry args={[0.42, 0.42, 0.1, 14]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        {showLabels && (
          <Html position={[0.1, 3.38, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-bold shadow ${lowTankWarn ? 'bg-red-700 text-white' : 'bg-slate-900/90 text-sky-200'}`}>
              Water Tank · {tankPct.toFixed(0)}%
            </div>
          </Html>
        )}
      </group>

      {/* 4. WATER FILTRATION UNIT + MOTOR-DRIVEN PUMP + SOLENOID VALVES + TRANSPARENT PIPELINES */}
      {/* Transparent Tank -> Filter -> Pump Pipeline */}
      <mesh position={[0.25, 0.34, 0.52]} rotation={[0.38, 0.62, Math.PI / 2]}>
        <cylinderGeometry args={[0.062, 0.062, 2.15, 12]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.45} />
      </mesh>
      <group position={[0.05, 0.42, 0.28]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.17, 0.17, 0.58, 16]} />
          <meshStandardMaterial color="#e0f2fe" transparent opacity={0.55} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.1, 0.1, 0.46, 12]} />
          <meshStandardMaterial color="#ffffff" roughness={0.9} />
        </mesh>
        {showLabels && (
          <Html position={[0, 1.05, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded bg-slate-900/85 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200 shadow">
              Water Filter
            </div>
          </Html>
        )}
      </group>

      {/* Motor-Driven Water Pump */}
      <group
        position={[0.95, 0, 1.38]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'pump',
            title: 'Electric Water Pump & Automatic Valve',
            status: pumpOn ? `ON · Pumping (${pump?.flow_rate_lpm ?? 2.5} L/min)` : 'OFF · Standby',
            description: 'Motor-driven centrifugal pump pushing filtered water through automated distribution pipelines.',
            metrics: [
              { label: 'Pump Status', value: pumpOn ? 'ON' : 'OFF' },
              { label: 'Control Mode', value: (pump?.mode ?? 'auto').toUpperCase() },
            ],
          })
        }}
      >
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[1.1, 0.18, 0.75]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[-0.16, 0.44, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.25, 0.25, 0.66, 18]} />
          <meshStandardMaterial color="#0284c7" metalness={0.68} roughness={0.28} />
        </mesh>
        <group ref={motorImpellerRef} position={[0.26, 0.44, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.23, 0.23, 0.18, 16]} />
            <meshStandardMaterial color="#e2e8f0" transparent opacity={0.42} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.04, 0.36, 0.08]} />
            <meshStandardMaterial color={pumpOn ? '#22c55e' : '#94a3b8'} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <boxGeometry args={[0.04, 0.36, 0.08]} />
            <meshStandardMaterial color={pumpOn ? '#22c55e' : '#94a3b8'} />
          </mesh>
        </group>
        {/* Main Outlet Solenoid Valve */}
        <mesh position={[0.68, 0.44, -0.25]}>
          <boxGeometry args={[0.22, 0.24, 0.22]} />
          <meshStandardMaterial color={pumpOn ? '#16a34a' : '#dc2626'} />
        </mesh>
        {showLabels && (
          <Html position={[0.2, 1.08, 0.15]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shadow">
              Pump · {pumpOn ? 'ON' : 'OFF'}
            </div>
          </Html>
        )}
      </group>

      {/* Main & Secondary Distribution Pipelines */}
      <mesh position={[1.55, 0.18, 0.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.065, 0.065, 4.2, 12]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.48} />
      </mesh>
      <AnimatedFlowArrows start={[-0.2, 0.42, 0.15]} end={[0.95, 0.42, 1.38]} color="#0ea5e9" count={3} speed={0.95} active={pumpOn} />
      <AnimatedFlowArrows start={[1.55, 0.2, 1.5]} end={[1.55, 0.2, -1.9]} color="#0ea5e9" count={4} speed={0.85} active={pumpOn} />

      {/* 5. SMART IRRIGATION AGRICULTURAL FIELD (4 Crop Rows + Drip Pipes + Solenoid Valves + 2 Sprinklers + Sensors) */}
      {[-1.8, -0.6, 0.6, 1.8].map((zOff, idx) => (
        <group key={idx}>
          <mesh position={[4.7, 0.16, zOff]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.042, 0.042, 6.2, 10]} />
            <meshStandardMaterial color="#7dd3fc" transparent opacity={0.55} />
          </mesh>
          <mesh position={[1.75, 0.22, zOff]}>
            <boxGeometry args={[0.16, 0.16, 0.16]} />
            <meshStandardMaterial color={pumpOn ? '#22c55e' : '#64748b'} />
          </mesh>
          <AnimatedFlowArrows start={[1.9, 0.18, zOff]} end={[7.6, 0.18, zOff]} color="#38bdf8" count={4} speed={0.75} active={pumpOn} />
        </group>
      ))}
      {/* Sprinkler Risers */}
      {[
        [4.95, 0.48, -1.8],
        [6.05, 0.48, 1.8],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]}>
          <cylinderGeometry args={[0.035, 0.04, 0.72, 8]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      ))}
      <FieldIrrigationEffects active={pumpOn} />

      {/* Agricultural Soil Bed + 4 Crop Rows + Soil Moisture Sensors */}
      <group
        position={[4.85, 0, 0]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'soil-field',
            title: 'Smart Irrigation Field & Crop Rows',
            status: soilCond || (isDry ? 'Dry — Irrigation Needed' : 'Monitored'),
            description: '4 drip-irrigated crop rows with automated solenoid valves, sprinklers, and soil moisture probes.',
            metrics: [
              { label: 'Soil Moisture', value: soilPct !== null ? `${soilPct.toFixed(1)}%` : soilCond || 'Awaiting AI Photo' },
              { label: 'Irrigation', value: pumpOn ? 'ACTIVE' : 'STANDBY' },
            ],
          })
        }}
      >
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <boxGeometry args={[6.8, 0.14, 5.2]} />
          <meshStandardMaterial map={soilTex} color={soilTint} roughness={soilRoughness} wireframe={wireframe} />
        </mesh>

        {/* Soil Moisture Probes */}
        {[-1.8, 1.8].map((zPos, i) => (
          <group key={i} position={[-1.5, 0.28, zPos]}>
            <mesh>
              <boxGeometry args={[0.14, 0.44, 0.14]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 0.27, 0]}>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshBasicMaterial color={isDry ? '#ef4444' : isVeryWet ? '#0ea5e9' : '#22c55e'} />
            </mesh>
          </group>
        ))}

        {/* Healthy Multi-Row Crops */}
        <group ref={cropsRef}>
          {[-1.8, -0.6, 0.6, 1.8].flatMap((z) =>
            [-2.4, -1.35, -0.3, 0.75, 1.8].map((x) => (
              <group key={`${x}-${z}`} position={[x, 0.13, z]}>
                <mesh position={[0, 0.48, 0]} castShadow>
                  <cylinderGeometry args={[0.04, 0.06, 0.96, 6]} />
                  <meshStandardMaterial color={plantColor} wireframe={wireframe} />
                </mesh>
                <mesh position={[0.18, 0.6, 0]} rotation={[0, 0, 0.45]}>
                  <boxGeometry args={[0.4, 0.04, 0.13]} />
                  <meshStandardMaterial color={plantColor} />
                </mesh>
                <mesh position={[-0.18, 0.46, 0]} rotation={[0, 0, -0.45]}>
                  <boxGeometry args={[0.4, 0.04, 0.13]} />
                  <meshStandardMaterial color={plantColor} />
                </mesh>
                <mesh position={[0, 0.72, 0.16]} rotation={[0.45, 0, 0]}>
                  <boxGeometry args={[0.13, 0.04, 0.36]} />
                  <meshStandardMaterial color={plantColor} />
                </mesh>
              </group>
            )),
          )}
        </group>

        {showLabels && (
          <Html position={[0, 1.75, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shadow">
              {soilPct !== null ? `Crop Field · Soil ${soilPct.toFixed(0)}%` : soilCond || 'Crop Field · Awaiting AI Photo'}
            </div>
          </Html>
        )}
      </group>

      {/* 6. IoT SENSOR MAST (Temp, Humidity, Rain Sensor, ESP32 Controller) */}
      <group
        position={[-1.85, 0, 3.25]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'iot-mast',
            title: 'IoT Weather & Automation Controller Mast',
            status: reading?.is_hardware_data ? 'ESP32 Hardware Online' : 'Software Digital Twin Hub',
            description: 'Houses temperature, humidity, rain-drop detector, and irrigation automation controller.',
            metrics: [
              { label: 'Temperature', value: `${tempC}°C` },
              { label: 'Humidity', value: `${humidityPct}%` },
            ],
          })
        }}
      >
        <mesh position={[0, 1.05, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.065, 2.1, 8]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        <mesh position={[0, 1.4, 0.12]} castShadow>
          <boxGeometry args={[0.48, 0.6, 0.22]} />
          <meshStandardMaterial color="#0284c7" metalness={0.35} roughness={0.35} />
        </mesh>
        <mesh position={[-0.26, 1.95, 0]} rotation={[0.4, 0, 0.2]}>
          <boxGeometry args={[0.28, 0.03, 0.28]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.25, 1.92, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.24, 12]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh ref={ledRef} position={[0, 1.56, 0.25]}>
          <sphereGeometry args={[0.042, 8, 8]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={1} />
        </mesh>
        {showLabels && (
          <Html position={[0, 2.35, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded bg-slate-900/90 px-2 py-0.5 text-[9px] font-semibold text-emerald-200 shadow">
              IoT Hub · Temp/RH/Rain
            </div>
          </Html>
        )}
      </group>

      {/* Process Connecting Arrows */}
      {showWorkflowArrows && (
        <>
          <AnimatedFlowArrows start={[-5.1, 0.25, -1.6]} end={[-3.6, 0.25, -0.75]} color="#facc15" count={2} speed={0.5} active />
          <AnimatedFlowArrows start={[-2.2, 0.74, -0.4]} end={[-1.0, 0.74, -0.4]} color="#38bdf8" count={2} speed={0.75} active={awhActive} />
        </>
      )}
    </group>
  )
}

export const SolarAwhScene: React.FC<SceneProps> = ({ cameraPreset = 'overview', cameraPresetTick = 0, ...rest }) => {
  return (
    <Canvas shadows camera={{ position: CAMERA_TARGETS.overview.pos, fov: 45 }} className="h-full w-full rounded-xl">
      <Sky sunPosition={[10, 9, 6]} />
      <ambientLight intensity={0.68} />
      <directionalLight position={[9, 15, 8]} intensity={1.38} castShadow shadow-mapSize={[1024, 1024]} />
      <PrototypeAssembly {...rest} />
      <CameraRig preset={cameraPreset} tick={cameraPresetTick} />
    </Canvas>
  )
}
