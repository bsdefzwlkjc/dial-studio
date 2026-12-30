import { formatScroll, SCROLL_LABELS } from "./actionUtils";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Action,
  AppConfig,
  Commands,
  DeviceEvent,
  DeviceStatus,
  Events,
  PopState,
  Gesture,
} from "../types/ipc";
import defaults from "../defaults.json";
export const isMock = !isTauri();
const bus = new EventTarget();
const copy = <T>(v: T) => structuredClone(v);
let config = copy(defaults) as unknown as AppConfig;
const apps = [
  { exeName: "notepad.exe", windowTitle: "笔记" },
  { exeName: "Code.exe", windowTitle: "Dial Studio — VS Code" },
];
let status: DeviceStatus = {
  connected: true,
  channel: "BLE",
  batteryPct: 92,
  foreground: apps[0],
  originalAppRunning: false,
};
const logs: DeviceEvent[] = [];
let pop: PopState = {
  open: isMock && location.pathname.endsWith("pop-wheel.html"),
  selectedIndex: 0,
};
let timer: number | undefined;
function emit<K extends keyof Events>(key: K, payload: Events[K]) {
  bus.dispatchEvent(new CustomEvent(key, { detail: copy(payload) }));
}
function scrollLabel(a: Action) {
  if (a.type !== "Scroll") return;
  if (!Object.prototype.hasOwnProperty.call(SCROLL_LABELS, a.direction))
    throw Error("Invalid Scroll direction");
  const { step = 1 } = a;
  if (!Number.isInteger(step) || step < 1 || step > 5)
    throw Error("Scroll step must be an integer from 1 to 5");
  return formatScroll(a.direction, step);
}
function save(c: AppConfig) {
  const ids = new Set(c.profiles.map((p) => p.id));
  if (
    typeof c.settings.launchOnStartup !== "boolean" ||
    c.version !== 1 ||
    ids.size !== c.profiles.length ||
    !ids.has(c.activeProfileId) ||
    c.profiles.filter((p) => p.isDefault).length !== 1 ||
    c.profiles.some((p) => !p.id.trim() || p.popWheel.length !== 8) ||
    [
      c.settings.doubleClickMs,
      c.settings.longPressMs,
      c.settings.popWheelTimeoutMs,
    ].some((n) => !Number.isSafeInteger(n) || n <= 0)
  )
    throw Error("Invalid configuration");
  for (const p of c.profiles) {
    Object.values(p.knob).forEach(scrollLabel);
    Object.values(p.pop).forEach(scrollLabel);
    p.popWheel.forEach((slot) => scrollLabel(slot.action));
  }
  config = copy(c);
  emit("config:changed", config);
}
function wheel(open: boolean, selectedIndex = 0) {
  clearTimeout(timer);
  pop = { open, selectedIndex };
  emit("pop:state", pop);
  if (open)
    timer = window.setTimeout(
      () => wheel(false),
      config.settings.popWheelTimeoutMs,
    );
}
const active = () =>
  config.profiles.find((p) => p.id === config.activeProfileId)!;
function run(
  a: Action,
  gesture: DeviceEvent["gesture"] = "Test",
  label?: string,
  channel: DeviceEvent["channel"] = "UI",
) {
  const profileName = active().name;
  let success = true;
  if (a.type === "TogglePopWheel") wheel(!pop.open);
  if (a.type === "SwitchProfile") {
    const p = config.profiles,
      i = p.indexOf(active());
    const id =
      a.mode === "Specific"
        ? a.profileId
        : p[(i + (a.mode === "Next" ? 1 : p.length - 1)) % p.length].id;
    if (id && p.some((v) => v.id === id))
      save({ ...config, activeProfileId: id });
    else success = false;
  }
  const entry: DeviceEvent = {
    timestamp: Date.now(),
    channel,
    gesture,
    profileName,
    actionLabel:
      label ??
      scrollLabel(a) ??
      (a.type === "Shortcut"
        ? (a.label ?? a.keys.join("+"))
        : a.type === "Media"
          ? a.command
          : a.type),
    success,
    result: success ? "Mock OK" : "Invalid profile",
  };
  logs.push(entry);
  if (logs.length > 50) logs.shift();
  emit("device:event", entry);
}
function select(index: number) {
  if (!pop.open || !Number.isInteger(index) || index < 0 || index >= 8)
    throw Error("Invalid slot");
  const slot = active().popWheel[index];
  wheel(false);
  run(slot.action, "PopSlot", slot.label);
}
export function mockStatus(patch: Partial<DeviceStatus>) {
  if (!isMock) return;
  status = { ...status, ...patch };
  emit("device:status", status);
  if (config.settings.autoSwitchEnabled && patch.foreground) {
    const p =
      config.profiles.find((p) =>
        p.appRules.some(
          (r) => r.toLowerCase() === patch.foreground!.exeName.toLowerCase(),
        ),
      ) ?? config.profiles.find((p) => p.isDefault)!;
    save({ ...config, activeProfileId: p.id });
  }
}
export function mockGesture(g: Gesture) {
  if (
    !isMock ||
    !status.connected ||
    status.originalAppRunning ||
    status.channel === "Offline"
  )
    return;
  const { knob: k, pop: p, popWheel: w } = active();
  let a: Action = {
    KnobCcw: k.ccw,
    KnobCw: k.cw,
    KnobPress: k.press,
    KnobHoldCcw: k.holdCcw,
    KnobHoldCw: k.holdCw,
    PopClick: p.click,
    PopDoubleClick: p.doubleClick,
    PopLongPress: p.longPress,
  }[g];
  let label: string | undefined;
  if (pop.open) {
    const slot = w[pop.selectedIndex];
    a = { type: "None" };
    if (g === "KnobPress") {
      wheel(false);
      a = slot.action;
      label = slot.label;
    } else if (g === "PopClick") wheel(false);
    else if (g === "KnobCw" || g === "KnobCcw")
      wheel(true, (pop.selectedIndex + (g === "KnobCw" ? 1 : 7)) % 8);
  }
  run(a, g, label, status.channel);
}
const mock: { [K in keyof Commands]: (arg: Commands[K][0]) => Commands[K][1] } =
  {
    get_config: () => config,
    save_config: ({ config }) => save(config),
    switch_profile: ({ profileId }) =>
      save({ ...config, activeProfileId: profileId }),
    get_device_status: () => status,
    get_recent_events: () => logs,
    list_running_apps: () => apps,
    get_pop_state: () => pop,
    toggle_pop_wheel: () => wheel(!pop.open),
    close_pop_wheel: () => wheel(false),
    select_pop_slot: ({ index }) => select(index),
    execute_action: ({ action }) => run(action),
  };
async function call<K extends keyof Commands>(
  name: K,
  arg: Commands[K][0],
): Promise<Commands[K][1]> {
  return isMock ? copy(mock[name](arg)) : invoke<Commands[K][1]>(name, arg);
}
export async function on<K extends keyof Events>(
  name: K,
  fn: (data: Events[K]) => void,
): Promise<UnlistenFn> {
  if (!isMock) return listen<Events[K]>(name, (e) => fn(e.payload));
  const f = (e: Event) => fn((e as CustomEvent).detail);
  bus.addEventListener(name, f);
  return () => bus.removeEventListener(name, f);
}
export const api = {
  on,
  getConfig: () => call("get_config", undefined),
  saveConfig: (config: AppConfig) => call("save_config", { config }),
  switchProfile: (profileId: string) => call("switch_profile", { profileId }),
  getDeviceStatus: () => call("get_device_status", undefined),
  getRecentEvents: () => call("get_recent_events", undefined),
  listRunningApps: () => call("list_running_apps", undefined),
  getPopState: () => call("get_pop_state", undefined),
  togglePopWheel: () => call("toggle_pop_wheel", undefined),
  closePopWheel: () => call("close_pop_wheel", undefined),
  selectPopSlot: (index: number) => call("select_pop_slot", { index }),
  executeAction: (action: Action) => call("execute_action", { action }),
};
export default api;
