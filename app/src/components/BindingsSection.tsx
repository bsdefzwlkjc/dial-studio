import {
  Play,
  RotateCcw,
  RotateCw,
  CircleDot,
  Sparkles,
} from "lucide-react";
import type {
  Action,
  DeviceEvent,
  KnobBindings,
  PopBindings,
  Profile,
} from "../types/ipc";
import { formatActionSummary } from "../lib/actionUtils";
import { ActionIcon } from "./ActionIcon";

interface BindingsSectionProps {
  profile: Profile;
  profiles: Profile[];
  lastEvent: DeviceEvent | null;
  onEditKnob: (key: keyof KnobBindings, title: string) => void;
  onEditPop: (key: keyof PopBindings, title: string) => void;
  onTestAction: (action: Action) => void;
}

const KNOB_SLOTS: Array<{
  key: keyof KnobBindings;
  gesture: DeviceEvent["gesture"];
  label: string;
  hint: string;
  Icon: typeof RotateCcw;
}> = [
  { key: "ccw", gesture: "KnobCcw", label: "左旋", hint: "逆时针旋转", Icon: RotateCcw },
  { key: "cw", gesture: "KnobCw", label: "右旋", hint: "顺时针旋转", Icon: RotateCw },
  { key: "press", gesture: "KnobPress", label: "轻按旋钮", hint: "松手触发", Icon: CircleDot },
  { key: "holdCcw", gesture: "KnobHoldCcw", label: "按住左旋", hint: "下压 + 逆时针", Icon: RotateCcw },
  { key: "holdCw", gesture: "KnobHoldCw", label: "按住右旋", hint: "下压 + 顺时针", Icon: RotateCw },
];

const POP_SLOTS: Array<{
  key: keyof PopBindings;
  gesture: DeviceEvent["gesture"];
  label: string;
  hint: string;
}> = [
  { key: "click", gesture: "PopClick", label: "POP 单击", hint: "轻按一次" },
  { key: "doubleClick", gesture: "PopDoubleClick", label: "POP 双击", hint: "快速连按两次" },
  { key: "longPress", gesture: "PopLongPress", label: "POP 长按", hint: "按住触发" },
];

export function BindingsSection({
  profile,
  profiles,
  lastEvent,
  onEditKnob,
  onEditPop,
  onTestAction,
}: BindingsSectionProps) {
  return (
    <div className="space-y-4">
      {/* Knob 5-slot cards */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
            旋钮 5 槽映射
          </h2>
          <span className="text-[11px] text-zinc-500">点击卡片编辑动作</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
          {KNOB_SLOTS.map(({ key, gesture, label, hint, Icon }) => {
            const action = profile.knob[key];
            const summary = formatActionSummary(action, profiles);
            const isRecent =
              lastEvent &&
              lastEvent.gesture === gesture &&
              Date.now() - lastEvent.timestamp < 1200;

            return (
              <div
                key={key}
                onClick={() => onEditKnob(key, `旋钮 · ${label}`)}
                className="group relative flex cursor-pointer flex-col justify-between rounded-xl border border-white/[0.08] bg-[#12151E] p-3 transition hover:border-white/20 hover:bg-[#191E2B]"
                style={
                  isRecent
                    ? {
                        borderColor: `${profile.color}99`,
                        boxShadow: `0 0 0 1px ${profile.color}44`,
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-zinc-400">
                    <Icon className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-medium text-zinc-300">
                      {label}
                    </span>
                  </div>
                  {action.type !== "None" && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTestAction(action);
                      }}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.08] bg-[#181D29] text-zinc-400 opacity-0 transition group-hover:opacity-100 hover:border-white/20 hover:text-white"
                      title="试运行此动作"
                    >
                      <Play className="h-3 w-3 fill-current" />
                    </button>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#171C28]"
                    style={{
                      color: action.type === "None" ? "#71717A" : profile.color,
                    }}
                  >
                    <ActionIcon action={action} className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">
                      {summary.title}
                    </div>
                    <div className="truncate text-[10px] text-zinc-500">
                      {summary.detail || hint}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* POP 3-gesture cards */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
            POP 按键 3 手势
          </h2>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {POP_SLOTS.map(({ key, gesture, label, hint }) => {
            const action = profile.pop[key];
            const summary = formatActionSummary(action, profiles);
            const isRecent =
              lastEvent &&
              lastEvent.gesture === gesture &&
              Date.now() - lastEvent.timestamp < 1200;

            return (
              <div
                key={key}
                onClick={() => onEditPop(key, label)}
                className="group relative flex cursor-pointer flex-col justify-between rounded-xl border border-white/[0.08] bg-[#12151E] p-3 transition hover:border-white/20 hover:bg-[#191E2B]"
                style={
                  isRecent
                    ? {
                        borderColor: `${profile.color}99`,
                        boxShadow: `0 0 0 1px ${profile.color}44`,
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-zinc-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-medium text-zinc-300">
                      {label}
                    </span>
                  </div>
                  {action.type !== "None" && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTestAction(action);
                      }}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.08] bg-[#181D29] text-zinc-400 opacity-0 transition group-hover:opacity-100 hover:border-white/20 hover:text-white"
                      title="试运行此动作"
                    >
                      <Play className="h-3 w-3 fill-current" />
                    </button>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#171C28]"
                    style={{
                      color: action.type === "None" ? "#71717A" : profile.color,
                    }}
                  >
                    <ActionIcon action={action} className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">
                      {summary.title}
                    </div>
                    <div className="truncate text-[10px] text-zinc-500">
                      {summary.detail || hint}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
