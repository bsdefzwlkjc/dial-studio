import { createServer } from "vite";
import assert from "node:assert/strict";
globalThis.window = globalThis;
globalThis.location = { pathname: "/" };
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
try {
  const { api, mockGesture, mockStatus } = await server.ssrLoadModule(
    "/src/lib/tauriApi.ts",
  );
  const config = await api.getConfig();
  assert.equal(config.settings.launchOnStartup, false);
  config.settings.launchOnStartup = true;
  await api.saveConfig(config);
  assert.equal((await api.getConfig()).settings.launchOnStartup, true);
  const scroll = { type: "Scroll", direction: "Right" };
  await api.executeAction(scroll);
  assert.equal((await api.getRecentEvents()).at(-1).actionLabel, "向右滚动");
  config.profiles.find((p) => p.id === config.activeProfileId).knob.holdCw =
    { ...scroll, step: 3 };
  await api.saveConfig(config);
  mockGesture("KnobHoldCw");
  assert.equal((await api.getRecentEvents()).at(-1).actionLabel, "向右滚动 ×3");
  for (const step of [0, 6, 1.5]) {
    const invalid = structuredClone(config);
    invalid.profiles[0].popWheel[0].action = { ...scroll, step };
    await assert.rejects(api.saveConfig(invalid), /Scroll step/);
    await assert.rejects(api.executeAction({ ...scroll, step }), /Scroll step/);
  }
  let count = 0;
  const off = await api.on("device:event", () => count++);
  mockGesture("PopClick");
  mockGesture("KnobCcw");
  assert.deepEqual(await api.getPopState(), { open: true, selectedIndex: 7 });
  mockGesture("KnobPress");
  assert.equal((await api.getRecentEvents()).at(-1).actionLabel, "任务视图");
  assert.equal(count, 3);
  off();
  mockStatus({ foreground: { exeName: "CODE.EXE", windowTitle: "test" } });
  assert.equal((await api.getConfig()).activeProfileId, "dev");
  for (let i = 0; i < 52; i++) mockGesture("KnobCw");
  assert.equal((await api.getRecentEvents()).length, 50);
  assert.equal(count, 3);
  console.log("mock OK");
} finally {
  await server.close();
}
