use std::collections::BTreeMap;
use windows::{
    Win32::{
        Foundation::*,
        System::{Diagnostics::ToolHelp::*, Threading::*},
        UI::WindowsAndMessaging::*,
    },
    core::PWSTR,
};
#[derive(Clone, serde::Serialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RunningApp {
    pub exe_name: String,
    pub window_title: String,
}
pub fn original() -> bool {
    unsafe {
        let Ok(h) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return true;
        };
        let mut e = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut ok = Process32FirstW(h, &mut e).is_ok();
        let mut found = !ok;
        while ok {
            if String::from_utf16_lossy(&e.szExeFile)
                .trim_end_matches('\0')
                .eq_ignore_ascii_case("UlanziDeck.exe")
            {
                found = true;
                break;
            }
            ok = Process32NextW(h, &mut e).is_ok()
        }
        let _ = CloseHandle(h);
        found
    }
}
fn inspect(h: HWND) -> Option<RunningApp> {
    unsafe {
        let mut pid = 0;
        GetWindowThreadProcessId(h, Some(&mut pid));
        if pid == std::process::id() || pid == 0 {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut path = [0; 2048];
        let mut len = path.len() as u32;
        let result = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(path.as_mut_ptr()),
            &mut len,
        );
        let _ = CloseHandle(handle);
        result.ok()?;
        let mut title = [0; 512];
        let n = GetWindowTextW(h, &mut title);
        Some(RunningApp {
            exe_name: String::from_utf16_lossy(&path[..len as usize])
                .rsplit('\\')
                .next()?
                .into(),
            window_title: String::from_utf16_lossy(&title[..n as usize]),
        })
    }
}
pub fn current() -> Option<RunningApp> {
    inspect(unsafe { GetForegroundWindow() })
}
type Apps = BTreeMap<String, RunningApp>;
unsafe extern "system" fn collect(h: HWND, p: LPARAM) -> windows::core::BOOL {
    unsafe {
        if IsWindowVisible(h).as_bool()
            && let Some(a) = inspect(h)
        {
            let map = &mut *(p.0 as *mut Apps);
            let entry = map.entry(a.exe_name.to_lowercase()).or_default();
            if entry.window_title.is_empty() {
                *entry = a
            }
        }
    }
    true.into()
}
#[tauri::command(async)]
pub fn list_running_apps() -> Vec<RunningApp> {
    let mut apps = Apps::new();
    unsafe {
        let _ = EnumWindows(Some(collect), LPARAM(&mut apps as *mut _ as isize));
    }
    apps.into_values().collect()
}
