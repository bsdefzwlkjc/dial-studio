use crate::protocol::Event;
#[derive(Debug, PartialEq, Clone, Copy, serde::Serialize)]
pub enum Gesture {
    KnobCcw,
    KnobCw,
    KnobPress,
    KnobHoldCcw,
    KnobHoldCw,
    PopClick,
    PopDoubleClick,
    PopLongPress,
}
pub struct Detector {
    knob: bool,
    pub has_double: bool,
    pub has_long: bool,
    pub wheel_open: bool,
    pub double: u64,
    pub long: u64,
    down: Option<u64>,
    pending: Option<u64>,
    held: bool,
}
impl Detector {
    pub fn new(double_ms: u64, long_ms: u64) -> Self {
        Self {
            knob: false,
            has_double: true,
            has_long: true,
            wheel_open: false,
            double: double_ms,
            long: long_ms,
            down: None,
            pending: None,
            held: false,
        }
    }
    pub fn needs_tick(&self) -> bool {
        self.pending.is_some() || (self.down.is_some() && !self.held && self.has_long)
    }
    pub fn update(&mut self, ms: u64, event: Option<Event>) -> Vec<Gesture> {
        use Gesture::*;
        let mut out = vec![];
        if self.wheel_open {
            self.pending = None;
            self.down = None;
            match event {
                Some(Event::PopPress) => return vec![PopClick],
                Some(Event::KnobPress) => {
                    self.knob = false;
                    return vec![KnobPress];
                }
                _ => {}
            }
        }
        if let Some(start) = self.down {
            if self.has_long && !self.held && ms - start >= self.long {
                if self.pending.take().is_some() {
                    out.push(PopClick)
                }
                self.held = true;
                out.push(PopLongPress);
            }
        } else if self.pending.is_some_and(|t| ms - t >= self.double) {
            self.pending = None;
            out.push(PopClick)
        }
        match event {
            Some(Event::KnobPress) => self.knob = true,
            Some(Event::KnobRelease) if std::mem::take(&mut self.knob) => out.push(KnobPress),
            Some(Event::KnobCcw) => out.push(KnobCcw),
            Some(Event::KnobCw) => out.push(KnobCw),
            Some(Event::KnobHoldCcw) => {
                self.knob = false;
                out.push(KnobHoldCcw)
            }
            Some(Event::KnobHoldCw) => {
                self.knob = false;
                out.push(KnobHoldCw)
            }
            Some(Event::PopPress) if self.down.is_none() => {
                if !self.has_double && !self.has_long {
                    out.push(PopClick);
                    return out;
                }
                self.down = Some(ms);
                self.held = false;
            }
            Some(Event::PopRelease) if self.down.take().is_some() && !self.held => {
                if self.pending.take().is_some() {
                    out.push(PopDoubleClick)
                } else if !self.has_double {
                    out.push(PopClick)
                } else {
                    self.pending = Some(ms)
                }
            }
            _ => (),
        }
        out
    }
}
#[test]
fn suppress() {
    let mut d = Detector::new(280, 500);
    for e in [Event::KnobHoldCcw, Event::KnobHoldCw] {
        d.update(0, Some(Event::KnobPress));
        d.update(1, Some(e));
        assert!(d.update(2, Some(Event::KnobRelease)).is_empty())
    }
    d.update(3, Some(Event::KnobPress));
    assert_eq!(d.update(4, Some(Event::KnobRelease)), [Gesture::KnobPress])
}
#[test]
fn gestures() {
    use Event::*;
    use Gesture::*;
    let mut d = Detector::new(300, 500);
    for t in [0, 500, 680, 1200] {
        d.update(t, Some(PopPress));
        if t == 1200 {
            assert_eq!(d.update(1700, None), [PopLongPress]);
            assert!(d.update(1800, Some(PopRelease)).is_empty());
            break;
        }
        let out = d.update(t + 50, Some(PopRelease));
        if t == 0 {
            assert_eq!(d.update(350, None), [PopClick])
        }
        if t == 680 {
            assert_eq!(out, [PopDoubleClick])
        }
    }
}

#[test]
fn immediate_and_hold() {
    use Event::*;
    let mut d = Detector::new(280, 500);
    d.has_double = false;
    d.has_long = false;
    assert_eq!(d.update(0, Some(PopPress)), [Gesture::PopClick]);
    assert!(d.update(10, Some(PopRelease)).is_empty());
    d.has_long = true;
    assert!(d.update(20, Some(PopPress)).is_empty());
    assert_eq!(d.update(40, Some(PopRelease)), [Gesture::PopClick]);
    assert!(d.update(50, Some(PopPress)).is_empty());
    assert_eq!(d.update(550, None), [Gesture::PopLongPress]);
    assert!(d.update(560, Some(PopRelease)).is_empty());
}
#[test]
fn open_wheel_press_consumes_release() {
    use Event::*;
    for (press, release, g) in [
        (PopPress, PopRelease, Gesture::PopClick),
        (KnobPress, KnobRelease, Gesture::KnobPress),
    ] {
        let mut d = Detector::new(280, 500);
        d.wheel_open = true;
        assert_eq!(d.update(0, Some(press)), [g]);
        d.wheel_open = false;
        assert!(d.update(600, Some(release)).is_empty());
        assert!(d.update(900, None).is_empty());
    }
}
