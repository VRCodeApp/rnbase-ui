# Outside presses on iPhone

The [pinned popup list test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L1020) opens a popup and clicks the page button underneath. The retained iPhone 17e Fabric simulator replay used a touch at the measured center of that button. Each popup opened once, displayed Item 0, and closed once with the reason `outside-press`.

| List     | Button count after a closed control tap | After tapping with the popup open | After tapping once more |
| -------- | --------------------------------------: | --------------------------------: | ----------------------: |
| Menu     |                                       1 |                                 1 |                       2 |
| Select   |                                       1 |                                 1 |                       2 |
| Combobox |                                       1 |                                 2 |                       3 |

The three runs used the same button center at (316, 191). Each closed control established that the button could receive a touch at that point. The separately logged open-change and button callbacks agreed with the visible counts. The [receipt](receipt.json) identifies the packed modules served to the simulator, the measured bounds, and the restored app and preferences. This run covers iOS touch. Browser mouse dispatch and Android touch routing require their respective environments.

To reproduce, stage this fixture with the [standalone consumer script](../select-ios-page-scroll/stage.py). Pass the consumer dependency directory, packed archive directory, a fresh app directory and the absolute path to `App.jsx.template`, in that order. Start Stim in that app directory and open the retained app against its Metro server. Set `AGENT_DEVICE_STATE_DIR` to the workspace state directory reported by Stim. Start on Menu with all counters at zero.

```sh
python3 replay.py --session rn-popup-list-outside /tmp/popup-outside-new-run
python3 replay.py --offline /tmp/popup-outside-new-run
```

The replay saves coordinate press results and accessibility snapshots for each action. Offline verification reads the saved files and checks the same geometry, popup visibility and counts.
