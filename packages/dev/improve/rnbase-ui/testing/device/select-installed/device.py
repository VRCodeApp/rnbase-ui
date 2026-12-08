"""Input, accessibility and log access for the installed Select fixture on one device."""
import json
import os
import subprocess
import time
from pathlib import Path

ANDROID_APP = "com.helloworld"
IOS_APP = "org.reactjs.native.example.HelloWorld"
MARK = "SELECT_SAMPLE "


def require(condition, message):
    if not condition:
        raise AssertionError(message)


class Device:
    def __init__(self, platform, target, port, metro_logs, state_dir, session):
        self.platform, self.target, self.port = platform, target, port
        self.android = platform == "android"
        self.metro_logs = Path(metro_logs)
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": str(state_dir)}
        self.flags = ["--platform", platform, "--serial" if self.android else "--udid", target,
                      "--session", session, "--json"]
        self.log_offset = 0
        self.actions = []

    def agent(self, *args):
        reply = subprocess.run(["agent-device", *args, *self.flags], capture_output=True, text=True,
                               env=self.env, timeout=200)
        require(reply.returncode == 0, f"{args}: {reply.stdout} {reply.stderr}")
        return json.loads(reply.stdout).get("data", {})

    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.target, *args], text=True, timeout=60)

    def events(self, name=None):
        """Fixture records from this launch, in order."""
        if self.android:
            lines = self.adb("logcat", "-d", "-s", "ReactNativeJS:I").splitlines()
        else:
            data = self.metro_logs.read_bytes()[self.log_offset:].decode()
            lines = [json.loads(line).get("msg", "") for line in data.splitlines() if MARK in line]
        records = [json.loads(line.split(MARK, 1)[1]) for line in lines if MARK in line]
        return [r for r in records if name is None or r["event"] == name]

    def launch(self, scene):
        if self.android:
            self.adb("shell", "am", "force-stop", ANDROID_APP)
            self.adb("logcat", "-c")
            self.agent("open", ANDROID_APP, "--activity", ".MainActivity", "--metro-host", "10.0.2.2",
                       "--metro-port", str(self.port))
        else:
            subprocess.run(["xcrun", "simctl", "terminate", self.target, IOS_APP], capture_output=True)
            self.log_offset = self.metro_logs.stat().st_size
            self.agent("open", IOS_APP, "--relaunch")
        self.agent("wait", "id=scene-" + scene, "180000")
        self.actions = []
        self.agent("press", "id=scene-" + scene)
        self.settle()

    def settle(self, seconds=1.2):
        time.sleep(seconds)

    def nodes(self):
        keys = ("identifier", "label", "text", "rect", "selected", "focused", "enabled", "editable")
        return [{k: n[k] for k in keys if k in n} for n in self.agent("snapshot")["nodes"]
                if not self.android or n.get("bundleId") == ANDROID_APP]

    def find(self, identifier, nodes=None):
        found = [n for n in (self.nodes() if nodes is None else nodes) if n.get("identifier") == identifier]
        return found[0] if found else None

    def wait_node(self, identifier, present=True, timeout=10):
        deadline = time.monotonic() + timeout
        while True:
            node = self.find(identifier)
            if bool(node) == present:
                return node
            require(time.monotonic() < deadline, f"{identifier} present={not present}")
            time.sleep(.3)

    def center(self, identifier):
        node = self.wait_node(identifier)
        rect = node["rect"]
        return round(rect["x"] + rect["width"] / 2), round(rect["y"] + rect["height"] / 2)

    def build_mouse(self, work):
        """Dex MouseGesture.java and push it to the emulator."""
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        classes = Path(work) / "mouse-classes"
        classes.mkdir(parents=True, exist_ok=True)
        platform = sdk / "platforms/android-36/android.jar"
        java = {**os.environ}
        if "JAVA_HOME" in java:
            java["PATH"] = f"{java['JAVA_HOME']}/bin{os.pathsep}{java['PATH']}"
        subprocess.run([Path(java.get("JAVA_HOME", "/usr")) / "bin/javac", "--release", "8", "-cp", platform, "-d", classes,
                        Path(__file__).resolve().with_name("MouseGesture.java")], cwd=classes, env=java, check=True)
        jar = Path(work) / "mouse.jar"
        subprocess.run([sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                        "--output", jar, *classes.glob("*.class")], cwd=classes, env=java, check=True)
        self.adb("push", str(jar), "/data/local/tmp/rnss-mouse.jar")

    def mouse(self, start, end=None, hold=60, hover=False):
        """A primary mouse press with button state, dragged to end when given."""
        require(self.android, "iOS has no simulated mouse")
        end = end or start
        self.actions.append({"mouse": [list(start), list(end)], "holdMs": hold, **({"hover": True} if hover else {})})
        self.adb("shell", "CLASSPATH=/data/local/tmp/rnss-mouse.jar", "app_process", "/system/bin",
                 "MouseGesture", *map(str, (*start, *end, hold)), *(["hover"] if hover else []))
        self.settle(.9)

    def move(self, start, end):
        """Buttonless mouse movement from start to end."""
        require(self.android, "iOS has no simulated mouse")
        self.actions.append({"mouseMove": [list(start), list(end)]})
        self.adb("shell", "CLASSPATH=/data/local/tmp/rnss-mouse.jar", "app_process", "/system/bin",
                 "MouseGesture", *map(str, (*start, *end, 0)), "move")
        self.settle(.9)

    def tap(self, point, pointer="touch"):
        """One contact. A mouse contact exists only on Android."""
        if pointer == "mouse":
            return self.mouse(point)
        x, y = point
        self.actions.append({"tap": [x, y], "pointer": pointer})
        if self.android:
            self.adb("shell", "input", "tap", str(x), str(y))
        else:
            self.agent("press", str(x), str(y))
        self.settle(.8)

    def screenshot(self, path):
        if self.android:
            with open(path, "wb") as capture:
                subprocess.run(["adb", "-s", self.target, "exec-out", "screencap", "-p"], stdout=capture, check=True)
        else:
            subprocess.run(["xcrun", "simctl", "io", self.target, "screenshot", str(path)],
                           capture_output=True, check=True)
