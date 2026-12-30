# Ulanzi D100N（Dial Mini）Windows 可行性报告

实测时间为 2026-12-30 09:32（UTC+8）。样机为 D100N，USB FFF1:00D2，BLE FFF1:00D3（示例地址 AABBCCDDEEFF）。原版安装目录与用户数据目录均按只读方式检查。

## 结论

可以启动 Windows 本地 MVP。USB 标准 HID 和厂商集合已在本机枚举，原版运行时 MI_03 可用共享读权限打开。能否从 MI_03 稳定取得全部手势、同时避免设备发出原有媒体事件，仍是硬件接入的验收门槛。BLE 厂商服务与特征值已从 Windows 缓存读出，本轮无实时链路或电量值证据。全功能可行性取决于实机输入验证及厂商接口资料。

## 通信证据

### USB 实测

脚本从 SetupAPI 枚举当前 HID 集合，用零访问权限打开描述符并调用 HidP_GetCaps。下表为 Windows 报告缓冲区长度（字节，含 Report ID 槽位），不能据此推导厂商消息长度。参见 [Microsoft HIDP_CAPS](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/hidpi/ns-hidpi-_hidp_caps)。

| USB 集合 | Usage Page | Usage | Input / Output / Feature | 含义 |
| --- | --- | --- | --- | --- |
| MI_00 | 0001 | 0002 | 6 / 0 / 0 | Mouse |
| MI_01 | 0001 | 0006 | 9 / 2 / 0 | Keyboard |
| MI_02 COL01 | 000C | 0001 | 3 / 0 / 0 | Consumer Control |
| MI_02 COL02 | 0001 | 0080 | 2 / 0 / 0 | System Control |
| MI_02 COL03 | 000D | 0004 | 7 / 0 / 0 | Touchscreen |
| MI_03 | FFFE | 0001 | 65 / 65 / 0 | 厂商定义 HID |

实测输出为 `MI_03 shared read-open OK`、`USB collections: 6`。原版进程 UlanziDeck（49292）与 JOBYDeviceService（41884）、JOBYIntegrationService（43028）、JOBYHookService（32144）、JOBYServiceWatcher（26380）均在运行。该时刻未观察到会阻止共享读句柄的独占锁。共享打开只验证访问权限，未读取厂商报告或验证写权限，也未识别原版具体把手的归属。若复测出现 Win32 32，优先检查共享冲突。Win32 5 也可能来自访问策略，不能单凭它定位持有者。

### BLE 实测

Windows PnP 识别 Dial Mini 及缓存中的 BLE 服务。WinRT 在 `connection=Disconnected` 时以 Cached 模式返回 `BLE services status=Success`。下列短 UUID 均展开为 `0000xxxx-0000-1000-8000-00805f9b34fb`。

| 服务 | 缓存特征值及属性 |
| --- | --- |
| 1800 通用访问 | 2A00、2A01、2A04，均为 Read |
| 180A 设备信息 | 2A29、2A24、2A25、2A27、2A26、2A28、2A23、2A2A、2A50，均为 Read |
| 180F 电池 | 2A19（Read、Notify） |
| 1812 HID over GATT | 服务已列出，特征枚举返回 AccessDenied，原因未定位 |
| 2013 厂商服务 | FD00（Read、Notify），FD01（Read、WriteWithoutResponse、Write） |

FD00 是潜在上行通知端点，FD01 是潜在下行端点，依据是属性声明。实时模式输出 `BLE name=Dial Mini connection=Disconnected`、`BLE unavailable: WinRT call timed out after 7 seconds`，在发现阶段超时，尚未读到电量。USB 接入时优先有线是厂商公开行为，可能解释本次现象。也需区分设备休眠、无线不可达和 Windows BLE 访问限制。参见 [Dial Mini 软件指南](https://docs.ulanzistudio.com/dialmini/software/) 与 [WinRT 特征枚举文档](https://learn.microsoft.com/en-us/uwp/api/windows.devices.bluetooth.genericattributeprofile.gattdeviceservice.getcharacteristicsasync)。

### 原版模块与协议边界

安装根目录为 `C:\Program Files (x86)\Ulanzi Studio`，用户根目录为 `%APPDATA%\Ulanzi\UlanziDeck`。对 EXE/DLL 的证据来自可见字符串与进程模块列表，属于模块级证据。

| 来源 | 观察和证据上限 |
| --- | --- |
| `UlanziDeck.exe` | 可见 D100N、Dial Mini、HidD_GetAttributes、HidD_GetPreparsedData、HidP_GetCaps、RegisterRawInputDevices，以及 Qt 蓝牙符号。运行时加载 HID.DLL、Qt6Bluetooth.dll、bluetoothapis.dll、UlanziTCBle.dll、Windows.Devices.Bluetooth.dll、Ulanzi_Studio.dll。 |
| `UlanziTCBle.dll` | 可见 GattCharacteristic、Qt6Bluetooth.dll，表明存在通用 GATT 实现线索。缺少证据将 D100N 的具体 GATT 调用归属该 DLL。 |
| `service-package/manifest.json` 与 `bin/` | Windows amd64，schema 4。Device Service 3.5.5 和 Integration Service 3.5.6 的安装包文件 SHA-256 均与 manifest 一致。Device Service 可见 HidApi、HidD_GetAttributes、HidP_GetCaps。Integration Service 与 Hook 同时在运行，尚无 D100N 链路调用证据。 |
| `product-ecosystem/app.js`、`ulanzideckplugin/`、`System/Plugins/` | 分别可见产品目录页面、OBS 宿主插件组件、内置动作清单和资源。查阅的这些入口未提供 D100N 传输帧定义。 |
| `Config/device_source.json`、`setting_source.json`、`device.json`、`setting.json` | 本机 D100N 记录将 BLE 地址、型号与同一 V2 预设关联。设置快照记录通用亮度 86、字体、当前预设等，无法据此判断该亮度字段会写到灯光硬件。旧 `device_type_source.json` 有 Dial 布局项，当前 D100N 布局以 V2 预设实证为准。 |
| `logs/UlanziDeck_20261229.xlog`、`UlanziDeck_20261230.xlog`、`UlanziDeck.mmap3` | 对 D100N、Dial Mini、FD00、FD01 做了直接搜索，未取得匹配记录。日志未解包，不能据此判断是否记录了通信。 |

D100H 社区资料指向 FFF1:0082 及其自己的协议实现。D100N 已验明不同的 USB/BLE 设备标识，并有独立 USB 厂商集合。仅凭厂商 VID、GATT 特征属性与 65 字节 HID 缓冲区，无法确定 D100N 是否沿用题述 20 字节应用帧、相同命令或模式切换，亦无法确定 USB 和 BLE 是否承载同一应用协议。命令码、消息格式及非安全校验均未建立。密钥提取、破解保护和绕过受保护的握手不在本次分析范围内。厂商模式应由公开 API 或厂商授权资料验证。参见 [D100H 社区硬件记录](https://github.com/brendanwelsh/ulanzi-d100h-homebrew) 与 [D100H 社区协议库](https://docs.rs/ulanzi-d100h-protocol/latest/ulanzi_d100h_protocol/)。

## D100N 功能对照

本机默认档案取自 `defProfile/D100N/Default_Profile/Default Profile.ulanziDeckProfile`，用 `tar -tf` 和 `tar -xOf` 读取归档清单。现用档案取自 `ProfilesV2/*/manifest.json` 与 `ProfilesV2/*/Profiles/*/manifest.json`。均为 V2，含活动页引用和 Encoder/Keypad 两类控制器。默认 Encoder 使用五分支动作触发器，含左右方向键、音量减、静音、音量加。默认 Keypad 为 POP，8 格分别配置复制、粘贴、剪切、撤销、重做、截图、保存和任务视图。本机现用 Keypad 已改为切换预设。

| 功能 | 原版 D100N 证据及范围 | 一期复刻优先级 |
| --- | --- | --- |
| 连接、设备识别 | USB-C 数据、BLE，官方说明 USB 优先。启用软件前可用出厂基础音量控制。 | MVP USB、热插拔、状态提示。BLE 发现和电量有条件纳入，完整 BLE 操作在实测通过后增加。 |
| 旋钮动作 | 左右旋、轻按、按住左右旋。默认档案确认五分支可组合系统动作。旋钮系统插件的 Offline Mode 明列 Dial、D100N，另一个 Combined Action 仅列 Dial。 | MVP 支持五个绑定槽，硬件输入覆盖逐项验收。自定义离线持久化等到厂商接口确认。 |
| POP 键和手势 | 按键可直接配置动作，或用动作组合映射单击、双击、长按。默认 POP 为 8 槽，旋钮选择、按下执行。另有 Preset Popup 清单项。 | MVP 实现直接动作、手势判定与八槽功能菜单。预设弹窗纳入后续。 |
| 基础动作 | 默认已验快捷键、多媒体。指南还列打开应用、文件、网页、文本。通用系统清单另有关闭和快捷键切换。 | MVP 快捷键、媒体、打开目标、文本。关闭和交替快捷键后续验证。 |
| 多动作和音频 | 通用内置清单列顺序、多动作切换、随机、延迟、音频播放或停止。各槽兼容性以真机原版界面为准，Offline Mode 清单显式禁止嵌入多动作、触发器或 POP。 | 后续按适配矩阵逐项实现。 |
| 层级、翻页、切预设 | V2 存在页面模型，本机只有一页。实际档案确认切换预设。页插件对上页、下页、跳页、页码、子页标有 `~D100N`，表明存在设备过滤。本轮未通过 UI 验证该过滤语义与父页可用性。 | MVP 多预设及切换。泛用子页和翻页待验证实际适用范围。 |
| 应用自动切换 | 官网确认前台自动跟随、默认预设回退与全局开关。支持创建默认、关联预设或导入本地预设。 | MVP 应用绑定、开关、回退、本地配置导入和导出。原版归档迁移后续做字段兼容。 |
| 灯光 | 官网列全亮、省电、工作三档，工作状态可反馈 Claude / ChatGPT 状态。通用亮度快照不足以确认 D100N 有独立亮度滑条。 | 后续实现已验证的公开灯效控制。 |
| 震动 | 仅在多机型 EXE 出现 Vibration 字符串。当前没有 D100N 震动执行器或用户可配震动的直接证据。 | 保持待确认。 |
| 休眠、唤醒、电量 | 官网说明空闲约 5 分钟待机、任意键唤醒，自动关机档为 1–4 小时或关闭。电池服务和电量特征已枚举，实时百分比未读到。 | MVP 连接状态和可验证的标准电量读取。休眠控制后续。 |
| 插件、生态 | 内置清单含 OBS（场景、推流、录制、音频等）、Lightmaster（开关、亮度、色温、色彩、效果）、TC002 联动。存在设备与控制器过滤，未逐槽实测。市场提供剪映、Premiere Pro、DaVinci Resolve、Photoshop、Lightroom、像素蛋糕预设。另有插件 SDK、UGC 和官方 Home Assistant 场景。 | MVP 原生动作及本地预设。后续独立集成与插件沙箱，按动作确认 D100N 可配置范围。 |

功能参照 [官方软件指南](https://docs.ulanzistudio.com/dialmini/software/)、[POP 插件指南](https://docs.ulanzistudio.com/dialmini/software/pop-plugin.html) 和 [D100N 产品页](https://www.ulanzi.com/collections/studio-setup/products/d100n-dial-mini-desktop-controller)。

## Windows 实现建议

机主已拍板采用 Tauri（Rust 后端 + Web 界面）。Web 负责配置页和状态展示，Rust 管理托盘、设备和动作，通过 Tauri 命令与事件连接两端。同一进程内将设备 I/O、手势判定、预设路由、动作执行和 UI 分层。USB 用 hidapi 访问 MI_03，windows-rs 接入 Raw Input、SetupAPI 和系统动作。BLE 优先通过 windows-rs 使用 WinRT BLE，也可评估 btleplug。设备重连按设备身份恢复绑定，双链路仲裁遵循有线优先，避免重复执行。可以先用 Raw Input 校验标准 HID 能提供的输入覆盖，再接入厂商公开接口。需要验证系统默认媒体动作与自定义动作是否会一并触发。

手势状态机单独维护按下、释放、旋转方向、长按和双击窗口。旋钮快转走轻量事件队列，应用切换和保存配置不得阻塞输入线程。使用前台窗口事件更新当前预设。快捷键可用 SendInput，媒体和音量优先调用 Windows 系统接口。用版本化 JSON 和原子替换保存本地配置。界面把当前连接、活动预设、五个旋钮映射和 POP 槽位直接放在可见位置，并提供最近一条设备事件和实际匹配动作，便于定位设置未生效的原因。

## 复现与下一轮

实机对照按[三步采集手册](d100n-live-capture-guide.md)执行。2026-12-30 原版运行时，MI_03 共享读、共享写分别打开成功，未发送写命令。3 秒空闲采集收到 3 个相同的 65 字节输入包，尚未确认其含义或手势映射。上文仅验证共享读的描述对应首轮探测。

在项目根目录运行 Windows 自带的 Windows PowerShell 5.1。脚本默认查 HID 元数据、测试 MI_03 共享读打开，并查 BLE 缓存。加 `-LiveBle` 后实时发现并尝试读取标准电池特征，可能唤起 BLE 连接。可用 `-Address` 指定本机配对地址，默认值仅为占位符。脚本无应用层写入、CCCD 订阅、厂商心跳或固件操作。

```powershell
powershell.exe -NoProfile -File .\research\probe-d100n.ps1
powershell.exe -NoProfile -File .\research\probe-d100n.ps1 -LiveBle
```

1. 请机主拔掉 USB、唤醒 Dial Mini 并确认 Windows 显示 BLE 已连接，再运行实时探测。记录 2013 特征发现、180F/2A19 电量读取及 1812 状态。
2. 在 USB 和 BLE 各做一轮实机输入对照。先保留原版运行记录标准 HID 事件，再请机主从托盘正常退出原版后重复，记录剩余 JOBY 进程和共享读结果。若原版退出后仍有访问冲突，先定位拥有者。分别测试左右旋、轻按、按住左右旋和 POP 单击、双击、长按，逐项记录标准 HID 事件和原版 UI 响应。
3. 用原版 UI 逐项确认灯效、休眠、电量显示、震动控件及翻页过滤。可以记录经授权的 USB/BLE 传输元数据（方向、时间、长度、端点），以判断手势和链路是否相关。完整厂商模式与设置写入需取得公开或厂商授权的接口资料后再实现。


