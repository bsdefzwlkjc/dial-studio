use anyhow::{Context, Result, ensure};
use clap::{Args, Parser};
use d100n_rust_probe::{gesture::Detector, protocol::*};
mod ble;
use std::{process::Command, time::Instant};
#[derive(Parser)]
enum Cli {
    UsbTakeover(Options),
    BleTakeover {
        #[command(flatten)]
        opts: Options,
        #[arg(long, default_value = "Dial Mini")]
        address: String,
        #[arg(long)]
        write_with_response: bool,
    },
}
#[derive(Args)]
struct Options {
    #[arg(long,default_value_t=30,value_parser=clap::value_parser!(u64).range(1..))]
    seconds: u64,
    #[arg(long)]
    no_tx: bool,
    #[arg(long,default_value_t=1000,value_parser=clap::value_parser!(u64).range(1..))]
    heartbeat_ms: u64,
    #[arg(long, default_value_t = 300)]
    double_ms: u64,
    #[arg(long, default_value_t = 500)]
    long_ms: u64,
}
fn check(no_tx: bool) -> Result<()> {
    let r = Command::new("tasklist.exe")
        .args(["/FI", "IMAGENAME eq UlanziDeck.exe", "/FO", "CSV", "/NH"])
        .output()?;
    ensure!(r.status.success(), "tasklist failed");
    if String::from_utf8_lossy(&r.stdout)
        .to_ascii_lowercase()
        .contains("ulanzideck.exe")
    {
        eprintln!("UlanziDeck.exe running. Exit Studio before active takeover.");
        ensure!(no_tx, "heartbeat disabled due to running Studio");
    }
    Ok(())
}
struct StreamLog {
    start: Instant,
    d: Detector,
    tx: u64,
    rx: u64,
    bad: u64,
    gestures: u64,
    next: u128,
}
impl StreamLog {
    fn new(o: &Options) -> Self {
        Self {
            start: Instant::now(),
            d: Detector::new(o.double_ms, o.long_ms),
            tx: 0,
            rx: 0,
            bad: 0,
            gestures: 0,
            next: 0,
        }
    }
    fn due(&mut self, o: &Options) -> bool {
        let now = self.start.elapsed().as_millis();
        if !o.no_tx && now >= self.next {
            self.next = now + o.heartbeat_ms as u128;
            true
        } else {
            false
        }
    }
    fn update(&mut self, frame: Option<Option<[u8; 64]>>) {
        let ms = self.start.elapsed().as_millis() as u64;
        let e = frame.flatten().map(classify);
        if let Some(event) = e {
            self.rx += 1;
            println!("{ms:6} ms {event:?}");
        } else if frame.is_some() {
            self.bad += 1;
            eprintln!("invalid frame length or ID")
        }
        for g in self.d.update(ms, e) {
            self.gestures += 1;
            println!("{ms:6} ms {g:?}")
        }
    }
}
impl Drop for StreamLog {
    fn drop(&mut self) {
        println!(
            "elapsed={}ms tx={} rx={} invalid={} gestures={}",
            self.start.elapsed().as_millis(),
            self.tx,
            self.rx,
            self.bad,
            self.gestures
        )
    }
}
fn usb(o: Options) -> Result<()> {
    check(o.no_tx)?;
    let api = hidapi::HidApi::new()?;
    let info = api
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
        .context("D100N MI_03 unavailable")?;
    let dev = info.open_device(&api)?;
    println!("MI_03 open, no_tx={}", o.no_tx);
    let mut s = StreamLog::new(&o);
    let mut buf = [0; 65];
    while s.start.elapsed().as_secs() < o.seconds {
        if s.due(&o) {
            ensure!(dev.write(&usb_heartbeat())? == 65, "short HID write");
            s.tx += 1;
        }
        let n = dev.read_timeout(&mut buf, 10)?;
        s.update((n > 0).then(|| usb_decode(&buf[..n])));
    }
    Ok(())
}
fn main() -> Result<()> {
    match Cli::parse() {
        Cli::UsbTakeover(o) => usb(o),
        Cli::BleTakeover {
            opts,
            address,
            write_with_response,
        } => ble::run(opts, address, write_with_response),
    }
}
