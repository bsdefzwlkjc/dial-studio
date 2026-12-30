use super::*;
use crate::protocol::*;
use anyhow::{Context, Result, ensure};
use std::sync::atomic::{AtomicU64, Ordering::SeqCst};
pub struct Link {
    epoch: AtomicU64,
    state: Shared,
    tx: mpsc::Sender<Job>,
}
impl Link {
    pub fn valid(&self, n: u64) -> bool {
        self.epoch.load(SeqCst) == n
    }
    fn change(&self, channel: &str, original: bool) -> u64 {
        let mut s = self.state.lock().unwrap();
        if s.status.channel != channel || s.status.original_app_running != original {
            self.epoch.fetch_add(1, SeqCst);
            s.status.channel = channel.into();
            s.status.original_app_running = original;
            s.status.connected = matches!(channel, "USB" | "BLE");
            s.status.battery_pct = None;
            s.status();
        }
        self.epoch.load(SeqCst)
    }
    pub fn feed(&self, n: u64, d: &mut gesture::Detector, start: Instant, e: Option<Event>) {
        if e.is_none() && !d.needs_tick() {
            return;
        }
        let mut s = self.state.lock().unwrap();
        if !self.valid(n) {
            return;
        }
        if let Some(Event::BatteryReport(b)) = e
            && b <= 100
            && s.status.battery_pct != Some(b)
        {
            s.status.battery_pct = Some(b);
            s.status()
        }
        d.double = s.config.settings.double_click_ms;
        d.long = s.config.settings.long_press_ms;
        let pop = &s.config.active().pop;
        d.has_double = pop.double_click != Action::None;
        d.has_long = pop.long_press != Action::None;
        d.wheel_open = s.pop.open;
        let gestures = d.update(start.elapsed().as_millis() as u64, e);
        if gestures.is_empty() {
            return;
        }
        let channel = s.status.channel.clone();
        drop(s);
        for g in gestures {
            let _ = self.tx.send(Job::Input(channel.clone(), g, now()));
        }
    }
    pub fn target(&self) -> String {
        let v = self
            .state
            .lock()
            .unwrap()
            .config
            .settings
            .ble_address
            .clone();
        if v.trim().is_empty() {
            "Dial Mini".into()
        } else {
            v.trim().into()
        }
    }
    pub fn ready(&self, n: u64) -> Result<u64> {
        let mut s = self.state.lock().unwrap();
        ensure!(self.valid(n), "Cancelled");
        s.status.channel = "BLE".into();
        s.status.connected = true;
        s.status();
        Ok(n)
    }
}
fn usb() -> Result<hidapi::HidDevice> {
    let api = hidapi::HidApi::new()?;
    Ok(api
        .device_list()
        .find(|i| {
            i.vendor_id() == 0xfff1
                && i.product_id() == 0xd2
                && i.usage_page() == 0xfffe
                && i.usage() == 1
                && i.path()
                    .to_string_lossy()
                    .to_ascii_lowercase()
                    .contains("mi_03")
        })
        .context("No USB")?
        .open_device(&api)?)
}
fn wired(link: &Link, dev: hidapi::HidDevice) -> Result<()> {
    let mut buf = [0; 65];
    let mut d = gesture::Detector::new(280, 500);
    let start = Instant::now();
    let mut next = start;
    let mut last = start;
    let n = link.change("USB", false);
    loop {
        if Instant::now() >= next {
            ensure!(!foreground::original(), "Original running");
            ensure!(last.elapsed().as_secs() < 5, "USB timed out");
            ensure!(dev.write(&usb_heartbeat())? == 65, "Short write");
            next = Instant::now() + Duration::from_secs(1)
        }
        let count = dev.read_timeout(&mut buf, 10)?;
        let e = usb_decode(&buf[..count]).map(classify);
        if e == Some(Event::Heartbeat) {
            last = Instant::now()
        }
        link.feed(n, &mut d, start, e);
    }
}
pub fn start(state: Shared, tx: mpsc::Sender<Job>) {
    let link = Arc::new(Link {
        epoch: AtomicU64::new(1),
        state,
        tx,
    });
    let ble = link.clone();
    thread::spawn(move || {
        loop {
            let n = ble.epoch.load(SeqCst);
            let available = {
                let s = ble.state.lock().unwrap();
                s.status.channel == "Offline" && !s.status.original_app_running && ble.valid(n)
            };
            if available && !foreground::original() {
                let _ = crate::ble::run(&ble, n);
                let mut s = ble.state.lock().unwrap();
                if ble.valid(n) && s.status.connected {
                    s.status.channel = "Offline".into();
                    s.status.connected = false;
                    s.status.battery_pct = None;
                    s.status();
                }
            }
            thread::sleep(Duration::from_millis(1500));
        }
    });
    thread::spawn(move || {
        loop {
            if foreground::original() {
                link.change("Offline", true);
            } else if let Ok(dev) = usb() {
                let _ = wired(&link, dev);
                link.change("Offline", foreground::original());
            } else if link.state.lock().unwrap().status.original_app_running {
                link.change("Offline", false);
            }
            thread::sleep(Duration::from_millis(400));
        }
    });
}
