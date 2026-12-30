"""Decode and analyze D100N MI_03 HID frames against the open-source ulanzi-d100h TEA protocol."""
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
import struct

ROOT = Path(__file__).resolve().parent / "captures"
CAPTURES = (
    ("094236-400", "smoke"),
    ("095257-598", "original-on-1"),
    ("095408-696", "original-on-2"),
)

# Publicly documented ulanzi-d100h-protocol 128-bit TEA key
D100H_KEY = bytes.fromhex("CA BA A5 CA 6D 8A 2A BC BA 9E 5A CA CA 8B B8 9B")
DELTA = 0x9E3779B9
MASK32 = 0xFFFFFFFF

EVENT_MAP = {
    bytes.fromhex("06 01 23 10 01"): "HEARTBEAT (online=1)",
    bytes.fromhex("8B 10 0D 01 09"): "ROTATE_CCW (左旋)",
    bytes.fromhex("8B 10 0C 01 0A"): "ROTATE_CW (右旋)",
    bytes.fromhex("8B 10 0B 01 07"): "KNOB_PRESS (轻按-按下)",
    bytes.fromhex("8B 10 0B 00 07"): "KNOB_RELEASE (轻按-松开)",
    bytes.fromhex("8B 10 00 01 0B"): "PRESS_ROTATE_CCW (按住左旋)",
    bytes.fromhex("8B 10 00 01 0C"): "PRESS_ROTATE_CW (按住右旋)",
    bytes.fromhex("8B 10 2D 01 00"): "POP_PRESS (POP-按下)",
    bytes.fromhex("8B 10 2D 00 00"): "POP_RELEASE (POP-松开)",
}


def tea_decrypt_block(block: bytes, key: bytes, data_endian: str = "<", key_endian: str = "<", rounds: int = 32) -> bytes:
    v0, v1 = struct.unpack(f"{data_endian}2I", block)
    k0, k1, k2, k3 = struct.unpack(f"{key_endian}4I", key)
    s = (DELTA * rounds) & MASK32
    for _ in range(rounds):
        v1 = (v1 - (((v0 << 4) + k2) ^ (v0 + s) ^ ((v0 >> 5) + k3))) & MASK32
        v0 = (v0 - (((v1 << 4) + k0) ^ (v1 + s) ^ ((v1 >> 5) + k1))) & MASK32
        s = (s - DELTA) & MASK32
    return struct.pack(f"{data_endian}2I", v0, v1)


def xtea_decrypt_block(block: bytes, key: bytes, data_endian: str = "<", key_endian: str = "<", rounds: int = 32) -> bytes:
    v0, v1 = struct.unpack(f"{data_endian}2I", block)
    k = struct.unpack(f"{key_endian}4I", key)
    s = (DELTA * rounds) & MASK32
    for _ in range(rounds):
        v1 = (v1 - ((((v0 << 4) ^ (v0 >> 5)) + v0) ^ (s + k[(s >> 11) & 3]))) & MASK32
        s = (s - DELTA) & MASK32
        v0 = (v0 - ((((v1 << 4) ^ (v1 >> 5)) + v1) ^ (s + k[s & 3]))) & MASK32
    return struct.pack(f"{data_endian}2I", v0, v1)


def load_capture(stamp: str):
    path, = ROOT.glob(f"20261230-{stamp}-*.jsonl")
    records = [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines()]
    ready = next(r for r in records if r["channel"] == "status" and r["data"].startswith("READY"))
    start = datetime.fromisoformat(ready["time"])

    def ms(row):
        return round((datetime.fromisoformat(row["time"]) - start).total_seconds() * 1000)

    return path, records, ms


def test_cipher_variants(sample_block0: bytes, sample_pad_block: bytes):
    print("=== 1. TEA / XTEA Compatibility Matrix (Public D100H Key) ===")
    print(f"Key:         {D100H_KEY.hex(' ').upper()}")
    print(f"Block 0:     {sample_block0.hex(' ').upper()}")
    print(f"Blocks 1..7: {sample_pad_block.hex(' ').upper()}")
    print()

    matched = None
    for algo_name, fn in (("TEA", tea_decrypt_block), ("XTEA", xtea_decrypt_block)):
        for data_e in ("<", ">"):
            for key_e in ("<", ">"):
                p0 = fn(sample_block0, D100H_KEY, data_e, key_e)
                p_pad = fn(sample_pad_block, D100H_KEY, data_e, key_e)
                is_zero_pad = p_pad == b"\x00" * 8
                tag = "  <-- MATCH (zero padding)" if is_zero_pad else ""
                print(
                    f"{algo_name:4s} data={data_e} key={key_e} | "
                    f"B0 -> {p0.hex(' ').upper()} | "
                    f"Pad -> {p_pad.hex(' ').upper()}{tag}"
                )
                if is_zero_pad and matched is None:
                    matched = (algo_name, fn, data_e, key_e)
    print()
    return matched


def decrypt_frame(raw: bytes, cipher_cfg):
    _, fn, data_e, key_e = cipher_cfg
    report_id = raw[0]
    payload = raw[1:]
    blocks = [fn(payload[i : i + 8], D100H_KEY, data_e, key_e) for i in range(0, len(payload), 8)]
    return report_id, b"".join(blocks)


def classify_plain(plain: bytes) -> str:
    return EVENT_MAP.get(plain[:5], f"UNKNOWN ({plain[:8].hex(' ').upper()})")


def main():
    all_captures = {label: load_capture(stamp) for stamp, label in CAPTURES}

    _, smoke_records, _ = all_captures["smoke"]
    smoke_mi03 = [bytes.fromhex(r["data"].replace("-", " ")) for r in smoke_records if r["channel"] == "MI_03"]
    sample = smoke_mi03[0]
    matched = test_cipher_variants(sample[1:9], sample[9:17])

    print("=== 2. Unique MI_03 Frames Across All Three Captures ===")
    unique_frames = Counter()
    for label in ("smoke", "original-on-1", "original-on-2"):
        _, records, _ = all_captures[label]
        for r in records:
            if r["channel"] == "MI_03":
                unique_frames[bytes.fromhex(r["data"].replace("-", " "))] += 1

    for idx, (frame, count) in enumerate(unique_frames.most_common(), 1):
        rid, plain = decrypt_frame(frame, matched)
        label_str = classify_plain(plain)
        tail = plain[56:64]
        tail_str = tail.hex(" ").upper() if any(tail) else "all-zero"
        print(
            f"#{idx:2d} (n={count:2d}) rid=0x{rid:02X} | "
            f"B0={plain[:8].hex(' ').upper()} | B7={tail_str:23s} | {label_str}"
        )
    print()

    print("=== 3. Non-Heartbeat Event Timelines (MI_03 Events + Neutral Mouse/Consumer) ===")
    for label in ("original-on-1", "original-on-2"):
        path, records, ms = all_captures[label]
        print(f"--- {label}: {path.name} ---")
        hb_times = []
        evt_count = 0
        for r in records:
            ch = r["channel"]
            t = ms(r)
            if ch == "MI_03":
                raw = bytes.fromhex(r["data"].replace("-", " "))
                _, plain = decrypt_frame(raw, matched)
                ev = classify_plain(plain)
                if plain[:5] == bytes.fromhex("06 01 23 10 01"):
                    hb_times.append(t)
                else:
                    evt_count += 1
                    print(f"{t:6d} ms | MI_03    | {plain[:5].hex(' ').upper()} | {ev}")
            elif ch in ("Mouse", "Consumer", "Keyboard"):
                raw = bytes.fromhex(r["data"].replace("-", " "))
                val = r["data"] if any(raw) else f"zero[{len(raw)}]"
                print(f"{t:6d} ms | {ch:8s} | {val}")
        diffs = [b - a for a, b in zip(hb_times, hb_times[1:])]
        print(
            f"Summary: total_MI03={len(hb_times) + evt_count}, "
            f"heartbeats={len(hb_times)} (interval min={min(diffs)}ms max={max(diffs)}ms avg={sum(diffs)/len(diffs):.1f}ms), "
            f"events={evt_count}"
        )
        print()


if __name__ == "__main__":
    main()
