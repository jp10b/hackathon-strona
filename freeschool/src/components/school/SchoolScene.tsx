"use client";
import { Bounds, Environment, Lightformer, OrbitControls, RoundedBox, Sparkles, useBounds, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { tiltFor } from "@/components/BalanceScale";
import { METRICS, isNum } from "@/lib/metrics";
import type { RoomSummary } from "@/lib/summary";
import type { Reading, RoomState, Settings } from "@/lib/types";
import { cx } from "@/components/ui";

/** Klasa na modelu. Stan, odczyt i ustawienia są opcjonalne – bez nich sala stoi „w spoczynku”. */
export interface SceneRoom {
  id: string;
  name: string;
  summary: RoomSummary | null;
  online: boolean;
  state?: RoomState | null;
  reading?: Reading | null;
  settings?: Settings | null;
}

export type Tone = "ok" | "low" | "high" | "mixed" | "offline";

export const TONE_COLOR: Record<Tone, string> = {
  ok: "#e5a50f",
  low: "#2563eb",
  high: "#d9432b",
  mixed: "#8b5cf6",
  offline: "#c9cbd3",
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
const WALL_T = 0.15;
const FLOOR_Y = 0.1; // wierzch podłogi

const GAP_X = 6.4;
const GAP_Z = 7;

/** Siatka sal; w kwadratowym/pionowym panelu 2 kolumny, w szerokim 3. */
function layout(n: number, cols: number) {
  const COLS = Math.max(1, Math.min(cols, n));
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
  const wrap = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(3);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setCols(width / Math.max(1, height) >= 1.35 ? 3 : 2);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const positions = useMemo(() => layout(rooms.length, cols), [rooms.length, cols]);
  const anchors = useMemo(() => positions.map((p) => p.clone().add(new THREE.Vector3(0, 0.15, HALF + 1.05))), [positions]);
  const rows = Math.ceil(rooms.length / Math.max(1, Math.min(cols, rooms.length)));
  const groundW = Math.min(rooms.length, cols) * GAP_X + 2.4;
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
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ position: [10, 34, 40], fov: 28, near: 0.1, far: 300 }}
        gl={{ antialias: true, alpha: true }}
        aria-label="Trójwymiarowa makieta szkoły – kliknij salę, aby wejść"
        onPointerMissed={() => setHovered(null)}
      >
        <hemisphereLight args={["#fff8ec", "#d8c9a8", 0.55]} />
        <ambientLight intensity={0.15} color="#fff3df" />
        {/* miękkie, ciepłe otoczenie do odbić (bez pobierania HDR z sieci) */}
        <Environment resolution={128} frames={1} environmentIntensity={0.55}>
          <Lightformer intensity={2.2} color="#fff1dc" position={[0, 8, 6]} rotation-x={Math.PI / 2} scale={[14, 10, 1]} />
          <Lightformer intensity={1.2} color="#ffe2b8" position={[10, 3, 2]} rotation-y={-Math.PI / 2} scale={[8, 4, 1]} />
          <Lightformer intensity={0.7} color="#dfe9f0" position={[-10, 3, -4]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} />
        </Environment>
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
          shadow-normalBias={0.025}
        />

        {/* łapacz cieni – na „blueprincie” widać tylko granatowy cień sal */}
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.31, 0]} receiveShadow>
          <planeGeometry args={[groundW + 30, groundD + 30]} />
          <shadowMaterial color="#071d4d" opacity={0.35} />
        </mesh>

        <ResponsiveBounds>
          <FocusController focusId={focusId} groups={groups} />
          <Refit layoutKey={`${cols}:${rooms.length}`} />
          <group>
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
  const margin = aspect >= 1.4 ? 0.9 : aspect >= 1 ? 1.03 : 1.25;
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

/** Po zmianie układu sal (liczba kolumn, nowe klasy) kadr dopasowuje się od nowa. */
function Refit({ layoutKey }: { layoutKey: string }) {
  const bounds = useBounds();
  useEffect(() => {
    const t = setTimeout(() => bounds.refresh().clip().fit(), 50);
    return () => clearTimeout(t);
  }, [layoutKey, bounds]);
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

        {/* niewidoczna bryła sali – to ją trafia kursor (geometria modelu nie jest raycastowana) */}
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[SIZE + 0.5, 2.6, SIZE + 0.5]} />
          <meshBasicMaterial visible={false} />
        </mesh>

        <Suspense fallback={null}>
          <Classroom room={room} />
        </Suspense>
        <SunPatch lux={room.reading?.lux ?? null} />
        {room.summary?.status.co2 === "high" && <StuffyAir co2={room.reading?.co2 ?? 0} max={room.settings?.co2_max ?? 1000} />}
        {room.summary?.status.noise_db === "high" && <NoiseRings />}
      </group>

    </group>
  );
}

// ---------- model sali z Blendera (blender/classroom.py -> public/models/classroom.glb) ----------
// Statyka to jeden węzeł; strona steruje tylko nazwanymi częściami: Sash_L/R, Blind_0..8,
// Radiator, Fan_Rotor oraz wzorem ucznia „Student”.

const MODEL_URL = "/models/classroom.glb";
useGLTF.preload(MODEL_URL, false, true);

const BLIND_SLATS = 9;
const SASH_OPEN = 1.15;

// ławki i krzesła – te same liczby co w blender/classroom.py (uczniowie patrzą w -X, na tablicę)
const DESK_X = [-0.45, 0.5, 1.45];
const DESK_Z = [-0.78, 0.82];
const CHAIR_DX = 0.42;
const SEAT_DZ = 0.25;
const SEAT_Y = FLOOR_Y + 0.4;
const SEATS: [number, number][] = DESK_X.flatMap((x) => DESK_Z.flatMap((z) => [[x + CHAIR_DX, z - SEAT_DZ] as [number, number], [x + CHAIR_DX, z + SEAT_DZ] as [number, number]]));
// kolejność zajmowania miejsc – klasa zapełnia się równomiernie, nie rzędami
const SEAT_ORDER = [0, 7, 9, 2, 4, 11, 1, 6, 8, 3, 5, 10];
const SHIRT_COLORS = ["#c8643b", "#34506e", "#e2a73a", "#7c9783", "#d98b83", "#3f7f7a", "#6e4a63"];
const HAIR_COLORS = ["#4a3427", "#2b2220", "#8a5a35", "#c9a26b", "#5b3a2a", "#1f1a17"];

interface ClassroomNodes {
  sashL: THREE.Object3D | undefined;
  sashR: THREE.Object3D | undefined;
  blinds: THREE.Object3D[];
  rotor: THREE.Object3D | undefined;
  radiatorMats: THREE.MeshStandardMaterial[];
}

/** Kopia modelu dla jednej sali: wzór ucznia wyjęty, cienie, własny materiał kaloryfera. */
function prepareClassroom(src: THREE.Object3D) {
  const root = src.clone(true) as THREE.Group;
  const student = root.getObjectByName("Student");
  student?.removeFromParent();

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // klik/hover łapie niewidoczna bryła sali – szczegółowej geometrii nie raycastujemy
    mesh.raycast = () => {};
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const glass = mat.name === "Glass";
    mesh.castShadow = !glass;
    mesh.receiveShadow = !glass;
    if (mat.name === "Radiator") {
      // każda sala grzeje osobno – własna kopia materiału
      const own = mat.clone();
      own.emissive = new THREE.Color("#ff6a2b");
      own.emissiveIntensity = 0;
      mesh.material = own;
    }
  });
  return { root, student };
}

/** Części, którymi steruje strona – szukane po nazwach węzłów z Blendera. */
function collectNodes(root: THREE.Object3D): ClassroomNodes {
  const radiatorMats: THREE.MeshStandardMaterial[] = [];
  root.getObjectByName("Radiator")?.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) radiatorMats.push(mesh.material as THREE.MeshStandardMaterial);
  });
  return {
    sashL: root.getObjectByName("Sash_L"),
    sashR: root.getObjectByName("Sash_R"),
    blinds: Array.from({ length: BLIND_SLATS }, (_, i) => root.getObjectByName(`Blind_${i}`)).filter((o): o is THREE.Object3D => Boolean(o)),
    rotor: root.getObjectByName("Fan_Rotor"),
    radiatorMats,
  };
}

function Classroom({ room }: { room: SceneRoom }) {
  const { scene } = useGLTF(MODEL_URL, false, true);
  const parts = useMemo(() => prepareClassroom(scene), [scene]);
  const heatLight = useRef<THREE.PointLight>(null);
  const fanSpeed = useRef(0);

  const open = Boolean(room.state?.window_open);
  const heating = Boolean(room.state?.heating_on);
  const fan = Boolean(room.state?.fan_on);
  const slats = Math.round((Math.max(0, Math.min(100, room.state?.blinds_pct ?? 0)) / 100) * BLIND_SLATS);

  // three.js mutujemy w pętli klatek przez refy, nie przez wartość z useMemo
  const rootRef = useRef<THREE.Group>(null);
  const live = useRef<ClassroomNodes | null>(null);
  useEffect(() => {
    live.current = rootRef.current ? collectNodes(rootRef.current) : null;
    return () => {
      live.current = null;
    };
  }, [parts.root]);

  useFrame((state, dt) => {
    const p = live.current;
    if (!p) return;
    const target = open ? SASH_OPEN : 0;
    if (p.sashL) p.sashL.rotation.y = damp(p.sashL.rotation.y, -target, 4, dt);
    if (p.sashR) p.sashR.rotation.y = damp(p.sashR.rotation.y, target, 4, dt);
    p.blinds.forEach((b, i) => {
      b.visible = i < slats;
    });

    const glow = heating ? 0.55 + 0.12 * Math.sin(state.clock.elapsedTime * 2.2) : 0;
    p.radiatorMats.forEach((m) => {
      m.emissiveIntensity = damp(m.emissiveIntensity, glow, 3, dt);
    });
    if (heatLight.current) heatLight.current.intensity = damp(heatLight.current.intensity, heating ? 2.4 : 0, 3, dt);

    fanSpeed.current = damp(fanSpeed.current, fan ? 14 : 0, 1.5, dt);
    if (p.rotor) p.rotor.rotation.y += fanSpeed.current * dt;
  });

  return (
    <group>
      <primitive ref={rootRef} object={parts.root} />
      <pointLight ref={heatLight} position={[0, FLOOR_Y + 0.45, -HALF + WALL_T + 0.35]} color="#ff8a4c" intensity={0} distance={3} />
      {parts.student && <Students room={room} template={parts.student} />}
    </group>
  );
}

function SunPatch({ lux }: { lux: number | null }) {
  if (!isNum(lux)) return null;
  const opacity = Math.min(0.6, Math.max(0, (lux - 300) / 2600));
  if (opacity < 0.04) return null;
  // smuga światła z okna, lekko skośna – słońce stoi z prawej
  return (
    <mesh position={[0.35, FLOOR_Y + 0.004, -1.1]} rotation={[-Math.PI / 2, 0, -0.18]}>
      <planeGeometry args={[2.1, 1.7]} />
      <meshBasicMaterial color="#ffe3a0" transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

function Students({ room, template }: { room: SceneRoom; template: THREE.Object3D }) {
  const ref = useRef<THREE.Group>(null);
  const occ = room.reading?.occupancy;
  const max = room.settings?.occupancy_max ?? 30;
  const count = isNum(occ) ? Math.max(0, Math.min(SEATS.length, Math.round((occ / Math.max(1, max)) * (SEATS.length - 1)))) : 0;
  const motion = room.summary?.status.motion_level;
  const posture = room.summary?.status.distance_cm;
  // za blisko ławki = garbienie się nad ławką (w stronę tablicy, -X), za daleko = odchylenie.
  // Pochyla się tylko tułów i głowa – nogi zostają na podłodze, dłonie na blacie.
  const torsoLean = posture === "low" ? 0.16 : posture === "high" ? -0.14 : 0;
  const headLean = posture === "low" ? 0.35 : posture === "high" ? -0.12 : 0;

  // dwunastu uczniów na salę, każdy w innej bluzie i z inną czupryną
  const people = useMemo(
    () =>
      SEAT_ORDER.map((seat, i) => {
        const p = template.clone(true);
        // jedna kopia bluzy i czupryny na ucznia (bluza jest i na tułowiu, i na rękach)
        const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        p.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.raycast = () => {};
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat.name !== "Shirt" && mat.name !== "Hair") return;
          let copy = own.get(mat);
          if (!copy) {
            copy = mat.clone();
            copy.color.set(mat.name === "Shirt" ? SHIRT_COLORS[(i * 3) % SHIRT_COLORS.length] : HAIR_COLORS[(i * 5) % HAIR_COLORS.length]);
            own.set(mat, copy);
          }
          mesh.material = copy;
        });
        const [x, z] = SEATS[seat];
        p.position.set(x, SEAT_Y, z);
        return p;
      }),
    [template],
  );

  useFrame((state, dt) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    // chaos = kręcenie się na krześle i rozglądanie; spokój = ledwo widoczny oddech
    const sway = motion === "high" ? 0.12 : motion === "low" ? 0 : 0.015;
    const look = motion === "high" ? 0.6 : motion === "low" ? 0 : 0.08;
    const speed = motion === "high" ? 6 : 1.2;
    ref.current.children.forEach((child, i) => {
      const torso = child.getObjectByName("Student_Torso");
      const head = child.getObjectByName("Student_Head");
      if (torso) {
        torso.rotation.z = damp(torso.rotation.z, torsoLean, 4, dt);
        torso.rotation.x = damp(torso.rotation.x, Math.sin(t * speed + i * 1.7) * sway, 8, dt);
      }
      if (head) {
        head.rotation.z = damp(head.rotation.z, headLean, 4, dt);
        head.rotation.y = damp(head.rotation.y, Math.sin(t * speed * 0.6 + i * 2.3) * look, 6, dt);
      }
    });
  });

  return (
    <group ref={ref}>
      {people.slice(0, count).map((p, i) => (
        <primitive key={SEAT_ORDER[i]} object={p} />
      ))}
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
      className={cx(
        "pointer-events-auto flex min-w-[128px] flex-col gap-1 border bg-[#14418f]/85 px-3 py-2 text-left font-mono text-white shadow-[0_14px_30px_-14px_rgb(3_15_45/0.8)] backdrop-blur-sm transition-transform duration-300",
        room.online ? "border-white/85" : "border-dashed border-white/55",
      )}
      style={{ transform: hovered ? "translateY(-6px)" : undefined }}
    >
      <span className="flex items-center gap-1.5 whitespace-nowrap text-[12px] tracking-normal">
        <span className="size-2 shrink-0" style={{ background: TONE_COLOR[tone] }} />
        {room.name}
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="text-xl leading-none tracking-tight tabular">{balance == null ? "–" : `${balance}%`}</span>
        <span className={cx("max-w-[120px] truncate text-[10px] uppercase tracking-[0.08em]", off.length ? "text-[#ffb896]" : "opacity-70")}>
          {!room.online ? "offline" : off.length === 0 ? "w normie" : off.slice(0, 2).map((w) => METRICS[w.key].label).join(" · ")}
        </span>
      </span>
    </button>
  );
}
