import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Settings } from "../types/ipc";

interface SettingsDrawerProps {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onSave: (next: Settings) => void;
}

export function SettingsDrawer({
  open,
  settings,
  onClose,
  onSave,
}: SettingsDrawerProps) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(structuredClone(settings));
      setError(null);
    }
  }, [open, settings]);

  if (!open) return null;

  function handleSubmit() {
    const nums = [
      draft.doubleClickMs,
      draft.longPressMs,
      draft.popWheelTimeoutMs,
    ];
    if (nums.some((n) => !Number.isSafeInteger(n) || n <= 0)) {
      setError("所有毫秒时间配置必须为正整数");
      return;
    }
    onSave({
      ...draft,
      bleAddress: draft.bleAddress.trim(),
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      onClick={onClose}
    >
      <div
        className="animate-inspector-in flex h-full w-full max-w-sm flex-col border-l border-white/[0.08] bg-[#181B21] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-white">全局设置</h3>
            <p className="text-[11px] text-zinc-500">
              硬件手势阈值、蓝牙地址与托盘行为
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

        <div className="dial-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/[0.07] bg-[#1B1E24] p-3.5">
            <div>
              <div className="text-xs font-medium text-white">
                前台应用自动跟随
              </div>
              <div className="text-[11px] text-zinc-500">
                根据当前窗口进程自动切换对应预设
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.autoSwitchEnabled}
              onChange={(e) =>
                setDraft({ ...draft, autoSwitchEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-[#00B8FC]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/[0.07] bg-[#1B1E24] p-3.5">
            <div>
              <div className="text-xs font-medium text-white">
                开机自动启动
              </div>
              <div className="text-[11px] text-zinc-500">
                登录 Windows 后自动在托盘运行
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.launchOnStartup}
              onChange={(e) =>
                setDraft({ ...draft, launchOnStartup: e.target.checked })
              }
              className="h-4 w-4 accent-[#00B8FC]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/[0.07] bg-[#1B1E24] p-3.5">
            <div>
              <div className="text-xs font-medium text-white">
                启动时最小化到托盘
              </div>
              <div className="text-[11px] text-zinc-500">
                静默驻留系统托盘，不弹出主窗口
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.startMinimized}
              onChange={(e) =>
                setDraft({ ...draft, startMinimized: e.target.checked })
              }
              className="h-4 w-4 accent-[#00B8FC]"
            />
          </label>

          <div className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#1B1E24] p-4">
            <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
              手势与轮盘时间（毫秒）
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-300">
                POP 双击间隔 (ms)
              </label>
              <input
                type="number"
                min={1}
                step={10}
                value={draft.doubleClickMs}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    doubleClickMs: Number.parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full rounded-xl border border-white/[0.08] bg-[#121417] px-3 py-2 font-mono text-xs tabular-nums text-white outline-none focus:border-[#00B8FC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-300">
                POP 长按阈值 (ms)
              </label>
              <input
                type="number"
                min={1}
                step={50}
                value={draft.longPressMs}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    longPressMs: Number.parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full rounded-xl border border-white/[0.08] bg-[#121417] px-3 py-2 font-mono text-xs tabular-nums text-white outline-none focus:border-[#00B8FC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-300">
                POP 轮盘自动关闭超时 (ms)
              </label>
              <input
                type="number"
                min={1}
                step={500}
                value={draft.popWheelTimeoutMs}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    popWheelTimeoutMs: Number.parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full rounded-xl border border-white/[0.08] bg-[#121417] px-3 py-2 font-mono text-xs tabular-nums text-white outline-none focus:border-[#00B8FC]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-[#1B1E24] p-4">
            <label className="mb-1 block text-xs font-medium text-white">
              BLE 蓝牙设备地址 / 名称
            </label>
            <input
              value={draft.bleAddress}
              onChange={(e) =>
                setDraft({ ...draft, bleAddress: e.target.value })
              }
              placeholder="留空即自动匹配唯一 Dial Mini"
              className="w-full rounded-xl border border-white/[0.08] bg-[#121417] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 outline-none focus:border-[#00B8FC]"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
              留空时自动匹配系统已配对的唯一 Dial Mini；也支持 12 位十六进制 MAC、冒号/短横线分隔形式或精确蓝牙名称。
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/[0.1] px-4 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded-full bg-[#00B8FC] px-4 py-1.5 text-xs font-semibold text-[#121417] hover:opacity-90"
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
