use crate::protocol::*;
use crate::{device::Link, foreground, gesture::Detector};
use GattClientCharacteristicConfigurationDescriptorValue as Cccd;
use anyhow::{Context, Result, ensure};
use std::time::Instant;
use std::{sync::mpsc, time::Duration};
use windows::{
    Devices::{
        Bluetooth::{BluetoothCacheMode, BluetoothLEDevice as Device, GenericAttributeProfile::*},
        Enumeration::DeviceInformation,
    },
    Foundation::TypedEventHandler,
    Storage::Streams::{DataReader, DataWriter, IBuffer},
    core::GUID,
};
const MODE: BluetoothCacheMode = BluetoothCacheMode::Uncached;
fn uuid(n: u16) -> GUID {
    GUID::from_u128(((n as u128) << 96) | 0x00001000800000805f9b34fb)
}
fn open(target: &str) -> Result<Device> {
    let mac = target.replace([':', '-'], "");
    if mac.len() == 12 && mac.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Device::FromBluetoothAddressAsync(u64::from_str_radix(&mac, 16)?)?
            .get()
            .context("WinRT address open failed, check pairing and Bluetooth");
    }
    let selector = Device::GetDeviceSelectorFromPairingState(true)?;
    let devices = DeviceInformation::FindAllAsyncAqsFilter(&selector)?.get()?;
    let mut id = None;
    for i in 0..devices.Size()? {
        let d = devices.GetAt(i)?;
        if d.Name()? == target {
            ensure!(id.is_none(), "duplicate paired name, specify address");
            id = Some(d.Id()?);
        }
    }
    Ok(Device::FromIdAsync(&id.context("no exact paired BLE name, specify MAC")?)?.get()?)
}
fn status(op: &str, s: GattCommunicationStatus) -> Result<()> {
    let label = match s.0 {
        0 => "Success",
        1 => "Unreachable",
        2 => "ProtocolError",
        3 => "AccessDenied",
        _ => "Unknown",
    };
    ensure!(
        s == GattCommunicationStatus::Success,
        "{op}: {label} ({})",
        s.0
    );
    Ok(())
}
struct Service(GattDeviceService);
impl Drop for Service {
    fn drop(&mut self) {
        if let Err(e) = self.0.Close() {
            eprintln!("service close {e}")
        }
    }
}
fn service(dev: &Device, n: u16) -> Result<Service> {
    let r = dev
        .GetGattServicesForUuidWithCacheModeAsync(uuid(n), MODE)?
        .get()?;
    status(&format!("service {n:04X}"), r.Status()?)?;
    Ok(Service(
        r.Services()?
            .GetAt(0)
            .with_context(|| format!("missing service {n:04X}"))?,
    ))
}
fn characteristic(s: &Service, n: u16) -> Result<GattCharacteristic> {
    let r =
        s.0.GetCharacteristicsForUuidWithCacheModeAsync(uuid(n), MODE)?
            .get()?;
    status(&format!("characteristic {n:04X}"), r.Status()?)?;
    let c = r
        .Characteristics()?
        .GetAt(0)
        .with_context(|| format!("missing characteristic {n:04X}"))?;
    Ok(c)
}
fn bytes(b: IBuffer) -> windows::core::Result<Vec<u8>> {
    let mut data = vec![0; b.Length()? as usize];
    DataReader::FromBuffer(&b)?.ReadBytes(&mut data)?;
    Ok(data)
}
fn decode(data: &[u8]) -> Option<[u8; 64]> {
    let p = match data.len() {
        20 => ble_decode(data),
        64 => usb_decode(data),
        _ => None,
    };
    if matches!(p.map(classify), None | Some(Event::Unknown(_))) {
        eprintln!("FD00 len={} hex={data:02X?}", data.len());
    }
    p
}
fn notify(c: &GattCharacteristic, v: Cccd) -> Result<()> {
    status(
        if v == Cccd::Notify {
            "FD00 Notify"
        } else {
            "FD00 unsubscribe"
        },
        c.WriteClientCharacteristicConfigurationDescriptorAsync(v)?
            .get()?,
    )
}
fn session(dev: &Device, link: &Link, n: u64, target: &str) -> Result<()> {
    let vendor = service(dev, 0x2013).context("2013 uncached discovery")?;
    let rx = characteristic(&vendor, 0xfd00)?;
    let tx = characteristic(&vendor, 0xfd01)?;
    let (sender, receiver) = mpsc::channel();
    let handler =
        TypedEventHandler::<GattCharacteristic, GattValueChangedEventArgs>::new(move |_, args| {
            if let Some(a) = args.as_ref() {
                let _ = sender.send(a.CharacteristicValue().and_then(bytes));
            }
            Ok(())
        });
    let token = rx.ValueChanged(&handler)?;
    let result = (|| -> Result<()> {
        ensure!(link.valid(n) && !foreground::original(), "Cancelled");
        notify(&rx, Cccd::Notify)?;
        let n = link.ready(n)?;
        if let Ok(bat) = service(dev, 0x180f)
            && let Ok(battery) = characteristic(&bat, 0x2a19)
            && let Ok(op) = battery.ReadValueWithCacheModeAsync(MODE)
            && let Ok(read) = op.get()
            && let Ok(v) = read.Value().and_then(bytes)
            && let Some(&b) = v.first()
        {
            link.feed(
                n,
                &mut Detector::new(280, 500),
                Instant::now(),
                Some(Event::BatteryReport(b)),
            )
        }
        let start = Instant::now();
        let mut next = start;
        let mut last = start;
        let mut d = Detector::new(280, 500);
        while link.valid(n) {
            if Instant::now() >= next {
                ensure!(
                    last.elapsed().as_secs() < 5
                        && link.target() == target
                        && !foreground::original(),
                    "Reconnect"
                );
                let writer = DataWriter::new()?;
                writer.WriteBytes(&ble_heartbeat())?;
                if !link.valid(n) {
                    break;
                }
                status(
                    "FD01",
                    tx.WriteValueWithOptionAsync(
                        &writer.DetachBuffer()?,
                        GattWriteOption::WriteWithoutResponse,
                    )?
                    .get()?,
                )?;
                next = Instant::now() + Duration::from_secs(1)
            }
            let e = match receiver.recv_timeout(Duration::from_millis(10)) {
                Ok(data) => decode(&data?).map(classify),
                Err(mpsc::RecvTimeoutError::Timeout) => None,
                Err(e) => return Err(e.into()),
            };
            if e == Some(Event::Heartbeat) {
                last = Instant::now()
            }
            link.feed(n, &mut d, start, e);
        }
        Ok(())
    })();
    let _ = rx.RemoveValueChanged(token);
    if !foreground::original() {
        let _ = notify(&rx, Cccd::None);
    }
    result
}
pub fn run(link: &Link, n: u64) -> Result<()> {
    let target = link.target();
    let dev = open(&target)?;
    let result = if link.valid(n) && !foreground::original() {
        session(&dev, link, n, &target)
    } else {
        Ok(())
    };
    let _ = dev.Close();
    result
}
