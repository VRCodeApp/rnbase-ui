import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tarfile

parser = argparse.ArgumentParser(description="Stage packed native ScrollArea in a new retained Fabric consumer")
parser.add_argument("work", type=Path)
parser.add_argument("packs", type=Path)
parser.add_argument("seed", type=Path)
parser.add_argument("--source", required=True)
args = parser.parse_args()
work, packs, seed, commit = args.work, args.packs, args.seed, args.source
if not re.fullmatch(r"[0-9a-f]{40}", commit):
    parser.error("--source must identify the full pack construction commit")
fixture = Path(__file__).resolve().parent
work.mkdir()
app = work / "app"
app.mkdir()
for name in ("package.json", "app.json", "babel.config.js", "index.js"):
    shutil.copyfile(seed / name, app / name)
subprocess.run(["cp", "-cR", str(seed / "node_modules"), str(app / "node_modules")], check=True)
packages = {}
for name in ("react", "utils"):
    archive = packs / f"{name}.tgz"
    target = app / "node_modules/@rnbase-ui" / name
    if target.is_symlink():
        target.unlink()
    elif target.exists():
        shutil.rmtree(target)
    target.mkdir()
    count = 0
    with tarfile.open(archive) as pack:
        for entry in pack:
            if not entry.isfile():
                continue
            relative = Path(entry.name.removeprefix("package/"))
            assert not relative.is_absolute() and ".." not in relative.parts and entry.name.startswith("package/")
            destination = target / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            expected = pack.extractfile(entry).read()
            with destination.open("xb") as staged:
                staged.write(expected)
            assert destination.read_bytes() == expected, relative
            count += 1
    packages[name] = {"sha256": hashlib.sha256(archive.read_bytes()).hexdigest(), "files": count}
fingerprint = commit[:8] + "-" + packages["react"]["sha256"][:12]
(app / "App.jsx").write_text((fixture / "App.jsx.template").read_text().replace("__RNBASE_SOURCE__", fingerprint))
shutil.copyfile(fixture / "metro.config.cjs.template", app / "metro.config.js")
identity = {"source": commit, "appFixture": hashlib.sha256((app / "App.jsx").read_bytes()).hexdigest(),
            "fingerprint": fingerprint, "packages": packages}
(work / "package-bytes.json").write_text(json.dumps(identity, indent=2) + "\n")
print(identity)
