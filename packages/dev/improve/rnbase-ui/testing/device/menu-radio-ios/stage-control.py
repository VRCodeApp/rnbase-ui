"""Derive the accessibility controls from the existing indicator fixture."""

import argparse
from pathlib import Path


def replace_once(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f"Expected one occurrence of {before!r}")
    return source.replace(before, after)


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("app", type=Path)
args = parser.parse_args()
template = Path(__file__).resolve().parents[1] / "choice-indicator-exits/App.jsx.template"
source = template.read_text()
source = replace_once(source, '  "menu-none": { size: 2, menu: true },', '''
  "menu-none": { size: 2, menu: true },
  "outer-ungroup": { size: 2, menu: true },
  "inner-ungroup": { size: 2, menu: true },
  "inner-identifier": { size: 2, menu: true },'''.lstrip("\n"))
source = replace_once(source, '<Menu.RadioGroup value={checked ? "a" : "b"}>', '''
<Menu.RadioGroup value={checked ? "a" : "b"} onValueChange={(value) => {
      write("radio-action", null, value);
      setChecked(value === "a");
    }}>'''.lstrip("\n"))
source = replace_once(source, '<Menu.Popup testID="menu-popup"',
                      '<Menu.Popup accessible={mode === "outer-ungroup" ? false : undefined} testID="menu-popup"')
source = replace_once(source, '{mode === "menu-none" ? <Menu.Popup>{radioGroup}</Menu.Popup> : radioGroup}', '''
{["menu-none", "outer-ungroup", "inner-ungroup", "inner-identifier"].includes(mode) ? (
                    <Menu.Popup accessible={mode === "inner-ungroup" ? false : undefined}
                      testID={mode === "inner-identifier" ? "named-inner" : undefined}>{radioGroup}</Menu.Popup>
                  ) : radioGroup}'''.lstrip("\n"))
(args.app / "App.jsx").write_text(source)
