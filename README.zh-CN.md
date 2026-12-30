[English](README.md) | [简体中文](README.zh-CN.md)

# Dial Studio

为 **Ulanzi D100N（Dial Mini）** 开发的轻量级非官方 Windows 配套应用，采用 Tauri v2、Rust、React 和 TypeScript 构建。

## 核心特性

- **轻量运行**。[v0.1.1](docs/release-notes-v0.1.1.md) 的 NSIS 安装包约 2.1 MB，独立绿色版约 9.4 MB，无需 Qt6 或多个独立常驻服务。
- **有线优先**。USB HID（`MI_03`）与 Windows WinRT 直连 BLE 自动切换，实时显示电量。
- **不抢焦点**。借鉴 Logi Actions Ring 的八球悬浮轮盘，即时模式下额外等待 0 ms，配合 260 ms 弹性弹出动画，键盘焦点留在当前工作软件。
- **可视化配置**。Logi Options+ 风格深色界面，硬件示意图实时联动，支持录制快捷键、设置旋钮 5 个槽位与 POP 3 种手势。
- **按应用切换预设**。跟随前台应用自动切换，支持原生水平和垂直滚动（四方向，每次 1–5 档）、快捷键、媒体控制、文本输入、启动程序和打开网址。
- **托盘常驻**。可选开机静默自启，单实例运行避免冲突。

## Windows x64 安装与上手

1. 从系统托盘彻底退出原版 Ulanzi Studio，并禁用其开机自启，避免争用设备。
2. 确认已安装 Microsoft Edge WebView2 Runtime。从 [GitHub Releases](../../releases) 下载安装包运行，或直接启动绿色版。
3. 插入 USB，或在 Windows 蓝牙设置中配对 Dial Mini。只配对一台时，BLE 设置留空即可自动匹配。多台设备可填写准确名称或地址。
4. 选择预设，点击控件分配动作。默认单击 POP 打开轮盘。关闭配置窗口后应用仍在托盘运行，升级前请从托盘退出。

## 本地开发与构建

准备 Windows x64、Node.js 24、pnpm 11、Rust stable（MSVC）及 Clippy、WebView2 和 Visual Studio Build Tools，勾选“使用 C++ 的桌面开发”和 Windows SDK。从仓库根目录开始，打包前先停止开发服务器。

```powershell
cd app
pnpm install
pnpm tauri dev
pnpm tauri build
pnpm build
node mock-test.mjs
cd src-tauri
cargo test
cargo build
cargo clippy --all-targets -- -D warnings
```

绿色版生成于 `app/src-tauri/target/release/dial-studio.exe`，安装包位于同级的 `bundle/nsis/` 下。CI 也会测试 Rust 探针。协议测试使用内置帧，无需连接设备或准备抓包。

## 目录结构

```text
app/src/                    React 配置界面与悬浮轮盘
app/src-tauri/              Windows 集成、设备通信与动作执行
docs/                       协议研究与版本说明
research/                   抓包工具与独立 Rust 探针
.github/workflows/          Windows 检查与发版工作流
```

## 致谢与许可

感谢 [kriomant/ulanzi-d100h](https://github.com/kriomant/ulanzi-d100h) 与 [ulanzi-d100h-protocol](https://crates.io/crates/ulanzi-d100h-protocol) 社区的协议研究与实现。Dial Studio 为社区独立维护的非官方开源项目，与 Ulanzi 官方无隶属关系，未获官方背书。采用 [MIT 许可证](LICENSE)。
