[English](README.md) | [简体中文](README.zh-CN.md)

# Dial Studio

A lightweight, unofficial Windows companion for **Ulanzi D100N (Dial Mini)** built with Tauri v2, Rust, React and TypeScript.

## Features

- **Small footprint.** The [v0.1.1](docs/release-notes-v0.1.1.md) NSIS installer is about 2.1 MB and the portable executable about 9.4 MB. No Qt6 stack or separate background services are required.
- **USB first.** Switch automatically between USB HID (`MI_03`) and direct WinRT Bluetooth LE, with live battery status.
- **Keep your focus.** The eight-button overlay takes inspiration from Logi Actions Ring. It opens with 0 ms added delay in immediate mode and a 260 ms spring animation while your working app keeps keyboard focus.
- **Configure visually.** A Logi Options+–inspired dark interface highlights controls on the device diagram as you edit five dial bindings and three POP gestures. Record shortcuts directly.
- **Per-app profiles.** Switch presets with the foreground app. Bind native vertical or horizontal scrolling in four directions (1–5 steps), shortcuts, media controls, text, programs or URLs.
- **Stay in the tray.** Optional silent launch at sign-in and single-instance protection.

## Get started on Windows x64

1. Exit Ulanzi Studio from its tray menu and disable its startup entry to avoid competing for the dial.
2. Install Microsoft Edge WebView2 Runtime if missing. From [GitHub Releases](../../releases), run the NSIS installer or launch the portable executable.
3. Connect via USB or pair Dial Mini in Windows Bluetooth settings. Leave the BLE field empty for a single paired dial. With multiple devices, specify the exact name or address.
4. Select a profile and click a control to assign an action. By default, press POP to open the ring. Closing the settings window leaves the app running. Exit from the tray before upgrading.

## Development

Use Windows x64, Node.js 24, pnpm 11, stable Rust (MSVC) with Clippy, WebView2 and Visual Studio Build Tools with Desktop development with C++ and the Windows SDK. Start in the repository root. Stop the development server before packaging.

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

The portable binary is `app/src-tauri/target/release/dial-studio.exe`. The installer is under `bundle/nsis/` beside it. CI also tests the Rust probe. Tests use built-in frames and require no device or capture files.

## Repository

```text
app/src/                    React configuration UI and overlay
app/src-tauri/              Windows integration, device I/O and actions
docs/                       Protocol notes and release history (Chinese)
research/                   Capture tools and standalone Rust probe
.github/workflows/          Windows checks and release packaging
```

## Credits and license

Thanks to [kriomant/ulanzi-d100h](https://github.com/kriomant/ulanzi-d100h) and [ulanzi-d100h-protocol](https://crates.io/crates/ulanzi-d100h-protocol) for their protocol work. Dial Studio is an independent community project, unaffiliated with and not endorsed by Ulanzi. [MIT License](LICENSE).
