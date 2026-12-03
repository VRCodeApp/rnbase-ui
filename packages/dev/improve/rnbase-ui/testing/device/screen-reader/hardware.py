"""Send touchscreen or keyboard samples through the retained stim-app controller."""

import argparse
import json
import struct
import subprocess
import tempfile
import time
from pathlib import Path


TOUCH_CONTACT_ID = 704


def varint(value):
    result = bytearray()
    while value > 127:
        result.append((value & 127) | 128)
        value >>= 7
    result.append(value)
    return bytes(result)


def integer(field, value):
    return varint(field << 3) + varint(value)


def embedded(field, value):
    return varint((field << 3) | 2) + varint(len(value)) + value


def touchscreen(x, y, pressure):
    # TouchEvent.touch contains x, y, identifier and pressure for one contact.
    touch = integer(1, x) + integer(2, y) + integer(3, TOUCH_CONTACT_ID) + integer(4, pressure)
    return embedded(2, embedded(1, touch))


def samples(parser, action, arguments):
    if action in ("key", "text"):
        if len(arguments) != 1 or not arguments[0]:
            parser.error(f"{action} requires one value")
        keys = [arguments[0]] if action == "key" else list(arguments[0])
        # KeyboardEvent uses a keypress (2) and a W3C key name.
        return [
            (embedded(1, integer(2, 2) + embedded(4, key.encode("utf-8"))), 0.09)
            for key in keys
        ]
    count = 4 if action == "swipe" else 2
    if len(arguments) != count or not all(value.isdecimal() for value in arguments):
        parser.error(f"{action} requires {count} non-negative screen coordinates")
    coords = [int(value) for value in arguments]
    x, y = coords[:2]
    if action == "swipe":
        end_x, end_y = coords[2:]
        points = [
            (round(x + (end_x - x) * i / 10), round(y + (end_y - y) * i / 10), 350, 0.014)
            for i in range(11)
        ]
        points.append((end_x, end_y, 0, 0))
    elif action == "double-tap":
        points = [(x, y, 350, 0.055), (x, y, 0, 0.10), (x, y, 350, 0.055), (x, y, 0, 0)]
    else:
        points = [(x, y, 350, 0.060), (x, y, 0, 0)]
    return [(touchscreen(px, py, pressure), delay) for px, py, pressure, delay in points]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("serial")
    parser.add_argument("action", choices=("tap", "double-tap", "swipe", "key", "text"))
    parser.add_argument("arguments", nargs="+")
    args = parser.parse_args()
    events = samples(parser, args.action, args.arguments)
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
            for event, delay in events:
                stream.stdin.write(struct.pack(">BI", 0, len(event)) + event)
                stream.stdin.flush()
                if delay:
                    time.sleep(delay)
            stream.stdin.close()
            if stream.wait() or "grpc-status: 0" not in Path(headers.name).read_text().lower():
                raise RuntimeError("The emulator did not accept the complete input stream")
    print(json.dumps({
        "input": "emulator keyboard" if args.action in ("key", "text") else "emulator touchscreen",
        "action": args.action, "arguments": args.arguments, "samples": len(events),
    }))


if __name__ == "__main__":
    main()
