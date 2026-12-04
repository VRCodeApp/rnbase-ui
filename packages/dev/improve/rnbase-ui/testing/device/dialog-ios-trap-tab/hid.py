import argparse
import asyncio
import logging

from idb.common.hid import key_press_to_events
from idb.common.types import DomainSocketAddress
from idb.grpc.client import Client


async def send(socket, udid, usage, modifier, hold_ms=0):
    async with Client.build(DomainSocketAddress(socket), logging.getLogger(__name__)) as client:
        device = await client.describe()
        if device.udid.lower() != udid.lower():
            raise RuntimeError(f"HID companion belongs to {device.udid}, expected {udid}")
        duration = hold_ms / 1000
        if modifier is not None:
            down, up = key_press_to_events(modifier)
            await client.send_events([down, *key_press_to_events(usage, duration), up])
        else:
            await client.key(usage, duration)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("socket")
    parser.add_argument("udid")
    parser.add_argument("usage", type=int)
    parser.add_argument("--hold-ms", type=int, default=0)
    modifiers = parser.add_mutually_exclusive_group()
    for name, code in (("ctrl", 224), ("shift", 225), ("alt", 226), ("meta", 227)):
        modifiers.add_argument("--" + name, dest="modifier", action="store_const", const=code)
    args = parser.parse_args()
    if args.hold_ms < 0:
        parser.error("--hold-ms must be nonnegative")
    asyncio.run(send(args.socket, args.udid, args.usage, args.modifier, args.hold_ms))
