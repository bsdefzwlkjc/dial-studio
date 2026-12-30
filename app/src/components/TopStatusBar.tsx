import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Battery,
  Bluetooth,
  Copy,
  Disc,
  Download,
  MoreHorizontal,
  Palette,
  Plus,
  Settings,
  Star,
  Trash2,
  Upload,
  Usb,
  WifiOff,
  Edit3,
} from "lucide-react";
import type { DeviceStatus, Profile } from "../types/ipc";
import { PROFILE_COLORS } from "../lib/actionUtils";

interface TopStatusBarProps {
  status: DeviceStatus | null;
  profiles: Profile[];
  activeProfile: Profile;
  autoSwitchEnabled: boolean;
  onSwitchProfile: (profileId: string) => void;
  onCreateProfile: () => void;
  onDuplicateProfile: (profile: Profile) => void;
  onUpdateProfileMeta: (
    profileId: string,
    patch: Partial<Pick<Profile, "name" | "description" | "color">>,
  ) => void;
  onSetDefault: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onExportConfig: () => void;
  onImportConfig: (file: File) => void;
  onToggleAutoSwitch: (next: boolean) => void;
  onTogglePopWheel: () => void;
  onOpenSettings: () => void;
}

export function TopStatusBar({
  status,
  profiles,
  activeProfile,
  autoSwitchEnabled,
  onSwitchProfile,
  onCreateProfile,
  onDuplicateProfile,
  onUpdateProfileMeta,
  onSetDefault,
  onDeleteProfile,
  onExportConfig,
  onImportConfig,
  onToggleAutoSwitch,
  onTogglePopWheel,
  onOpenSettings,
}: TopStatusBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(activeProfile.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(activeProfile.name);
    setRenaming(false);
  }, [activeProfile.id, activeProfile.name]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setRenaming(false);
      }
    }
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const connected = Boolean(status?.connected && status.channel !== "Offline");
  const channel = status?.channel ?? "Offline";
  const battery = status?.batteryPct;

  function commitRename() {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== activeProfile.name) {
      onUpdateProfileMeta(activeProfile.id, { name: trimmed });
    }
    setRenaming(false);
  }

  return (
    <header className="shrink-0">
      {/* 56px Logi Options+ Top Bar */}
      <div className="flex h-14 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#16191F] px-4">
        {/* Left: Brand + Device + Compact Connection & Battery Pill */}
        <div className="flex shrink-0 items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#00B8FC]/15 text-[#00B8FC] ring-1 ring-[#00B8FC]/30">
              <Disc className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <div className="text-[13px] font-semibold tracking-tight text-white">
                Dial Studio
              </div>
              <div className="text-[10px] font-medium text-zinc-400">
                Dial Mini
              </div>
            </div>
          </div>

          <div className="h-5 w-px bg-white/[0.08]" />

          {/* Compact Status Pill */}
          <div className="flex items-center gap-2 rounded-full border border-white/[0.07] bg-[#1E222B] px-2.5 py-1 text-[11px]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected
                  ? "bg-[#00E5A0] shadow-[0_0_8px_#00E5A0]"
                  : "bg-zinc-500"
              }`}
            />
            {channel === "USB" ? (
              <Usb className="h-3 w-3 text-[#00E5A0]" />
            ) : channel === "BLE" ? (
              <Bluetooth className="h-3 w-3 text-[#00B8FC]" />
            ) : (
              <WifiOff className="h-3 w-3 text-zinc-500" />
            )}
            <span className={connected ? "font-medium text-zinc-200" : "text-zinc-500"}>
              {connected ? channel : "未连接"}
            </span>
            <span className="text-white/15">|</span>
            <span className="flex items-center gap-1 font-mono text-[10.5px] text-zinc-300">
              <Battery
                className={`h-3.5 w-3.5 ${
                  battery !== null && battery !== undefined
                    ? battery <= 20
                      ? "text-rose-400"
                      : "text-[#00E5A0]"
                    : "text-zinc-500"
                }`}
              />
              {battery !== null && battery !== undefined ? `${battery}%` : "未知"}
            </span>
          </div>
        </div>

        {/* Center: Logi Options+ Horizontal Application / Profile Strip */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2">
          <div className="dial-scroll flex max-w-full items-center gap-1 overflow-x-auto py-1">
            {profiles.map((p) => {
              const isActive = p.id === activeProfile.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSwitchProfile(p.id)}
                  className={`group relative flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-[#00B8FC]/15 text-white ring-1 ring-[#00B8FC]/40"
                      : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: p.color,
                      boxShadow: isActive ? `0 0 8px ${p.color}` : "none",
                    }}
                  />
                  <span className="max-w-[110px] truncate">{p.name}</span>
                  {p.isDefault && (
                    <span className="rounded-full bg-white/[0.08] px-1.5 py-0.2 text-[9px] text-zinc-300">
                      默认
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onCreateProfile}
              className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-white/15 px-2.5 py-1.5 text-xs text-zinc-400 transition-colors hover:border-[#00B8FC]/50 hover:bg-[#00B8FC]/10 hover:text-white"
              title="添加应用预设"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加应用</span>
            </button>
          </div>

          {/* Profile Overflow Menu (⋯) */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-white"
              title="当前预设管理与导入导出"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute top-9 right-0 z-40 w-60 rounded-2xl border border-white/[0.1] bg-[#1B1E24] p-2 shadow-2xl">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                  当前预设 · {activeProfile.name}
                </div>

                {renaming ? (
                  <div className="mb-1.5 flex items-center gap-1 px-2">
                    <input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename();
                        if (e.key === "Escape") setRenaming(false);
                      }}
                      autoFocus
                      className="w-full rounded-lg border border-[#00B8FC]/50 bg-[#121417] px-2 py-1 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      className="rounded-lg bg-[#00B8FC] px-2 py-1 text-[11px] font-semibold text-[#121417]"
                    >
                      确定
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRenaming(true)}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06]"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-zinc-400" />
                    重命名预设
                  </button>
                )}

                {/* Color swatches */}
                <div className="px-2.5 py-2">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Palette className="h-3.5 w-3.5" />
                    主题强调色
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["#00B8FC", ...PROFILE_COLORS].slice(0, 8).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          onUpdateProfileMeta(activeProfile.id, { color: c })
                        }
                        className={`h-5 w-5 rounded-full transition-transform hover:scale-110 ${
                          activeProfile.color === c
                            ? "ring-2 ring-white ring-offset-2 ring-offset-[#1B1E24]"
                            : ""
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="my-1 h-px bg-white/[0.06]" />

                <button
                  type="button"
                  onClick={() => {
                    onDuplicateProfile(activeProfile);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06]"
                >
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  复制预设
                </button>

                {!activeProfile.isDefault && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetDefault(activeProfile.id);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06]"
                  >
                    <Star className="h-3.5 w-3.5 text-amber-400" />
                    设为默认回退预设
                  </button>
                )}

                {profiles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteProfile(activeProfile.id);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-rose-300 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除此预设
                  </button>
                )}

                <div className="my-1 h-px bg-white/[0.06]" />

                <button
                  type="button"
                  onClick={() => {
                    onExportConfig();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06]"
                >
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                  导出配置 JSON
                </button>

                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06]"
                >
                  <Upload className="h-3.5 w-3.5 text-zinc-400" />
                  导入配置 JSON
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportConfig(file);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {/* Right: Auto-follow toggle, Preview Wheel, Settings */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleAutoSwitch(!autoSwitchEnabled)}
            className={`flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              autoSwitchEnabled
                ? "border-[#00B8FC]/35 bg-[#00B8FC]/12 text-[#00B8FC]"
                : "border-white/[0.08] bg-[#1E222B] text-zinc-400 hover:text-zinc-200"
            }`}
            title="根据前台应用自动切换预设"
          >
            <span>自动跟随</span>
            <span
              className={`inline-flex h-3.5 w-6 items-center rounded-full p-0.5 transition-colors ${
                autoSwitchEnabled ? "bg-[#00B8FC]" : "bg-zinc-600"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                  autoSwitchEnabled ? "translate-x-2.5" : "translate-x-0"
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onTogglePopWheel}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#1E222B] text-zinc-300 transition-colors hover:border-[#00B8FC]/40 hover:text-[#00B8FC]"
            title="预览 POP 轮盘"
          >
            <Disc className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#1E222B] text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
            title="全局设置"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Original Ulanzi Studio Conflict Banner */}
      {status?.originalAppRunning && (
        <div className="flex items-center justify-center gap-2 border-b border-amber-400/20 bg-amber-500/12 px-4 py-1.5 text-xs text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>
            检测到原版 Ulanzi Studio 正在运行，Dial Studio 已暂停硬件接管。请先退出原版软件以恢复控制。
          </span>
        </div>
      )}
    </header>
  );
}
