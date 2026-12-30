use super::{Options, StreamLog, check};
use GattClientCharacteristicConfigurationDescriptorValue as Cccd;
use anyhow::{Context, Result, ensure};
use d100n_rust_probe::protocol::*;
use std::{sync::mpsc, time::Duration};
use windows::{
    Devices::{
        Bluetooth::{
            BluetoothCacheMode, BluetoothConnectionStatus, BluetoothLEDevice as Device,
            GenericAttributeProfile::*,
        },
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
        println!("WinRT FromBluetoothAddressAsync {mac}");
        return Device::FromBluetoothAddressAsync(u64::from_str_radix(&mac, 16)?)?
            .get()
            .context("WinRT address open failed, check pairing and Bluetooth");
    }
    println!("WinRT paired name lookup {target}");
    let selector = Device::GetDeviceSelectorFromPairingState(true)?;
    let devices = DeviceInformation::FindAllAsyncAqsFilter(&selector)?.get()?;
    let mut id = None;
    for i in 0..devices.Size()? {
        let d = devices.GetAt(i)?;
        if d.Name()?.to_string() == target {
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
    println!("{op} status={} {label}", s.0);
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
    println!("{n:04X} properties=0x{:X}", c.CharacteristicProperties()?.0);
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
fn session(dev: &Device, o: &Options, response: bool) -> Result<()> {
    let connection = dev.ConnectionStatus()?;
    println!(
        "name={} BluetoothAddress={:012X} ConnectionStatus={} ({})",
        dev.Name()?,
        dev.BluetoothAddress()?,
        if connection == BluetoothConnectionStatus::Connected {
            "Connected"
        } else {
            "Disconnected"
        },
        connection.0
    );
    let bat = service(dev, 0x180f).context("180F uncached discovery")?;
    let battery = characteristic(&bat, 0x2a19)?;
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
        notify(&rx, Cccd::Notify)?;
        let mode = if response {
            GattWriteOption::WriteWithResponse
        } else {
            GattWriteOption::WriteWithoutResponse
        };
        let mut s = StreamLog::new(o);
        let mut next = 0;
        while s.start.elapsed().as_secs() < o.seconds {
            if s.start.elapsed().as_secs() >= next {
                let read = battery.ReadValueWithCacheModeAsync(MODE)?.get()?;
                status("2A19 read", read.Status()?)?;
                println!(
                    "battery {}%",
                    bytes(read.Value()?)?.first().context("empty battery")?
                );
                next = s.start.elapsed().as_secs() + 10;
            }
            if s.due(o) {
                let writer = DataWriter::new()?;
                writer.WriteBytes(&ble_heartbeat())?;
                let r = tx
                    .WriteValueWithOptionAsync(&writer.DetachBuffer()?, mode)?
                    .get()?;
                if s.tx == 0 || r != GattCommunicationStatus::Success {
                    status("FD01 heartbeat", r)?;
                }
                s.tx += 1;
            }
            match receiver.recv_timeout(Duration::from_millis(10)) {
                Ok(data) => s.update(Some(decode(&data?))),
                Err(mpsc::RecvTimeoutError::Timeout) => s.update(None),
                Err(e) => return Err(e.into()),
            }
        }
        Ok(())
    })();
    let unsubscribe = notify(&rx, Cccd::None);
    let remove = rx.RemoveValueChanged(token);
    result?;
    unsubscribe?;
    remove?;
    Ok(())
}
pub fn run(o: Options, target: String, response: bool) -> Result<()> {
    check(o.no_tx)?;
    let dev = open(&target)?;
    let result = session(&dev, &o, response);
    let close = dev.Close();
    result?;
    close?;
    Ok(())
}
#[test]
fn notification_lengths() {
    let mut p = [0; 64];
    p[..5].copy_from_slice(&[6, 1, 35, 16, 1]);
    assert_eq!(decode(&usb_encode(p)[1..]), Some(p));
    assert_eq!(decode(&ble_encode(p[..20].try_into().unwrap())), Some(p));
    assert!(decode(&[1; 19]).is_none());
}
