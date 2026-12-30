use crate::config::*;
use anyhow::{Result, bail, ensure};
use windows::{
    Win32::UI::{
        Input::KeyboardAndMouse::*, Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL,
    },
    core::{HSTRING, PCWSTR},
};
pub fn key(s: &str) -> Result<u16> {
    let name = s.to_ascii_uppercase();
    Ok(match name.as_str() {
        "CTRL" | "CONTROL" => 17,
        "SHIFT" => 16,
        "ALT" => 18,
        "WIN" | "META" => 91,
        "ENTER" => 13,
        "TAB" => 9,
        "ESC" | "ESCAPE" => 27,
        "BACKSPACE" => 8,
        "SPACE" => 32,
        "DELETE" => 46,
        "INSERT" => 45,
        "HOME" => 36,
        "END" => 35,
        "PAGEUP" => 33,
        "PAGEDOWN" => 34,
        "LEFT" => 37,
        "UP" => 38,
        "RIGHT" => 39,
        "DOWN" => 40,
        "PRINTSCREEN" => 44,
        "CAPSLOCK" => 20,
        "MUTE" | "VOLUMEMUTE" => 173,
        "VOLUMEDOWN" => 174,
        "VOLUMEUP" => 175,
        "NEXT" => 176,
        "PREVIOUS" => 177,
        "STOP" => 178,
        "PLAYPAUSE" => 179,
        "/" => 191,
        "BACKQUOTE" | "`" => 192,
        "-" => 189,
        "=" => 187,
        "." => 190,
        "," => 188,
        "[" => 219,
        "]" => 221,
        ";" => 186,
        "'" => 222,
        "\\" => 220,
        _ if name.len() == 1 && name.as_bytes()[0].is_ascii_alphanumeric() => {
            name.as_bytes()[0] as u16
        }
        _ if let Some(n) = name
            .strip_prefix('F')
            .and_then(|s| s.parse::<u16>().ok())
            .filter(|n| (1..=24).contains(n)) =>
        {
            111 + n
        }
        _ => bail!("Unknown key {s}"),
    })
}
fn input(code: u16, unicode: bool, up: bool) -> INPUT {
    let mut flags = if unicode {
        KEYEVENTF_UNICODE
    } else if matches!(code,33..=40|44..=46|91|173..=179) {
        KEYEVENTF_EXTENDEDKEY
    } else {
        Default::default()
    };
    if up {
        flags |= KEYEVENTF_KEYUP
    }
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(if unicode { 0 } else { code }),
                wScan: if unicode { code } else { 0 },
                dwFlags: flags,
                ..Default::default()
            },
        },
    }
}
fn scroll_input(direction: &ScrollDirection, step: u8) -> INPUT {
    use ScrollDirection::*;
    let delta = 120 * i32::from(step);
    let (dw_flags, data) = match direction {
        Up => (MOUSEEVENTF_WHEEL, delta),
        Down => (MOUSEEVENTF_WHEEL, -delta),
        Right => (MOUSEEVENTF_HWHEEL, delta),
        Left => (MOUSEEVENTF_HWHEEL, -delta),
    };
    INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dwFlags: dw_flags,
                mouseData: data as u32,
                ..Default::default()
            },
        },
    }
}
fn send(v: &[INPUT]) -> Result<()> {
    ensure!(
        !v.is_empty() && unsafe { SendInput(v, size_of::<INPUT>() as i32) } == v.len() as u32,
        "SendInput failed"
    );
    Ok(())
}
fn chord(keys: &[u16]) -> Result<()> {
    let v: Vec<_> = keys
        .iter()
        .map(|&k| input(k, false, false))
        .chain(keys.iter().rev().map(|&k| input(k, false, true)))
        .collect();
    send(&v)
}
pub fn run(a: &Action) -> Result<()> {
    match a {
        Action::None => Ok(()),
        Action::Shortcut { keys, .. } => {
            chord(&keys.iter().map(|k| key(k)).collect::<Result<Vec<_>>>()?)
        }
        Action::Media { command } => chord(&[key(&format!("{command:?}"))?]),
        Action::Scroll { direction, step } => send(&[scroll_input(direction, *step)]),
        Action::TypeText { text } => {
            for chunk in text
                .encode_utf16()
                .flat_map(|k| [input(k, true, false), input(k, true, true)])
                .collect::<Vec<_>>()
                .chunks(512)
            {
                send(chunk)?
            }
            Ok(())
        }
        Action::OpenTarget { target, args } => {
            ensure!(!target.trim().is_empty(), "Empty target");
            let r = unsafe {
                ShellExecuteW(
                    None,
                    windows::core::w!("open"),
                    &HSTRING::from(target),
                    &HSTRING::from(args.as_deref().unwrap_or_default()),
                    PCWSTR::null(),
                    SW_SHOWNORMAL,
                )
            };
            ensure!(r.0 as isize > 32, "ShellExecuteW failed {:?}", r.0);
            Ok(())
        }
        _ => bail!("Internal action"),
    }
}
#[test]
fn keys() {
    assert_eq!(key("ctrl").unwrap(), 17);
    assert_eq!(key("F24").unwrap(), 135);
    assert!(key("F25").is_err());
    for p in AppConfig::defaults().profiles {
        for s in p.pop_wheel {
            if let Action::Shortcut { keys, .. } = s.action {
                for k in keys {
                    key(&k).unwrap();
                }
            }
        }
    }
}

#[test]
fn scroll_events() {
    use ScrollDirection::*;
    for (direction, flags, data) in [
        (Up, MOUSEEVENTF_WHEEL, 360),
        (Down, MOUSEEVENTF_WHEEL, -360),
        (Right, MOUSEEVENTF_HWHEEL, 360),
        (Left, MOUSEEVENTF_HWHEEL, -360),
    ] {
        let event = scroll_input(&direction, 3);
        assert_eq!(event.r#type, INPUT_MOUSE);
        // scroll_input initializes the mouse member of the INPUT union.
        let mouse = unsafe { event.Anonymous.mi };
        assert_eq!(mouse.dwFlags, flags);
        assert_eq!(mouse.mouseData as i32, data);
    }
}
