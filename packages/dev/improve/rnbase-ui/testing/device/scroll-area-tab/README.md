# ScrollArea tab order on installed Android

`scroll-area-tab.json` records an Android API 36 Fabric app (React Native 0.88.1) tabbing through the packed ScrollArea with injected keys, with three broken packages that fail the same checks.

- `late-content` (`ScrollAreaRoot.test.tsx:561`): with nothing to scroll, Tab moves only between the two buttons. After oversized content mounts, both overflow flags are set and Tab also stops in the viewport.
- `tab-index` (`ScrollAreaViewport.test.tsx:23`): an empty viewport with `tabIndex={0}` takes Tab and is reported to accessibility as a stock scroll view.

## Run

```sh
cp App.jsx.template <app>/App.jsx   # rebuild the APK when the package's Java sources change
python3 run.py sat-main.json --serial <serial> --injector <contact.jar>
python3 run.py sat-main.json --check
python3 control.py <name> rnbase-ui-react-0.1.0.tgz <broken>/rnbase-ui-react-0.1.0.tgz
```

`receipt.py` assembles the JSON and rejects a replay that fails or a control that does not.

## Limits

- The exclusion lives in the Android wheel host. A Root with a custom `render`, or an app without that view manager, keeps the stock behaviour where the ScrollView is always a Tab stop.
- A two-axis viewport is two nested stock scroll views. Each leaves the order unless its own axis overflows; this replay shows one stop for content that overflows both.
- Nothing here ran on iPhone.
