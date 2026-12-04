import React, { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls, Sky } from '@react-three/drei'
import * as THREE from 'three'
import type { PumpStatus, SensorReading } from '@/types/twin'

export interface InspectedPart {
  id: string
  title: string
  status: string
  description: string
  metrics: { label: string; value: string }[]
}

interface SceneProps {
  reading: SensorReading | null
  pump: PumpStatus | null
  wireframe: boolean
  onSelectPart: (part: InspectedPart) => void
}

function socColor(pct: number): string {
  if (pct < 20) return '#ef4444'
  if (pct < 60) return '#f59e0b'
  return '#22c55e'
}

/** Animated water particles flowing from pump along drip manifold when pump is ON */
const DripWaterParticles: React.FC<{ active: boolean }> = ({ active }) => {
  const pointsRef = useRef<THREE.Points>(null)
  const count = 42

  const geometry = useMemo(() => {
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const row = i % 3
      const zOffset = (row - 1) * 1.4
      const t = (i / count)
      pos[i * 3 + 0] = 0.2 + t * 5.2
      pos[i * 3 + 1] = 0.22
      pos[i * 3 + 2] = zOffset
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return geo
  }, [])

  useFrame((_, delta) => {
    if (!pointsRef.current || !active) return
    const attr = pointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute
    const dt = Math.min(delta, 0.05)
    for (let i = 0; i < count; i++) {
      let x = attr.getX(i) + dt * 2.2
      if (x > 5.4) x = 0.2
      attr.setX(i, x)
    }
    attr.needsUpdate = true
  })

  if (!active) return null
  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial color="#38bdf8" size={0.14} transparent opacity={0.85} />
    </points>
  )
}

/** Animated condensation droplets falling from Peltier condenser into tank inlet */
const CondensationDroplets: React.FC<{ active: boolean }> = ({ active }) => {
  const groupRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!groupRef.current || !active) return
    const t = clock.getElapsedTime()
    groupRef.current.children.forEach((drop, idx) => {
      const phase = (t * 1.6 + idx * 0.25) % 1
      drop.position.x = -2.2 + phase * 1.05
      drop.position.y = 1.45 - phase * 0.12
    })
  })

  if (!active) return null
  return (
    <group ref={groupRef}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-2.0, 1.4, 0.6]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.4} />
        </mesh>
      ))}
    </group>
  )
}

const PrototypeAssembly: React.FC<SceneProps> = ({ reading, pump, wireframe, onSelectPart }) => {
  const ledRef = useRef<THREE.Mesh>(null)
  const impellerRef = useRef<THREE.Mesh>(null)
  const fanRef = useRef<THREE.Mesh>(null)
  const cropsRef = useRef<THREE.Group>(null)

  const solarTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/solar/MultiCrystalline.png')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(4, 2)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const soilTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/soil/soil_realistic.jpg')
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(4, 3)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])

  const solarW = reading?.solar_power_w ?? 95
  const batteryPct = reading?.battery_level_pct ?? 75
  const tankPct = reading?.tank_level_pct ?? 55
  const soilPct = reading?.soil_moisture_pct ?? 45
  const tempC = reading?.temperature_c ?? 29
  const humidityPct = reading?.humidity_pct ?? 68
  const awhActive = reading?.awh_active ?? true
  const pumpOn = pump?.is_on ?? false

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()
    if (ledRef.current) {
      const mat = ledRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = Math.sin(t * 7) > 0 ? 1 : 0.2
    }
    if (impellerRef.current && pumpOn) {
      impellerRef.current.rotation.z += delta * 9
    }
    if (fanRef.current && awhActive) {
      fanRef.current.rotation.z += delta * 10
    }
    if (cropsRef.current) {
      cropsRef.current.children.forEach((child, i) => {
        child.rotation.z = Math.sin(t * 1.6 + i * 0.4) * 0.035
      })
    }
  })

  const tankFillHeight = Math.max(0.08, (tankPct / 100) * 2.2)
  const batteryFillHeight = Math.max(0.06, (batteryPct / 100) * 0.9)
  const soilTint = soilPct < 30 ? '#b45309' : soilPct > 55 ? '#5c4033' : '#85583a'
  const plantColor = soilPct < 28 ? '#eab308' : '#16a34a'

  return (
    <group>
      {/* Ground Terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[26, 20]} />
        <meshStandardMaterial color="#d6c2a5" roughness={0.95} wireframe={wireframe} />
      </mesh>

      {/* 1. SOLAR PANEL */}
      <group
        position={[-4.5, 0, -2.0]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'solar',
            title: 'Solar PV Array (150W)',
            status: solarW > 20 ? 'Generating Power' : 'Low Irradiance',
            description: 'Powers the Peltier condensation unit, ESP32 node, and charges the LiFePO4 battery bank.',
            metrics: [
              { label: 'Current Output', value: `${solarW.toFixed(1)} W` },
              { label: 'Mode', value: reading?.data_source ?? 'SIMULATION' },
            ],
          })
        }}
      >
        <mesh position={[0, 0.08, 0]} receiveShadow>
          <boxGeometry args={[1.6, 0.16, 1.4]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
        <mesh position={[0, 1.0, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.11, 1.8, 12]} />
          <meshStandardMaterial color="#475569" metalness={0.7} />
        </mesh>
        <group position={[0, 1.95, 0]} rotation={[0.48, 0.2, 0]}>
          <mesh castShadow>
            <boxGeometry args={[2.5, 0.08, 1.6]} />
            <meshStandardMaterial map={solarTex} roughness={0.2} metalness={0.4} wireframe={wireframe} />
          </mesh>
        </group>
        <Html position={[0, 2.9, 0]} center distanceFactor={14}>
          <div className="rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-amber-300 shadow">
            Solar {solarW.toFixed(0)}W
          </div>
        </Html>
      </group>

      {/* 2. BATTERY BANK */}
      <group
        position={[-4.2, 0, 1.1]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'battery',
            title: 'LiFePO4 Battery Storage',
            status: batteryPct < 20 ? 'Low Reserve Warning' : 'Healthy Charge',
            description: 'Stores surplus solar energy for continuous night/cloudy-day AWG & pump operation.',
            metrics: [
              { label: 'State of Charge', value: `${batteryPct.toFixed(1)}%` },
              { label: 'Safety Cutoff', value: '12% SoC' },
            ],
          })
        }}
      >
        <mesh position={[0, 0.55, 0]} castShadow>
          <boxGeometry args={[1.0, 1.1, 0.7]} />
          <meshStandardMaterial color="#1e293b" transparent opacity={0.45} />
        </mesh>
        <mesh position={[0, 0.1 + batteryFillHeight / 2, 0]}>
          <boxGeometry args={[0.85, batteryFillHeight, 0.56]} />
          <meshStandardMaterial color={socColor(batteryPct)} emissive={socColor(batteryPct)} emissiveIntensity={0.25} />
        </mesh>
        <Html position={[0, 1.45, 0]} center distanceFactor={14}>
          <div className="rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 shadow">
            Battery {batteryPct.toFixed(0)}%
          </div>
        </Html>
      </group>

      {/* 3. ESP32 CONTROLLER */}
      <group
        position={[-2.7, 0, 2.2]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'esp32',
            title: 'ESP32 IoT Controller & Telemetry Hub',
            status: reading?.is_hardware_data ? 'Live Hardware Connected' : 'Simulation Mode Mirror',
            description: 'Reads DHT22, capacitive soil probe, PV/battery ADC, ultrasonic tank level, and drives pump/Peltier relays.',
            metrics: [
              { label: 'Device ID', value: reading?.device_id ?? 'esp32-awh-01' },
              { label: 'Air Temp / RH', value: `${tempC}°C / ${humidityPct}%` },
            ],
          })
        }}
      >
        <mesh position={[0, 0.9, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.06, 1.8, 8]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        <mesh position={[0, 1.4, 0.12]} castShadow>
          <boxGeometry args={[0.48, 0.62, 0.24]} />
          <meshStandardMaterial color="#0284c7" metalness={0.3} roughness={0.35} wireframe={wireframe} />
        </mesh>
        <mesh position={[0.16, 1.85, 0.12]}>
          <cylinderGeometry args={[0.015, 0.015, 0.4, 6]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh ref={ledRef} position={[0, 1.55, 0.25]}>
          <sphereGeometry args={[0.04, 8, 8]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={1} />
        </mesh>
      </group>

      {/* 4. ATMOSPHERIC WATER GENERATOR & CONDENSATION UNIT */}
      <group
        position={[-2.6, 0, -0.4]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'awh',
            title: 'Peltier Atmospheric Water Generator & Condenser',
            status: awhActive ? `Condensing (${reading?.awh_rate_lph ?? 0} L/hr)` : 'Standby',
            description: 'Cools humid air below dew point across anodized aluminum fins to harvest liquid water from air.',
            metrics: [
              { label: 'Condenser Plate', value: `${reading?.condenser_temp_c ?? 10}°C` },
              { label: 'Dew Point', value: `${reading?.dew_point_c ?? 20}°C` },
              { label: 'Harvested Today', value: `${reading?.water_collected_liters ?? 0} L` },
            ],
          })
        }}
      >
        {/* Main AWH Cabinet */}
        <mesh position={[0, 0.95, 0]} castShadow>
          <boxGeometry args={[1.3, 1.8, 1.1]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.3} wireframe={wireframe} />
        </mesh>
        {/* Condensation Fin Grill */}
        <mesh position={[0.66, 0.95, 0]}>
          <boxGeometry args={[0.04, 1.3, 0.85]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.8} roughness={0.2} />
        </mesh>
        {/* Intake Fan */}
        <mesh ref={fanRef} position={[0, 1.15, 0.57]}>
          <torusGeometry args={[0.32, 0.05, 6, 12]} />
          <meshStandardMaterial color={awhActive ? '#0ea5e9' : '#64748b'} />
        </mesh>
        {/* Drain tray + pipe into tank */}
        <mesh position={[0.85, 1.35, 0.2]} rotation={[0, 0, -0.1]}>
          <boxGeometry args={[0.65, 0.06, 0.35]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} />
        </mesh>
        <Html position={[0, 2.2, 0]} center distanceFactor={14}>
          <div className="rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-sky-300 shadow">
            AWH {awhActive ? 'ACTIVE' : 'IDLE'}
          </div>
        </Html>
      </group>
      <CondensationDroplets active={awhActive} />

      {/* 5. WATER COLLECTION TANK */}
      <group
        position={[-0.6, 0, -0.4]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'tank',
            title: 'Water Collection Storage Tank',
            status: `${tankPct.toFixed(1)}% Full (${reading?.water_tank_liters ?? 0} L)`,
            description: 'Stores condensed atmospheric water with ultrasonic level sensing for dry-run pump protection.',
            metrics: [
              { label: 'Water Volume', value: `${reading?.water_tank_liters ?? 0} / ${reading?.tank_capacity_liters ?? 50} L` },
              { label: 'Fill Level', value: `${tankPct.toFixed(1)}%` },
            ],
          })
        }}
      >
        {/* Tank Base */}
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[1.15, 1.2, 0.16, 20]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        {/* Translucent Tank Shell */}
        <mesh position={[0, 1.35, 0]} castShadow>
          <cylinderGeometry args={[1.05, 1.05, 2.4, 24]} />
          <meshStandardMaterial color="#0284c7" transparent opacity={0.32} roughness={0.15} wireframe={wireframe} />
        </mesh>
        {/* Dynamic Water Volume */}
        <mesh position={[0, 0.2 + tankFillHeight / 2, 0]}>
          <cylinderGeometry args={[0.96, 0.96, tankFillHeight, 24]} />
          <meshStandardMaterial color="#0ea5e9" transparent opacity={0.82} />
        </mesh>
        {/* Tank Cap */}
        <mesh position={[0, 2.6, 0]}>
          <cylinderGeometry args={[1.08, 1.08, 0.14, 24]} />
          <meshStandardMaterial color="#0369a1" />
        </mesh>
        <Html position={[0, 3.05, 0]} center distanceFactor={14}>
          <div className="rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-sky-200 shadow">
            Tank {tankPct.toFixed(0)}%
          </div>
        </Html>
      </group>

      {/* 6. IRRIGATION PUMP & PIPES */}
      <group
        position={[0.7, 0, 1.2]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'pump',
            title: 'DC Irrigation Pump & Drip Manifold',
            status: pumpOn ? `IRRIGATING (${pump?.flow_rate_lpm ?? 2.5} L/min)` : 'Standby',
            description: 'Delivers harvested tank water to crop root zones under automated moisture + safety interlock control.',
            metrics: [
              { label: 'Pump State', value: pumpOn ? 'ON' : 'OFF' },
              { label: 'Control Mode', value: (pump?.mode ?? 'auto').toUpperCase() },
            ],
          })
        }}
      >
        {/* Pump housing */}
        <mesh position={[0, 0.35, 0]} castShadow>
          <boxGeometry args={[0.75, 0.65, 0.55]} />
          <meshStandardMaterial color="#0284c7" metalness={0.5} roughness={0.35} />
        </mesh>
        {/* Spinning Impeller */}
        <mesh ref={impellerRef} position={[0, 0.35, 0.29]}>
          <torusGeometry args={[0.16, 0.04, 6, 8]} />
          <meshStandardMaterial color={pumpOn ? '#22c55e' : '#94a3b8'} />
        </mesh>
        {/* Intake pipe from Tank */}
        <mesh position={[-0.65, 0.3, -0.7]} rotation={[0.45, 0.55, Math.PI / 2]}>
          <cylinderGeometry args={[0.06, 0.06, 1.5, 10]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        {/* Main Header Pipe to Soil Bed */}
        <mesh position={[0.4, 0.12, -1.2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 3.6, 10]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      </group>

      {/* 3 Drip Lateral Pipes across soil bed */}
      {[-1.4, 0, 1.4].map((zOff, idx) => (
        <mesh key={idx} position={[3.3, 0.14, zOff]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.04, 0.04, 5.2, 8]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      ))}
      <DripWaterParticles active={pumpOn} />

      {/* 7. SOIL BED, PLANTS & SOIL MOISTURE SENSORS */}
      <group
        position={[3.4, 0, 0]}
        onClick={(e) => {
          e.stopPropagation()
          onSelectPart({
            id: 'soil',
            title: 'Cultivated Soil Bed, Crops & Moisture Probes',
            status: soilPct < 35 ? 'Dry — Needs Irrigation' : 'Optimal Root Moisture',
            description: 'Semi-arid soil plot monitored by capacitive moisture probes with automated drip lines.',
            metrics: [
              { label: 'Soil Moisture', value: `${soilPct.toFixed(1)}%` },
              { label: 'Min / Target', value: `${pump?.soil_moisture_min ?? 35}% / ${pump?.soil_moisture_target ?? 62}%` },
            ],
          })
        }}
      >
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <boxGeometry args={[5.4, 0.14, 4.4]} />
          <meshStandardMaterial map={soilTex} color={soilTint} roughness={0.92} wireframe={wireframe} />
        </mesh>

        {/* Soil Moisture Probes */}
        {[-1.4, 1.4].map((zPos, i) => (
          <group key={i} position={[-1.2, 0.25, zPos]}>
            <mesh>
              <boxGeometry args={[0.14, 0.4, 0.14]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
            <mesh position={[0, 0.24, 0]}>
              <sphereGeometry args={[0.06, 8, 8]} />
              <meshBasicMaterial color={soilPct < 35 ? '#ef4444' : '#22c55e'} />
            </mesh>
          </group>
        ))}

        {/* Crop Plants */}
        <group ref={cropsRef}>
          {[-1.4, 0, 1.4].flatMap((z) =>
            [-1.8, -0.9, 0, 0.9, 1.8].map((x) => (
              <group key={`${x}-${z}`} position={[x, 0.13, z]}>
                <mesh position={[0, 0.45, 0]} castShadow>
                  <cylinderGeometry args={[0.04, 0.06, 0.9, 6]} />
                  <meshStandardMaterial color={plantColor} wireframe={wireframe} />
                </mesh>
                <mesh position={[0.16, 0.55, 0]} rotation={[0, 0, 0.45]}>
                  <boxGeometry args={[0.35, 0.04, 0.12]} />
                  <meshStandardMaterial color={plantColor} />
                </mesh>
                <mesh position={[-0.16, 0.45, 0]} rotation={[0, 0, -0.45]}>
                  <boxGeometry args={[0.35, 0.04, 0.12]} />
                  <meshStandardMaterial color={plantColor} />
                </mesh>
              </group>
            )),
          )}
        </group>

        <Html position={[0, 1.5, 0]} center distanceFactor={14}>
          <div className="rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 shadow">
            Soil {soilPct.toFixed(0)}%
          </div>
        </Html>
      </group>
    </group>
  )
}

export const SolarAwhScene: React.FC<SceneProps> = (props) => {
  return (
    <Canvas shadows camera={{ position: [4.5, 6.2, 9.5], fov: 46 }} className="h-full w-full rounded-xl">
      <Sky sunPosition={[10, 8, 6]} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[8, 12, 6]} intensity={1.3} castShadow shadow-mapSize={[1024, 1024]} />
      <PrototypeAssembly {...props} />
      <OrbitControls enableDamping dampingFactor={0.07} minDistance={4} maxDistance={20} maxPolarAngle={Math.PI / 2.1} />
    </Canvas>
  )
}
