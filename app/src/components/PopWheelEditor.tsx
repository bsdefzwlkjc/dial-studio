import { useState } from "react";
import { Disc, RotateCcw } from "lucide-react";
import type { Profile } from "../types/ipc";
import { ActionsRingView } from "./ActionsRingView";

interface PopWheelEditorProps {
  profile: Profile;
  profiles: Profile[];
  selectedSlot: number | null;
  onSelectSlot: (index: number) => void;
  onPreviewWheel: () => void;
}

export function PopWheelEditor({
  profile,
  profiles,
  selectedSlot,
  onSelectSlot,
  onPreviewWheel,
}: PopWheelEditorProps) {
  const [replayKey, setReplayKey] = useState(0);
  const activeIdx = selectedSlot ?? 0;

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center px-6 py-4"
      style={{
        background:
          "radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.03) 0%, rgba(18, 20, 23, 0) 58%)",
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-center gap-3">
        <div className="text-center">
          <h1 className="text-sm font-semibold text-white">
            Actions Ring · POP 8 槽轮盘
          </h1>
          <p className="text-[11px] text-zinc-500">
            点击任意圆球在右侧编辑名称与动作，与桌面悬浮轮盘 100% 实时同步
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReplayKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#1E222B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重播弹出动效
          </button>
          <button
            type="button"
            onClick={onPreviewWheel}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#1E222B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#00B8FC]/50 hover:text-[#00B8FC]"
          >
            <Disc className="h-3.5 w-3.5" />
            桌面预览
          </button>
        </div>
      </div>

      {/* Logitech Actions Ring Visual Editor (1:1 parity with PopWheelApp.tsx) */}
      <div className="relative flex h-[400px] w-[400px] items-center justify-center">
        <ActionsRingView
          slots={profile.popWheel}
          profiles={profiles}
          selectedIndex={activeIdx}
          open={true}
          replayKey={replayKey}
          onSelectSlot={onSelectSlot}
          onClose={() => setReplayKey((k) => k + 1)}
          ariaLabel="POP 轮盘可视化编辑台"
        />
      </div>
    </div>
  );
}
