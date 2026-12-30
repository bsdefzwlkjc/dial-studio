#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod actions;
mod ble;
mod config;
mod device;
mod foreground;
mod gesture;
mod pop_wheel;
mod protocol;
mod startup;
mod tray;
use config::*;
use gesture::Gesture;
use serde::Serialize;
use std::{
    collections::VecDeque,
    path::PathBuf,
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager, State};
type Shared = Arc<Mutex<Runtime>>;
type Reply<T> = Result<T, String>;
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Status {
    connected: bool,
    channel: String,
    battery_pct: Option<u8>,
    original_app_running: bool,
    foreground: Option<foreground::RunningApp>,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Log {
    timestamp: u64,
    channel: String,
    gesture: String,
    profile_name: String,
    action_label: String,
    success: bool,
    result: String,
}
struct Runtime {
    config: AppConfig,
    path: PathBuf,
    status: Status,
    events: VecDeque<Log>,
    pop: pop_wheel::Wheel,
    hwnd: isize,
    app: AppHandle,
}
enum Job {
    Input(String, Gesture, u64),
    Slot(usize),
    Action(Action),
    Toggle,
    Close,
    Switch(String),
    Auto(bool),
}
struct Bus(mpsc::Sender<Job>);
fn label(a: &Action) -> String {
    match a {
        Action::None => "未绑定".into(),
        Action::Shortcut { keys, label } => label.clone().unwrap_or_else(|| keys.join("+")),
        Action::Media { command } => format!("{command:?}"),
        Action::Scroll { direction, step } => {
            let name = match direction {
                ScrollDirection::Up => "向上滚动",
                ScrollDirection::Down => "向下滚动",
                ScrollDirection::Left => "向左滚动",
                ScrollDirection::Right => "向右滚动",
            };
            if *step > 1 {
                format!("{name} ×{step}")
            } else {
                name.into()
            }
        }
        Action::OpenTarget { target, .. } => target.clone(),
        Action::TypeText { .. } => "输入文本".into(),
        Action::SwitchProfile { .. } => "切换预设".into(),
        Action::TogglePopWheel => "切换轮盘".into(),
    }
}
impl Runtime {
    fn status(&self) {
        let _ = self.app.emit("device:status", &self.status);
    }
    fn save(&mut self, c: AppConfig) -> anyhow::Result<()> {
        let old = self.config.settings.launch_on_startup;
        let changed = old != c.settings.launch_on_startup;
        if changed {
            startup::set(!old)?;
        }
        if let Err(err) = config::write(&self.path, &c) {
            if changed {
                startup::set(old)?;
            }
            return Err(err);
        }
        self.config = c;
        let _ = self.app.emit("config:changed", &self.config);
        Ok(())
    }
    fn switch(&mut self, id: String) -> anyhow::Result<()> {
        let mut c = self.config.clone();
        c.active_profile_id = id;
        self.save(c)
    }
    fn action(&mut self, a: &Action) -> anyhow::Result<bool> {
        match a {
            Action::TogglePopWheel => self.wheel(!self.pop.open)?,
            Action::SwitchProfile { mode, profile_id } => {
                let p = &self.config.profiles;
                let i = p
                    .iter()
                    .position(|x| x.id == self.config.active_profile_id)
                    .unwrap();
                let id = match mode {
                    Mode::Specific => profile_id
                        .clone()
                        .ok_or_else(|| anyhow::anyhow!("Missing profileId"))?,
                    Mode::Next => p[(i + 1) % p.len()].id.clone(),
                    Mode::Previous => p[(i + p.len() - 1) % p.len()].id.clone(),
                };
                self.switch(id)?
            }
            _ => return Ok(false),
        }
        Ok(true)
    }
}
fn process(state: &Shared, j: Job) -> anyhow::Result<()> {
    let mut s = state.lock().unwrap();
    let profile_name = s.config.active().name.clone();
    let (channel, gesture, timestamp, pair) = match j {
        Job::Input(ch, g, t) => (ch, format!("{g:?}"), t, s.route(g)),
        Job::Slot(i) => ("UI".into(), "PopSlot".into(), now(), s.slot(i)),
        Job::Action(a) => (
            "UI".into(),
            "Test".into(),
            now(),
            Ok((a.clone(), label(&a))),
        ),
        Job::Toggle => {
            let v = !s.pop.open;
            return s.wheel(v);
        }
        Job::Close => return s.wheel(false),
        Job::Switch(id) => return s.switch(id),
        Job::Auto(v) => {
            let mut c = s.config.clone();
            c.settings.auto_switch_enabled = v;
            return s.save(c);
        }
    };
    let (action_label, r) = match pair {
        Ok((a, l)) => {
            let internal = s.action(&a);
            drop(s);
            (
                l,
                internal.and_then(|handled| if handled { Ok(()) } else { actions::run(&a) }),
            )
        }
        Err(e) => {
            drop(s);
            ("轮盘".into(), Err(e))
        }
    };
    let log = Log {
        timestamp,
        channel,
        gesture,
        profile_name,
        action_label,
        success: r.is_ok(),
        result: r
            .err()
            .map(|e| e.to_string())
            .unwrap_or_else(|| "OK".into()),
    };
    let mut s = state.lock().unwrap();
    if s.events.len() == 50 {
        s.events.pop_front();
    }
    s.events.push_back(log.clone());
    let _ = s.app.emit("device:event", log);
    Ok(())
}
#[tauri::command(async)]
fn get_config(s: State<Shared>) -> AppConfig {
    s.lock().unwrap().config.clone()
}
#[tauri::command(async)]
fn save_config(s: State<Shared>, config: AppConfig) -> Reply<()> {
    s.lock().unwrap().save(config).map_err(|e| e.to_string())
}
#[tauri::command(async)]
fn switch_profile(s: State<Shared>, profile_id: String) -> Reply<()> {
    s.lock()
        .unwrap()
        .switch(profile_id)
        .map_err(|e| e.to_string())
}
#[tauri::command(async)]
fn get_device_status(s: State<Shared>) -> Status {
    s.lock().unwrap().status.clone()
}
#[tauri::command(async)]
fn get_recent_events(s: State<Shared>) -> VecDeque<Log> {
    s.lock().unwrap().events.clone()
}
#[tauri::command(async)]
fn get_pop_state(s: State<Shared>) -> pop_wheel::Wheel {
    s.lock().unwrap().pop.clone()
}
fn queue(bus: State<Bus>, job: Job) -> Reply<()> {
    bus.0.send(job).map_err(|e| e.to_string())
}
#[tauri::command(async)]
fn toggle_pop_wheel(bus: State<Bus>) -> Reply<()> {
    queue(bus, Job::Toggle)
}
#[tauri::command(async)]
fn close_pop_wheel(bus: State<Bus>) -> Reply<()> {
    queue(bus, Job::Close)
}
#[tauri::command(async)]
fn select_pop_slot(bus: State<Bus>, index: usize) -> Reply<()> {
    if index >= 8 {
        return Err("Invalid slot".into());
    }
    queue(bus, Job::Slot(index))
}
#[tauri::command(async)]
fn execute_action(bus: State<Bus>, action: Action) -> Reply<()> {
    action.validate().map_err(|e| e.to_string())?;
    queue(bus, Job::Action(action))
}
fn watch(state: Shared) {
    let mut previous = None;
    let mut last_menu = String::new();
    loop {
        thread::sleep(Duration::from_millis(100));
        let fg = foreground::current();
        let mut s = state.lock().unwrap();
        if s.pop.open
            && s.pop.changed.is_some_and(|t| {
                t.elapsed().as_millis() >= s.config.settings.pop_wheel_timeout_ms as u128
            })
        {
            let _ = s.wheel(false);
        }
        if fg.is_some() && fg != s.status.foreground {
            s.status.foreground = fg;
            s.status()
        }
        let c = &s.config;
        let rules = (
            c.settings.auto_switch_enabled,
            s.status.foreground.as_ref().map(|a| a.exe_name.clone()),
            c.profiles
                .iter()
                .map(|p| (p.id.clone(), p.is_default, p.app_rules.clone()))
                .collect::<Vec<_>>(),
        );
        if previous.as_ref() != Some(&rules) {
            let target = rules
                .1
                .as_ref()
                .filter(|_| rules.0)
                .and_then(|exe| {
                    c.profiles
                        .iter()
                        .find(|p| p.app_rules.iter().any(|r| r.eq_ignore_ascii_case(exe)))
                        .or_else(|| c.profiles.iter().find(|p| p.is_default))
                })
                .map(|p| p.id.clone());
            previous = Some(rules);
            if let Some(id) = target
                && id != s.config.active_profile_id
            {
                let _ = s.switch(id);
            }
        }
        let title = format!(
            "{} · {}",
            if s.status.original_app_running {
                "请退出 UlanziDeck"
            } else {
                &s.status.channel
            },
            s.config.active().name
        );
        let key = format!(
            "{title} {:?} {} {}",
            s.config
                .profiles
                .iter()
                .map(|p| (&p.id, &p.name))
                .collect::<Vec<_>>(),
            s.config.active_profile_id,
            s.config.settings.auto_switch_enabled
        );
        if key != last_menu {
            let app = s.app.clone();
            let c = s.config.clone();
            drop(s);
            if tray::refresh(&app, &c, &title).is_ok() {
                last_menu = key;
            }
        }
    }
}
fn main() {
    let Some(event) = startup::primary().expect("Cannot create instance event") else {
        return;
    };
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            switch_profile,
            get_device_status,
            get_recent_events,
            get_pop_state,
            toggle_pop_wheel,
            close_pop_wheel,
            select_pop_slot,
            execute_action,
            foreground::list_running_apps
        ])
        .on_window_event(|w, e| {
            if w.label() == "main"
                && let tauri::WindowEvent::CloseRequested { api, .. } = e
            {
                api.prevent_close();
                let _ = w.hide();
            }
        })
        .setup(move |app| {
            let path = app.path().app_config_dir()?.join("config.json");
            let mut config = config::load(&path)?;
            if let Ok(enabled) = startup::enabled()
                && config.settings.launch_on_startup != enabled
            {
                config.settings.launch_on_startup = enabled;
                config::write(&path, &config)?;
            }
            startup::listen(event, app.handle().clone());
            if !config.settings.start_minimized
                && !std::env::args_os().any(|arg| arg == "--autostart")
            {
                app.get_webview_window("main").unwrap().show()?
            }
            let state = Arc::new(Mutex::new(Runtime {
                config,
                path,
                status: Status {
                    connected: false,
                    channel: "Offline".into(),
                    battery_pct: None,
                    original_app_running: foreground::original(),
                    foreground: None,
                },
                events: VecDeque::new(),
                pop: Default::default(),
                hwnd: pop_wheel::prepare(app.handle())?,
                app: app.handle().clone(),
            }));
            let (tx, rx) = mpsc::channel();
            app.manage(state.clone());
            app.manage(Bus(tx.clone()));
            tray::init(app.handle())?;
            let worker = state.clone();
            thread::spawn(move || {
                for j in rx {
                    if let Err(e) = process(&worker, j) {
                        eprintln!("{e}")
                    }
                }
            });
            device::start(state.clone(), tx);
            thread::spawn(move || watch(state));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Dial Studio failed")
}

#[test]
fn scroll_labels() {
    use ScrollDirection::*;
    for (direction, step, expected) in [
        (Up, 1, "向上滚动"),
        (Down, 1, "向下滚动"),
        (Left, 1, "向左滚动"),
        (Right, 3, "向右滚动 ×3"),
    ] {
        assert_eq!(label(&Action::Scroll { direction, step }), expected);
    }
}
