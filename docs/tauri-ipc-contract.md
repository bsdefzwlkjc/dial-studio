# Dial Studio · D100N IPC v1

## 交接范围

在项目根目录进入 `app/`。下一轮仅改 `src/` 内的界面与样式，保留 `src/types/ipc.ts`、`src/lib/tauriApi.ts` 和 `src/defaults.json`。默认预设由 Rust 在编译期嵌入，Mock 也使用它。入口为 `index.html → src/main.tsx → App.tsx` 和 `pop-wheel.html → src/pop-wheel.tsx → PopWheelApp.tsx`，共享 `src/index.css`（Tailwind 4）。两个组件都用 default export。不要给 body、html 或 #root 全局设置不透明背景。轮盘窗口 440×440，保持透明，禁用自动聚焦，不要调用 setFocus、show 或自行执行快捷键。主界面 1080×720，最小 920×620，关闭时隐藏到托盘。

```powershell
Set-Location app
pnpm install
pnpm dev
# 浏览器 http://localhost:1420/ 和 http://localhost:1420/pop-wheel.html
# 停止上面的 Vite 后再运行桌面联调，CLI 会启动自己的 Vite
pnpm tauri dev
pnpm build
node mock-test.mjs
Set-Location src-tauri
cargo test
cargo build
cargo clippy --all-targets -- -D warnings
```

桌面联调会在系统配置目录创建 studio.dial.d100n/config.json，自动尝试接管硬件。启动原版时后端停止心跳，只提示用户手动退出。不要同时启动多个实例。协议回放测试编译时读取仓库的 research/captures。桌面程序启动请用 Tauri CLI，普通 cargo build 只验证编译。

## 调用

使用 `import { api, isMock } from "./lib/tauriApi"`。所有方法返回 Promise，失败时捕获异常。Commands 类型的值为 [入参对象或 undefined, 返回类型]。无参方法直接调用。以下 void 的配置命令等待保存完成，操作轮盘和执行动作的 void 仅表示入队。

| Rust 命令 | api 方法及位置参数 | 返回 |
|---|---|---|
|get_config|getConfig()|AppConfig|
|save_config|saveConfig(config: AppConfig)|void|
|switch_profile|switchProfile(profileId: string)|void|
|get_device_status|getDeviceStatus()|DeviceStatus|
|get_recent_events|getRecentEvents()|DeviceEvent[]，旧到新，最多 50|
|list_running_apps|listRunningApps()|RunningApp[]，按进程名去重，排除自身|
|get_pop_state|getPopState()|PopState|
|toggle_pop_wheel|togglePopWheel()|void|
|close_pop_wheel|closePopWheel()|void|
|select_pop_slot|selectPopSlot(index: number)|void，0–7，要求轮盘打开，隐藏后执行|
|execute_action|executeAction(action: Action)|void，桌面上会真实执行，仅由用户明确测试时调用|

## 广播

`api.on(name, payload => ...)` 返回 Promise<UnlistenFn>，回调直接收到 payload。组件卸载时调用解订阅函数。先订阅再拉初始快照，两个 WebView 各自订阅。不要用旧表单整包覆盖刚切换的 activeProfileId。

|事件|payload|用途|
|---|---|---|
|config:changed|AppConfig|保存、硬件、托盘或前台应用切换后同步两页|
|device:status|DeviceStatus|连接、电量、原版冲突、前台进程变化|
|device:event|DeviceEvent|每条手势或 UI 动作的执行结果|
|pop:state|PopState|开关、选中槽位与超时关闭|

## 数据约定

字段使用 camelCase，精确联合类型见 src/types/ipc.ts。可选字符串可能为 null。

- AppConfig 含 version（固定 1）、activeProfileId、settings 和 profiles。ID 非空、唯一，必须存在激活项且恰好一个 isDefault。Settings 包含 autoSwitchEnabled、startMinimized、doubleClickMs、longPressMs、popWheelTimeoutMs、bleAddress。时间均为正整数毫秒，默认 280、500、6000。地址留空匹配唯一配对名 Dial Mini，也支持 12 位十六进制 MAC、冒号或短横线分隔形式及精确名称。
- Profile 含 id、name、description、color、isDefault、appRules（exe 文件名数组，忽略大小写，首个命中，否则回退默认）、knob、pop、popWheel。KnobBindings 的 ccw、cw、press、holdCcw、holdCw 和 PopBindings 的 click、doubleClick、longPress 均为 Action。popWheel 固定 8 个 {label, action}，按顺时针排列。旋钮轻按在松手后确认。轮盘开启时，左右旋循环选择并刷新超时，旋钮轻按执行，POP 单击取消，其余手势被拦截。
- Action 由 type 区分。None 和 TogglePopWheel 无参数。Shortcut 使用 keys 字符串数组（按下顺序，如 ["Ctrl","Shift","P"]，反序释放）及可选 label。支持 Ctrl/Shift/Alt/Win、A–Z、0–9、F1–F24、方向键、Tab、Space、Enter、Esc、Backspace、Delete、Home、End、PageUp、PageDown、Insert、PrintScreen、CapsLock、常见标点及媒体键。Media 的 command 为 VolumeDown、VolumeUp、Mute、Previous、Next、PlayPause 或 Stop。OpenTarget 含 target 及可选 args（整段 Windows 参数字符串）。TypeText 含 text。SwitchProfile 含 mode（Next、Previous、Specific），Specific 需 profileId。
- Scroll 可绑定到任意 Action 槽位，配置版本仍为 1。示例 `{"type":"Scroll","direction":"Right","step":3}`。direction 必填，取 Up、Down、Left、Right。step 可省略，默认 1，保存配置和 execute_action 仅接受 1 至 5 的整数。每次触发发送一个 Win32 滚轮事件，Up / Down 使用 WHEEL，Right / Left 使用 HWHEEL，向上和向右为正，向下和向左为负，幅度为 120 × step。实际滚动距离由目标应用决定。标签为向上滚动、向下滚动、向左滚动、向右滚动，步长大于 1 时追加 ` ×3` 这样的后缀。轮盘槽位沿用自定义标签。Mock 只记录事件。
- DeviceStatus 含 connected、channel（Offline、USB、BLE）、batteryPct（0–100 或 null）、originalAppRunning、foreground（RunningApp 或 null）。RunningApp 为 {exeName, windowTitle}。自身窗口保留上一外部前台应用。优先显示原版冲突提醒，null 电量显示未知。
- DeviceEvent 含 timestamp（Unix 毫秒）、channel（USB、BLE、UI）、gesture、profileName、actionLabel、success、result。gesture 为 KnobCcw、KnobCw、KnobPress、KnobHoldCcw、KnobHoldCw、PopClick、PopDoubleClick、PopLongPress 或 UI 的 PopSlot、Test。success 表示系统调用或内部操作结果，目标应用是否接受输入仍需实测。PopState 为 {open, selectedIndex}，索引 0–7。
- 浏览器 Mock 按页面独立存放在内存，刷新重置。直接打开 pop-wheel.html 时初始为打开。可导入 mockGesture("KnobCw") 及 mockStatus({batteryPct: 60}) 模拟输入。Mock 不注入系统键盘、不启动外部程序，也不创建跨页面悬浮窗。真实焦点、托盘、DPI 和设备切换需要桌面验证。

后端位于 src-tauri/src。main.rs 负责命令、队列与广播，device.rs 和 ble.rs 负责通道仲裁与重连，protocol.rs、gesture.rs、config.rs、actions.rs、foreground.rs、pop_wheel.rs、tray.rs 各自维护对应功能。
