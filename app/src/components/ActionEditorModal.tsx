import { useEffect, useState } from "react";
import { Keyboard, Play, X } from "lucide-react";
import type { Action, MediaCommand, Profile } from "../types/ipc";
import {
  ACTION_TYPE_LABELS,
  COMMON_SHORTCUTS,
  MEDIA_LABELS,
  normalizeKeyboardEvent,
} from "../lib/actionUtils";

interface ActionEditorModalProps {
  open: boolean;
  title: string;
  accentColor: string;
  initialAction: Action;
  /** Provided when editing a POP wheel slot */
  initialSlotLabel?: string;
  profiles: Profile[];
  onClose: () => void;
  onTest: (action: Action) => void;
  onSave: (action: Action, slotLabel?: string) => void;
}

const ACTION_TYPES: Action["type"][] = [
  "None",
  "Shortcut",
  "Media",
  "OpenTarget",
  "TypeText",
  "SwitchProfile",
  "TogglePopWheel",
];

const MEDIA_COMMANDS: MediaCommand[] = [
  "VolumeDown",
  "VolumeUp",
  "Mute",
  "Previous",
  "Next",
  "PlayPause",
  "Stop",
];

function defaultActionForType(
  type: Action["type"],
  profiles: Profile[],
): Action {
  switch (type) {
    case "None":
      return { type: "None" };
    case "Shortcut":
      return { type: "Shortcut", keys: ["Ctrl", "C"], label: "" };
    case "Media":
      return { type: "Media", command: "PlayPause" };
    case "Scroll":
      return { type: "Scroll", direction: "Down", step: 1 };
    case "OpenTarget":
      return { type: "OpenTarget", target: "", args: "" };
    case "TypeText":
      return { type: "TypeText", text: "" };
    case "SwitchProfile":
      return {
        type: "SwitchProfile",
        mode: "Next",
        profileId: profiles[0]?.id ?? null,
      };
    case "TogglePopWheel":
      return { type: "TogglePopWheel" };
  }
}

export function ActionEditorModal({
  open,
  title,
  accentColor,
  initialAction,
  initialSlotLabel,
  profiles,
  onClose,
  onTest,
  onSave,
}: ActionEditorModalProps) {
  const [draft, setDraft] = useState<Action>(initialAction);
  const [slotLabel, setSlotLabel] = useState(initialSlotLabel ?? "");
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(structuredClone(initialAction));
      setSlotLabel(initialSlotLabel ?? "");
      setRecording(false);
    }
  }, [open, initialAction, initialSlotLabel]);

  useEffect(() => {
    if (!recording) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const keys = normalizeKeyboardEvent(e);
      if (keys && keys.length > 0) {
        setDraft((prev) =>
          prev.type === "Shortcut"
            ? { ...prev, keys }
            : { type: "Shortcut", keys, label: "" },
        );
        setRecording(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [recording]);

  if (!open) return null;

  const isSlotEditor = initialSlotLabel !== undefined;

  function handleSave() {
    let cleaned = draft;
    if (cleaned.type === "Shortcut") {
      cleaned = {
        type: "Shortcut",
        keys: cleaned.keys,
        label: cleaned.label?.trim() ? cleaned.label.trim() : null,
      };
    } else if (cleaned.type === "OpenTarget") {
      cleaned = {
        type: "OpenTarget",
        target: cleaned.target.trim(),
        args: cleaned.args?.trim() ? cleaned.args.trim() : null,
      };
    } else if (cleaned.type === "SwitchProfile") {
      cleaned = {
        type: "SwitchProfile",
        mode: cleaned.mode,
        profileId:
          cleaned.mode === "Specific"
            ? cleaned.profileId || profiles[0]?.id || null
            : null,
      };
    }
    onSave(
      cleaned,
      isSlotEditor ? slotLabel.trim() || "未命名" : undefined,
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#12151E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-white">{title}</h3>
            <p className="text-[11px] text-zinc-500">
              选择动作类型并配置参数，支持立即测试
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-4">
          {isSlotEditor && (
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                轮盘槽位标题
              </label>
              <input
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                placeholder="例如：复制、截图、命令面板"
                maxLength={16}
                className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white outline-none focus:border-white/25"
              />
            </div>
          )}

          {/* Action type selector */}
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
              动作类型
            </label>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {ACTION_TYPES.map((type) => {
                const selected = draft.type === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setRecording(false);
                      setDraft(defaultActionForType(type, profiles));
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                      selected
                        ? "border-white/25 bg-[#1C2232] text-white"
                        : "border-white/[0.06] bg-[#0E1118] text-zinc-400 hover:border-white/15 hover:text-zinc-200"
                    }`}
                    style={
                      selected
                        ? { borderColor: `${accentColor}99`, color: accentColor }
                        : undefined
                    }
                  >
                    {ACTION_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic form by type */}
          {draft.type === "None" && (
            <div className="rounded-xl border border-white/[0.06] bg-[#0E1118] p-4 text-center text-xs text-zinc-500">
              此手势/槽位不执行任何操作
            </div>
          )}

          {draft.type === "Shortcut" && (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  快捷键组合
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex min-h-[38px] flex-1 flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1017] px-3 py-1.5">
                    {recording ? (
                      <span
                        className="animate-pulse text-xs font-medium"
                        style={{ color: accentColor }}
                      >
                        请按下目标快捷键组合...
                      </span>
                    ) : draft.keys.length > 0 ? (
                      draft.keys.map((k, idx) => (
                        <kbd
                          key={`${k}-${idx}`}
                          className="rounded-md border border-white/15 bg-[#191E2B] px-2 py-0.5 font-mono text-[11px] text-white"
                        >
                          {k}
                        </kbd>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">未录制</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecording((r) => !r)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      recording
                        ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                        : "border-white/12 bg-[#191E2B] text-white hover:border-white/25"
                    }`}
                  >
                    <Keyboard className="h-3.5 w-3.5" />
                    <span>{recording ? "取消录制" : "开始录制"}</span>
                  </button>
                </div>
              </div>

              {/* Common shortcut chips */}
              <div>
                <div className="mb-1.5 text-[11px] text-zinc-500">
                  常用快捷键
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_SHORTCUTS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setRecording(false);
                        setDraft({
                          type: "Shortcut",
                          keys: preset.keys,
                          label: preset.label,
                        });
                      }}
                      className="rounded-full border border-white/[0.08] bg-[#161B27] px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-white"
                    >
                      {preset.label}
                      <span className="ml-1 font-mono text-[10px] text-zinc-500">
                        {preset.keys.join("+")}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  自定义显示标签（可选）
                </label>
                <input
                  value={draft.label ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, label: e.target.value })
                  }
                  placeholder="留空则显示按键组合"
                  className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white outline-none focus:border-white/25"
                />
              </div>
            </div>
          )}

          {draft.type === "Media" && (
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                媒体指令
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {MEDIA_COMMANDS.map((cmd) => {
                  const selected = draft.command === cmd;
                  return (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => setDraft({ type: "Media", command: cmd })}
                      className={`rounded-lg border px-3 py-2 text-xs transition ${
                        selected
                          ? "border-white/25 bg-[#1C2232] font-medium text-white"
                          : "border-white/[0.06] bg-[#0E1118] text-zinc-400 hover:border-white/15 hover:text-white"
                      }`}
                      style={
                        selected
                          ? { borderColor: `${accentColor}99`, color: accentColor }
                          : undefined
                      }
                    >
                      {MEDIA_LABELS[cmd]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {draft.type === "OpenTarget" && (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  目标路径 / 文件夹 / 网址
                </label>
                <input
                  value={draft.target}
                  onChange={(e) =>
                    setDraft({ ...draft, target: e.target.value })
                  }
                  placeholder="例如：C:\Windows\notepad.exe 或 https://github.com"
                  className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-3 py-2 font-mono text-xs text-white outline-none focus:border-white/25"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  启动参数（可选）
                </label>
                <input
                  value={draft.args ?? ""}
                  onChange={(e) => setDraft({ ...draft, args: e.target.value })}
                  placeholder="整段 Windows 命令行参数"
                  className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-3 py-2 font-mono text-xs text-white outline-none focus:border-white/25"
                />
              </div>
            </div>
          )}

          {draft.type === "TypeText" && (
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                输入文本（支持中英文）
              </label>
              <textarea
                rows={3}
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                placeholder="输入触发时自动键入的文本内容..."
                className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white outline-none focus:border-white/25"
              />
            </div>
          )}

          {draft.type === "SwitchProfile" && (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  切换模式
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["Next", "Previous", "Specific"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setDraft({
                          type: "SwitchProfile",
                          mode,
                          profileId:
                            mode === "Specific"
                              ? draft.profileId || profiles[0]?.id || null
                              : null,
                        })
                      }
                      className={`rounded-lg border px-3 py-2 text-xs transition ${
                        draft.mode === mode
                          ? "border-white/25 bg-[#1C2232] font-medium text-white"
                          : "border-white/[0.06] bg-[#0E1118] text-zinc-400 hover:border-white/15"
                      }`}
                      style={
                        draft.mode === mode
                          ? { borderColor: `${accentColor}99`, color: accentColor }
                          : undefined
                      }
                    >
                      {mode === "Next"
                        ? "下一个预设"
                        : mode === "Previous"
                          ? "上一个预设"
                          : "指定预设"}
                    </button>
                  ))}
                </div>
              </div>

              {draft.mode === "Specific" && (
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                    目标预设
                  </label>
                  <select
                    value={draft.profileId ?? ""}
                    onChange={(e) =>
                      setDraft({ ...draft, profileId: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white outline-none focus:border-white/25"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {draft.type === "TogglePopWheel" && (
            <div className="rounded-xl border border-white/[0.06] bg-[#0E1118] p-4 text-xs text-zinc-400">
              触发后将在屏幕中央呼出或关闭 8 槽 POP 悬浮轮盘（不抢占当前窗口焦点）。
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            disabled={draft.type === "None"}
            onClick={() => onTest(draft)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#191E2B] px-3 py-1.5 text-xs text-zinc-200 transition hover:border-white/20 hover:text-white disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>测试动作</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 px-3.5 py-1.5 text-xs text-zinc-300 transition hover:bg-white/5 hover:text-white"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg px-4 py-1.5 text-xs font-semibold text-[#0B0D12] transition hover:opacity-90"
              style={{ backgroundColor: accentColor }}
            >
              保存映射
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
