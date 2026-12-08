"""Pack a React archive whose NumberField ignores the Android clipboard boundary."""
import io
import sys
import tarfile

PATH = "package/dist/native/number-field/input/NumberFieldInput.native.js"
OLD = "...(hasNativeNumberFieldPaste && { onNumberFieldPaste }),"
source, target = sys.argv[1:]
changed = 0
with tarfile.open(source) as before, tarfile.open(target, "w:gz") as after:
    for member in before.getmembers():
        data = before.extractfile(member).read() if member.isfile() else None
        if member.name == PATH:
            text = data.decode()
            assert text.count(OLD) == 1, "The NumberField input changed"
            data = text.replace(OLD, "").encode()
            member.size = len(data)
            changed += 1
        after.addfile(member, None if data is None else io.BytesIO(data))
assert changed == 1, "The module was not found"
