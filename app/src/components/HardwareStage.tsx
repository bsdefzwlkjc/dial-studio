import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import type {
  DeviceEvent,
  KnobBindings,
  PopBindings,
  Profile,
} from "../types/ipc";
import { formatActionSummary } from "../lib/actionUtils";
import { ActionIcon } from "./ActionIcon";

export type HardwareSelection =
  | { kind: "knob"; key: keyof KnobBindings }
  | { kind: "pop"; key: keyof PopBindings };

interface HardwareStageProps {
  profile: Profile;
  profiles: Profile[];
  lastEvent: DeviceEvent | null;
  connected: boolean;
  selection: HardwareSelection | null;
  onSelect: (sel: HardwareSelection) => void;
}

const LOGI_CYAN = "#00B8FC";

export function HardwareStage({
  profile,
  profiles,
  lastEvent,
  connected,
  selection,
  onSelect,
}: HardwareStageProps) {
  const [knobAngle, setKnobAngle] = useState(0);
  const [knobPressed, setKnobPressed] = useState(false);
  const [popFlash, setPopFlash] = useState(false);
  const [arcDir, setArcDir] = useState<"cw" | "ccw" | null>(null);

  useEffect(() => {
    if (!lastEvent) return;
    const g = lastEvent.gesture;
    let t: number | undefined;

    if (g === "KnobCw" || g === "KnobHoldCw") {
      setKnobAngle((a) => a + 18);
      setArcDir("cw");
      t = window.setTimeout(() => setArcDir(null), 260);
    } else if (g === "KnobCcw" || g === "KnobHoldCcw") {
      setKnobAngle((a) => a - 18);
      setArcDir("ccw");
      t = window.setTimeout(() => setArcDir(null), 260);
    } else if (g === "KnobPress") {
      setKnobPressed(true);
      t = window.setTimeout(() => setKnobPressed(false), 200);
    } else if (g === "PopClick" || g === "PopDoubleClick" || g === "PopLongPress") {
      setPopFlash(true);
      t = window.setTimeout(() => setPopFlash(false), 260);
    }

    return () => {
      if (t !== undefined) window.clearTimeout(t);
    };
  }, [lastEvent]);

  const isKnobSelected = (key: keyof KnobBindings) =>
    selection?.kind === "knob" && selection.key === key;
  const isPopSelected = selection?.kind === "pop";

  const popFast0ms = profile.pop.doubleClick.type === "None";

  const leftCards: Array<{
    key: keyof KnobBindings;
    label: string;
    sub: string;
  }> = [
    { key: "ccw", label: "左旋", sub: "逆时针旋转" },
    { key: "holdCcw", label: "按住左旋", sub: "按下并逆时针" },
    { key: "press", label: "轻按旋钮", sub: "短按旋钮中心" },
  ];

  const rightKnobCards: Array<{
    key: keyof KnobBindings;
    label: string;
    sub: string;
  }> = [
    { key: "cw", label: "右旋", sub: "顺时针旋转" },
    { key: "holdCw", label: "按住右旋", sub: "按下并顺时针" },
  ];

  const popClickSummary = formatActionSummary(profile.pop.click, profiles);
  const popLongSummary = formatActionSummary(profile.pop.longPress, profiles);
  const popDoubleSummary = formatActionSummary(profile.pop.doubleClick, profiles);

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-6 py-4"
      style={{
        background: `radial-gradient(circle at 50% 48%, rgba(0, 184, 252, 0.08) 0%, rgba(18, 20, 23, 0) 58%)`,
      }}
    >
      {/* Subtle top profile caption */}
      <div className="mb-3 flex items-center gap-2.5 text-center">
        <span
          className="h-2 w-2 rounded-full"
          style={{
            backgroundColor: profile.color,
            boxShadow: `0 0 10px ${profile.color}`,
          }}
        />
        <span className="text-sm font-semibold tracking-tight text-white">
          {profile.name}
        </span>
        {profile.description && (
          <span className="text-xs text-zinc-500">· {profile.description}</span>
        )}
      </div>

      {/* Centerpiece Stage: Left Callouts — Leader Lines + Dial Mini SVG — Right Callouts */}
      <div className="relative flex w-full max-w-[820px] items-center justify-center">
        {/* Left 3 Callout Pills */}
        <div className="z-10 flex w-[198px] shrink-0 flex-col gap-5">
          {leftCards.map((item) => {
            const action = profile.knob[item.key];
            const summary = formatActionSummary(action, profiles);
            const active = isKnobSelected(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelect({ kind: "knob", key: item.key })}
                className={`group flex w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? "border-[#00B8FC] bg-[#1E2530] shadow-[0_0_24px_rgba(0,184,252,0.16)]"
                    : "border-white/[0.07] bg-[#1B1E24]/95 hover:border-white/[0.16] hover:bg-[#22262E]"
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? "bg-[#00B8FC]/20 text-[#00B8FC]"
                      : "bg-[#232730] text-zinc-400 group-hover:text-zinc-200"
                  }`}
                >
                  <ActionIcon action={action} className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-zinc-400">
                      {item.label}
                    </span>
                  </div>
                  <div
                    className={`truncate text-xs font-semibold ${
                      action.type === "None" ? "text-zinc-500" : "text-white"
                    }`}
                  >
                    {summary.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Center SVG: Leader Lines + Dial Mini (D100N) Industrial Render */}
        <div className="relative mx-[-10px] flex h-[370px] w-[390px] shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 390 370"
            className="h-full w-full overflow-visible"
            aria-label="Dial Mini 硬件交互图"
          >
            <defs>
              {/* Anodized aluminum base gradient */}
              <linearGradient id="dm-base" x1="15%" y1="0%" x2="85%" y2="100%">
                <stop offset="0%" stopColor="#353B45" />
                <stop offset="45%" stopColor="#23272F" />
                <stop offset="100%" stopColor="#16191F" />
              </linearGradient>

              {/* Base inner recessed well */}
              <radialGradient id="dm-well" cx="50%" cy="42%" r="55%">
                <stop offset="0%" stopColor="#101216" />
                <stop offset="100%" stopColor="#181B21" />
              </radialGradient>

              {/* Knurled metal dial outer ring */}
              <linearGradient id="dm-dial-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#525A68" />
                <stop offset="35%" stopColor="#2E333D" />
                <stop offset="70%" stopColor="#1E2229" />
                <stop offset="100%" stopColor="#3D4450" />
              </linearGradient>

              {/* Dial top brushed cap */}
              <radialGradient id="dm-dial-cap" cx="42%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#39404C" />
                <stop offset="55%" stopColor="#23272F" />
                <stop offset="100%" stopColor="#181B21" />
              </radialGradient>

              {/* Soft desk shadow */}
              <filter id="dm-shadow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow
                  dx="0"
                  dy="22"
                  stdDeviation="18"
                  floodColor="#000000"
                  floodOpacity="0.65"
                />
              </filter>

              <filter id="dm-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* === Logi Options+ 1px Leader Lines & Endpoint Dots === */}
            {/* Left 1: ccw -> upper-left of dial */}
            <g className="pointer-events-none">
              <polyline
                points="10,94 62,94 114,126"
                fill="none"
                stroke={isKnobSelected("ccw") ? LOGI_CYAN : "rgba(255,255,255,0.16)"}
                strokeWidth="1"
              />
              <circle
                cx="114"
                cy="126"
                r={isKnobSelected("ccw") ? 3.5 : 2.5}
                fill={isKnobSelected("ccw") ? LOGI_CYAN : "#8E96A4"}
              />

              {/* Left 2: holdCcw -> mid-left of dial */}
              <polyline
                points="10,185 104,185"
                fill="none"
                stroke={isKnobSelected("holdCcw") ? LOGI_CYAN : "rgba(255,255,255,0.16)"}
                strokeWidth="1"
              />
              <circle
                cx="104"
                cy="185"
                r={isKnobSelected("holdCcw") ? 3.5 : 2.5}
                fill={isKnobSelected("holdCcw") ? LOGI_CYAN : "#8E96A4"}
              />

              {/* Left 3: press -> center of dial */}
              <polyline
                points="10,276 74,276 155,205"
                fill="none"
                stroke={isKnobSelected("press") ? LOGI_CYAN : "rgba(255,255,255,0.16)"}
                strokeWidth="1"
              />
              <circle
                cx="155"
                cy="205"
                r={isKnobSelected("press") ? 3.5 : 2.5}
                fill={isKnobSelected("press") ? LOGI_CYAN : "#8E96A4"}
              />

              {/* Right 1: cw -> upper-right of dial */}
              <polyline
                points="380,94 328,94 276,126"
                fill="none"
                stroke={isKnobSelected("cw") ? LOGI_CYAN : "rgba(255,255,255,0.16)"}
                strokeWidth="1"
              />
              <circle
                cx="276"
                cy="126"
                r={isKnobSelected("cw") ? 3.5 : 2.5}
                fill={isKnobSelected("cw") ? LOGI_CYAN : "#8E96A4"}
              />

              {/* Right 2: holdCw -> mid-right of dial */}
              <polyline
                points="380,185 286,185"
                fill="none"
                stroke={isKnobSelected("holdCw") ? LOGI_CYAN : "rgba(255,255,255,0.16)"}
                strokeWidth="1"
              />
              <circle
                cx="286"
                cy="185"
                r={isKnobSelected("holdCw") ? 3.5 : 2.5}
                fill={isKnobSelected("holdCw") ? LOGI_CYAN : "#8E96A4"}
              />

              {/* Right 3: POP button -> bottom-right POP key */}
              <polyline
                points="380,282 308,282 272,262"
                fill="none"
                stroke={isPopSelected ? LOGI_CYAN : "rgba(255,255,255,0.16)"}
                strokeWidth="1"
              />
              <circle
                cx="272"
                cy="262"
                r={isPopSelected ? 3.5 : 2.5}
                fill={isPopSelected ? LOGI_CYAN : "#8E96A4"}
              />
            </g>

            {/* === Dial Mini Hardware Body === */}
            <g filter="url(#dm-shadow)">
              {/* Anodized Aluminum Chassis */}
              <rect
                x="88"
                y="64"
                width="214"
                height="242"
                rx="40"
                fill="url(#dm-base)"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.2"
              />
              {/* Top Chamfer Highlight */}
              <rect
                x="90"
                y="66"
                width="210"
                height="238"
                rx="38"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
            </g>

            {/* Status LED dot on top-left of chassis */}
            <circle
              cx="120"
              cy="94"
              r="3"
              fill={connected ? "#00E5A0" : "#525866"}
              filter={connected ? "url(#dm-glow)" : undefined}
            />

            {/* Recessed Dial Well */}
            <circle
              cx="195"
              cy="176"
              r="84"
              fill="url(#dm-well)"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />

            {/* Live rotation arc feedback */}
            {arcDir === "cw" && (
              <path
                d="M 195 90 A 86 86 0 0 1 281 176"
                fill="none"
                stroke={LOGI_CYAN}
                strokeWidth="3"
                strokeLinecap="round"
                filter="url(#dm-glow)"
              />
            )}
            {arcDir === "ccw" && (
              <path
                d="M 109 176 A 86 86 0 0 1 195 90"
                fill="none"
                stroke={LOGI_CYAN}
                strokeWidth="3"
                strokeLinecap="round"
                filter="url(#dm-glow)"
              />
            )}

            {/* Rotating Knurled Metal Dial */}
            <g
              className="cursor-pointer"
              onClick={() => onSelect({ kind: "knob", key: "press" })}
              style={{
                transform: `translate(195px, 176px) scale(${knobPressed ? 0.96 : 1}) rotate(${knobAngle}deg) translate(-195px, -176px)`,
                transition: "transform 120ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {/* Outer knurled metal ring */}
              <circle
                cx="195"
                cy="176"
                r="74"
                fill="url(#dm-dial-ring)"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1.2"
              />

              {/* 36 Fine Knurl Ticks */}
              {Array.from({ length: 36 }).map((_, idx) => {
                const a = (idx * 10 * Math.PI) / 180;
                const x1 = 195 + Math.cos(a) * 67;
                const y1 = 176 + Math.sin(a) * 67;
                const x2 = 195 + Math.cos(a) * 73;
                const y2 = 176 + Math.sin(a) * 73;
                return (
                  <line
                    key={idx}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Brushed Metal Inner Cap */}
              <circle
                cx="195"
                cy="176"
                r="60"
                fill="url(#dm-dial-cap)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />

              {/* Specular Top Bevel Arc */}
              <path
                d="M 152 138 A 58 58 0 0 1 238 138"
                fill="none"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="1.4"
                strokeLinecap="round"
              />

              {/* Precision Index Marker */}
              <circle cx="195" cy="128" r="3" fill={LOGI_CYAN} />
            </g>

            {/* Independent POP Physical Button */}
            <g
              className="cursor-pointer"
              onClick={() => onSelect({ kind: "pop", key: "click" })}
            >
              <rect
                x="236"
                y="252"
                width="44"
                height="24"
                rx="12"
                fill={popFlash || isPopSelected ? "rgba(0,184,252,0.24)" : "#1E222A"}
                stroke={popFlash || isPopSelected ? LOGI_CYAN : "rgba(255,255,255,0.18)"}
                strokeWidth="1.3"
              />
              <text
                x="258"
                y="267.5"
                textAnchor="middle"
                fill={popFlash || isPopSelected ? "#FFFFFF" : "#A6AEBC"}
                fontSize="9"
                fontWeight="700"
                letterSpacing="0.8"
              >
                POP
              </text>
            </g>

            {/* Subtle Model Etching */}
            <text
              x="120"
              y="268"
              fill="#555C69"
              fontSize="9"
              fontWeight="600"
              letterSpacing="1.2"
            >
              D100N
            </text>
          </svg>
        </div>

        {/* Right 3 Callout Pills */}
        <div className="z-10 flex w-[210px] shrink-0 flex-col gap-5">
          {rightKnobCards.map((item) => {
            const action = profile.knob[item.key];
            const summary = formatActionSummary(action, profiles);
            const active = isKnobSelected(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelect({ kind: "knob", key: item.key })}
                className={`group flex w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? "border-[#00B8FC] bg-[#1E2530] shadow-[0_0_24px_rgba(0,184,252,0.16)]"
                    : "border-white/[0.07] bg-[#1B1E24]/95 hover:border-white/[0.16] hover:bg-[#22262E]"
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? "bg-[#00B8FC]/20 text-[#00B8FC]"
                      : "bg-[#232730] text-zinc-400 group-hover:text-zinc-200"
                  }`}
                >
                  <ActionIcon action={action} className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-zinc-400">
                    {item.label}
                  </div>
                  <div
                    className={`truncate text-xs font-semibold ${
                      action.type === "None" ? "text-zinc-500" : "text-white"
                    }`}
                  >
                    {summary.title}
                  </div>
                </div>
              </button>
            );
          })}

          {/* POP Key Consolidated Callout Card */}
          <button
            type="button"
            onClick={() => onSelect({ kind: "pop", key: "click" })}
            className={`group flex w-full flex-col gap-1.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
              isPopSelected
                ? "border-[#00B8FC] bg-[#1E2530] shadow-[0_0_24px_rgba(0,184,252,0.16)]"
                : "border-white/[0.07] bg-[#1B1E24]/95 hover:border-white/[0.16] hover:bg-[#22262E]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-300">
                POP 按键
              </span>
              {popFast0ms && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#00E5A0]/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#00E5A0]">
                  <Zap className="h-2.5 w-2.5" />
                  0ms 极速
                </span>
              )}
            </div>
            <div className="space-y-0.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">单击</span>
                <span className="truncate font-medium text-white">
                  {popClickSummary.title}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">长按</span>
                <span className="truncate text-zinc-300">
                  {popLongSummary.title}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">双击</span>
                <span className="truncate text-zinc-400">
                  {popDoubleSummary.title}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Subtle hint */}
      <p className="mt-2 text-[11px] text-zinc-500">
        点击任意控制气泡或设备热点，在右侧滑出面板中配置动作
      </p>
    </div>
  );
}
