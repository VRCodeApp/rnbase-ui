import argparse
import gzip
import io
import tarfile


parser = argparse.ArgumentParser(description="Repack Slider with the stock Android range.")
parser.add_argument("source")
parser.add_argument("output")
args = parser.parse_args()

delegate = (
    "package/android/src/main/java/com/rnbaseui/keyboard/RnbaseSliderAccessibility.java"
)
call = b"      setFractionalRange(host, info);\n"
changed = False

with tarfile.open(args.source, "r:gz") as source, open(args.output, "xb") as raw:
    with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w|") as output:
            for member in source:
                content = source.extractfile(member) if member.isfile() else None
                if member.name == delegate:
                    data = content.read()
                    if data.count(call) != 1:
                        raise ValueError("Expected one fractional range update")
                    data = data.replace(call, b"")
                    member.size = len(data)
                    content = io.BytesIO(data)
                    changed = True
                output.addfile(member, content)
if not changed:
    raise ValueError("The candidate delegate is missing from the archive")
