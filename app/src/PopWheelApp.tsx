import { useEffect, useState } from "react";
import api from "./lib/tauriApi";
import type { AppConfig, PopState } from "./types/ipc";
import { ActionsRingView } from "./components/ActionsRingView";

export default function PopWheelApp() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [popState, setPopState] = useState<PopState>({
    open: false,
    selectedIndex: 0,
  });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Subscribe to broadcasts FIRST, then fetch initial snapshots.
  // Never call setFocus, show, autoFocus, or execute shortcuts locally.
  useEffect(() => {
    let active = true;
    const unlisteners = [
      api.on("pop:state", (next) => {
        if (!active) return;
        setPopState(next);
        if (!next.open) setHoveredIdx(null);
      }),
      api.on("config:changed", (next) => {
        if (active) setConfig(next);
      }),
    ];

    void api
      .getPopState()
      .then((s) => {
        if (active) setPopState(s);
      })
      .catch(() => {});

    void api
      .getConfig()
      .then((c) => {
        if (active) setConfig(c);
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisteners.forEach((p) => void p.then((off) => off()));
    };
  }, []);

  // Support Escape key to close when the window receives keyboard events (never grabs focus).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void api.closePopWheel().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const profile =
    config?.profiles.find((p) => p.id === config.activeProfileId) ??
    config?.profiles[0];
  const activeIndex = hoveredIdx ?? popState.selectedIndex ?? 0;

  return (
    <div
      className="flex h-screen w-screen items-center justify-center overflow-hidden bg-transparent select-none"
      onClick={() => void api.closePopWheel().catch(() => {})}
    >
      <ActionsRingView
        slots={profile?.popWheel ?? []}
        profiles={config?.profiles ?? []}
        selectedIndex={activeIndex}
        open={popState.open}
        onHoverSlot={setHoveredIdx}
        onSelectSlot={(i) => void api.selectPopSlot(i).catch(() => {})}
        onClose={() => void api.closePopWheel().catch(() => {})}
      />
    </div>
  );
}
