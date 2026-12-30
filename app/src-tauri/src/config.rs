use crate::gesture::Gesture;
use serde::{Deserialize, Serialize};
macro_rules! record {($name:ident {$($(#[$attr:meta])* $k:ident:$t:ty),*})=>{
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
#[serde(rename_all="camelCase")]
pub struct $name {$($(#[$attr])* pub $k:$t),*}
}}
record!(AppConfig{version:u32, active_profile_id:String,settings:Settings,profiles:Vec<Profile>});
record!(Settings {
    auto_switch_enabled: bool,
    #[serde(default)]
    launch_on_startup: bool,
    start_minimized: bool,
    double_click_ms: u64,
    long_press_ms: u64,
    pop_wheel_timeout_ms: u64,
    ble_address: String
});
record!(Profile{id:String,name:String,description:String,color:String,is_default:bool,app_rules:Vec<String>,knob:KnobBindings,pop:PopBindings,pop_wheel:[PopSlot;8]});
record!(KnobBindings {
    ccw: Action,
    cw: Action,
    press: Action,
    hold_ccw: Action,
    hold_cw: Action
});
record!(PopBindings {
    click: Action,
    double_click: Action,
    long_press: Action
});
record!(PopSlot {
    label: String,
    action: Action
});
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub enum MediaCommand {
    VolumeDown,
    VolumeUp,
    Mute,
    Previous,
    Next,
    PlayPause,
    Stop,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub enum ScrollDirection {
    Up,
    Down,
    Left,
    Right,
}
fn default_scroll_step() -> u8 {
    1
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub enum Mode {
    Next,
    Previous,
    Specific,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all_fields = "camelCase")]
pub enum Action {
    None,
    Shortcut {
        keys: Vec<String>,
        label: Option<String>,
    },
    Media {
        command: MediaCommand,
    },
    Scroll {
        direction: ScrollDirection,
        #[serde(default = "default_scroll_step")]
        step: u8,
    },
    OpenTarget {
        target: String,
        args: Option<String>,
    },
    TypeText {
        text: String,
    },
    SwitchProfile {
        mode: Mode,
        profile_id: Option<String>,
    },
    TogglePopWheel,
}
impl Action {
    pub fn validate(&self) -> anyhow::Result<()> {
        if let Self::Scroll { step, .. } = self {
            anyhow::ensure!(
                (1..=5).contains(step),
                "Scroll step must be an integer from 1 to 5"
            );
        }
        Ok(())
    }
}
impl Profile {
    pub fn binding(&self, g: Gesture) -> Action {
        use Gesture::*;
        match g {
            KnobCcw => &self.knob.ccw,
            KnobCw => &self.knob.cw,
            KnobPress => &self.knob.press,
            KnobHoldCcw => &self.knob.hold_ccw,
            KnobHoldCw => &self.knob.hold_cw,
            PopClick => &self.pop.click,
            PopDoubleClick => &self.pop.double_click,
            PopLongPress => &self.pop.long_press,
        }
        .clone()
    }
}
impl AppConfig {
    pub fn defaults() -> Self {
        serde_json::from_str(include_str!("../../src/defaults.json")).unwrap()
    }
    pub fn active(&self) -> &Profile {
        self.profiles
            .iter()
            .find(|p| p.id == self.active_profile_id)
            .unwrap()
    }
    pub fn validate(&self) -> anyhow::Result<()> {
        let mut ids = std::collections::HashSet::new();
        anyhow::ensure!(
            self.version == 1
                && self
                    .profiles
                    .iter()
                    .all(|p| !p.id.trim().is_empty() && ids.insert(&p.id))
                && ids.contains(&self.active_profile_id)
                && self.profiles.iter().filter(|p| p.is_default).count() == 1,
            "Invalid version, profile IDs or default"
        );
        for p in &self.profiles {
            let k = &p.knob;
            for action in [
                &k.ccw,
                &k.cw,
                &k.press,
                &k.hold_ccw,
                &k.hold_cw,
                &p.pop.click,
                &p.pop.double_click,
                &p.pop.long_press,
            ]
            .into_iter()
            .chain(p.pop_wheel.iter().map(|slot| &slot.action))
            {
                action.validate()?;
            }
        }
        let s = &self.settings;
        anyhow::ensure!(
            s.double_click_ms > 0 && s.long_press_ms > 0 && s.pop_wheel_timeout_ms > 0,
            "Invalid timeout"
        );
        Ok(())
    }
}
pub fn write(path: &std::path::Path, c: &AppConfig) -> anyhow::Result<()> {
    use std::{fs, io::Write};
    c.validate()?;
    fs::create_dir_all(path.parent().unwrap())?;
    let tmp = path.with_extension("tmp");
    let mut f = fs::File::create(&tmp)?;
    f.write_all(&serde_json::to_vec_pretty(c)?)?;
    f.sync_all()?;
    drop(f);
    fs::rename(tmp, path)?;
    Ok(())
}
#[test]
fn defaults_roundtrip() {
    let mut c = AppConfig::defaults();
    c.validate().unwrap();
    assert_eq!(c.active().name, "通用工作");
    assert_eq!(c.profiles.len(), 2);
    assert_eq!(
        c,
        serde_json::from_slice(&serde_json::to_vec(&c).unwrap()).unwrap()
    );
    c.profiles.clear();
    assert!(c.validate().is_err())
}

pub fn load(path: &std::path::Path) -> anyhow::Result<AppConfig> {
    use std::fs;
    let mut c: AppConfig = if path.try_exists()? {
        serde_json::from_slice(&fs::read(path)?)?
    } else {
        let c = AppConfig::defaults();
        write(path, &c)?;
        c
    };
    c.validate()?;
    let marker = path.with_file_name(".migrated-pop-zero-delay-v1");
    if !marker.try_exists()? {
        if let Some(p) = c
            .profiles
            .iter_mut()
            .find(|p| p.is_default && p.id == "general")
            && matches!(
                p.pop.double_click,
                Action::SwitchProfile {
                    mode: Mode::Next,
                    profile_id: None
                }
            )
        {
            p.pop.double_click = Action::None;
            write(path, &c)?;
        }
        fs::write(marker, b"1")?;
    }
    Ok(c)
}

#[test]
fn migrate_only_once() {
    let dir = std::env::temp_dir().join(format!(
        "dial-migrate-{}-{}",
        std::process::id(),
        crate::now()
    ));
    let path = dir.join("config.json");
    let mut c = AppConfig::defaults();
    let old = Action::SwitchProfile {
        mode: Mode::Next,
        profile_id: None,
    };
    assert_eq!(c.active().pop.double_click, Action::None);
    c.profiles[0].pop.double_click = old.clone();
    c.profiles[1].pop.double_click = old;
    write(&path, &c).unwrap();
    let mut expected = c.clone();
    expected.profiles[0].pop.double_click = Action::None;
    assert_eq!(load(&path).unwrap(), expected);
    assert_eq!(load(&path).unwrap(), expected);
    write(&path, &c).unwrap();
    assert_eq!(load(&path).unwrap(), c);
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn scroll_config() {
    let mut c = AppConfig::defaults();
    let a: Action = serde_json::from_str(r#"{"type":"Scroll","direction":"Left"}"#).unwrap();
    assert_eq!(
        a,
        Action::Scroll {
            direction: ScrollDirection::Left,
            step: 1
        }
    );
    c.profiles[0].knob.hold_ccw = a;
    for step in [0, 6, 5] {
        c.profiles[0].pop_wheel[7].action = Action::Scroll {
            direction: ScrollDirection::Right,
            step,
        };
        assert_eq!(c.validate().is_ok(), step == 5);
    }
}
