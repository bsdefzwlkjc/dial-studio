import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ban,
  Check,
  Disc,
  ExternalLink,
  Keyboard,
  Layers,
  Mouse,
  Play,
  Sparkles,
  Type,
  Volume2,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type {
  Action,
  MediaCommand,
  PopBindings,
  Profile,
  ScrollDirection,
} from "../types/ipc";
import {
  COMMON_SHORTCUTS,
  MEDIA_LABELS,
  SCROLL_LABELS,
  formatScroll,
  normalizeKeyboardEvent,
} from "../lib/actionUtils";

export type InspectorContext =
  | {
      kind: "knob";
      title: string;
      action: Action;
    }
  | {
      kind: "pop";
      activeKey: keyof PopBindings;
      popBindings: PopBindings;
    }
  | {
      kind: "wheel";
      slotIndex: number;
      slotLabel: string;
      action: Action;
    };

interface ActionInspectorProps {
  context: InspectorContext | null;
  profiles: Profile[];
  onClose: () => void;
  onSwitchPopKey?: (key: keyof PopBindings) => void;
  onSave: (action: Action, slotLabel?: string) => void;
  onTest: (action: Action) => void;
}

const ACTION_CATEGORIES: Array<{
  type: Action["type"];
  label: string;
  Icon: LucideIcon;
}> = [
  { type: "TogglePopWheel", label: "POP 轮盘", Icon: Disc },
  { type: "Shortcut", label: "快捷键", Icon: Keyboard },
  { type: "Media", label: "媒体控制", Icon: Volume2 },
  { type: "Scroll", label: "滚轮滚动", Icon: Mouse },
  { type: "OpenTarget", label: "打开程序", Icon: ExternalLink },
  { type: "TypeText", label: "输入文本", Icon: Type },
  { type: "SwitchProfile", label: "切换预设", Icon: Layers },
  { type: "None", label: "无动作", Icon: Ban },
];

const SCROLL_STEPS: Array<{ value: number; hint?: string }> = [
  { value: 1, hint: "精细" },
  { value: 2 },
  { value: 3, hint: "中速" },
  { value: 4 },
  { value: 5, hint: "快速" },
];

const SCROLL_DIRECTION_GROUPS: Array<{
  title: string;
  items: Array<{ direction: ScrollDirection; Icon: LucideIcon }>;
}> = [
  {
    title: "水平滚动",
    items: [
      { direction: "Left", Icon: ArrowLeft },
      { direction: "Right", Icon: ArrowRight },
    ],
  },
  {
    title: "垂直滚动",
    items: [
      { direction: "Up", Icon: ArrowUp },
      { direction: "Down", Icon: ArrowDown },
    ],
  },
];

const BASE_RECOMMENDED_ACTIONS: Array<{ label: string; action: Action }> = [
  { label: "POP 轮盘", action: { type: "TogglePopWheel" } },
  { label: "音量调高", action: { type: "Media", command: "VolumeUp" } },
  { label: "音量调低", action: { type: "Media", command: "VolumeDown" } },
  { label: "静音", action: { type: "Media", command: "Mute" } },
  {
    label: "截图",
    action: { type: "Shortcut", keys: ["Win", "Shift", "S"], label: "截图" },
  },
  {
    label: "复制",
    action: { type: "Shortcut", keys: ["Ctrl", "C"], label: "复制" },
  },
  {
    label: "粘贴",
    action: { type: "Shortcut", keys: ["Ctrl", "V"], label: "粘贴" },
  },
];

function getRecommendedActions(
  context: InspectorContext,
): Array<{ label: string; action: Action }> {
  if (context.kind === "knob") {
    if (context.title.includes("左旋")) {
      return [
        { label: SCROLL_LABELS.Left, action: { type: "Scroll", direction: "Left", step: 1 } },
        { label: SCROLL_LABELS.Up, action: { type: "Scroll", direction: "Up", step: 1 } },
        { label: SCROLL_LABELS.Right, action: { type: "Scroll", direction: "Right", step: 1 } },
        { label: SCROLL_LABELS.Down, action: { type: "Scroll", direction: "Down", step: 1 } },
        ...BASE_RECOMMENDED_ACTIONS,
      ];
    }
    if (context.title.includes("右旋")) {
      return [
        { label: SCROLL_LABELS.Right, action: { type: "Scroll", direction: "Right", step: 1 } },
        { label: SCROLL_LABELS.Down, action: { type: "Scroll", direction: "Down", step: 1 } },
        { label: SCROLL_LABELS.Left, action: { type: "Scroll", direction: "Left", step: 1 } },
        { label: SCROLL_LABELS.Up, action: { type: "Scroll", direction: "Up", step: 1 } },
        ...BASE_RECOMMENDED_ACTIONS,
      ];
    }
  }
  return BASE_RECOMMENDED_ACTIONS;
}

export function ActionInspector({
  context,
  profiles,
  onClose,
  onSwitchPopKey,
  onSave,
  onTest,
}: ActionInspectorProps) {
  const currentAction: Action = context
    ? context.kind === "pop"
      ? context.popBindings[context.activeKey]
      : context.action
    : { type: "None" };

  const [draft, setDraft] = useState<Action>(currentAction);
  const [slotLabel, setSlotLabel] = useState(
    context?.kind === "wheel" ? context.slotLabel : "",
  );
  const [recording, setRecording] = useState(false);
  const [savedPulse, setSavedPulse] = useState(false);

  // Sync draft when target changes
  const contextKey = context
    ? context.kind === "pop"
      ? `pop:${context.activeKey}`
      : context.kind === "wheel"
        ? `wheel:${context.slotIndex}`
        : `knob:${context.title}`
    : "none";

  useEffect(() => {
    if (!context) return;
    setDraft(structuredClone(currentAction));
    setSlotLabel(context.kind === "wheel" ? context.slotLabel : "");
    setRecording(false);
    setSavedPulse(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextKey]);

  // Shortcut key recorder
  useEffect(() => {
    if (!recording) return;
    function onKeyDown(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      const keys = normalizeKeyboardEvent(e);
      if (keys && keys.length > 0) {
        setDraft((prev) => ({
          type: "Shortcut",
          keys,
          label: prev.type === "Shortcut" ? (prev.label ?? null) : null,
        }));
        setRecording(false);
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recording]);

  if (!context) return null;

  function applyAction(next: Action, nextLabel?: string) {
    setDraft(next);
    const labelToSave =
      context?.kind === "wheel" ? (nextLabel ?? slotLabel) : undefined;
    onSave(next, labelToSave);
    setSavedPulse(true);
    window.setTimeout(() => setSavedPulse(false), 1200);
  }

  function switchType(type: Action["type"]) {
    setRecording(false);
    if (type === "None") applyAction({ type: "None" });
    else if (type === "TogglePopWheel") applyAction({ type: "TogglePopWheel" });
    else if (type === "Media")
      applyAction({ type: "Media", command: "PlayPause" });
    else if (type === "Scroll") {
      const defaultDir: ScrollDirection =
        context?.kind === "knob" && context.title.includes("左旋")
          ? "Left"
          : context?.kind === "knob" && context.title.includes("右旋")
            ? "Right"
            : "Down";
      applyAction({ type: "Scroll", direction: defaultDir, step: 1 });
    } else if (type === "Shortcut")
      setDraft({ type: "Shortcut", keys: ["Ctrl", "C"], label: "复制" });
    else if (type === "OpenTarget")
      setDraft({ type: "OpenTarget", target: "", args: null });
    else if (type === "TypeText") setDraft({ type: "TypeText", text: "" });
    else if (type === "SwitchProfile")
      applyAction({ type: "SwitchProfile", mode: "Next", profileId: null });
  }

  const recommendedActions = getRecommendedActions(context);

  const headerTitle =
    context.kind === "pop"
      ? "POP 按键动作"
      : context.kind === "wheel"
        ? `POP 轮盘 · 槽位 0${context.slotIndex + 1}`
        : context.title;

  return (
    <aside className="animate-inspector-in flex h-full w-[340px] shrink-0 flex-col border-l border-white/[0.07] bg-[#181B21]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-white">
            {headerTitle}
          </h2>
          <p className="text-[11px] text-zinc-500">
            选择动作后即时生效，无需弹窗确认
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="dial-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* POP 3-way Segmented Control */}
        {context.kind === "pop" && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1 rounded-full bg-[#121417] p-1">
              {(
                [
                  ["click", "单击"],
                  ["longPress", "长按"],
                  ["doubleClick", "双击"],
                ] as Array<[keyof PopBindings, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSwitchPopKey?.(key)}
                  className={`rounded-full py-1.5 text-xs font-medium transition-colors ${
                    context.activeKey === key
                      ? "bg-[#00B8FC] text-[#121417] font-semibold"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-[#00E5A0]/[0.07] px-3 py-2 text-[11px] text-[#00E5A0]">
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span>双击留空（无动作）时，POP 单击将 0ms 极速弹出轮盘</span>
            </div>
          </div>
        )}

        {/* Wheel Slot Name */}
        {context.kind === "wheel" && (
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
              轮盘扇区名称
            </label>
            <input
              value={slotLabel}
              onChange={(e) => setSlotLabel(e.target.value)}
              onBlur={() => applyAction(draft, slotLabel)}
              placeholder="例如：截图、复制、静音"
              className="w-full rounded-xl border border-white/[0.09] bg-[#121417] px-3 py-2 text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
            />
          </div>
        )}

        {/* Recommended Quick Actions */}
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-[#00B8FC]" />
            <span>推荐动作</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recommendedActions.map((rec) => (
              <button
                key={rec.label}
                type="button"
                onClick={() => applyAction(rec.action)}
                className="rounded-full border border-white/[0.08] bg-[#232730] px-2.5 py-1 text-[11px] text-zinc-200 transition-colors hover:border-[#00B8FC]/50 hover:bg-[#00B8FC]/15 hover:text-white"
              >
                {rec.label}
              </button>
            ))}
          </div>
        </div>

        {/* Action Category Pills */}
        <div>
          <div className="mb-2 text-[11px] font-medium text-zinc-400">
            动作类型
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ACTION_CATEGORIES.map((cat) => {
              const active = draft.type === cat.type;
              const CatIcon = cat.Icon;
              return (
                <button
                  key={cat.type}
                  type="button"
                  onClick={() => switchType(cat.type)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? "border-[#00B8FC] bg-[#00B8FC]/14 text-white"
                      : "border-white/[0.06] bg-[#1E222A] text-zinc-400 hover:border-white/[0.14] hover:text-zinc-200"
                  }`}
                >
                  <CatIcon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? "text-[#00B8FC]" : "text-zinc-500"
                    }`}
                  />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Type-specific Config Panel */}
        {draft.type === "Shortcut" && (
          <div className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#14171C] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-400">
                快捷键录制
              </span>
              <button
                type="button"
                onClick={() => setRecording((r) => !r)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  recording
                    ? "bg-[#00B8FC] text-[#121417]"
                    : "bg-[#232730] text-zinc-200 hover:bg-[#2C313C]"
                }`}
              >
                <Keyboard className="h-3 w-3" />
                {recording ? "请按下组合键…" : "点击录制"}
              </button>
            </div>

            {/* Keycap badges */}
            <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.07] bg-[#1B1E24] px-3 py-2">
              {draft.keys.length > 0 ? (
                draft.keys.map((k, idx) => (
                  <span
                    key={`${k}-${idx}`}
                    className="rounded-lg border border-white/15 bg-[#262B35] px-2 py-0.5 font-mono text-xs font-semibold text-white shadow-xs"
                  >
                    {k}
                  </span>
                ))
              ) : (
                <span className="text-xs text-zinc-500">尚未录制按键</span>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">
                自定义显示名称（可选）
              </label>
              <input
                value={draft.label ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, label: e.target.value || null })
                }
                placeholder="例如：快速截图"
                className="w-full rounded-xl border border-white/[0.08] bg-[#1B1E24] px-3 py-1.5 text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
              />
            </div>

            {/* Common shortcuts */}
            <div className="flex flex-wrap gap-1 pt-1">
              {COMMON_SHORTCUTS.slice(0, 8).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    applyAction({
                      type: "Shortcut",
                      keys: item.keys,
                      label: item.label,
                    })
                  }
                  className="rounded-lg bg-[#232730] px-2 py-1 text-[10.5px] text-zinc-300 hover:bg-[#2E3440] hover:text-white"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {draft.type === "Media" && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.07] bg-[#14171C] p-3">
            {(Object.keys(MEDIA_LABELS) as MediaCommand[]).map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => applyAction({ type: "Media", command: cmd })}
                className={`rounded-xl border px-2.5 py-2 text-left text-xs transition-colors ${
                  draft.command === cmd
                    ? "border-[#00B8FC] bg-[#00B8FC]/15 font-semibold text-white"
                    : "border-white/[0.06] bg-[#1E222A] text-zinc-300 hover:border-white/15"
                }`}
              >
                {MEDIA_LABELS[cmd]}
              </button>
            ))}
          </div>
        )}

        {draft.type === "Scroll" && (
          <div className="space-y-3.5 rounded-2xl border border-white/[0.07] bg-[#14171C] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-400">
                滚动方向
              </span>
              <span className="rounded-full bg-[#00B8FC]/12 px-2 py-0.5 text-[11px] font-medium text-[#00B8FC]">
                {formatScroll(draft.direction, draft.step ?? 1)}
              </span>
            </div>

            <div className="space-y-2.5">
              {SCROLL_DIRECTION_GROUPS.map((group) => (
                <div key={group.title} className="space-y-1.5">
                  <div className="text-[10.5px] font-medium text-zinc-500">
                    {group.title}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.items.map(({ direction, Icon }) => {
                      const active = draft.direction === direction;
                      return (
                        <button
                          key={direction}
                          type="button"
                          onClick={() =>
                            applyAction({
                              type: "Scroll",
                              direction,
                              step: draft.step ?? 1,
                            })
                          }
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors ${
                            active
                              ? "border-[#00B8FC] bg-[#00B8FC]/15 font-semibold text-white"
                              : "border-white/[0.06] bg-[#1E222A] text-zinc-300 hover:border-white/15 hover:text-white"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? "text-[#00B8FC]" : "text-zinc-400"
                            }`}
                          />
                          <span>{SCROLL_LABELS[direction]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">
                  滚动步长（速度）
                </span>
                <span className="font-mono text-[11px] text-zinc-500">
                  ×{draft.step ?? 1}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#1B1E24] p-1">
                {SCROLL_STEPS.map(({ value, hint }) => {
                  const active = (draft.step ?? 1) === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        applyAction({
                          type: "Scroll",
                          direction: draft.direction,
                          step: value,
                        })
                      }
                      className={`flex flex-col items-center justify-center rounded-lg py-1.5 transition-colors ${
                        active
                          ? "bg-[#00B8FC] text-[#121417] font-semibold"
                          : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      <span className="text-xs leading-none">{value}</span>
                      <span
                        className={`mt-0.5 text-[9px] leading-none ${
                          active ? "text-[#121417]/75" : "text-zinc-500"
                        }`}
                      >
                        {hint ?? "\u00A0"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {draft.type === "OpenTarget" && (
          <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-[#14171C] p-3.5">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                程序路径或网址
              </label>
              <input
                value={draft.target}
                onChange={(e) => setDraft({ ...draft, target: e.target.value })}
                placeholder="例如 notepad.exe 或 https://..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#1B1E24] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                启动参数（可选）
              </label>
              <input
                value={draft.args ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, args: e.target.value || null })
                }
                placeholder="Windows 命令行参数"
                className="w-full rounded-xl border border-white/[0.08] bg-[#1B1E24] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
              />
            </div>
          </div>
        )}

        {draft.type === "TypeText" && (
          <div className="rounded-2xl border border-white/[0.07] bg-[#14171C] p-3.5">
            <label className="mb-1.5 block text-[11px] text-zinc-400">
              自动输入的文本内容
            </label>
            <textarea
              rows={3}
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              placeholder="输入常用短语、邮箱或命令片段…"
              className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#1B1E24] px-3 py-2 text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
            />
          </div>
        )}

        {draft.type === "SwitchProfile" && (
          <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-[#14171C] p-3.5">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["Next", "下一个"],
                  ["Previous", "上一个"],
                  ["Specific", "指定预设"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    applyAction({
                      type: "SwitchProfile",
                      mode,
                      profileId:
                        mode === "Specific"
                          ? (draft.profileId ?? profiles[0]?.id ?? null)
                          : null,
                    })
                  }
                  className={`rounded-xl py-1.5 text-xs font-medium ${
                    draft.mode === mode
                      ? "bg-[#00B8FC] text-[#121417] font-semibold"
                      : "bg-[#232730] text-zinc-300 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {draft.mode === "Specific" && (
              <select
                value={draft.profileId ?? ""}
                onChange={(e) =>
                  applyAction({
                    type: "SwitchProfile",
                    mode: "Specific",
                    profileId: e.target.value || null,
                  })
                }
                className="w-full rounded-xl border border-white/[0.08] bg-[#1B1E24] px-3 py-2 text-xs text-white outline-none focus:border-[#00B8FC]"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Footer: Test + Save */}
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-5 py-3.5">
        <button
          type="button"
          onClick={() => onTest(draft)}
          disabled={draft.type === "None"}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#232730] px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[#2C313C] disabled:opacity-40"
        >
          <Play className="h-3 w-3" />
          试运行
        </button>

        <button
          type="button"
          onClick={() => applyAction(draft, slotLabel)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#00B8FC] px-4 py-1.5 text-xs font-semibold text-[#121417] transition-opacity hover:opacity-90"
        >
          {savedPulse ? (
            <>
              <Check className="h-3.5 w-3.5" />
              已保存
            </>
          ) : (
            "应用更改"
          )}
        </button>
      </div>
    </aside>
  );
}
