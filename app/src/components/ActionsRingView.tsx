import { useEffect, useRef } from "react";
import {
  AppWindow,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  ClipboardPaste,
  Command,
  Copy,
  Disc,
  FileSearch,
  Globe,
  Keyboard,
  Layers,
  LayoutGrid,
  Lock,
  MessageSquareCode,
  Minus,
  PanelLeft,
  Play,
  Redo2,
  Replace,
  Save,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Terminal,
  Type,
  Undo2,
  Volume1,
  Volume2,
  VolumeX,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { PopSlot, Profile } from "../types/ipc";
import { formatActionSummary } from "../lib/actionUtils";

export const RING_SPREAD = 94;
const SPHERE_SIZE = 60;
const SPHERE_RADIUS = SPHERE_SIZE / 2;
const CENTER_SIZE = 44;
const OPEN_DURATION_MS = 260;
const OPEN_EASING = "cubic-bezier(0.34, 1.4, 0.64, 1)";
const CLOSE_DURATION_MS = 120;

interface ActionsRingViewProps {
  slots: PopSlot[];
  profiles: Profile[];
  selectedIndex: number;
  open: boolean;
  /** Increment to replay the 260ms radial spring pop animation (e.g. in editor) */
  replayKey?: number;
  /** Show center red close button as interactive close trigger */
  onClose?: () => void;
  onSelectSlot: (index: number) => void;
  onHoverSlot?: (index: number | null) => void;
  ariaLabel?: string;
}

function getSlotCoords(index: number, spread: number) {
  const angleDeg = -90 + index * 45;
  const rad = (angleDeg * Math.PI) / 180;
  return {
    rad,
    dx: Math.round(Math.cos(rad) * spread * 100) / 100,
    dy: Math.round(Math.sin(rad) * spread * 100) / 100,
  };
}

function resolveSlotIcon(slot: PopSlot): LucideIcon {
  const { action } = slot;
  const label = slot.label.toLowerCase();

  if (action.type === "None") return Minus;
  if (action.type === "TogglePopWheel") return Disc;
  if (action.type === "TypeText") return Type;
  if (action.type === "SwitchProfile") return Layers;

  if (action.type === "Scroll") {
    switch (action.direction) {
      case "Up":
        return ArrowUp;
      case "Down":
        return ArrowDown;
      case "Left":
        return ArrowLeft;
      case "Right":
        return ArrowRight;
    }
  }

  if (action.type === "Media") {
    switch (action.command) {
      case "PlayPause":
        return Play;
      case "Previous":
        return SkipBack;
      case "Next":
        return SkipForward;
      case "VolumeUp":
        return Volume2;
      case "VolumeDown":
        return Volume1;
      case "Mute":
        return VolumeX;
      case "Stop":
        return Square;
    }
  }

  if (action.type === "OpenTarget") {
    const target = action.target.toLowerCase();
    if (target.startsWith("http://") || target.startsWith("https://")) {
      return Globe;
    }
    return AppWindow;
  }

  // Shortcut semantic matching by label and key combination
  const keys =
    action.type === "Shortcut"
      ? action.keys.map((k) => k.toLowerCase()).join("+")
      : "";

  if (label.includes("复制") || label.includes("copy") || keys === "ctrl+c") {
    return Copy;
  }
  if (label.includes("粘贴") || label.includes("paste") || keys === "ctrl+v") {
    return ClipboardPaste;
  }
  if (label.includes("剪切") || label.includes("cut") || keys === "ctrl+x") {
    return Scissors;
  }
  if (label.includes("撤销") || label.includes("undo") || keys === "ctrl+z") {
    return Undo2;
  }
  if (
    label.includes("重做") ||
    label.includes("redo") ||
    keys === "ctrl+y" ||
    keys === "ctrl+shift+z"
  ) {
    return Redo2;
  }
  if (
    label.includes("截图") ||
    label.includes("截屏") ||
    label.includes("screenshot") ||
    keys === "win+shift+s" ||
    keys.includes("printscreen")
  ) {
    return Camera;
  }
  if (label.includes("保存") || label.includes("save") || keys === "ctrl+s") {
    return Save;
  }
  if (
    label.includes("任务") ||
    label.includes("task") ||
    keys === "win+tab"
  ) {
    return LayoutGrid;
  }
  if (
    label.includes("命令") ||
    label.includes("command") ||
    keys === "ctrl+shift+p"
  ) {
    return Command;
  }
  if (
    label.includes("快速打开") ||
    label.includes("打开文件") ||
    keys === "ctrl+p"
  ) {
    return FileSearch;
  }
  if (label.includes("查找") || label.includes("搜索") || label.includes("find") || keys === "ctrl+f") {
    return Search;
  }
  if (label.includes("替换") || label.includes("replace") || keys === "ctrl+h") {
    return Replace;
  }
  if (label.includes("注释") || label.includes("comment") || keys === "ctrl+/") {
    return MessageSquareCode;
  }
  if (
    label.includes("终端") ||
    label.includes("terminal") ||
    keys.includes("backquote")
  ) {
    return Terminal;
  }
  if (label.includes("侧边栏") || label.includes("sidebar") || keys === "ctrl+b") {
    return PanelLeft;
  }
  if (label.includes("锁屏") || label.includes("lock") || keys === "win+l") {
    return Lock;
  }
  if (label.includes("播放") || label.includes("暂停")) return Play;
  if (label.includes("上一曲") || label.includes("上一首")) return SkipBack;
  if (label.includes("下一曲") || label.includes("下一首")) return SkipForward;
  if (label.includes("静音")) return VolumeX;
  if (label.includes("音量")) return Volume2;
  if (label.includes("键盘")) return Keyboard;

  return Zap;
}

export function ActionsRingView({
  slots,
  profiles,
  selectedIndex,
  open,
  replayKey = 0,
  onClose,
  onSelectSlot,
  onHoverSlot,
  ariaLabel = "Actions Ring 8 槽极速轮盘",
}: ActionsRingViewProps) {
  const sphereRefs = useRef<(HTMLDivElement | null)[]>([]);
  const centerRef = useRef<HTMLButtonElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const lastReplayKeyRef = useRef(replayKey);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const isOpening = open && !wasOpenRef.current;
    const isReplaying = open && replayKey !== lastReplayKeyRef.current;
    const isClosing = !open && wasOpenRef.current;

    wasOpenRef.current = open;
    lastReplayKeyRef.current = replayKey;

    if (prefersReducedMotion) return;

    if (isOpening || isReplaying) {
      sphereRefs.current.forEach((el, i) => {
        if (!el || typeof el.animate !== "function") return;
        const { dx, dy } = getSlotCoords(i, RING_SPREAD);
        try {
          el.getAnimations().forEach((anim) => anim.cancel());
          el.animate(
            [
              {
                transform: "translate(0px, 0px) scale(0.35)",
                opacity: 0,
              },
              {
                transform: `translate(${dx}px, ${dy}px) scale(1)`,
                opacity: 1,
              },
            ],
            {
              duration: OPEN_DURATION_MS,
              easing: OPEN_EASING,
              fill: "none",
            },
          );
        } catch {
          // Fallback: static inline transform already keeps spheres visible and clickable
        }
      });

      const centerEl = centerRef.current;
      if (centerEl && typeof centerEl.animate === "function") {
        try {
          centerEl.getAnimations().forEach((anim) => anim.cancel());
          centerEl.animate(
            [
              { transform: "scale(0.5)", opacity: 0 },
              { transform: "scale(1)", opacity: 1 },
            ],
            {
              duration: OPEN_DURATION_MS,
              easing: OPEN_EASING,
              fill: "none",
            },
          );
        } catch {
          // Fallback: static styling keeps center button visible
        }
      }

      const pillEl = pillRef.current;
      if (pillEl && typeof pillEl.animate === "function") {
        try {
          pillEl.getAnimations().forEach((anim) => anim.cancel());
          pillEl.animate(
            [
              { transform: "translate(-50%, -6px)", opacity: 0 },
              { transform: "translate(-50%, 0px)", opacity: 1 },
            ],
            {
              duration: 180,
              easing: "cubic-bezier(0.16, 1, 0.3, 1)",
              fill: "none",
            },
          );
        } catch {
          // Fallback: static styling keeps pill visible
        }
      }
    } else if (isClosing) {
      sphereRefs.current.forEach((el, i) => {
        if (!el || typeof el.animate !== "function") return;
        const { dx, dy } = getSlotCoords(i, RING_SPREAD);
        try {
          el.getAnimations().forEach((anim) => anim.cancel());
          el.animate(
            [
              {
                transform: `translate(${dx}px, ${dy}px) scale(1)`,
                opacity: 1,
              },
              {
                transform: "translate(0px, 0px) scale(0.4)",
                opacity: 0,
              },
            ],
            {
              duration: CLOSE_DURATION_MS,
              easing: "cubic-bezier(0.4, 0, 1, 1)",
              fill: "none",
            },
          );
        } catch {
          // Ignore animation errors on close
        }
      });

      const centerEl = centerRef.current;
      if (centerEl && typeof centerEl.animate === "function") {
        try {
          centerEl.getAnimations().forEach((anim) => anim.cancel());
          centerEl.animate(
            [
              { transform: "scale(1)", opacity: 1 },
              { transform: "scale(0.6)", opacity: 0 },
            ],
            {
              duration: CLOSE_DURATION_MS,
              easing: "cubic-bezier(0.4, 0, 1, 1)",
              fill: "none",
            },
          );
        } catch {
          // Ignore animation errors on close
        }
      }
    }
  }, [open, replayKey]);

  const safeIndex =
    selectedIndex >= 0 && selectedIndex < slots.length ? selectedIndex : 0;
  const activeSlot = slots[safeIndex];
  const activeSummary = activeSlot
    ? formatActionSummary(activeSlot.action, profiles)
    : null;

  return (
    <div
      className="relative flex h-[380px] w-[380px] items-center justify-center bg-transparent select-none"
      role="menu"
      aria-label={ariaLabel}
      style={{
        opacity: open ? 1 : 0,
        pointerEvents: open ? "auto" : "none",
        transition: open ? "none" : `opacity ${CLOSE_DURATION_MS}ms ease-in`,
      }}
    >
      {/* 8 Independent Logitech-style Floating Spheres (No dark ring chassis, no gooey filter) */}
      {slots.map((slot, i) => {
        const { rad, dx, dy } = getSlotCoords(i, RING_SPREAD);
        const isSelected = safeIndex === i;
        const isNone = slot.action.type === "None";
        const Icon = resolveSlotIcon(slot);

        // Outer radial edge coordinate for the iconic white-bordered black dot ear
        const earOffset = SPHERE_RADIUS + 1;
        const earX = Math.round(Math.cos(rad) * earOffset * 100) / 100;
        const earY = Math.round(Math.sin(rad) * earOffset * 100) / 100;

        return (
          <div
            key={i}
            ref={(el) => {
              sphereRefs.current[i] = el;
            }}
            className="absolute left-1/2 top-1/2"
            style={{
              width: `${SPHERE_SIZE}px`,
              height: `${SPHERE_SIZE}px`,
              marginLeft: `${-SPHERE_RADIUS}px`,
              marginTop: `${-SPHERE_RADIUS}px`,
              transform: `translate(${dx}px, ${dy}px)`,
              willChange: "transform, opacity",
            }}
          >
            <button
              type="button"
              role="menuitem"
              aria-label={slot.label}
              title={slot.label}
              onMouseEnter={() => onHoverSlot?.(i)}
              onMouseLeave={() => onHoverSlot?.(null)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSlot(i);
              }}
              className="relative flex h-full w-full cursor-pointer items-center justify-center rounded-full border-0 outline-none"
              style={{
                backgroundColor: isSelected ? "#FFFFFF" : "#E5E7EB",
                transform: isSelected ? "scale(1.06)" : "scale(1)",
                boxShadow: isSelected
                  ? "0 10px 24px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.92)"
                  : "0 6px 18px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.65)",
              }}
            >
              <Icon
                size={24}
                strokeWidth={2}
                color={isNone ? "#7B8290" : "#111317"}
                className="pointer-events-none"
              />

              {/* Iconic Logitech outer-edge white-bordered black dot indicator (0ms instant switch) */}
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute flex items-center justify-center rounded-full bg-white"
                  style={{
                    width: "12px",
                    height: "12px",
                    left: "50%",
                    top: "50%",
                    marginLeft: "-6px",
                    marginTop: "-6px",
                    transform: `translate(${earX}px, ${earY}px)`,
                    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.38)",
                  }}
                >
                  <span
                    className="block rounded-full"
                    style={{
                      width: "5.5px",
                      height: "5.5px",
                      backgroundColor: "#111317",
                    }}
                  />
                </span>
              )}
            </button>
          </div>
        );
      })}

      {/* Center Coral-Red Close Button with crisp black × */}
      <button
        ref={centerRef}
        type="button"
        aria-label="关闭轮盘"
        title={onClose ? "关闭轮盘" : "中心关闭键"}
        onClick={(e) => {
          e.stopPropagation();
          onClose?.();
        }}
        className="relative z-10 flex cursor-pointer items-center justify-center rounded-full border-0 bg-[#D92D3E] outline-none transition-colors hover:bg-[#E6394A]"
        style={{
          width: `${CENTER_SIZE}px`,
          height: `${CENTER_SIZE}px`,
          boxShadow: "0 6px 18px rgba(0, 0, 0, 0.38)",
          willChange: "transform, opacity",
        }}
      >
        <X
          size={19}
          strokeWidth={2.5}
          color="#111317"
          className="pointer-events-none"
        />
      </button>

      {/* Minimal bottom pill readout for currently selected slot */}
      {activeSlot && (
        <div
          ref={pillRef}
          className="pointer-events-none absolute left-1/2 flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5"
          style={{
            top: "calc(50% + 148px)",
            transform: "translate(-50%, 0px)",
            backgroundColor: "rgba(18, 20, 23, 0.88)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            boxShadow: "0 8px 20px rgba(0, 0, 0, 0.4)",
          }}
        >
          <span className="text-xs font-semibold tracking-wide text-white">
            {activeSlot.label}
          </span>
          {activeSummary && activeSummary.detail && activeSlot.action.type !== "None" && (
            <span className="font-mono text-[10.5px] font-medium text-zinc-400">
              {activeSummary.detail.length > 16
                ? `${activeSummary.detail.slice(0, 16)}…`
                : activeSummary.detail}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
