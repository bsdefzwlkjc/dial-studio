# D100N 主动接管验证

在托盘完全退出 Ulanzi Studio，测试期间保持退出。在项目根目录打开 PowerShell。以下两次测试各运行 30 秒，只发送主机心跳，每秒一次。启动时发现 UlanziDeck.exe 会拒绝主动模式。

1. 插好 USB，运行第一条命令。左右旋、轻按旋钮、按住旋转，再分别单击、双击、长按 POP。观察是否持续打印 Heartbeat 和对应事件，同时确认系统音量没有变化、开始菜单没有弹出。若仍触发系统动作，接管未通过。

```powershell
.\research\d100n-rust-probe\target\release\d100n-rust-probe.exe usb-takeover --seconds 30
```

2. 等第一条结束，拔掉 USB，开启蓝牙并唤醒已配对的 Dial Mini。将示例地址 AABBCCDDEEFF 替换为设备的 12 位十六进制地址后运行第二条，检查 FD00/FD01、battery 百分比和手势，重复上述系统动作检查。WinRT 按地址直连，无需广播扫描，电量约每 10 秒读取一次。

```powershell
.\research\d100n-rust-probe\target\release\d100n-rust-probe.exe ble-takeover --address AABBCCDDEEFF --seconds 30
```

省略 `--address` 时默认在已配对 BLE 设备中精确匹配唯一的 Dial Mini，也可指定其他名称。默认 FD01 无响应写入，必要时加 `--write-with-response`。未知通知会打印长度和完整十六进制数据。默认双击窗口 300 ms，长按 500 ms，可用 `--double-ms` 和 `--long-ms` 调整。最后一次松手后留出双击窗口。加 `--no-tx` 可停发心跳，BLE 仍需订阅通知。

[上游 Command::Heartbeat](https://docs.rs/crate/ulanzi-d100h-protocol/0.1.0/source/src/lib.rs) 的请求为 `06 01 23 00 01`，回复为 `06 01 23 10 01`。BLE 按上游处理前 16 字节，末 4 字节原样保留。USB 按抓包扩展为 64 字节载荷，前置 00。USB 主动接管已实测通过，30 秒发送 30 帧、收到 78 帧、无无效帧。BLE 按地址只读直连成功，电量 100%，FD00 订阅及退订成功，3 秒内无通知。BLE 主动接管仍待实测。
