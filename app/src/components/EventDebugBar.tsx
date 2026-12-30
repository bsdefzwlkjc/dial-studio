import { useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Monitor,
} from "lucide-react";
import { isMock, mockGesture } from "../lib/tauriApi";
import type { DeviceEvent, DeviceStatus, Gesture } from "../types/ipc";
import { GESTURE_LABELS } from "../lib/actionUtils";

interface EventDebugBarProps {
  events: DeviceEvent[];
  status: DeviceStatus | null;
}

const MOCK_GESTURES: Array<{ g: Gesture; label: string }> = [
  { g: "KnobCcw", label: "左旋" },
  { g: "KnobCw", label: "右旋" },
  { g: "KnobPress", label: "轻按" },
  { g: "KnobHoldCcw", label: "按住左旋" },
  { g: "KnobHoldCw", label: "按住右旋" },
  { g: "PopClick", label: "POP单击" },
  { g: "PopDoubleClick", label: "POP双击" },
  { g: "PopLongPress", label: "POP长按" },
];

export function EventDebugBar({ events, status }: EventDebugBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [mockOpen, setMockOpen] = useState(false);

  const latest = events.length > 0 ? events[events.length - 1] : null;
  const fg = status?.foreground;

  return (
    <footer className="relative shrink-0 border-t border-white/[0.07] bg-[#14171C]">
      {/* Expandable 50-event Drawer */}
      {expanded && (
        <div className="dial-scroll max-h-48 overflow-y-auto border-b border-white/[0.07] bg-[#121417] px-4 py-2">
          <div className="mb-1.5 flex items-center justify-between text-[10.5px] text-zinc-500">
            <span>最近硬件与动作事件（最多 50 条）</span>
            <span>共 {events.length} 条</span>
          </div>
          {events.length === 0 ? (
            <div className="py-4 text-center text-xs text-zinc-600">
              暂无事件记录，转动旋钮或按下 POP 键即可实时查看
            </div>
          ) : (
            <div className="space-y-1 font-mono text-[11px]">
              {[...events].reverse().map((ev, idx) => (
                <div
                  key={`${ev.timestamp}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-white/[0.03]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-zinc-600">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-300">
                      {ev.channel}
                    </span>
                    <span className="font-sans font-medium text-[#00B8FC]">
                      {GESTURE_LABELS[ev.gesture] ?? ev.gesture}
                    </span>
                    <span className="truncate font-sans text-zinc-300">
                      → {ev.actionLabel}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 text-[10.5px] ${
                      ev.success ? "text-[#00E5A0]" : "text-rose-400"
                    }`}
                  >
                    {ev.result}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Ultra-thin 32px Telemetry Bar */}
      <div className="flex h-8 items-center justify-between gap-3 px-4 text-[11px]">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left text-zinc-400 hover:text-zinc-200"
        >
          <span className="flex shrink-0 items-center gap-1.5 text-zinc-500">
            <Monitor className="h-3 w-3" />
            <span className="font-mono text-zinc-300">
              {fg ? fg.exeName : "无前台应用"}
            </span>
          </span>

          <span className="text-white/15">|</span>

          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <Activity className="h-3 w-3 shrink-0 text-[#00B8FC]" />
            {latest ? (
              <span className="truncate">
                <span className="text-zinc-200">
                  {GESTURE_LABELS[latest.gesture] ?? latest.gesture}
                </span>
                <span className="mx-1.5 text-zinc-600">→</span>
                <span className="text-zinc-400">{latest.actionLabel}</span>
              </span>
            ) : (
              <span className="text-zinc-500">等待硬件事件…</span>
            )}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {/* Collapsible Mock Pill (only in browser Mock mode) */}
          {isMock && (
            <div className="relative flex items-center gap-1">
              {mockOpen && (
                <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#1B1E24] px-2 py-0.5">
                  {MOCK_GESTURES.map((m) => (
                    <button
                      key={m.g}
                      type="button"
                      onClick={() => mockGesture(m.g)}
                      className="rounded-full px-1.5 py-0.5 text-[10px] text-zinc-300 hover:bg-[#00B8FC]/20 hover:text-[#00B8FC]"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setMockOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  mockOpen
                    ? "border-[#00B8FC]/40 bg-[#00B8FC]/15 text-[#00B8FC]"
                    : "border-white/[0.08] bg-[#1B1E24] text-zinc-400 hover:text-white"
                }`}
              >
                <FlaskConical className="h-2.5 w-2.5" />
                Mock
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-zinc-500 hover:text-zinc-200"
          >
            <span>日志</span>
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
