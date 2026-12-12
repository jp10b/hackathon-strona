"use client";
import { Bounds, Float, OrbitControls, RoundedBox, Sparkles, useBounds } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { tiltFor } from "@/components/BalanceScale";
import { METRICS, isNum } from "@/lib/metrics";
import type { RoomSummary } from "@/lib/summary";
import type { Reading, RoomState, Settings } from "@/lib/types";

export interface SceneRoom {
  id: string;
  name: string;
  summary: RoomSummary | null;
  state: RoomState | null;
  reading: Reading | null;
  settings: Settings | null;
  online: boolean;
}

export type Tone = "ok" | "low" | "high" | "mixed" | "offline";

export const TONE_COLOR: Record<Tone, string> = {
  ok: "#b8892b",
  low: "#36668f",
  high: "#c24a26",
  mixed: "#6b5a8e",
  offline: "#a59c8b",
};

export function toneOf(room: Pick<SceneRoom, "summary" | "online">): Tone {
  const s = room.summary;
  if (!room.online || !s || s.balance === null) return "offline";
  if (!s.low.length && !s.high.length) return "ok";
  const tilt = tiltFor(s.low, s.high);
  if (tilt > 0.5) return "high";
  if (tilt < -0.5) return "low";
  return "mixed";
}

// ---------- wymiary sali ------------------------------------------------------
const SIZE = 4.4; // podłoga
const HALF = SIZE / 2;
const WALL_H = 2.2;
const WALL_T = 0.15;
const FLOOR_Y = 0.1; // wierzch podłogi
const WIN = { x0: -1, x1: 1, y0: 0.85, y1: 1.95 }; // otwór okienny w tylnej ścianie

const COLS = 3;
const GAP_X = 6.4;
const GAP_Z = 7;

function layout(n: number) {
  const rows = Math.ceil(n / COLS);
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / COLS);
    const inRow = Math.min(COLS, n - row * COLS);
    const col = i % COLS;
    return new THREE.Vector3((col - (inRow - 1) / 2) * GAP_X, 0, (row - (rows - 1) / 2) * GAP_Z);
  });
}

const damp = THREE.MathUtils.damp;

// ---------- scena ---------------------------------------------------------------

export default function SchoolScene({ rooms, onEnter }: { rooms: SceneRoom[]; onEnter: (id: string) => void }) {
  const positions = useMemo(() => layout(rooms.length), [rooms.length]);
  const anchors = useMemo(() => positions.map((p) => p.clone().add(new THREE.Vector3(0, 0.15, HALF + 1.05))), [positions]);
  const rows = Math.ceil(rooms.length / COLS);
  const groundW = Math.min(rooms.length, COLS) * GAP_X + 2.4;
  const groundD = rows * GAP_Z + 1.6;

  const [hovered, setHovered] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const groups = useRef(new Map<string, THREE.Object3D>());
  const labels = useRef<(HTMLDivElement | null)[]>([]);

  const select = useCallback(
    (id: string) => {
      setFocusId(id);
      setTimeout(() => onEnter(id), 700);
    },
    [onEnter],
  );
  const register = useCallback((id: string, obj: THREE.Object3D | null) => {
    if (obj) groups.current.set(id, obj);
    else groups.current.delete(id);
  }, []);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ position: [10, 34, 40], fov: 28, near: 0.1, far: 300 }}
        gl={{ antialias: true, alpha: true }}
        aria-label="Trójwymiarowa makieta szkoły – kliknij salę, aby wejść"
        onPointerMissed={() => setHovered(null)}
      >
        <hemisphereLight args={["#fff8ec", "#d8c9a8", 0.9]} />
        <ambientLight intensity={0.35} color="#fff3df" />
        <directionalLight
          castShadow
          position={[10, 18, 9]}
          intensity={1.9}
          color="#fff1d6"
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-22}
          shadow-camera-right={22}
          shadow-camera-top={22}
          shadow-camera-bottom={-22}
          shadow-bias={-0.0004}
        />

        <ResponsiveBounds>
          <FocusController focusId={focusId} groups={groups} />
          <group>
            {/* działka szkoły */}
            <RoundedBox args={[groundW, 0.5, groundD]} radius={0.35} position={[0, -0.5, 0]} receiveShadow>
              <meshStandardMaterial color="#e6dcc4" roughness={0.95} />
            </RoundedBox>
            {/* korytarz między skrzydłami */}
            {rows > 1 && (
              <mesh position={[0, -0.24, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <planeGeometry args={[groundW - 1.2, 1.4]} />
                <meshStandardMaterial color="#d9ccb0" roughness={1} />
              </mesh>
            )}
            <Trees w={groundW} d={groundD} />

            {rooms.map((r, i) => (
              <RoomModel
                key={r.id}
                room={r}
                position={positions[i]}
                hovered={hovered === r.id}
                onHover={setHovered}
                onSelect={select}
                register={register}
              />
            ))}
          </group>
        </ResponsiveBounds>

        <LabelProjector anchors={anchors} labels={labels} />

        <OrbitControls
          makeDefault
          enablePan={false}
          minPolarAngle={0.45}
          maxPolarAngle={1.12}
          minAzimuthAngle={-0.95}
          maxAzimuthAngle={0.95}
          minDistance={10}
          maxDistance={70}
        />
      </Canvas>

      {/* etykiety sal: zwykły HTML, pozycja rzutowana z 3D co klatkę */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {rooms.map((r, i) => (
          <div
            key={r.id}
            ref={(el) => {
              labels.current[i] = el;
            }}
            className="absolute left-0 top-0 hidden will-change-transform sm:block"
            style={{ transform: "translate3d(-9999px,-9999px,0)" }}
          >
            <RoomLabel
              room={r}
              tone={toneOf(r)}
              hovered={hovered === r.id}
              onHover={(on) => setHovered(on ? r.id : null)}
              onClick={() => select(r.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Kadr dopasowany do proporcji: na pionowym ekranie kamera odsuwa się dalej. */
function ResponsiveBounds({ children }: { children: React.ReactNode }) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const margin = aspect >= 1.4 ? 0.8 : aspect >= 1 ? 1 : 1.45;
  return (
    <Bounds fit clip observe margin={margin} maxDuration={1.1}>
      {children}
    </Bounds>
  );
}

function LabelProjector({ anchors, labels }: { anchors: THREE.Vector3[]; labels: React.RefObject<(HTMLDivElement | null)[]> }) {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    anchors.forEach((a, i) => {
      const el = labels.current?.[i];
      if (!el) return;
      const p = v.current.copy(a).project(camera);
      const x = ((p.x + 1) / 2) * size.width;
      const y = ((1 - p.y) / 2) * size.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = p.z < 1 ? "1" : "0";
    });
  });
  return null;
}

function FocusController({ focusId, groups }: { focusId: string | null; groups: React.RefObject<Map<string, THREE.Object3D>> }) {
  const bounds = useBounds();
  useEffect(() => {
    const obj = focusId ? groups.current?.get(focusId) : null;
    if (obj) bounds.refresh(obj).clip().fit();
  }, [focusId, bounds, groups]);
  return null;
}

// ---------- sala ------------------------------------------------------------------

function RoomModel({
  room,
  position,
  hovered,
  onHover,
  onSelect,
  register,
}: {
  room: SceneRoom;
  position: THREE.Vector3;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  register: (id: string, obj: THREE.Object3D | null) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const plinthMat = useRef<THREE.MeshStandardMaterial>(null);

  const tone = toneOf(room);
  const color = TONE_COLOR[tone];
  const alert = tone !== "offline" && (room.summary?.balance ?? 100) < 60;

  useEffect(() => {
    register(room.id, group.current);
    return () => register(room.id, null);
  }, [room.id, register]);

  useFrame((state, dt) => {
    if (group.current) group.current.position.y = damp(group.current.position.y, hovered ? 0.3 : 0, 8, dt);
    if (plinthMat.current) {
      const pulse = alert ? 0.35 + 0.35 * Math.sin(state.clock.elapsedTime * 3) : 0;
      plinthMat.current.emissiveIntensity = damp(plinthMat.current.emissiveIntensity, (hovered ? 0.55 : 0.12) + pulse, 6, dt);
    }
  });

  return (
    <group position={position}>
      <group
        ref={group}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(room.id);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onSelect(room.id);
        }}
      >
        {/* cokół w kolorze stanu sali */}
        <RoundedBox args={[SIZE + 0.5, 0.3, SIZE + 0.5]} radius={0.12} position={[0, -0.16, 0]} castShadow receiveShadow>
          <meshStandardMaterial ref={plinthMat} color={color} emissive={color} emissiveIntensity={0.12} roughness={0.6} />
        </RoundedBox>

        {/* podłoga */}
        <mesh position={[0, FLOOR_Y / 2, 0]} receiveShadow>
          <boxGeometry args={[SIZE, FLOOR_Y, SIZE]} />
          <meshStandardMaterial color={tone === "offline" ? "#d9d2c3" : "#e3cfa6"} roughness={0.85} />
        </mesh>

        <Walls />
        <Blackboard />
        <WindowModel open={Boolean(room.state?.window_open)} blinds={room.state?.blinds_pct ?? 0} />
        <Radiator on={Boolean(room.state?.heating_on)} />
        <CeilingFan on={Boolean(room.state?.fan_on)} />
        <SunPatch lux={room.reading?.lux ?? null} />
        <Desks />
        <Students room={room} />
        {room.summary?.status.co2 === "high" && <StuffyAir co2={room.reading?.co2 ?? 0} max={room.settings?.co2_max ?? 1000} />}
        {room.summary?.status.noise_db === "high" && <NoiseRings />}

        <MiniScale summary={room.summary} offline={tone === "offline"} />
      </group>

    </group>
  );
}

function Walls() {
  const wall = <meshStandardMaterial color="#f7f2e7" roughness={0.9} />;
  const backZ = -HALF + WALL_T / 2;
  const h = WALL_H;
  return (
    <group>
      {/* tylna ściana z otworem okiennym */}
      <mesh position={[(-HALF + WIN.x0) / 2, FLOOR_Y + h / 2, backZ]} castShadow receiveShadow>
        <boxGeometry args={[WIN.x0 + HALF, h, WALL_T]} />
        {wall}
      </mesh>
      <mesh position={[(HALF + WIN.x1) / 2, FLOOR_Y + h / 2, backZ]} castShadow receiveShadow>
        <boxGeometry args={[HALF - WIN.x1, h, WALL_T]} />
        {wall}
      </mesh>
      <mesh position={[0, (FLOOR_Y + WIN.y0) / 2, backZ]} castShadow receiveShadow>
        <boxGeometry args={[WIN.x1 - WIN.x0, WIN.y0 - FLOOR_Y, WALL_T]} />
        {wall}
      </mesh>
      <mesh position={[0, (WIN.y1 + FLOOR_Y + h) / 2, backZ]} castShadow receiveShadow>
        <boxGeometry args={[WIN.x1 - WIN.x0, FLOOR_Y + h - WIN.y1, WALL_T]} />
        {wall}
      </mesh>
      {/* lewa ściana */}
      <mesh position={[-HALF + WALL_T / 2, FLOOR_Y + h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[WALL_T, h, SIZE]} />
        {wall}
      </mesh>
      {/* listwy na szczycie ścian */}
      <mesh position={[0, FLOOR_Y + h + 0.03, backZ]}>
        <boxGeometry args={[SIZE, 0.06, WALL_T + 0.02]} />
        <meshStandardMaterial color="#cbbd9f" />
      </mesh>
      <mesh position={[-HALF + WALL_T / 2, FLOOR_Y + h + 0.03, 0]}>
        <boxGeometry args={[WALL_T + 0.02, 0.06, SIZE]} />
        <meshStandardMaterial color="#cbbd9f" />
      </mesh>
    </group>
  );
}

function Blackboard() {
  const x = -HALF + WALL_T + 0.03;
  return (
    <group position={[x, FLOOR_Y + 1.35, 0.2]} rotation={[0, Math.PI / 2, 0]}>
      <mesh>
        <boxGeometry args={[2.5, 1.05, 0.04]} />
        <meshStandardMaterial color="#b8892b" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={[2.36, 0.92]} />
        <meshStandardMaterial color="#2c4637" roughness={0.95} />
      </mesh>
      {/* „kreda” – mały rysunek wagi */}
      <mesh position={[0, 0.12, 0.03]}>
        <planeGeometry args={[0.9, 0.025]} />
        <meshBasicMaterial color="#e9e4d4" />
      </mesh>
      <mesh position={[0, -0.08, 0.03]}>
        <planeGeometry args={[0.025, 0.4]} />
        <meshBasicMaterial color="#e9e4d4" />
      </mesh>
    </group>
  );
}

function WindowModel({ open, blinds }: { open: boolean; blinds: number }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const z = -HALF + WALL_T / 2;
  const w = WIN.x1 - WIN.x0;
  const hgt = WIN.y1 - WIN.y0;
  const yMid = (WIN.y0 + WIN.y1) / 2;

  useFrame((_, dt) => {
    const target = open ? 1.15 : 0;
    if (left.current) left.current.rotation.y = damp(left.current.rotation.y, -target, 4, dt);
    if (right.current) right.current.rotation.y = damp(right.current.rotation.y, target, 4, dt);
  });

  const slats = Math.round((Math.max(0, Math.min(100, blinds)) / 100) * 9);
  const glass = <meshPhysicalMaterial color="#cfe3ee" transparent opacity={0.45} roughness={0.05} metalness={0} />;
  const frame = <meshStandardMaterial color="#86621a" roughness={0.6} />;

  return (
    <group>
      {/* skrzydła okna na zawiasach */}
      <group ref={left} position={[WIN.x0, yMid, z]}>
        <mesh position={[w / 4, 0, 0]}>
          <boxGeometry args={[w / 2 - 0.04, hgt - 0.04, 0.03]} />
          {glass}
        </mesh>
        <mesh position={[w / 4, 0, 0]}>
          <boxGeometry args={[w / 2, 0.05, 0.05]} />
          {frame}
        </mesh>
      </group>
      <group ref={right} position={[WIN.x1, yMid, z]}>
        <mesh position={[-w / 4, 0, 0]}>
          <boxGeometry args={[w / 2 - 0.04, hgt - 0.04, 0.03]} />
          {glass}
        </mesh>
        <mesh position={[-w / 4, 0, 0]}>
          <boxGeometry args={[w / 2, 0.05, 0.05]} />
          {frame}
        </mesh>
      </group>
      {/* parapet */}
      <mesh position={[0, WIN.y0 - 0.02, z + 0.14]} castShadow>
        <boxGeometry args={[w + 0.2, 0.05, 0.28]} />
        <meshStandardMaterial color="#efe6d2" />
      </mesh>
      {/* żaluzje opadają od góry */}
      {Array.from({ length: slats }, (_, i) => (
        <mesh key={i} position={[0, WIN.y1 - 0.07 - i * 0.12, z + 0.11]} rotation={[0.35, 0, 0]} castShadow>
          <boxGeometry args={[w + 0.06, 0.1, 0.015]} />
          <meshStandardMaterial color="#efe3c4" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Radiator({ on }: { on: boolean }) {
  const mats = useRef<THREE.MeshStandardMaterial[]>([]);
  const light = useRef<THREE.PointLight>(null);
  useFrame((state, dt) => {
    const flicker = on ? 1.1 + 0.15 * Math.sin(state.clock.elapsedTime * 2.2) : 0;
    for (const m of mats.current) m.emissiveIntensity = damp(m.emissiveIntensity, flicker, 3, dt);
    if (light.current) light.current.intensity = damp(light.current.intensity, on ? 2.2 : 0, 3, dt);
  });
  const z = -HALF + WALL_T + 0.12;
  return (
    <group position={[0, FLOOR_Y + 0.32, z]}>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[-0.72 + i * 0.18, 0, 0]} castShadow>
          <boxGeometry args={[0.12, 0.46, 0.12]} />
          <meshStandardMaterial
            ref={(m: THREE.MeshStandardMaterial | null) => {
              if (m) mats.current[i] = m;
            }}
            color="#d8d0c2"
            emissive="#e8642c"
            emissiveIntensity={0}
            roughness={0.4}
          />
        </mesh>
      ))}
      <pointLight ref={light} position={[0, 0.3, 0.5]} color="#ff8a4c" intensity={0} distance={3} />
    </group>
  );
}

function CeilingFan({ on }: { on: boolean }) {
  const rotor = useRef<THREE.Group>(null);
  const speed = useRef(0);
  useFrame((_, dt) => {
    speed.current = damp(speed.current, on ? 14 : 0, 1.5, dt);
    if (rotor.current) rotor.current.rotation.y += speed.current * dt;
  });
  return (
    <group position={[0.4, FLOOR_Y + WALL_H - 0.05, 0.3]}>
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.3]} />
        <meshStandardMaterial color="#5a5246" />
      </mesh>
      <group ref={rotor} position={[0, -0.32, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.07, 16]} />
          <meshStandardMaterial color={on ? "#c99a3a" : "#8c8373"} metalness={0.5} roughness={0.35} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]} position={[0, 0, 0]} castShadow>
            <boxGeometry args={[0.85, 0.015, 0.14]} />
            <meshStandardMaterial color="#efe6d2" roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function SunPatch({ lux }: { lux: number | null }) {
  if (!isNum(lux)) return null;
  const opacity = Math.min(0.75, Math.max(0, (lux - 300) / 2200));
  if (opacity < 0.04) return null;
  return (
    <mesh position={[0, FLOOR_Y + 0.006, -0.9]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[2.4, 1.9]} />
      <meshBasicMaterial color="#ffe08a" transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

const DESKS: [number, number][] = [
  [-1.15, -0.35],
  [0.15, -0.35],
  [1.45, -0.35],
  [-1.15, 0.95],
  [0.15, 0.95],
  [1.45, 0.95],
];

function Desks() {
  return (
    <group>
      {DESKS.map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, FLOOR_Y, z]}>
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.95, 0.05, 0.45]} />
            <meshStandardMaterial color="#a77b4c" roughness={0.7} />
          </mesh>
          {[-0.42, 0.42].map((lx) => (
            <mesh key={lx} position={[lx, 0.24, 0]} castShadow>
              <boxGeometry args={[0.05, 0.48, 0.4]} />
              <meshStandardMaterial color="#6e5236" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

const SEATS = DESKS.flatMap(([x, z]) => [
  [x - 0.22, z + 0.42],
  [x + 0.22, z + 0.42],
]);
const SEAT_ORDER = [0, 5, 8, 3, 10, 1, 6, 11, 2, 9, 4, 7];
const PEOPLE_COLORS = ["#c9744f", "#5f7f9e", "#d9a441", "#7f9a6b", "#a2687f", "#6f6aa8"];

function Students({ room }: { room: SceneRoom }) {
  const ref = useRef<THREE.Group>(null);
  const occ = room.reading?.occupancy;
  const max = room.settings?.occupancy_max ?? 30;
  const count = isNum(occ) ? Math.max(0, Math.min(12, Math.round((occ / Math.max(1, max)) * 11))) : 0;
  const motion = room.summary?.status.motion_level;
  const posture = room.summary?.status.distance_cm;
  const lean = posture === "low" ? 0.45 : posture === "high" ? -0.35 : 0;

  useFrame((state, dt) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.children.forEach((child, i) => {
      const amp = motion === "high" ? 0.09 : motion === "low" ? 0 : 0.015;
      const speed = motion === "high" ? 9 : 1.5;
      child.position.y = Math.abs(Math.sin(t * speed + i * 1.7)) * amp;
      child.rotation.x = damp(child.rotation.x, lean, 4, dt);
    });
  });

  return (
    <group ref={ref}>
      {SEAT_ORDER.slice(0, count).map((s, i) => {
        const [x, z] = SEATS[s];
        return (
          <group key={s} position={[x, 0, z]}>
            <group position={[0, FLOOR_Y, 0]}>
              <mesh position={[0, 0.45, 0]} castShadow>
                <capsuleGeometry args={[0.1, 0.22, 4, 10]} />
                <meshStandardMaterial color={PEOPLE_COLORS[i % PEOPLE_COLORS.length]} roughness={0.7} />
              </mesh>
              <mesh position={[0, 0.74, 0]} castShadow>
                <sphereGeometry args={[0.09, 16, 12]} />
                <meshStandardMaterial color="#f0cfa8" roughness={0.8} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}

function StuffyAir({ co2, max }: { co2: number; max: number }) {
  const density = Math.min(1, Math.max(0.2, (co2 - max) / 1000));
  return (
    <group position={[0.1, FLOOR_Y + 1.1, 0.1]}>
      <mesh>
        <boxGeometry args={[SIZE - 0.4, 2, SIZE - 0.4]} />
        <meshBasicMaterial color="#8b9070" transparent opacity={0.08 + 0.12 * density} depthWrite={false} />
      </mesh>
      <Sparkles count={Math.round(25 + 45 * density)} scale={[SIZE - 0.6, 1.8, SIZE - 0.6]} size={5} speed={0.35} color="#6f7556" opacity={0.75} />
    </group>
  );
}

function NoiseRings() {
  const rings = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!rings.current) return;
    rings.current.children.forEach((child, i) => {
      const p = (state.clock.elapsedTime * 0.7 + i / 3) % 1;
      const s = 0.4 + p * 2.6;
      child.scale.set(s, s, s);
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * 0.7;
    });
  });
  return (
    <group ref={rings} position={[0.15, FLOOR_Y + 1.25, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <torusGeometry args={[0.6, 0.025, 8, 48]} />
          <meshBasicMaterial color="#c24a26" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Złota waga nad salą – przechyla się w stronę skrajności */
function MiniScale({ summary, offline }: { summary: RoomSummary | null; offline: boolean }) {
  const beam = useRef<THREE.Group>(null);
  const leftPan = useRef<THREE.Group>(null);
  const rightPan = useRef<THREE.Group>(null);
  const tilt = summary && !offline ? (tiltFor(summary.low, summary.high) * Math.PI) / 180 : 0;

  useFrame((_, dt) => {
    if (!beam.current) return;
    beam.current.rotation.z = damp(beam.current.rotation.z, -tilt, 3, dt);
    if (leftPan.current) leftPan.current.rotation.z = -beam.current.rotation.z;
    if (rightPan.current) rightPan.current.rotation.z = -beam.current.rotation.z;
  });

  const gold = <meshStandardMaterial color={offline ? "#a59c8b" : "#c99a3a"} metalness={0.65} roughness={0.28} />;
  const pan = (side: "low" | "high") => {
    const n = summary ? summary[side].length : 0;
    const c = side === "low" ? "#36668f" : "#c24a26";
    return (
      <group>
        <mesh position={[0, -0.32, 0]}>
          <cylinderGeometry args={[0.005, 0.005, 0.6]} />
          <meshStandardMaterial color="#5a5246" />
        </mesh>
        <mesh position={[0, -0.62, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.16, 0.06, 24]} />
          <meshStandardMaterial color={offline ? "#a59c8b" : c} metalness={0.3} roughness={0.5} />
        </mesh>
        {Array.from({ length: Math.min(4, n) }, (_, i) => (
          <mesh key={i} position={[(i % 2) * 0.14 - 0.07, -0.53 + Math.floor(i / 2) * 0.11, 0]} castShadow>
            <boxGeometry args={[0.11, 0.1, 0.11]} />
            <meshStandardMaterial color={c} />
          </mesh>
        ))}
      </group>
    );
  };

  return (
    <Float speed={1.6} rotationIntensity={0.08} floatIntensity={0.35}>
      <group position={[0.2, 3.7, 0.2]} scale={1.7}>
        <mesh position={[0, -0.3, 0]}>
          <cylinderGeometry args={[0.035, 0.05, 0.6, 12]} />
          {gold}
        </mesh>
        <group ref={beam}>
          <mesh>
            <boxGeometry args={[1.5, 0.06, 0.06]} />
            {gold}
          </mesh>
          <mesh>
            <sphereGeometry args={[0.08, 16, 12]} />
            {gold}
          </mesh>
          <group ref={leftPan} position={[-0.72, 0, 0]}>
            {pan("low")}
          </group>
          <group ref={rightPan} position={[0.72, 0, 0]}>
            {pan("high")}
          </group>
        </group>
      </group>
    </Float>
  );
}

function RoomLabel({
  room,
  tone,
  hovered,
  onHover,
  onClick,
}: {
  room: SceneRoom;
  tone: Tone;
  hovered: boolean;
  onHover: (on: boolean) => void;
  onClick: () => void;
}) {
  const s = room.summary;
  const off = s ? [...s.low, ...s.high] : [];
  const balance = s?.balance;
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className="pointer-events-auto flex min-w-[132px] flex-col items-center rounded-2xl border bg-card/95 px-3.5 py-2 text-center shadow-[0_12px_30px_-12px_rgb(60_45_20/0.45)] backdrop-blur transition-transform duration-300"
      style={{ borderColor: `${TONE_COLOR[tone]}66`, transform: hovered ? "translateY(-6px) scale(1.04)" : undefined }}
    >
      <span className="flex items-center gap-1.5 whitespace-nowrap font-serif text-[15px] font-semibold text-ink">
        <span className="size-2 rounded-full" style={{ background: room.online ? "#3f8f52" : "#a59c8b" }} />
        {room.name}
      </span>
      <span className="font-mono text-2xl font-semibold leading-tight tabular" style={{ color: TONE_COLOR[tone] }}>
        {tone === "offline" ? "offline" : `${balance ?? "–"}%`}
      </span>
      {tone !== "offline" && (
        <span className="max-w-[160px] truncate text-[11px] text-ink-soft">
          {off.length === 0 ? "w złotym środku" : off.slice(0, 2).map((w) => METRICS[w.key].label).join(" · ")}
        </span>
      )}
    </button>
  );
}

function Trees({ w, d }: { w: number; d: number }) {
  const spots: [number, number, number][] = [
    [-w / 2 + 0.7, -d / 2 + 0.7, 1],
    [w / 2 - 0.7, -d / 2 + 0.8, 0.85],
    [-w / 2 + 0.8, d / 2 - 0.7, 0.9],
    [w / 2 - 0.8, d / 2 - 0.8, 1.1],
    [w / 2 - 1.6, d / 2 - 0.6, 0.7],
  ];
  return (
    <group>
      {spots.map(([x, z, s]) => (
        <group key={`${x}:${z}`} position={[x, -0.25, z]} scale={s}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 0.6, 8]} />
            <meshStandardMaterial color="#7a5a3a" />
          </mesh>
          <mesh position={[0, 0.95, 0]} castShadow>
            <icosahedronGeometry args={[0.5, 0]} />
            <meshStandardMaterial color="#8da06a" roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}
