"""Check packed getTarget on mounted iPhone Fabric views."""
import hashlib
import json
import runpy
from pathlib import Path

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(device, records, trials):
    for target in ("child", "sibling", "dispatch"):
        start = len(records())
        device("press", f"id={target}", "--settle")
        device("wait", "id=dispatch", 5000)
        trials.append({"control": target, "events": records()[start:]})


def verify_export(run):
    # The shared capture also checks each resolved module against the running Metro source map.
    modules = [json.loads(line) for line in (run / "app/resolution.ndjson").read_text().splitlines()]
    module, = [row for row in modules if row["name"] == "@rnbase-ui/utils/shadowDom" and row["platform"] == "ios"]
    path = Path(module["path"])
    relative = path.relative_to(run / "app/node_modules/@rnbase-ui/utils").as_posix()
    receipt = run / "capture.json"
    result = json.loads(receipt.read_text())
    result["utilityExport"] = {"entry": module["name"], "module": relative,
                               "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
    runpy.run_path(str(HERE / "verify.py"))["verify"](result)
    receipt.write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    args = driver["arguments"](__doc__)
    driver["capture"](args, HERE, ("button",), "dispatch", "UTILITY_EVENT_TARGET ", measure)
    verify_export(args.run)
