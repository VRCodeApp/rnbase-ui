"""Authenticated relative mouse input for the selected Android emulator."""

import os

import grpc
from emulator_controller_pb2 import MouseEvent
from emulator_controller_pb2_grpc import EmulatorControllerStub
from google.protobuf.empty_pb2 import Empty

from replay import require


class AndroidMouse:
    def __init__(self, discovery, serial):
        facts = dict(line.split("=", 1) for line in discovery.read_text().splitlines() if "=" in line)
        require(facts["port.serial"] == serial.removeprefix("emulator-"),
                "Emulator discovery record must match the selected serial")
        os.kill(int(discovery.stem.removeprefix("pid_")), 0)
        self.channel = grpc.insecure_channel("127.0.0.1:" + facts["grpc.port"])
        self.rpc = EmulatorControllerStub(self.channel)
        self.headers = (("authorization", "Bearer " + facts["grpc.token"]),)
        require(rejection(self.rpc) == grpc.StatusCode.UNAUTHENTICATED,
                "Emulator endpoint must reject unauthenticated clients")
        require(self.rpc.getStatus(Empty(), metadata=self.headers, timeout=3).booted,
                "Expected the selected, authenticated emulator to be booted")

    def send(self, dx, dy, buttons):
        self.rpc.sendMouse(MouseEvent(x=dx, y=dy, buttons=buttons), metadata=self.headers, timeout=3)


def rejection(rpc):
    try:
        rpc.getStatus(Empty(), timeout=3)
    except grpc.RpcError as error:
        return error.code()
    return None
