"use client";

import gsap from "gsap";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  acceptAllDevices,
  optionalServiceUuids,
  telemetryCharacteristicUuids,
} from "@/lib/ble-config";
import { listPrimaryServiceUuids } from "@/lib/gatt-helpers";
import { parseTelemetryPacket, type TelemetryPacket } from "@/lib/telemetry";

type ConnState = "idle" | "connecting" | "connected" | "error";

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

function svgCoord(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function arcThetaRad(t: number): number {
  return Math.PI * (1 - clamp(t, 0, 1));
}

const GAUGE_RPM_MAX = 8000;
/** Full-scale on the speed arc (mph). Telemetry stays km/h; we convert for display. */
const GAUGE_SPEED_MAX_MPH = 160;

function kmhToMph(kmh: number): number {
  return kmh * 0.621371192237334;
}

function ArcGauge(props: {
  label: string;
  sublabel?: string;
  value: number | undefined;
  min: number;
  max: number;
  accent: "amber" | "cyan";
  format?: (v: number) => string;
  majorStep: number;
}) {
  const { label, sublabel, value, min, max, accent, format, majorStep } = props;
  const needleWhiteRef = useRef<SVGLineElement>(null);
  const needleAccentRef = useRef<SVGLineElement>(null);
  const glowRef = useRef<SVGCircleElement>(null);
  const needleInitialized = useRef(false);
  const needleTheta = useRef({ rad: Math.PI });

  const accentStroke =
    accent === "amber" ? "var(--dash-amber)" : "var(--dash-cyan)";
  const accentGlow =
    accent === "amber"
      ? "rgba(245, 158, 11, 0.35)"
      : "rgba(34, 211, 238, 0.35)";

  useLayoutEffect(() => {
    const w = needleWhiteRef.current;
    const a = needleAccentRef.current;
    if (!w || !a) {
      return;
    }
    const v = value ?? min;
    const t = clamp((v - min) / (max - min), 0, 1);
    const targetRad = arcThetaRad(t);

    const applyNeedleEndpoints = () => {
      const th = needleTheta.current.rad;
      const xw = Math.cos(th) * 64;
      const yw = -Math.sin(th) * 64;
      const xa = Math.cos(th) * 56;
      const ya = -Math.sin(th) * 56;
      w.setAttribute("x2", String(xw));
      w.setAttribute("y2", String(yw));
      a.setAttribute("x2", String(xa));
      a.setAttribute("y2", String(ya));
    };

    gsap.killTweensOf(needleTheta.current);

    if (!needleInitialized.current) {
      needleTheta.current.rad = targetRad;
      applyNeedleEndpoints();
      needleInitialized.current = true;
    } else {
      gsap.to(needleTheta.current, {
        rad: targetRad,
        duration: 0.55,
        ease: "power3.out",
        onUpdate: applyNeedleEndpoints,
      });
    }

    if (glowRef.current) {
      gsap.to(glowRef.current, {
        opacity: 0.25 + t * 0.55,
        duration: 0.35,
        ease: "sine.out",
      });
    }
  }, [value, min, max]);

  const ticks: number[] = [];
  for (let x = min; x <= max; x += majorStep) {
    ticks.push(x);
  }

  const display =
    value === undefined ? "—" : format ? format(value) : String(value);

  return (
    <div className="relative flex flex-col items-center landscape:max-w-[200px]">
      <svg
        viewBox="0 0 200 118"
        className="h-auto w-full max-w-[220px] drop-shadow-[0_8px_28px_rgba(0,0,0,0.45)] landscape:max-w-[200px]"
        role="img"
        aria-label={`${label} gauge`}
      >
        <defs>
          <linearGradient
            id={`ring-${accent}`}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop offset="0%" stopColor={accentStroke} stopOpacity="0.15" />
            <stop offset="50%" stopColor={accentStroke} stopOpacity="0.55" />
            <stop offset="100%" stopColor={accentStroke} stopOpacity="0.15" />
          </linearGradient>
          <filter
            id={`blur-${accent}`}
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
          >
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Track arc */}
        <path
          d="M 28 98 A 72 72 0 0 1 172 98"
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 28 98 A 72 72 0 0 1 172 98"
          fill="none"
          stroke={`url(#ring-${accent})`}
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* Tick marks */}
        {ticks.map((tick) => {
          const tr = clamp((tick - min) / (max - min), 0, 1);
          const theta = arcThetaRad(tr);
          const x1 = 100 + Math.cos(theta) * 62;
          const y1 = 98 - Math.sin(theta) * 62;
          const x2 = 100 + Math.cos(theta) * 72;
          const y2 = 98 - Math.sin(theta) * 72;
          const major =
            tick % (majorStep * 2) === 0 || tick === min || tick === max;
          return (
            <line
              key={tick}
              x1={svgCoord(x1)}
              y1={svgCoord(y1)}
              x2={svgCoord(x2)}
              y2={svgCoord(y2)}
              stroke={
                major ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.18)"
              }
              strokeWidth={major ? 2 : 1}
              strokeLinecap="round"
            />
          );
        })}

        {/* Pivot glow */}
        <circle
          ref={glowRef}
          cx={100}
          cy={98}
          r={14}
          fill={accentGlow}
          opacity={0.2}
          filter={`url(#blur-${accent})`}
        />

        <g transform="translate(100 98)">
          <line
            ref={needleWhiteRef}
            x1={0}
            y1={0}
            x2={-64}
            y2={0}
            stroke="rgba(250,250,250,0.98)"
            strokeWidth={3.5}
            strokeLinecap="round"
          />
          <line
            ref={needleAccentRef}
            x1={0}
            y1={0}
            x2={-56}
            y2={0}
            stroke={accentStroke}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.95}
          />
          <circle
            r={6}
            fill="#1a1f26"
            stroke={accentStroke}
            strokeWidth={1.5}
            opacity={0.9}
          />
        </g>
      </svg>

      <div className="pointer-events-none mt-2 w-full text-center sm:mt-3 landscape:mt-1.5">
        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-[var(--dash-text)]">
          {label}
        </p>
        {sublabel && (
          <p className="mt-0.5 text-[0.6rem] text-white/35">{sublabel}</p>
        )}
        <p
          className="obd-cockpit__hud mt-1 font-[family-name:var(--font-geist-mono)] text-xl tabular-nums tracking-tight text-white/95 sm:text-2xl max-sm:landscape:text-lg"
          style={{ textShadow: `0 0 18px ${accentGlow}` }}
        >
          {display}
        </p>
      </div>
    </div>
  );
}

function TempGauge(props: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  accent: "green" | "amber";
}) {
  const { label, value, min, max, accent } = props;
  const fillRef = useRef<SVGRectElement>(null);
  const fillInitialized = useRef(false);

  const strokeSolid = accent === "green" ? "#34d399" : "#f59e0b";

  useLayoutEffect(() => {
    const el = fillRef.current;
    if (!el) {
      return;
    }
    const v = value ?? min;
    const t = clamp((v - min) / (max - min), 0, 1);
    const h = Math.max(4, t * 50);
    const y = 62 - h;
    if (!fillInitialized.current) {
      gsap.set(el, { attr: { y, height: h } });
      fillInitialized.current = true;
    } else {
      gsap.to(el, {
        attr: { y, height: h },
        duration: 0.45,
        ease: "power2.out",
      });
    }
  }, [value, min, max]);

  return (
    <div className="flex flex-col items-center gap-2 landscape:flex-row landscape:items-center landscape:gap-4">
      <svg
        viewBox="0 0 48 72"
        className="h-[88px] w-12 shrink-0 landscape:h-[76px] landscape:w-11"
        role="img"
        aria-label={`${label} temperature gauge`}
      >
        <defs>
          <linearGradient
            id={`temp-fill-${accent}`}
            x1="0"
            y1="1"
            x2="0"
            y2="0"
          >
            <stop offset="0%" stopColor={strokeSolid} stopOpacity="0.35" />
            <stop offset="100%" stopColor={strokeSolid} stopOpacity="1" />
          </linearGradient>
        </defs>
        <rect
          x={14}
          y={10}
          width={20}
          height={52}
          rx={6}
          fill="rgba(255,255,255,0.06)"
          stroke="rgba(255,255,255,0.12)"
        />
        <rect
          ref={fillRef}
          x={18}
          y={58}
          width={12}
          height={4}
          rx={3}
          fill={`url(#temp-fill-${accent})`}
        />
        <text
          x={24}
          y={8}
          textAnchor="middle"
          fill="rgba(255,255,255,0.35)"
          fontSize="7"
        >
          H
        </text>
        <text
          x={24}
          y={70}
          textAnchor="middle"
          fill="rgba(255,255,255,0.35)"
          fontSize="7"
        >
          C
        </text>
      </svg>
      <div className="flex flex-col items-center text-center landscape:items-start landscape:text-left">
        <p className="text-[0.6rem] font-medium uppercase tracking-wider text-[var(--dash-text)]">
          {label}
        </p>
        <p className="font-[family-name:var(--font-geist-mono)] text-sm tabular-nums text-white/90">
          {value === undefined ? "—" : `${value}°`}
        </p>
      </div>
    </div>
  );
}

export function ObdDashboard() {
  const [conn, setConn] = useState<ConnState>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [packet, setPacket] = useState<TelemetryPacket | null>(null);
  const [bleSupported, setBleSupported] = useState<boolean | null>(null);
  const deviceRef = useRef<BluetoothDevice | null>(null);
  const charRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
  const cockpitRef = useRef<HTMLDivElement>(null);

  const onCharacteristicValue = useCallback((ev: Event) => {
    const target = ev.target as BluetoothRemoteGATTCharacteristic;
    const val = target.value;
    if (!val) {
      return;
    }
    try {
      const bytes = new Uint8Array(val.buffer, val.byteOffset, val.byteLength);
      setPacket(parseTelemetryPacket(bytes));
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Invalid telemetry payload");
    }
  }, []);

  const cleanup = useCallback(() => {
    const ch = charRef.current;
    charRef.current = null;
    if (ch) {
      ch.removeEventListener(
        "characteristicvaluechanged",
        onCharacteristicValue,
      );
      ch.stopNotifications().catch(() => {});
    }
    const dev = deviceRef.current;
    deviceRef.current = null;
    if (dev?.gatt?.connected) {
      dev.gatt.disconnect();
    }
  }, [onCharacteristicValue]);

  const disconnect = useCallback(() => {
    cleanup();
    setConn("idle");
    setMessage(null);
  }, [cleanup]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  useEffect(() => {
    setBleSupported(!!navigator.bluetooth);
  }, []);

  useLayoutEffect(() => {
    const root = cockpitRef.current;
    if (!root) {
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        root.querySelectorAll("[data-dash-reveal]"),
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          stagger: 0.08,
          ease: "power3.out",
          delay: 0.05,
        },
      );
      gsap.fromTo(
        root.querySelectorAll("[data-dash-scan]"),
        { backgroundPosition: "50% -20%" },
        {
          backgroundPosition: "50% 120%",
          duration: 1.2,
          ease: "power2.inOut",
        },
      );
    }, root);
    return () => ctx.revert();
  }, []);

  const connect = async () => {
    if (!navigator.bluetooth) {
      setConn("error");
      setMessage(
        "Web Bluetooth is not available. On iPhone, open this app in Bluefy (or another Web Bluetooth browser) over HTTPS.",
      );
      return;
    }

    setConn("connecting");
    setMessage(null);

    try {
      const device = await navigator.bluetooth.requestDevice(
        acceptAllDevices
          ? {
              acceptAllDevices: true,
              optionalServices: optionalServiceUuids,
            }
          : {
              filters: optionalServiceUuids.map((uuid) => ({
                services: [uuid],
              })),
            },
      );
      deviceRef.current = device;

      device.addEventListener("gattserverdisconnected", () => {
        setConn("idle");
        setMessage("Disconnected");
        charRef.current = null;
      });

      const server = await device.gatt?.connect();
      if (!server) {
        throw new Error("GATT server unavailable");
      }

      let lastError: unknown;
      outer: for (const svcUuid of optionalServiceUuids) {
        for (const chrUuid of telemetryCharacteristicUuids) {
          let characteristic: BluetoothRemoteGATTCharacteristic | null = null;
          try {
            const service = await server.getPrimaryService(svcUuid);
            characteristic = await service.getCharacteristic(chrUuid);
            characteristic.addEventListener(
              "characteristicvaluechanged",
              onCharacteristicValue,
            );
            await characteristic.startNotifications();
            charRef.current = characteristic;
            try {
              const value = await characteristic.readValue();
              if (value.byteLength >= 9) {
                const bytes = new Uint8Array(
                  value.buffer,
                  value.byteOffset,
                  value.byteLength,
                );
                setPacket(parseTelemetryPacket(bytes));
              }
            } catch {}
            setConn("connected");
            console.info(
              `[BLE] using service ${svcUuid}, characteristic ${chrUuid}`,
            );
            break outer;
          } catch (e) {
            lastError = e;
            if (characteristic) {
              characteristic.removeEventListener(
                "characteristicvaluechanged",
                onCharacteristicValue,
              );
              characteristic.stopNotifications().catch(() => {});
            }
            console.debug(`[BLE] skip service ${svcUuid} / char ${chrUuid}`, e);
          }
        }
      }

      if (charRef.current) {
        return;
      }

      const discovered = await listPrimaryServiceUuids(server);
      const lastMsg =
        lastError instanceof Error ? lastError.message : String(lastError);
      throw new Error(
        `GATT setup failed (last: ${lastMsg}). ` +
          `If this repeats, copy a primary service UUID from your ESP log into lib/ble-config.ts.\n` +
          `Primary services visible to this page:\n${discovered}`,
      );
    } catch (e) {
      setConn("error");
      setMessage(
        e instanceof Error ? e.message : "Could not connect or subscribe",
      );
      cleanup();
    }
  };

  const connectDisabled = conn === "connecting" || bleSupported !== true;

  return (
    <div
      ref={cockpitRef}
      className="relative mx-auto flex min-h-full w-full max-w-3xl flex-col gap-6 px-4 py-8 pb-12 landscape:gap-4 landscape:py-4 landscape:pb-6 [@media(orientation:landscape)_and_(max-height:480px)]:gap-3 [@media(orientation:landscape)_and_(max-height:480px)]:py-3 [@media(orientation:landscape)_and_(max-height:480px)]:pb-4"
    >
      <div className="obd-cockpit relative overflow-hidden rounded-[2rem] border border-white/[0.08] p-6 landscape:p-4 sm:p-8 [@media(orientation:landscape)_and_(max-height:480px)]:p-3.5">
        <div
          data-dash-scan
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.5) 50%, transparent 60%)",
            backgroundSize: "200% 200%",
          }}
        />
        <div
          data-dash-reveal
          className="relative flex flex-col gap-6 border-b border-white/[0.06] pb-6 landscape:gap-4 landscape:pb-4 [@media(orientation:landscape)_and_(max-height:480px)]:gap-3 [@media(orientation:landscape)_and_(max-height:480px)]:pb-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 landscape:items-center">
            <div className="landscape:min-w-0 landscape:flex-1">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] text-white/40">
                Instrument cluster
              </p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight text-white sm:text-2xl max-sm:landscape:text-lg [@media(orientation:landscape)_and_(max-height:480px)]:text-base">
                OBD telemetry
              </h1>
              <p className="mt-1 max-w-md text-sm text-[var(--dash-text)] [@media(orientation:landscape)_and_(max-height:440px)]:hidden">
                BLE live feed · packed frames (9 bytes, LE)
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {conn !== "connected" ? (
                <button
                  type="button"
                  onClick={connect}
                  disabled={connectDisabled}
                  className="rounded-full bg-gradient-to-b from-white/15 to-white/5 px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition enabled:hover:from-white/25 enabled:hover:to-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {conn === "connecting" ? "Pairing…" : "Connect Bluetooth"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={disconnect}
                  className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white/90 transition hover:bg-white/10"
                >
                  Disconnect
                </button>
              )}
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-[0.2em] ${
                  conn === "connected"
                    ? "border-[var(--dash-green)]/40 bg-[var(--dash-green)]/10 text-[var(--dash-green)]"
                    : conn === "connecting"
                      ? "border-white/15 text-white/50"
                      : conn === "error"
                        ? "border-[var(--dash-red)]/40 text-[var(--dash-red)]"
                        : "border-white/10 text-white/35"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    conn === "connected"
                      ? "animate-pulse bg-[var(--dash-green)] shadow-[0_0_10px_var(--dash-green)]"
                      : "bg-white/25"
                  }`}
                />
                {conn === "connected"
                  ? "Live"
                  : conn === "connecting"
                    ? "Linking"
                    : conn === "error"
                      ? "Fault"
                      : "Standby"}
              </span>
            </div>
          </div>
        </div>

        <div
          data-dash-reveal
          className="relative mt-8 flex flex-col items-center gap-10 sm:flex-row sm:justify-center sm:gap-8 landscape:mt-5 landscape:flex-row landscape:justify-center landscape:gap-6 [@media(orientation:landscape)_and_(max-height:480px)]:mt-4 [@media(orientation:landscape)_and_(max-height:480px)]:gap-4"
        >
          <ArcGauge
            label="Tachometer"
            sublabel="kRPM"
            value={packet?.rpm}
            min={0}
            max={GAUGE_RPM_MAX}
            majorStep={1000}
            accent="amber"
            format={(v) => (v / 1000).toFixed(1)}
          />
          <ArcGauge
            label="Speed"
            sublabel="mph"
            value={
              packet?.speedKmh !== undefined
                ? kmhToMph(packet.speedKmh)
                : undefined
            }
            min={0}
            max={GAUGE_SPEED_MAX_MPH}
            majorStep={20}
            accent="cyan"
            format={(v) => String(Math.round(v))}
          />
        </div>

        <div
          data-dash-reveal
          className="relative mt-10 flex flex-wrap items-end justify-center gap-10 border-t border-white/[0.06] pt-8 sm:justify-between sm:gap-6 landscape:mt-5 landscape:items-center landscape:justify-between landscape:gap-5 landscape:pt-4 [@media(orientation:landscape)_and_(max-height:480px)]:mt-4 [@media(orientation:landscape)_and_(max-height:480px)]:gap-4 [@media(orientation:landscape)_and_(max-height:480px)]:pt-3 landscape:flex-nowrap"
        >
          <TempGauge
            label="Coolant"
            value={packet?.coolantTempC}
            min={40}
            max={130}
            accent="green"
          />
          <TempGauge
            label="Oil"
            value={packet?.oilTempC}
            min={40}
            max={150}
            accent="amber"
          />
          <div className="flex min-w-[140px] flex-col items-center justify-end gap-2 pb-1 text-center sm:items-end sm:text-right landscape:items-center landscape:justify-center landscape:text-center landscape:pb-0">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.25em] text-[var(--dash-text)]">
              MCU clock
            </p>
            <p className="font-[family-name:var(--font-geist-mono)] text-lg tabular-nums text-white/90">
              {packet ? `${packet.timestampMs} ms` : "—"}
            </p>
          </div>
        </div>
      </div>

      {bleSupported === false && (
        <p
          data-dash-reveal
          className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
        >
          This environment does not expose Web Bluetooth. Use Bluefy on iPhone
          or Chrome on desktop, and serve the app over HTTPS (or localhost for
          development).
        </p>
      )}

      {message && (
        <p
          data-dash-reveal
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100"
        >
          {message}
        </p>
      )}

      <p
        data-dash-reveal
        className="text-center text-xs leading-relaxed text-white/35"
      >
        Configure{" "}
        <code className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[0.8rem] text-white/55">
          lib/ble-config.ts
        </code>{" "}
        with your GATT UUIDs. Packet layout must match firmware (9 bytes, LE).
      </p>
    </div>
  );
}
