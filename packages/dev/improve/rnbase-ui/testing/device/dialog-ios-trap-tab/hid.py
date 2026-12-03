import argparse
import asyncio
import logging

from idb.common.hid import key_press_shifted_to_events
from idb.common.types import DomainSocketAddress
from idb.grpc.client import Client


async def send(socket, udid, usage, shift):
    async with Client.build(DomainSocketAddress(socket), logging.getLogger(__name__)) as client:
        device = await client.describe()
        if device.udid.lower() != udid.lower():
            raise RuntimeError(f"HID companion belongs to {device.udid}, expected {udid}")
        if shift:
            await client.send_events(key_press_shifted_to_events(usage))
        else:
            await client.key(usage)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("socket")
    parser.add_argument("udid")
    parser.add_argument("usage", type=int)
    parser.add_argument("--shift", action="store_true")
    args = parser.parse_args()
    asyncio.run(send(args.socket, args.udid, args.usage, args.shift))
