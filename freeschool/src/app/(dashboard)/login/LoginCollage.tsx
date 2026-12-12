import { Activity, AppWindow, Coffee, Droplets, Fan, Sun, Thermometer, Users, Volume2, Wind, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Ozdobna, pochylona mozaika kart z panelu – prawa połowa ekranu logowania. */
export function LoginCollage() {
  return (
    <div aria-hidden className="relative hidden overflow-hidden bg-[#1f1f1f] text-[#17181a] lg:block">
      <div className="absolute left-1/2 top-1/2 grid w-[1500px] -translate-x-1/2 -translate-y-1/2 -rotate-[28deg] grid-cols-5 gap-5">
        <Col shift={-40}>
          <Metric icon={Volume2} label="Hałas" value="52" unit="dB" status="Spokojna praca" pos={45} />
          <Tile className="h-[420px] bg-[#ddd3fa]">
            <Coffee className="size-9" strokeWidth={1.6} />
            <p className="mt-auto text-4xl font-medium leading-[1.05] tracking-tight">Czas na przerwę</p>
            <p className="mt-3 text-lg opacity-70">45 minut bez ruchu</p>
          </Tile>
          <Metric icon={Users} label="Zatłoczenie sali" value="22" unit="os." status="Właściwa liczba osób" pos={55} />
          <Photo />
        </Col>
        <Col shift={120}>
          <Photo />
          <Metric icon={Thermometer} label="Temperatura" value="21,6" unit="°C" status="Komfort cieplny" pos={50} />
          <Tile className="h-[380px] bg-[#17181a] text-white">
            <p className="text-lg opacity-60">Dziennik zdarzeń</p>
            <ul className="mt-5 space-y-4 text-xl leading-snug">
              <li>Otwieram okno – CO₂ 1 040 ppm</li>
              <li className="opacity-70">Włączam wentylator – za gorąco</li>
              <li className="opacity-45">Zamykam okno – powietrze znów świeże</li>
            </ul>
          </Tile>
          <Metric icon={Sun} label="Światło" value="640" unit="lx" status="Dobre oświetlenie" pos={40} />
        </Col>
        <Col shift={-90}>
          <Metric icon={Wind} label="Jakość powietrza" value="1 040" unit="ppm" status="Duszno" pos={88} tone="high" />
          <Tile className="relative h-[460px] overflow-hidden bg-[#f6cf5b]">
            <span className="absolute -bottom-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-[#f1b84a]" />
            <span className="absolute -bottom-40 left-1/2 size-[340px] -translate-x-1/2 rounded-full bg-[#e99a3c]" />
            <p className="relative text-5xl font-medium leading-none tracking-tight">Złoty środek</p>
            <p className="relative mt-4 text-xl opacity-75">8 z 8 wag w normie</p>
          </Tile>
          <Tile className="blueprint h-[300px] text-white">
            <p className="font-mono text-sm uppercase tracking-[0.1em] opacity-80">Indeks równowagi</p>
            <p className="mt-auto text-8xl font-medium leading-none tracking-[-0.04em]">
              88<span className="text-4xl opacity-60">%</span>
            </p>
          </Tile>
          <Metric icon={Droplets} label="Wilgotność" value="47" unit="%" status="Komfortowa" pos={48} />
        </Col>
        <Col shift={60}>
          <Tile className="h-[300px] bg-white">
            <p className="text-lg text-[#55565c]">Sterowanie</p>
            <Toggle icon={AppWindow} label="Okno" on />
            <Toggle icon={Fan} label="Wentylator" on />
            <Toggle icon={Sun} label="Żaluzje" />
          </Tile>
          <Metric icon={Activity} label="Ruch i przerwy" value="35" unit="%" status="Rytm: praca i przerwa" pos={42} />
          <Photo />
          <Metric icon={Thermometer} label="Temperatura" value="18,9" unit="°C" status="Za zimno" pos={14} tone="low" />
        </Col>
        <Col shift={-20}>
          <Tile className="h-[400px] bg-[#cfe6d4]">
            <p className="text-4xl font-medium leading-[1.05] tracking-tight">Sala w równowadze</p>
            <p className="mt-auto text-lg opacity-70">Automat pilnuje złotego środka</p>
          </Tile>
          <Metric icon={Sun} label="Światło" value="1 240" unit="lx" status="Ostre światło" pos={92} tone="high" />
          <Photo />
          <Metric icon={Volume2} label="Hałas" value="48" unit="dB" status="Spokojna praca" pos={38} />
        </Col>
      </div>
    </div>
  );
}

function Col({ children, shift }: { children: ReactNode; shift: number }) {
  return (
    <div className="flex flex-col gap-5" style={{ transform: `translateY(${shift}px)` }}>
      {children}
    </div>
  );
}

function Tile({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-col rounded-[32px] p-7 ${className ?? ""}`}>{children}</div>;
}

function Photo() {
  return <div className="h-[340px] rounded-[32px] bg-[url(/classroom.jpg)] bg-cover bg-center" />;
}

const TONE = { ok: "#e5a50f", low: "#2563eb", high: "#d9432b" };

function Metric({ icon: Icon, label, value, unit, status, pos, tone = "ok" }: { icon: LucideIcon; label: string; value: string; unit: string; status: string; pos: number; tone?: keyof typeof TONE }) {
  return (
    <Tile className="h-[260px] bg-white">
      <p className="flex items-center gap-2.5 text-lg text-[#55565c]">
        <Icon className="size-5" strokeWidth={1.8} /> {label}
      </p>
      <p className="mt-auto text-6xl font-medium leading-none tracking-[-0.04em]">
        {value} <span className="text-2xl text-[#9a9ba3]">{unit}</span>
      </p>
      <p className="mt-3 text-lg" style={{ color: tone === "ok" ? "#55565c" : TONE[tone] }}>{status}</p>
      <span className="relative mt-4 block h-2 rounded-full bg-[#f1f1f3]">
        <span className="absolute inset-y-0 left-[30%] w-[35%] rounded-full bg-[#e5a50f]" />
        <span className="absolute top-1/2 h-5 w-1.5 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${pos}%`, background: tone === "ok" ? "#17181a" : TONE[tone] }} />
      </span>
    </Tile>
  );
}

function Toggle({ icon: Icon, label, on }: { icon: LucideIcon; label: string; on?: boolean }) {
  return (
    <p className="mt-5 flex items-center gap-3 text-xl font-medium">
      <Icon className="size-5 text-[#55565c]" strokeWidth={1.8} /> {label}
      <span className={`ml-auto flex h-7 w-12 items-center rounded-full px-1 ${on ? "justify-end bg-[#17181a]" : "bg-[#e6e6ea]"}`}>
        <span className="size-5 rounded-full bg-white" />
      </span>
    </p>
  );
}
