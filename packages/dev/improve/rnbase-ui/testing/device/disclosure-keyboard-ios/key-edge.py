import argparse
import asyncio
import logging

from idb.common.hid import key_press_to_events
from idb.common.types import DomainSocketAddress
from idb.grpc.client import Client


async def send(args):
    async with Client.build(DomainSocketAddress(args.socket), logging.getLogger(__name__)) as client:
        if (await client.describe()).udid.lower() != args.udid.lower():
            raise RuntimeError("Unexpected simulator")
        down, up = key_press_to_events(args.usage)
        await client.send_events([down if args.edge == "down" else up])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("socket")
    parser.add_argument("udid")
    parser.add_argument("usage", type=int)
    parser.add_argument("edge", choices=("down", "up"))
    asyncio.run(send(parser.parse_args()))
