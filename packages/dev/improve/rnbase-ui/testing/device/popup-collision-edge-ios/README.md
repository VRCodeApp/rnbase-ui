# Popup collision padding on iPhone

The [upstream positioning test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/positionerConformanceTests.tsx#L158) opens a 1,000-point popup beside an anchor eight points from the bottom. The popup consumes the available height and should flip above the anchor, with its top exactly 12 points from the edge.

On the retained iPhone 17e simulator, all six public Positioners flipped above the anchor. The previous package left each popup 1,000 points tall with its top at −208. The native hook on the candidate supplied a maximum height of 780 points. Fabric measured each Positioner and its Popup at 12 points. Both measurements agreed at 800 ms and 1,400 ms after opening.

| Popover control             | Previous top / height | Candidate top / height |
| --------------------------- | --------------------- | ---------------------- |
| 20-point padding            | −208 / 1,000          | 20 / 772               |
| 96-point content            | 696 / 96              | 696 / 96               |
| Caller omits the size limit | −208 / 1,000          | −208 / 1,000           |

Each trial used a controlled root and a measured stock trigger or editor. The 390 × 844 window, 72 × 36 anchor, and eight-point gap were identical across runs. The [saved observations](observations.json) include package and source-map identities and both measurements of each trial. Browser CSS inheritance and Android device layout remain open for these six cases.

Run `python3 verify.py` here to check all 36 samples. To repeat a capture, use the [standalone staging script](../select-ios-page-scroll/stage.py) with a React Native 0.88.1 consumer dependency directory, the packed React and Utils archive directory, a fresh app directory, and the absolute path to `App.jsx.template`. Start Stim in the staged app directory, open the retained Fabric app against that Metro server, and wait for the fixture to display Complete. Run the following in each app workspace, then pass the two saved files to the verifier.

```sh
stim logs --source client --grep POPUP_EDGE --json > trace.ndjson
python3 /path/to/verify.py --traces /path/to/baseline/trace.ndjson /path/to/candidate/trace.ndjson
```
