"""Send touchscreen samples to the retained stim-app emulator."""

import argparse
import json
from pathlib import Path
import struct
import subprocess
import tempfile
import time


def varint(value):
    result = bytearray()
    while value > 127:
        result.append((value & 127) | 128)
        value >>= 7
    result.append(value)
    return bytes(result)


def field(number, value):
    return varint(number << 3) + varint(value)


def embedded(number, value):
    return varint((number << 3) | 2) + varint(len(value)) + value


def frame(x, y, pressure):
    touch = field(1, x) + field(2, y) + field(3, 703) + field(4, pressure)
    event = embedded(2, embedded(1, touch))
    return struct.pack(">BI", 0, len(event)) + event


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("serial")
    parser.add_argument("gesture", choices=("double-tap", "swipe"))
    parser.add_argument("coordinates", type=int, nargs="+")
    args = parser.parse_args()
    expected = 2 if args.gesture == "double-tap" else 4
    if len(args.coordinates) != expected or min(args.coordinates) < 0:
        parser.error(f"{args.gesture} requires {expected} non-negative screen coordinates")
    if not args.serial.startswith("emulator-"):
        parser.error("Expected a local emulator serial")
    identity = subprocess.check_output(["adb", "-s", args.serial, "emu", "avd", "name"])
    if identity.splitlines()[0] != b"stim-app":
        raise RuntimeError("The selected emulator is not stim-app")

    running = Path.home() / "Library/Caches/TemporaryItems/avd/running"
    servers = []
    for ini in running.glob("pid_*.ini"):
        values = dict(line.split("=", 1) for line in ini.read_text().splitlines() if "=" in line)
        if values.get("avd.name") == "stim-app" and values.get("port.serial") == args.serial[9:]:
            servers.append(values)
    if len(servers) != 1:
        raise RuntimeError("Expected one authenticated stim-app controller")
    server = servers[0]
    x, y = args.coordinates[:2]
    if args.gesture == "double-tap":
        samples = [(x, y, 350, 0.055), (x, y, 0, 0.10), (x, y, 350, 0.055), (x, y, 0, 0)]
    else:
        end_x, end_y = args.coordinates[2:]
        samples = [
            (round(x + (end_x - x) * i / 10), round(y + (end_y - y) * i / 10), 350, 0.014)
            for i in range(11)
        ]
        samples.append((end_x, end_y, 0, 0))

    url = (
        f"http://127.0.0.1:{server['grpc.port']}"
        "/android.emulation.control.EmulatorController/streamInputEvent"
    )
    with tempfile.NamedTemporaryFile(mode="w") as auth, tempfile.NamedTemporaryFile() as headers:
        auth.write("header = " + json.dumps("authorization: Bearer " + server["grpc.token"]) + "\n")
        auth.flush()
        with subprocess.Popen(
            [
                "curl", "--silent", "--show-error", "--http2-prior-knowledge", "--max-time", "10",
                "--config", auth.name, "-H", "content-type: application/grpc", "-H", "te: trailers",
                "-D", headers.name, "-o", "/dev/null", "-T", "-", "-X", "POST", url,
            ],
            stdin=subprocess.PIPE,
        ) as stream:
            assert stream.stdin is not None
            for px, py, pressure, delay in samples:
                stream.stdin.write(frame(px, py, pressure))
                stream.stdin.flush()
                if delay:
                    time.sleep(delay)
            stream.stdin.close()
            if stream.wait() or "grpc-status: 0" not in Path(headers.name).read_text().lower():
                raise RuntimeError("The emulator did not accept the complete touchscreen stream")
    print(json.dumps({"input": "emulator touchscreen", "gesture": args.gesture,
                      "coordinates": args.coordinates, "samples": len(samples)}))


if __name__ == "__main__":
    main()
