use super::*;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
pub fn show(app: &AppHandle, toggle: bool) {
    let w = app.get_webview_window("main").unwrap();
    if toggle && w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false) {
        let _ = w.hide();
    } else {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    TrayIconBuilder::with_id("dial")
        .icon(app.default_window_icon().unwrap().clone())
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, e| {
            if matches!(
                e,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } | TrayIconEvent::DoubleClick {
                    button: MouseButton::Left,
                    ..
                }
            ) {
                show(tray.app_handle(), false)
            }
        })
        .on_menu_event(|app, e| {
            let tx = &app.state::<Bus>().0;
            match e.id().as_ref() {
                "main" => show(app, true),
                "exit" => app.exit(0),
                "enable" | "disable" => {
                    let _ = tx.send(Job::Auto(e.id().as_ref() == "enable"));
                }
                id => {
                    if let Some(key) = id.strip_prefix("profile-") {
                        let _ = tx.send(Job::Switch(key.into()));
                    }
                }
            }
        })
        .build(app)?;
    Ok(())
}
pub fn refresh(app: &AppHandle, c: &AppConfig, title: &str) -> tauri::Result<()> {
    let menu = Menu::new(app)?;
    let add = |id: &str, text: &str, enabled| {
        menu.append(&MenuItem::with_id(app, id, text, enabled, None::<&str>)?)
    };
    add("main", "显示 / 隐藏主界面", true)?;
    add("status", title, false)?;
    for p in &c.profiles {
        add(
            &format!("profile-{}", p.id),
            &format!(
                "{} {}",
                if p.id == c.active_profile_id {
                    "✓"
                } else {
                    " "
                },
                p.name
            ),
            true,
        )?;
    }
    if c.settings.auto_switch_enabled {
        add("disable", "关闭应用自动跟随", true)?
    } else {
        add("enable", "开启应用自动跟随", true)?
    }
    add("exit", "退出程序", true)?;
    app.tray_by_id("dial").unwrap().set_menu(Some(menu))
}
