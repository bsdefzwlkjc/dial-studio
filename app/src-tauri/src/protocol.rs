use ulanzi_d100h_protocol::{Command, Packet};
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Event {
    Heartbeat,
    KnobCcw,
    KnobCw,
    KnobPress,
    KnobRelease,
    KnobHoldCcw,
    KnobHoldCw,
    PopPress,
    PopRelease,
    BatteryReport(u8),
    Unknown([u8; 64]),
}
pub fn classify(p: [u8; 64]) -> Event {
    use Event::*;
    match p[..5] {
        [6, 1, 35, 16, 1] => Heartbeat,
        [139, 16, 13, 1, 9] => KnobCcw,
        [139, 16, 12, 1, 10] => KnobCw,
        [139, 16, 11, 1, 7] => KnobPress,
        [139, 16, 11, 0, 7] => KnobRelease,
        [139, 16, 0, 1, 11] => KnobHoldCcw,
        [139, 16, 0, 1, 12] => KnobHoldCw,
        [139, 16, 45, 1, 0] => PopPress,
        [139, 16, 45, 0, 0] => PopRelease,
        [11, 123, _, 16, 0] if p[5] <= 100 => BatteryReport(p[5]),
        _ => Unknown(p),
    }
}
// The upstream BLE codec transforms exactly 16 bytes per packet.
// USB uses the same independent blocks across the entire report.
fn transform(p: &mut [u8; 64], encode: bool) {
    for chunk in p.as_chunks_mut::<16>().0 {
        let mut b = [0; 20];
        b[..16].copy_from_slice(chunk);
        let out = if encode {
            Packet(b).to_wire()
        } else {
            Packet::from_wire(&b).unwrap().0
        };
        chunk.copy_from_slice(&out[..16]);
    }
}
pub fn usb_encode(mut p: [u8; 64]) -> [u8; 65] {
    transform(&mut p, true);
    let mut r = [0; 65];
    r[1..].copy_from_slice(&p);
    r
}
pub fn usb_decode(r: &[u8]) -> Option<[u8; 64]> {
    let mut p = match r {
        [0, rest @ ..] if rest.len() == 64 => rest,
        payload if payload.len() == 64 => payload,
        _ => return None,
    }
    .try_into()
    .ok()?;
    transform(&mut p, false);
    Some(p)
}
pub fn ble_decode(r: &[u8]) -> Option<[u8; 64]> {
    let mut p = [0; 64];
    p[..20].copy_from_slice(&Packet::from_wire(r).ok()?.0);
    Some(p)
}
#[cfg(test)]
pub fn ble_encode(p: [u8; 20]) -> [u8; 20] {
    Packet(p).to_wire()
}
pub fn ble_heartbeat() -> [u8; 20] {
    Command::Heartbeat.packet().to_wire()
}
pub fn usb_heartbeat() -> [u8; 65] {
    let mut p = [0; 64];
    p[..20].copy_from_slice(&Command::Heartbeat.packet().0);
    usb_encode(p)
}
#[cfg(test)]
mod tests {
    use super::{Event::*, *};
    #[test]
    fn battery() {
        let mut p = [0; 20];
        p[..6].copy_from_slice(&[11, 123, 47, 16, 0, 100]);
        assert_eq!(
            classify(ble_decode(&ble_encode(p)).unwrap()),
            BatteryReport(100)
        );
        p[5] = 101;
        assert!(matches!(
            classify(ble_decode(&ble_encode(p)).unwrap()),
            Unknown(_)
        ));
    }
    #[test]
    fn protocol_vectors() {
        for (prefix, event) in [
            ([6, 1, 35, 16, 1, 0], Heartbeat),
            ([139, 16, 13, 1, 9, 0], KnobCcw),
            ([139, 16, 12, 1, 10, 0], KnobCw),
            ([139, 16, 11, 1, 7, 0], KnobPress),
            ([139, 16, 11, 0, 7, 0], KnobRelease),
            ([139, 16, 0, 1, 11, 0], KnobHoldCcw),
            ([139, 16, 0, 1, 12, 0], KnobHoldCw),
            ([139, 16, 45, 1, 0, 0], PopPress),
            ([139, 16, 45, 0, 0, 0], PopRelease),
            ([11, 123, 47, 16, 0, 100], BatteryReport(100)),
        ] {
            let mut plain = [0; 64];
            plain[..6].copy_from_slice(&prefix);
            let usb = usb_encode(plain);
            assert_eq!(usb_decode(&usb), Some(plain));
            assert_eq!(usb_decode(&usb[1..]), Some(plain));
            let ble = ble_encode(plain[..20].try_into().unwrap());
            assert_eq!(ble_decode(&ble), Some(plain));
            assert_eq!(classify(plain), event);
        }
    }
    #[test]
    fn wire() {
        let mut expected = [0; 64];
        expected[..5].copy_from_slice(&[6, 1, 35, 0, 1]);
        assert_eq!(usb_decode(&usb_heartbeat()), Some(expected));
        assert_eq!(ble_decode(&ble_heartbeat()), Some(expected));
        let p = [42; 20];
        assert_eq!(&ble_decode(&ble_encode(p)).unwrap()[..20], &p);
        assert_eq!(&ble_encode(p)[16..], &p[16..]);
        assert!(usb_decode(&[1; 65]).is_none());
        assert!(ble_decode(&[0; 19]).is_none());
    }
}
