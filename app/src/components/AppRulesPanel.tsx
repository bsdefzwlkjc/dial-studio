import { useState } from "react";
import { AppWindow, Plus, RefreshCw, X } from "lucide-react";
import api from "../lib/tauriApi";
import type { Profile, RunningApp } from "../types/ipc";

interface AppRulesPanelProps {
  profile: Profile;
  onUpdateRules: (nextRules: string[]) => void;
}

export function AppRulesPanel({ profile, onUpdateRules }: AppRulesPanelProps) {
  const [manualExe, setManualExe] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [runningApps, setRunningApps] = useState<RunningApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  function addRule(raw: string) {
    const cleaned = raw.trim();
    if (!cleaned) return;
    const normalized = cleaned.toLowerCase().endsWith(".exe")
      ? cleaned
      : `${cleaned}.exe`;
    if (
      profile.appRules.some(
        (r) => r.toLowerCase() === normalized.toLowerCase(),
      )
    ) {
      return;
    }
    onUpdateRules([...profile.appRules, normalized]);
    setManualExe("");
  }

  function removeRule(rule: string) {
    onUpdateRules(profile.appRules.filter((r) => r !== rule));
  }

  async function openRunningPicker() {
    setPickerOpen((prev) => !prev);
    if (!pickerOpen) {
      setLoadingApps(true);
      try {
        const list = await api.listRunningApps();
        setRunningApps(list);
      } catch {
        setRunningApps([]);
      } finally {
        setLoadingApps(false);
      }
    }
  }

  async function refreshRunningApps() {
    setLoadingApps(true);
    try {
      const list = await api.listRunningApps();
      setRunningApps(list);
    } catch {
      setRunningApps([]);
    } finally {
      setLoadingApps(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#12151E] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
            前台应用自动切换绑定
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            匹配以下进程时自动切换到「{profile.name}」，无匹配时回退默认预设
          </p>
        </div>
        <button
          type="button"
          onClick={() => void openRunningPicker()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#191E2B] px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-white/20 hover:text-white"
        >
          <AppWindow className="h-3.5 w-3.5" style={{ color: profile.color }} />
          <span>从正在运行的应用选取</span>
        </button>
      </div>

      {/* Bound rules chips */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {profile.appRules.length === 0 ? (
          <span className="text-xs text-zinc-500">
            暂未绑定应用（仅手动切换或作为默认预设生效）
          </span>
        ) : (
          profile.appRules.map((rule) => (
            <span
              key={rule}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#181D29] px-2.5 py-1 font-mono text-[11px] text-zinc-200"
            >
              <span>{rule}</span>
              <button
                type="button"
                onClick={() => removeRule(rule)}
                className="rounded-full p-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                title={`移除 ${rule}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))
        )}
      </div>

      {/* Manual input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          addRule(manualExe);
        }}
        className="flex items-center gap-2"
      >
        <input
          value={manualExe}
          onChange={(e) => setManualExe(e.target.value)}
          placeholder="手动输入进程名，例如 Code.exe 或 Photoshop.exe"
          className="flex-1 rounded-lg border border-white/[0.08] bg-[#0D1017] px-3 py-1.5 font-mono text-xs text-white placeholder-zinc-500 outline-none focus:border-white/25"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#191E2B] px-3 py-1.5 text-xs font-medium text-white transition hover:border-white/20 hover:bg-[#22283A]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>添加</span>
        </button>
      </form>

      {/* Running apps picker */}
      {pickerOpen && (
        <div className="mt-3 rounded-xl border border-white/[0.08] bg-[#0D1017] p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">
              当前运行中的窗口进程
            </span>
            <button
              type="button"
              onClick={() => void refreshRunningApps()}
              className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
            >
              <RefreshCw
                className={`h-3 w-3 ${loadingApps ? "animate-spin" : ""}`}
              />
              刷新
            </button>
          </div>
          {runningApps.length === 0 ? (
            <div className="py-3 text-center text-xs text-zinc-500">
              {loadingApps ? "正在获取运行中的应用..." : "未检测到外部窗口"}
            </div>
          ) : (
            <div className="dial-scroll max-h-36 space-y-1 overflow-y-auto">
              {runningApps.map((app) => {
                const alreadyBound = profile.appRules.some(
                  (r) => r.toLowerCase() === app.exeName.toLowerCase(),
                );
                return (
                  <button
                    key={app.exeName}
                    type="button"
                    disabled={alreadyBound}
                    onClick={() => addRule(app.exeName)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      alreadyBound
                        ? "cursor-default bg-white/[0.03] text-zinc-500"
                        : "hover:bg-[#191E2B] text-zinc-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-medium">
                        {app.exeName}
                      </div>
                      <div className="truncate text-[10px] text-zinc-500">
                        {app.windowTitle || "无窗口标题"}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] text-zinc-400">
                      {alreadyBound ? "已绑定" : "+ 绑定"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
