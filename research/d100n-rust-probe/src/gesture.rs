use crate::protocol::Event;
#[derive(Debug, PartialEq)]
pub enum Gesture {
    PopClick,
    PopDoubleClick,
    PopLongPress,
}
pub struct Detector {
    double: u64,
    long: u64,
    down: Option<u64>,
    pending: Option<u64>,
    held: bool,
}
impl Detector {
    pub fn new(double_ms: u64, long_ms: u64) -> Self {
        Self {
            double: double_ms,
            long: long_ms,
            down: None,
            pending: None,
            held: false,
        }
    }
    pub fn update(&mut self, ms: u64, event: Option<Event>) -> Vec<Gesture> {
        use Gesture::*;
        let mut out = vec![];
        if let Some(start) = self.down {
            if !self.held && ms - start >= self.long {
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
            Some(Event::PopPress) if self.down.is_none() => {
                self.down = Some(ms);
                self.held = false;
            }
            Some(Event::PopRelease) if self.down.take().is_some() && !self.held => {
                if self.pending.take().is_some() {
                    out.push(PopDoubleClick)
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
