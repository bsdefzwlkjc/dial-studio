import type {
  Action,
  AppConfig,
  Gesture,
  MediaCommand,
  Profile,
  ScrollDirection,
} from "../types/ipc";

export const MEDIA_LABELS: Record<MediaCommand, string> = {
  VolumeDown: "音量调低",
  VolumeUp: "音量调高",
  Mute: "静音切换",
  Previous: "上一曲",
  Next: "下一曲",
  PlayPause: "播放 / 暂停",
  Stop: "停止播放",
};

export const SCROLL_LABELS: Record<ScrollDirection, string> = {
  Up: "向上滚动",
  Down: "向下滚动",
  Left: "向左滚动",
  Right: "向右滚动",
};

export function formatScroll(direction: ScrollDirection, step = 1) {
  return SCROLL_LABELS[direction] + (step > 1 ? " ×" + step : "");
}

export const ACTION_TYPE_LABELS: Record<Action["type"], string> = {
  None: "无动作",
  Shortcut: "快捷键",
  Media: "媒体控制",
  Scroll: "滚轮滚动",
  OpenTarget: "打开程序 / 网址",
  TypeText: "输入文本",
  SwitchProfile: "切换预设",
  TogglePopWheel: "呼出 / 关闭 POP 轮盘",
};

export const GESTURE_LABELS: Record<Gesture | "PopSlot" | "Test", string> = {
  KnobCcw: "旋钮左旋",
  KnobCw: "旋钮右旋",
  KnobPress: "轻按旋钮",
  KnobHoldCcw: "按住左旋",
  KnobHoldCw: "按住右旋",
  PopClick: "POP 单击",
  PopDoubleClick: "POP 双击",
  PopLongPress: "POP 长按",
  PopSlot: "轮盘槽位",
  Test: "界面测试",
};

export const COMMON_SHORTCUTS: Array<{ label: string; keys: string[] }> = [
  { label: "复制", keys: ["Ctrl", "C"] },
  { label: "粘贴", keys: ["Ctrl", "V"] },
  { label: "剪切", keys: ["Ctrl", "X"] },
  { label: "撤销", keys: ["Ctrl", "Z"] },
  { label: "重做", keys: ["Ctrl", "Y"] },
  { label: "保存", keys: ["Ctrl", "S"] },
  { label: "截图", keys: ["Win", "Shift", "S"] },
  { label: "任务视图", keys: ["Win", "Tab"] },
  { label: "命令面板", keys: ["Ctrl", "Shift", "P"] },
  { label: "关闭标签", keys: ["Ctrl", "W"] },
];

export const PROFILE_COLORS = [
  "#54DBC1",
  "#A78BFA",
  "#38BDF8",
  "#F59E0B",
  "#FB7185",
  "#34D399",
  "#F97316",
  "#E879F9",
];

export function formatActionSummary(
  action: Action,
  profiles: Profile[] = [],
): { title: string; detail: string } {
  switch (action.type) {
    case "None":
      return { title: "未绑定", detail: "无动作" };
    case "Shortcut": {
      const combo = action.keys.length > 0 ? action.keys.join(" + ") : "未设置";
      return {
        title: action.label?.trim() || combo,
        detail: action.label?.trim() ? combo : "快捷键",
      };
    }
    case "Media":
      return {
        title: MEDIA_LABELS[action.command] ?? action.command,
        detail: "媒体控制",
      };
    case "Scroll":
      return { title: formatScroll(action.direction, action.step), detail: ACTION_TYPE_LABELS.Scroll };
    case "OpenTarget": {
      const trimmed = action.target.trim();
      const shortName =
        trimmed.split(/[\\/]/).filter(Boolean).pop() || trimmed || "未设置目标";
      return {
        title: shortName,
        detail: action.args?.trim() ? `${trimmed} ${action.args}` : trimmed || "打开目标",
      };
    }
    case "TypeText": {
      const preview = action.text.length > 16 ? `${action.text.slice(0, 16)}…` : action.text;
      return {
        title: preview || "空文本",
        detail: "输入文本",
      };
    }
    case "SwitchProfile": {
      if (action.mode === "Next") {
        return { title: "下一个预设", detail: "切换预设" };
      }
      if (action.mode === "Previous") {
        return { title: "上一个预设", detail: "切换预设" };
      }
      const target = profiles.find((p) => p.id === action.profileId);
      return {
        title: target ? `切换到 ${target.name}` : "指定预设",
        detail: "切换预设",
      };
    }
    case "TogglePopWheel":
      return { title: "POP 8 槽轮盘", detail: "呼出 / 关闭" };
  }
}

const KEY_CODE_MAP: Record<string, string> = {
  Space: "Space",
  Enter: "Enter",
  Escape: "Esc",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Insert: "Insert",
  PrintScreen: "PrintScreen",
  CapsLock: "CapsLock",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Backquote: "Backquote",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
};

export function normalizeKeyboardEvent(e: KeyboardEvent): string[] | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.shiftKey) mods.push("Shift");
  if (e.altKey) mods.push("Alt");
  if (e.metaKey) mods.push("Win");

  const isModifierOnly = [
    "Control",
    "Shift",
    "Alt",
    "Meta",
    "OS",
  ].includes(e.key);
  if (isModifierOnly) {
    return null;
  }

  let mainKey: string | null = null;
  if (/^Key([A-Z])$/.test(e.code)) {
    mainKey = e.code.slice(3);
  } else if (/^Digit([0-9])$/.test(e.code)) {
    mainKey = e.code.slice(5);
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.code)) {
    mainKey = e.code;
  } else if (KEY_CODE_MAP[e.code]) {
    mainKey = KEY_CODE_MAP[e.code];
  } else if (e.key.length === 1) {
    mainKey = e.key.toUpperCase();
  }

  if (!mainKey) return null;
  return [...mods, mainKey];
}

export function createEmptyProfile(existingIds: Set<string>): Profile {
  let idx = existingIds.size + 1;
  let id = `profile-${idx}`;
  while (existingIds.has(id)) {
    idx += 1;
    id = `profile-${idx}`;
  }
  const color = PROFILE_COLORS[existingIds.size % PROFILE_COLORS.length];
  return {
    id,
    name: `自定义预设 ${idx}`,
    description: "新建硬件映射配置",
    color,
    isDefault: false,
    appRules: [],
    knob: {
      ccw: { type: "Media", command: "VolumeDown" },
      cw: { type: "Media", command: "VolumeUp" },
      press: { type: "Media", command: "Mute" },
      holdCcw: { type: "None" },
      holdCw: { type: "None" },
    },
    pop: {
      click: { type: "TogglePopWheel" },
      doubleClick: { type: "SwitchProfile", mode: "Next" },
      longPress: { type: "None" },
    },
    popWheel: [
      { label: "槽位 1", action: { type: "None" } },
      { label: "槽位 2", action: { type: "None" } },
      { label: "槽位 3", action: { type: "None" } },
      { label: "槽位 4", action: { type: "None" } },
      { label: "槽位 5", action: { type: "None" } },
      { label: "槽位 6", action: { type: "None" } },
      { label: "槽位 7", action: { type: "None" } },
      { label: "槽位 8", action: { type: "None" } },
    ],
  };
}

export function validateImportedConfig(raw: unknown): AppConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<AppConfig>;
  if (c.version !== 1 || !Array.isArray(c.profiles) || c.profiles.length === 0) {
    return null;
  }
  if (!c.settings || typeof c.settings !== "object") return null;
  const s = c.settings;
  if (
    !Number.isSafeInteger(s.doubleClickMs) ||
    s.doubleClickMs <= 0 ||
    !Number.isSafeInteger(s.longPressMs) ||
    s.longPressMs <= 0 ||
    !Number.isSafeInteger(s.popWheelTimeoutMs) ||
    s.popWheelTimeoutMs <= 0
  ) {
    return null;
  }
  const ids = new Set<string>();
  let defaultCount = 0;
  for (const p of c.profiles) {
    if (!p || typeof p !== "object" || !p.id?.trim() || ids.has(p.id)) {
      return null;
    }
    if (!Array.isArray(p.popWheel) || p.popWheel.length !== 8) {
      return null;
    }
    ids.add(p.id);
    if (p.isDefault) defaultCount += 1;
  }
  if (defaultCount !== 1) return null;
  if (!c.activeProfileId || !ids.has(c.activeProfileId)) return null;
  return c as AppConfig;
}
