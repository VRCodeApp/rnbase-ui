import argparse
import gzip
import io
import tarfile


def replace(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Expected one occurrence of {old!r}")
    return source.replace(old, new)


keyboard = "package/android/src/main/java/com/rnbaseui/keyboard/"
scope = keyboard + "RnbaseHardwareKeyScope.java"
manager = keyboard + "RnbaseHardwareKeyScopeManager.java"
package = keyboard + "RnbaseHardwareKeyboardPackage.java"
thumb = "package/dist/native/slider/thumb/SliderThumb.native.js"
delegate = "cannot emit another copy.\n      return false;"
control = ("new RnbaseRadioGroupManager(), new RnbaseSliderControlManager(),",
           "new RnbaseRadioGroupManager(),")
mutations = {
    "consume": {scope: [(delegate, delegate.replace("false", "true"))]},
    "no-repeat": {scope: [
        ('      emitViewKey(event, focused, "Enter", "topKeyDown");',
         '      if (event.getRepeatCount() == 0) emitViewKey(event, focused, "Enter", "topKeyDown");'),
    ]},
    "no-public-handler": {thumb: [
        ("inputRef, ...elementProps } = componentProps;",
         "inputRef, onKeyDown: ignoredKeyDown, ...elementProps } = componentProps;"),
    ]},
    "pre-control-bridge": {package: [control]},
    "pre-thumb-bridge": {
        package: [control],
        manager: [('  @ReactProp(name = "sliderThumb")\n', "")],
    },
    "no-missing-range-tab-exclusion": {scope: [
        ("return sliderThumb || sliderTabOnly;", "return sliderThumb;"),
    ]},
}

parser = argparse.ArgumentParser(description="Mutate a packed Slider keyboard control.")
parser.add_argument("control", choices=mutations)
parser.add_argument("source")
parser.add_argument("output")
args = parser.parse_args()
changes = mutations[args.control].copy()

with tarfile.open(args.source, "r:gz") as source, open(args.output, "xb") as raw:
    with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w|") as output:
            for member in source:
                content = source.extractfile(member) if member.isfile() else None
                if member.name in changes:
                    value = content.read().decode()
                    for old, new in changes.pop(member.name):
                        value = replace(value, old, new)
                    data = value.encode()
                    member.size = len(data)
                    content = io.BytesIO(data)
                output.addfile(member, content)
if changes:
    raise ValueError(f"Archive entries missing: {', '.join(changes)}")
