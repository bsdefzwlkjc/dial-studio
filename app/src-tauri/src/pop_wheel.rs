use super::*;
use windows::Win32::{Foundation::*, Graphics::Gdi::*, UI::WindowsAndMessaging::*};
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Wheel {
    pub open: bool,
    pub selected_index: usize,
    #[serde(skip)]
    pub changed: Option<Instant>,
}
fn step(i: usize, cw: bool) -> usize {
    (i + if cw { 1 } else { 7 }) % 8
}
#[test]
fn wraps() {
    assert_eq!(step(0, false), 7);
    assert_eq!(step(7, true), 0)
}
pub fn prepare(app: &AppHandle) -> anyhow::Result<isize> {
    let w = app.get_webview_window("pop-wheel").unwrap();
    w.set_focusable(false)?;
    let h = HWND(w.hwnd()?.0);
    unsafe {
        let style = GetWindowLongPtrW(h, GWL_EXSTYLE);
        SetWindowLongPtrW(
            h,
            GWL_EXSTYLE,
            style | (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST).0 as isize,
        );
        SetWindowPos(
            h,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        )?;
    }
    Ok(h.0 as isize)
}
impl Runtime {
    pub fn wheel(&mut self, open: bool) -> anyhow::Result<()> {
        let h = HWND(self.hwnd as _);
        unsafe {
            if open {
                let mut pt = POINT::default();
                GetCursorPos(&mut pt)?;
                let mut info = MONITORINFO {
                    cbSize: size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };
                GetMonitorInfoW(MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST), &mut info).ok()?;
                let b = info.rcWork;

                let mut r = RECT::default();
                GetWindowRect(h, &mut r)?;
                let (w, t) = (r.right - r.left, r.bottom - r.top);
                let x = (pt.x - w / 2).clamp(b.left, (b.right - w).max(b.left));
                let y = (pt.y - t / 2).clamp(b.top, (b.bottom - t).max(b.top));
                self.pop.open = true;
                self.pop.selected_index = 0;
                self.publish();
                if let Err(err) = SetWindowPos(
                    h,
                    Some(HWND_TOPMOST),
                    x,
                    y,
                    0,
                    0,
                    SWP_NOACTIVATE | SWP_NOSIZE | SWP_SHOWWINDOW,
                ) {
                    self.pop.open = false;
                    self.publish();
                    return Err(err.into());
                }
                return Ok(());
            }
            let _ = ShowWindow(h, SW_HIDE);
        }
        self.pop.open = false;
        self.pop.selected_index = 0;
        self.publish();
        Ok(())
    }
    fn publish(&mut self) {
        self.pop.changed = Some(Instant::now());
        let _ = self.app.emit("pop:state", &self.pop);
    }
    pub fn route(&mut self, g: Gesture) -> anyhow::Result<(Action, String)> {
        use Gesture::*;
        if !self.pop.open {
            let a = self.config.active().binding(g);
            return Ok((a.clone(), label(&a)));
        }
        let text = match g {
            KnobCw | KnobCcw => {
                self.pop.selected_index = step(self.pop.selected_index, g == KnobCw);
                self.publish();
                "选择槽位"
            }
            KnobPress => return self.slot(self.pop.selected_index),
            PopClick => {
                self.wheel(false)?;
                "关闭轮盘"
            }
            _ => "轮盘已拦截",
        };
        Ok((Action::None, text.into()))
    }
    pub fn slot(&mut self, i: usize) -> anyhow::Result<(Action, String)> {
        anyhow::ensure!(self.pop.open && i < 8, "Invalid wheel selection");
        let s = self.config.active().pop_wheel[i].clone();
        self.wheel(false)?;
        Ok((s.action, s.label))
    }
}
