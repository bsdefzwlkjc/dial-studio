# Dial Mini 实机采集

在项目根目录打开 PowerShell。每轮看到 **READY** 后先静置 2 秒，再按下列顺序做一遍，每项间隔约 2 秒。旋转每次一格，按住旋转后松手，POP 长按约 2 秒。剩余时间静置，记下系统音量或原版界面变化。脚本默认 30 秒，下面的命令预留 60 秒，可用 Ctrl+C 提前结束。

**每轮顺序**　左旋 → 右旋 → 轻按旋钮 → 按住左旋 → 按住右旋 → POP 单击 → POP 双击 → POP 长按。

请在已打开的 PowerShell 中逐条执行，等到 **END reason=duration-complete** 再开始下一轮。READY 后每 5 秒打印剩余时间。需要保留子窗口时，把命令开头换成 `powershell.exe -NoExit -NoProfile`，去掉重复的 `-NoProfile`。参数格式错误会在创建日志前显示在窗口中。若看到 failed 或没有 READY，请保留报错和日志。

**离线 POP 单击会发送左 Win 键，弹出开始菜单是正常现象。** USB 脚本后台接收原始输入，失焦后照常采集，可按普通键盘 Esc 收起菜单。请勿关闭窗口。MI_03 idle 表示读请求仍在等待，unavailable 表示正在每 2 秒重新查找设备。离线时 MI_03 可以为零，检查 Keyboard 和 Consumer。BLE 只记录 FD00 通知，零包不代表计时中断。

## 1. 插 USB，保持原版运行

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\research\capture-usb-d100n.ps1 -Label original-on -Seconds 60

## 2. 保持 USB，从托盘正常退出原版

无需结束 JOBY 服务，脚本会记录剩余进程。重复同一组动作。

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\research\capture-usb-d100n.ps1 -Label original-off -Seconds 60

## 3. 拔 USB，唤醒 Dial Mini

保持原版退出，确认 Windows 蓝牙已打开、设备已配对并连接。等 READY 再重复动作。请将 AABBCCDDEEFF 替换为已配对设备的 12 位十六进制地址。

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\research\capture-ble-d100n.ps1 -Address AABBCCDDEEFF -Seconds 60

把 research/captures 下本轮 original-on、original-off、ble 三份 JSONL 和观察记录交回。USB 的 Keyboard、Mouse 是 Windows Raw Input 结构字节，其余为报告字节。共享写仅测试能否打开。BLE 仅操作标准通知开关，不写 FD01。batteryPercent 是实时读取值，1812 返回 AccessDenied 时仍可检查 2013。若超时或没有 READY，重新唤醒、检查连接后重跑并保留错误日志。

## 本机检查（2026-12-30）

已安装 rustc / cargo 1.100.0（x86_64-pc-windows-msvc）、Node 24.16.0、npm 11.13.0、pnpm 11.21.0、WebView2 Runtime 157.0.4341.60、VS 2022 Build Tools 17.14.37906.3、MSVC 14.44.35207（含 x64 link.exe）及 Windows SDK 10.0.26100.0。未发现缺少上述 Tauri 基础依赖。尚未创建工程、安装项目依赖或试编译 Tauri。

20261230-094236-400-smoke.jsonl 是 USB 空闲自测，原版和四个 JOBY 进程运行，五类 Raw Input 注册成功且均为零包，MI_03 共享读写分别打开成功，异步收到 3 包、去重 1 种，每包 65 字节。BLE 只验证了缓存枚举、字节转换、监听器绑定解绑和模拟队列，实时电量及通知待第 3 步验证。


## 12 月 30 日实测与补采

09:52 和 09:54 两份 original-on 可保留，前七项已有对应时序。第二份最后一次 POP 按下在第 29.96 秒，缺少松开。只需原版开启时补录一次长按并松开，看到 READY 后等 2 秒再按。

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\research\capture-usb-d100n.ps1 -Label original-on-long -Seconds 15

09:55 离线记录有两次左 Win 按下和松开，双击和长按无法独立确认。按第 2 步补录，重点区分 POP 单击、双击、长按。09:56 蓝牙电量 100%，1812 AccessDenied，FD00 订阅和退订成功，30 秒零通知。按第 3 步再做一轮并记录动作时间，若仍为零请交回日志，无需反复重试。
