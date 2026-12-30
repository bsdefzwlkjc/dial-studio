import { useCallback, useEffect, useRef, useState } from "react";
import api from "./lib/tauriApi";
import type {
  Action,
  AppConfig,
  DeviceEvent,
  DeviceStatus,
  KnobBindings,
  PopBindings,
  Profile,
  Settings,
} from "./types/ipc";
import {
  createEmptyProfile,
  validateImportedConfig,
} from "./lib/actionUtils";
import { TopStatusBar } from "./components/TopStatusBar";
import { NavRail, type NavTab } from "./components/NavRail";
import {
  HardwareStage,
  type HardwareSelection,
} from "./components/HardwareStage";
import { PopWheelEditor } from "./components/PopWheelEditor";
import { ProfilesAppsView } from "./components/ProfilesAppsView";
import {
  ActionInspector,
  type InspectorContext,
} from "./components/ActionInspector";
import { SettingsDrawer } from "./components/SettingsDrawer";
import { EventDebugBar } from "./components/EventDebugBar";

const KNOB_TITLES: Record<keyof KnobBindings, string> = {
  ccw: "旋钮 · 左旋",
  cw: "旋钮 · 右旋",
  press: "旋钮 · 轻按旋钮",
  holdCcw: "旋钮 · 按住左旋",
  holdCw: "旋钮 · 按住右旋",
};

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [events, setEvents] = useState<DeviceEvent[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>("hardware");
  const [hwSelection, setHwSelection] = useState<HardwareSelection | null>(
    null,
  );
  const [wheelSlot, setWheelSlot] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);

  const configRef = useRef<AppConfig | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Subscribe to all broadcast events FIRST, then fetch initial snapshots
  useEffect(() => {
    let active = true;
    const unlisteners = [
      api.on("config:changed", (next) => {
        if (!active) return;
        configRef.current = next;
        setConfig(next);
      }),
      api.on("device:status", (next) => {
        if (!active) return;
        setStatus(next);
      }),
      api.on("device:event", (ev) => {
        if (!active) return;
        setEvents((prev) => {
          const next = [...prev, ev];
          return next.length > 50 ? next.slice(next.length - 50) : next;
        });
      }),
      api.on("pop:state", () => {
        // Subscribed to keep event bus aligned
      }),
    ];

    void api
      .getConfig()
      .then((c) => {
        if (!active) return;
        configRef.current = c;
        setConfig(c);
      })
      .catch((err) => showToast(`加载配置失败: ${String(err)}`, "err"));

    void api
      .getDeviceStatus()
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch(() => {});

    void api
      .getRecentEvents()
      .then((list) => {
        if (active) setEvents(list);
      })
      .catch(() => {});

    return () => {
      active = false;
      window.clearTimeout(toastTimerRef.current);
      unlisteners.forEach((p) => void p.then((off) => off()));
    };
  }, [showToast]);

  // Always mutate from latest configRef.current to preserve live activeProfileId
  const commitConfig = useCallback(
    async (mutator: (latest: AppConfig) => AppConfig, okMessage?: string) => {
      const latest = configRef.current;
      if (!latest) return;
      try {
        const next = mutator(structuredClone(latest));
        await api.saveConfig(next);
        if (okMessage) showToast(okMessage, "ok");
      } catch (err) {
        showToast(`保存失败: ${String(err)}`, "err");
      }
    },
    [showToast],
  );

  const activeProfile: Profile | undefined =
    config?.profiles.find((p) => p.id === config.activeProfileId) ??
    config?.profiles[0];
  const lastEvent = events.length > 0 ? events[events.length - 1] : null;

  async function handleSwitchProfile(profileId: string) {
    try {
      await api.switchProfile(profileId);
    } catch (err) {
      showToast(`切换预设失败: ${String(err)}`, "err");
    }
  }

  async function handleTestAction(action: Action) {
    try {
      await api.executeAction(action);
      showToast("已发送动作测试", "ok");
    } catch (err) {
      showToast(`测试失败: ${String(err)}`, "err");
    }
  }

  function handleExportConfig() {
    const current = configRef.current;
    if (!current) return;
    const blob = new Blob([JSON.stringify(current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dial-studio-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出配置 JSON", "ok");
  }

  async function handleImportConfig(file: File) {
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const valid = validateImportedConfig(parsed);
      if (!valid) {
        showToast("JSON 格式不符合 Dial Studio 契约要求", "err");
        return;
      }
      await api.saveConfig(valid);
      showToast("配置导入成功", "ok");
    } catch (err) {
      showToast(`导入失败: ${String(err)}`, "err");
    }
  }

  function handleCreateProfile() {
    void commitConfig((c) => {
      const ids = new Set(c.profiles.map((p) => p.id));
      const created = createEmptyProfile(ids);
      return {
        ...c,
        activeProfileId: created.id,
        profiles: [...c.profiles, created],
      };
    }, "已创建新预设");
  }

  function handleDuplicateProfile(source: Profile) {
    void commitConfig((c) => {
      const ids = new Set(c.profiles.map((p) => p.id));
      let idx = 2;
      let newId = `${source.id}-copy`;
      while (ids.has(newId)) {
        newId = `${source.id}-copy-${idx}`;
        idx += 1;
      }
      const cloned: Profile = {
        ...structuredClone(source),
        id: newId,
        name: `${source.name} 副本`,
        isDefault: false,
      };
      return {
        ...c,
        activeProfileId: cloned.id,
        profiles: [...c.profiles, cloned],
      };
    }, "已复制当前预设");
  }

  function handleUpdateProfileMeta(
    profileId: string,
    patch: Partial<Pick<Profile, "name" | "description" | "color">>,
  ) {
    void commitConfig(
      (c) => ({
        ...c,
        profiles: c.profiles.map((p) =>
          p.id === profileId ? { ...p, ...patch } : p,
        ),
      }),
      "已更新预设信息",
    );
  }

  function handleSetDefault(profileId: string) {
    void commitConfig(
      (c) => ({
        ...c,
        profiles: c.profiles.map((p) => ({
          ...p,
          isDefault: p.id === profileId,
        })),
      }),
      "已设为默认预设",
    );
  }

  function handleDeleteProfile(profileId: string) {
    void commitConfig((c) => {
      if (c.profiles.length <= 1) return c;
      const remaining = c.profiles.filter((p) => p.id !== profileId);
      if (!remaining.some((p) => p.isDefault)) {
        remaining[0].isDefault = true;
      }
      const nextActive =
        c.activeProfileId === profileId ? remaining[0].id : c.activeProfileId;
      return {
        ...c,
        activeProfileId: nextActive,
        profiles: remaining,
      };
    }, "已删除预设");
  }

  if (!config || !activeProfile) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#121417] text-xs text-zinc-400">
        正在连接 Dial Studio 服务…
      </div>
    );
  }

  // Derive active right-side ActionInspector context
  let inspectorContext: InspectorContext | null = null;
  if (activeTab === "hardware" && hwSelection) {
    if (hwSelection.kind === "knob") {
      inspectorContext = {
        kind: "knob",
        title: KNOB_TITLES[hwSelection.key],
        action: activeProfile.knob[hwSelection.key],
      };
    } else {
      inspectorContext = {
        kind: "pop",
        activeKey: hwSelection.key,
        popBindings: activeProfile.pop,
      };
    }
  } else if (activeTab === "wheel" && wheelSlot !== null) {
    const slot = activeProfile.popWheel[wheelSlot];
    inspectorContext = {
      kind: "wheel",
      slotIndex: wheelSlot,
      slotLabel: slot.label,
      action: slot.action,
    };
  }

  function handleInspectorSave(action: Action, slotLabel?: string) {
    const targetProfileId = activeProfile!.id;
    if (activeTab === "hardware" && hwSelection) {
      const sel = hwSelection;
      void commitConfig((c) => ({
        ...c,
        profiles: c.profiles.map((p) => {
          if (p.id !== targetProfileId) return p;
          if (sel.kind === "knob") {
            return { ...p, knob: { ...p.knob, [sel.key]: action } };
          }
          return { ...p, pop: { ...p.pop, [sel.key]: action } };
        }),
      }));
    } else if (activeTab === "wheel" && wheelSlot !== null) {
      const idx = wheelSlot;
      void commitConfig((c) => ({
        ...c,
        profiles: c.profiles.map((p) => {
          if (p.id !== targetProfileId) return p;
          const nextWheel = [...p.popWheel] as Profile["popWheel"];
          nextWheel[idx] = {
            label: slotLabel ?? nextWheel[idx].label,
            action,
          };
          return { ...p, popWheel: nextWheel };
        }),
      }));
    }
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#121417] text-white">
      <TopStatusBar
        status={status}
        profiles={config.profiles}
        activeProfile={activeProfile}
        autoSwitchEnabled={config.settings.autoSwitchEnabled}
        onSwitchProfile={(id) => void handleSwitchProfile(id)}
        onCreateProfile={handleCreateProfile}
        onDuplicateProfile={handleDuplicateProfile}
        onUpdateProfileMeta={handleUpdateProfileMeta}
        onSetDefault={handleSetDefault}
        onDeleteProfile={handleDeleteProfile}
        onExportConfig={handleExportConfig}
        onImportConfig={(file) => void handleImportConfig(file)}
        onToggleAutoSwitch={(next) =>
          void commitConfig(
            (c) => ({
              ...c,
              settings: { ...c.settings, autoSwitchEnabled: next },
            }),
            next ? "已开启应用自动跟随" : "已关闭应用自动跟随",
          )
        }
        onTogglePopWheel={() => void api.togglePopWheel().catch(() => {})}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavRail
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab === "wheel" && wheelSlot === null) {
              setWheelSlot(0);
            }
          }}
        />

        {/* Center Stage */}
        <main className="relative flex min-w-0 flex-1 overflow-hidden">
          {activeTab === "hardware" && (
            <HardwareStage
              profile={activeProfile}
              profiles={config.profiles}
              lastEvent={lastEvent}
              connected={Boolean(
                status?.connected && status.channel !== "Offline",
              )}
              selection={hwSelection}
              onSelect={(sel) => setHwSelection(sel)}
            />
          )}

          {activeTab === "wheel" && (
            <PopWheelEditor
              profile={activeProfile}
              profiles={config.profiles}
              selectedSlot={wheelSlot}
              onSelectSlot={(idx) => setWheelSlot(idx)}
              onPreviewWheel={() => void api.togglePopWheel().catch(() => {})}
            />
          )}

          {activeTab === "profiles" && (
            <ProfilesAppsView
              profiles={config.profiles}
              activeProfile={activeProfile}
              onSwitchProfile={(id) => void handleSwitchProfile(id)}
              onCreateProfile={handleCreateProfile}
              onDuplicateProfile={handleDuplicateProfile}
              onSetDefault={handleSetDefault}
              onDeleteProfile={handleDeleteProfile}
              onUpdateRules={(profileId, nextRules) =>
                void commitConfig(
                  (c) => ({
                    ...c,
                    profiles: c.profiles.map((p) =>
                      p.id === profileId ? { ...p, appRules: nextRules } : p,
                    ),
                  }),
                  "已更新应用绑定规则",
                )
              }
              onExportConfig={handleExportConfig}
              onImportConfig={(file) => void handleImportConfig(file)}
            />
          )}
        </main>

        {/* Right Slide-in Action Inspector */}
        {inspectorContext && (
          <ActionInspector
            context={inspectorContext}
            profiles={config.profiles}
            onClose={() => {
              if (activeTab === "hardware") setHwSelection(null);
              if (activeTab === "wheel") setWheelSlot(null);
            }}
            onSwitchPopKey={(key: keyof PopBindings) =>
              setHwSelection({ kind: "pop", key })
            }
            onSave={handleInspectorSave}
            onTest={(action) => void handleTestAction(action)}
          />
        )}
      </div>

      {/* Bottom 32px Telemetry Bar */}
      <EventDebugBar events={events} status={status} />

      {/* Global Settings Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        settings={config.settings}
        onClose={() => setSettingsOpen(false)}
        onSave={(nextSettings: Settings) => {
          void commitConfig(
            (c) => ({ ...c, settings: nextSettings }),
            "已保存全局设置",
          );
        }}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed right-5 bottom-11 z-50 rounded-full border px-4 py-1.5 text-xs font-medium shadow-xl ${
            toast.tone === "err"
              ? "border-rose-400/30 bg-rose-950/95 text-rose-200"
              : "border-white/12 bg-[#1E222B] text-white"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
