import { useEffect, useRef, useState } from "react";
import {
  AppWindow,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import api from "../lib/tauriApi";
import type { Profile, RunningApp } from "../types/ipc";

interface ProfilesAppsViewProps {
  profiles: Profile[];
  activeProfile: Profile;
  onSwitchProfile: (profileId: string) => void;
  onCreateProfile: () => void;
  onDuplicateProfile: (profile: Profile) => void;
  onSetDefault: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onUpdateRules: (profileId: string, nextRules: string[]) => void;
  onExportConfig: () => void;
  onImportConfig: (file: File) => void;
}

export function ProfilesAppsView({
  profiles,
  activeProfile,
  onSwitchProfile,
  onCreateProfile,
  onDuplicateProfile,
  onSetDefault,
  onDeleteProfile,
  onUpdateRules,
  onExportConfig,
  onImportConfig,
}: ProfilesAppsViewProps) {
  const [runningApps, setRunningApps] = useState<RunningApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [manualExe, setManualExe] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function refreshApps() {
    setLoadingApps(true);
    try {
      const list = await api.listRunningApps();
      setRunningApps(list);
    } catch {
      // ignore
    } finally {
      setLoadingApps(false);
    }
  }

  useEffect(() => {
    void refreshApps();
  }, []);

  function addRule(exe: string) {
    const cleaned = exe.trim();
    if (!cleaned) return;
    const exists = activeProfile.appRules.some(
      (r) => r.toLowerCase() === cleaned.toLowerCase(),
    );
    if (exists) return;
    onUpdateRules(activeProfile.id, [...activeProfile.appRules, cleaned]);
  }

  function removeRule(exe: string) {
    onUpdateRules(
      activeProfile.id,
      activeProfile.appRules.filter((r) => r !== exe),
    );
  }

  return (
    <div className="dial-scroll h-full w-full overflow-y-auto px-8 py-6">
      <div className="mx-auto max-w-[920px] space-y-6">
        {/* Header + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-white">预设与应用绑定</h1>
            <p className="text-xs text-zinc-500">
              为不同软件配置专属旋钮与 POP 轮盘，开启「自动跟随」后前台切换即时生效
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportConfig}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1B1E24] px-3.5 py-1.5 text-xs text-zinc-300 hover:border-white/20 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              导出 JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1B1E24] px-3.5 py-1.5 text-xs text-zinc-300 hover:border-white/20 hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              导入 JSON
            </button>
            <button
              type="button"
              onClick={onCreateProfile}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00B8FC] px-4 py-1.5 text-xs font-semibold text-[#121417] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              新建预设
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportConfig(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {/* Profile Cards Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {profiles.map((p) => {
            const isActive = p.id === activeProfile.id;
            return (
              <div
                key={p.id}
                onClick={() => onSwitchProfile(p.id)}
                className={`group cursor-pointer rounded-2xl border p-4 transition-all ${
                  isActive
                    ? "border-[#00B8FC] bg-[#1D232E] shadow-[0_0_24px_rgba(0,184,252,0.12)]"
                    : "border-white/[0.07] bg-[#1B1E24] hover:border-white/[0.16]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: p.color,
                        boxShadow: `0 0 10px ${p.color}`,
                      }}
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white">
                          {p.name}
                        </span>
                        {p.isDefault && (
                          <span className="rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-medium text-amber-300">
                            默认
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                        {p.description || "无简介"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                  <span className="text-[11px] text-zinc-400">
                    已绑定 {p.appRules.length} 个应用
                  </span>
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onDuplicateProfile(p)}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                      title="复制"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {!p.isDefault && (
                      <button
                        type="button"
                        onClick={() => onSetDefault(p.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.08] hover:text-amber-300"
                        title="设为默认"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(p.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                        title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Profile App Rules Binding */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#1B1E24] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                「{activeProfile.name}」的关联进程
              </h2>
              <p className="text-[11px] text-zinc-500">
                匹配前台窗口的 exe 进程名（不区分大小写）
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshApps()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232730] px-3 py-1 text-[11px] text-zinc-300 hover:text-white"
            >
              <RefreshCw
                className={`h-3 w-3 ${loadingApps ? "animate-spin" : ""}`}
              />
              刷新运行中应用
            </button>
          </div>

          {/* Current rules pills */}
          <div className="mb-4 flex flex-wrap gap-2">
            {activeProfile.appRules.length > 0 ? (
              activeProfile.appRules.map((exe) => (
                <span
                  key={exe}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#00B8FC]/30 bg-[#00B8FC]/12 px-3 py-1 font-mono text-xs text-white"
                >
                  {exe}
                  <button
                    type="button"
                    onClick={() => removeRule(exe)}
                    className="rounded-full p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            ) : (
              <span className="text-xs text-zinc-500">
                暂未绑定特定应用{activeProfile.isDefault ? "（作为默认回退预设生效）" : ""}
              </span>
            )}
          </div>

          {/* Manual add */}
          <div className="mb-4 flex gap-2">
            <input
              value={manualExe}
              onChange={(e) => setManualExe(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  addRule(manualExe);
                  setManualExe("");
                }
              }}
              placeholder="手动输入进程名，如 Code.exe、Photoshop.exe…"
              className="flex-1 rounded-xl border border-white/[0.08] bg-[#121417] px-3.5 py-2 font-mono text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
            />
            <button
              type="button"
              onClick={() => {
                addRule(manualExe);
                setManualExe("");
              }}
              className="rounded-xl bg-[#232730] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E3440]"
            >
              添加
            </button>
          </div>

          {/* Running apps quick pick */}
          {runningApps.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-medium text-zinc-500">
                当前运行中的应用（点击一键绑定）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {runningApps.map((app) => {
                  const bound = activeProfile.appRules.some(
                    (r) => r.toLowerCase() === app.exeName.toLowerCase(),
                  );
                  return (
                    <button
                      key={app.exeName}
                      type="button"
                      disabled={bound}
                      onClick={() => addRule(app.exeName)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        bound
                          ? "border-[#00E5A0]/30 bg-[#00E5A0]/10 text-[#00E5A0]"
                          : "border-white/[0.07] bg-[#232730] text-zinc-300 hover:border-[#00B8FC]/40 hover:text-white"
                      }`}
                    >
                      <AppWindow className="h-3 w-3" />
                      <span className="font-mono">{app.exeName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
