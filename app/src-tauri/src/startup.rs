use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use windows::{
    Win32::{
        Foundation::{ERROR_ALREADY_EXISTS, GetLastError, HANDLE, WAIT_OBJECT_0},
        System::Threading::{CreateEventW, INFINITE, SetEvent, WaitForSingleObject},
    },
    core::w,
};
use winreg::{RegKey, enums::HKEY_CURRENT_USER};

const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const NAME: &str = "Dial Studio";

fn command(path: &std::path::Path) -> String {
    format!(r#""{}" --autostart"#, path.display())
}

pub fn enabled() -> std::io::Result<bool> {
    match RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(RUN)
        .and_then(|key| key.get_value::<String, _>(NAME))
    {
        Ok(value) => Ok(value == command(&std::env::current_exe()?)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(e),
    }
}

pub fn set(enabled: bool) -> std::io::Result<()> {
    let (key, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(RUN)?;
    if enabled {
        key.set_value(NAME, &command(&std::env::current_exe()?))
    } else {
        match key.delete_value(NAME) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            result => result,
        }
    }
}

// An auto-reset event retains a wake request even during WebView initialization.
pub fn primary() -> windows::core::Result<Option<OwnedHandle>> {
    unsafe {
        let raw = CreateEventW(
            None,
            false,
            false,
            w!("Local\\studio.dial.d100n.single_instance"),
        )?;
        let exists = GetLastError() == ERROR_ALREADY_EXISTS;
        let event = OwnedHandle::from_raw_handle(raw.0);
        if exists {
            SetEvent(raw)?;
            return Ok(None);
        }
        Ok(Some(event))
    }
}

pub fn listen(event: OwnedHandle, app: tauri::AppHandle) {
    std::thread::spawn(move || {
        while unsafe { WaitForSingleObject(HANDLE(event.as_raw_handle()), INFINITE) }
            == WAIT_OBJECT_0
        {
            crate::tray::show(&app, false);
        }
    });
}

#[test]
fn quoted_path() {
    assert_eq!(
        command(std::path::Path::new(r"D:\应用\Dial Studio.exe")),
        r#""D:\应用\Dial Studio.exe" --autostart"#
    );
}

#[test]
fn legacy_settings() {
    let mut json = serde_json::to_value(crate::AppConfig::defaults()).unwrap();
    json["settings"]
        .as_object_mut()
        .unwrap()
        .remove("launchOnStartup");
    let config: crate::AppConfig = serde_json::from_value(json).unwrap();
    assert!(!config.settings.launch_on_startup);
    config.validate().unwrap();
}
