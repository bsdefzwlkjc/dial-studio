export type MediaCommand =
  | "VolumeDown"
  | "VolumeUp"
  | "Mute"
  | "Previous"
  | "Next"
  | "PlayPause"
  | "Stop";
export type ScrollDirection = "Up" | "Down" | "Left" | "Right";
export type Action =
  | { type: "None" }
  | { type: "Shortcut"; keys: string[]; label?: string | null }
  | { type: "Media"; command: MediaCommand }
  | { type: "Scroll"; direction: ScrollDirection; step?: number }
  | { type: "OpenTarget"; target: string; args?: string | null }
  | { type: "TypeText"; text: string }
  | {
      type: "SwitchProfile";
      mode: "Next" | "Previous" | "Specific";
      profileId?: string | null;
    }
  | { type: "TogglePopWheel" };
export interface Settings {
  autoSwitchEnabled: boolean;
  launchOnStartup: boolean;
  startMinimized: boolean;
  doubleClickMs: number;
  longPressMs: number;
  popWheelTimeoutMs: number;
  bleAddress: string;
}
export type KnobBindings = Record<
  "ccw" | "cw" | "press" | "holdCcw" | "holdCw",
  Action
>;
export type PopBindings = Record<"click" | "doubleClick" | "longPress", Action>;
export interface PopSlot {
  label: string;
  action: Action;
}
export interface Profile {
  id: string;
  name: string;
  description: string;
  color: string;
  isDefault: boolean;
  appRules: string[];
  knob: KnobBindings;
  pop: PopBindings;
  popWheel: [
    PopSlot,
    PopSlot,
    PopSlot,
    PopSlot,
    PopSlot,
    PopSlot,
    PopSlot,
    PopSlot,
  ];
}
export interface AppConfig {
  version: 1;
  activeProfileId: string;
  settings: Settings;
  profiles: Profile[];
}
export interface RunningApp {
  exeName: string;
  windowTitle: string;
}
export interface DeviceStatus {
  connected: boolean;
  channel: "Offline" | "USB" | "BLE";
  batteryPct: number | null;
  originalAppRunning: boolean;
  foreground: RunningApp | null;
}
export type Gesture =
  | "KnobCcw"
  | "KnobCw"
  | "KnobPress"
  | "KnobHoldCcw"
  | "KnobHoldCw"
  | "PopClick"
  | "PopDoubleClick"
  | "PopLongPress";
export interface DeviceEvent {
  timestamp: number;
  channel: "USB" | "BLE" | "UI";
  gesture: Gesture | "PopSlot" | "Test";
  profileName: string;
  actionLabel: string;
  success: boolean;
  result: string;
}
export interface PopState {
  open: boolean;
  selectedIndex: number;
}
export interface Events {
  "device:status": DeviceStatus;
  "device:event": DeviceEvent;
  "pop:state": PopState;
  "config:changed": AppConfig;
}
export interface Commands {
  get_config: [undefined, AppConfig];
  save_config: [{ config: AppConfig }, void];
  switch_profile: [{ profileId: string }, void];
  get_device_status: [undefined, DeviceStatus];
  get_recent_events: [undefined, DeviceEvent[]];
  list_running_apps: [undefined, RunningApp[]];
  get_pop_state: [undefined, PopState];
  toggle_pop_wheel: [undefined, void];
  close_pop_wheel: [undefined, void];
  select_pop_slot: [{ index: number }, void];
  execute_action: [{ action: Action }, void];
}
