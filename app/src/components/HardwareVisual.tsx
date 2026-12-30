import { useEffect, useRef, useState } from "react";
import type { DeviceEvent, Gesture } from "../types/ipc";
import { GESTURE_LABELS } from "../lib/actionUtils";

interface HardwareVisualProps {
  accentColor: string;
  lastEvent: DeviceEvent | null;
  connected: boolean;
  onSelectKnob: (key: "ccw" | "cw" | "press" | "holdCcw" | "holdCw") => void;
  onSelectPop: (key: "click" | "doubleClick" | "longPress") => void;
}

const KNURL_TICKS = Array.from({ length: 48 }, (_, i) => i * 7.5);

export function HardwareVisual({
  accentColor,
  lastEvent,
  connected,
  onSelectKnob,
  onSelectPop,
}: HardwareVisualProps) {
  const [knobAngle, setKnobAngle] = useState(0);
  const [activeGesture, setActiveGesture] = useState<Gesture | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const timerRef = useRef<number | undefined>(undefined);
  const lastTsRef = useRef<number>(0);

  useEffect(() => {
    if (!lastEvent || lastEvent.timestamp === lastTsRef.current) return;
    lastTsRef.current = lastEvent.timestamp;

    const g = lastEvent.gesture;
    if (g === "PopSlot" || g === "Test") return;

    if (g === "KnobCw" || g === "KnobHoldCw") {
      setKnobAngle((a) => a + 24);
    } else if (g === "KnobCcw" || g === "KnobHoldCcw") {
      setKnobAngle((a) => a - 24);
    }

    setActiveGesture(g);
    setFlashKey((k) => k + 1);

    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setActiveGesture(null);
    }, 420);
  }, [lastEvent]);

  useEffect(() => {
    return () => window.clearTimeout(timerRef.current);
  }, []);

  const isKnobRotating =
    activeGesture === "KnobCw" ||
    activeGesture === "KnobCcw" ||
    activeGesture === "KnobHoldCw" ||
    activeGesture === "KnobHoldCcw";
  const isKnobPressed =
    activeGesture === "KnobPress" ||
    activeGesture === "KnobHoldCw" ||
    activeGesture === "KnobHoldCcw";
  const isPopActive =
    activeGesture === "PopClick" ||
    activeGesture === "PopDoubleClick" ||
    activeGesture === "PopLongPress";

  return (
    <div className="relative flex flex-col items-center justify-between rounded-2xl border border-white/[0.08] bg-[#12151E] p-4">
      <div className="flex w-full items-center justify-between">
        <div>
          <div className="text-xs font-semibold text-white">
            Ulanzi Dial Mini · D100N
          </div>
          <div className="text-[11px] text-zinc-500">
            点击旋钮或 POP 键快速编辑映射
          </div>
        </div>
        <span
          className="rounded-full border border-white/[0.08] bg-[#191E2B] px-2 py-0.5 font-mono text-[10px] text-zinc-300"
          style={
            activeGesture
              ? { borderColor: `${accentColor}66`, color: accentColor }
              : undefined
          }
        >
          {activeGesture
            ? GESTURE_LABELS[activeGesture]
            : connected
              ? "实机联动就绪"
              : "等待设备"}
        </span>
      </div>

      {/* D100N Hardware SVG */}
      <div className="relative my-2 flex items-center justify-center">
        <svg
          viewBox="0 0 260 220"
          className="h-[196px] w-[232px] select-none"
          role="img"
          aria-label="Ulanzi D100N 硬件交互图"
        >
          <defs>
            <radialGradient id="d100n-body" cx="50%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#262C3C" />
              <stop offset="100%" stopColor="#12151E" />
            </radialGradient>
            <radialGradient id="d100n-cap" cx="45%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#2A3144" />
              <stop offset="65%" stopColor="#181C27" />
              <stop offset="100%" stopColor="#10131B" />
            </radialGradient>
            <filter id="d100n-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Chassis base */}
          <rect
            x="24"
            y="14"
            width="212"
            height="192"
            rx="34"
            fill="url(#d100n-body)"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1.2"
          />

          {/* Subtle top LED status dot */}
          <circle
            cx="130"
            cy="28"
            r="2.4"
            fill={connected ? accentColor : "#52525B"}
            filter={connected ? "url(#d100n-glow)" : undefined}
          />

          {/* Ambient glow ring when knob reacts */}
          {isKnobRotating && (
            <circle
              key={`knob-ring-${flashKey}`}
              cx="130"
              cy="96"
              r="58"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.5"
              opacity="0.8"
              filter="url(#d100n-glow)"
            />
          )}

          {/* Outer recessed well */}
          <circle
            cx="130"
            cy="96"
            r="58"
            fill="#0C0F16"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1.5"
          />

          {/* Rotating knurled metal ring */}
          <g
            style={{
              transform: `rotate(${knobAngle}deg)`,
              transformOrigin: "130px 96px",
              transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <circle
              cx="130"
              cy="96"
              r="52"
              fill="#171B26"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.2"
            />
            {KNURL_TICKS.map((deg) => (
              <line
                key={deg}
                x1="130"
                y1="45.5"
                x2="130"
                y2="50.5"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.1"
                strokeLinecap="round"
                transform={`rotate(${deg} 130 96)`}
              />
            ))}
            {/* Indicator notch */}
            <circle
              cx="130"
              cy="55"
              r="3.2"
              fill={accentColor}
              filter="url(#d100n-glow)"
            />
          </g>

          {/* Center pressable cap */}
          <g
            style={{
              transform: isKnobPressed ? "scale(0.94)" : "scale(1)",
              transformOrigin: "130px 96px",
              transition: "transform 140ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <circle
              cx="130"
              cy="96"
              r="38"
              fill="url(#d100n-cap)"
              stroke={
                isKnobPressed ? accentColor : "rgba(255,255,255,0.12)"
              }
              strokeWidth={isKnobPressed ? "2" : "1"}
              className="cursor-pointer"
              onClick={() => onSelectKnob("press")}
            />
            <text
              x="130"
              y="99"
              textAnchor="middle"
              fill={isKnobPressed ? accentColor : "#94A3B8"}
              fontSize="10"
              fontWeight="600"
              letterSpacing="0.12em"
              className="pointer-events-none"
            >
              DIAL
            </text>
          </g>

          {/* Clickable Left / Right rotation hotspots */}
          <g
            className="cursor-pointer opacity-75 transition hover:opacity-100"
            onClick={() => onSelectKnob("ccw")}
          >
            <title>点击编辑：旋钮左旋</title>
            <circle cx="52" cy="96" r="14" fill="rgba(255,255,255,0.04)" />
            <text
              x="52"
              y="100"
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="12"
            >
              ↺
            </text>
          </g>

          <g
            className="cursor-pointer opacity-75 transition hover:opacity-100"
            onClick={() => onSelectKnob("cw")}
          >
            <title>点击编辑：旋钮右旋</title>
            <circle cx="208" cy="96" r="14" fill="rgba(255,255,255,0.04)" />
            <text
              x="208"
              y="100"
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="12"
            >
              ↻
            </text>
          </g>

          {/* Physical POP Button */}
          <g
            className="cursor-pointer"
            onClick={() => onSelectPop("click")}
            style={{
              transform: isPopActive ? "scale(0.95)" : "scale(1)",
              transformOrigin: "130px 176px",
              transition: "transform 130ms ease-out",
            }}
          >
            <title>点击编辑：POP 单击</title>
            {isPopActive && (
              <rect
                key={`pop-glow-${flashKey}`}
                x="88"
                y="160"
                width="84"
                height="30"
                rx="15"
                fill="none"
                stroke={accentColor}
                strokeWidth="2.5"
                filter="url(#d100n-glow)"
              />
            )}
            <rect
              x="92"
              y="163"
              width="76"
              height="24"
              rx="12"
              fill={isPopActive ? `${accentColor}26` : "#171B26"}
              stroke={isPopActive ? accentColor : "rgba(255,255,255,0.16)"}
              strokeWidth="1.2"
            />
            <text
              x="130"
              y="179"
              textAnchor="middle"
              fill={isPopActive ? "#FFFFFF" : "#CBD5E1"}
              fontSize="10.5"
              fontWeight="600"
              letterSpacing="0.14em"
            >
              POP
            </text>
          </g>
        </svg>
      </div>

      {/* Quick legend */}
      <div className="flex w-full items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px] text-zinc-500">
        <span>5 旋钮手势</span>
        <span>·</span>
        <span>3 POP 手势</span>
        <span>·</span>
        <span>8 槽轮盘</span>
      </div>
    </div>
  );
}
