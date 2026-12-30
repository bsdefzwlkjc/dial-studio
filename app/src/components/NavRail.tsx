import { Disc, Layers, Sliders } from "lucide-react";

export type NavTab = "hardware" | "wheel" | "profiles";

interface NavRailProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const ITEMS: Array<{ id: NavTab; label: string; icon: typeof Sliders }> = [
  { id: "hardware", label: "按键与旋钮", icon: Sliders },
  { id: "wheel", label: "POP 轮盘", icon: Disc },
  { id: "profiles", label: "预设与应用", icon: Layers },
];

export function NavRail({ activeTab, onSelectTab }: NavRailProps) {
  return (
    <aside className="flex w-[68px] shrink-0 flex-col items-center gap-2 border-r border-white/[0.07] bg-[#14171C] py-4">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`group relative flex w-14 flex-col items-center gap-1 rounded-2xl py-2.5 transition-colors ${
              active
                ? "bg-[#00B8FC]/14 text-[#00B8FC]"
                : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            {active && (
              <span className="absolute top-1/2 left-0 h-6 w-0.5 -translate-y-1/2 rounded-r-full bg-[#00B8FC]" />
            )}
            <Icon className="h-5 w-5 stroke-[1.8]" />
            <span className="text-[10px] font-medium tracking-tight">
              {item.label}
            </span>
          </button>
        );
      })}
    </aside>
  );
}
