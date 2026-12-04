# Event targets on mounted iPhone views

The two Base UI utility tests ask which node an event points to during and after dispatch. On React Native 0.88.1, an agent-device tap on either of two sibling views reached the parent listener. The packed utility returned the tapped child in both cases. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/utils/src/shadowDom.test.ts#L74) · [Fixture](App.jsx.template) · [Captured events and package hashes](observations.json)

A separate control dispatched a bubbling click from the first child. The listener received that same event on the parent. Its composed path began at the child and ended at the Fabric document. Giving the utility that path alongside a different fallback target still returned the child. Once dispatch finished, the path was empty, the current listener was null and the event still pointed to the child.

The packed renderer exercises the public imperative event methods with React Native’s imperative-events flag enabled. The retained iPhone binary has those methods disabled on view refs, so the fixture invoked React Native’s EventTarget prototype on the mounted view for the programmatic click. The two ordinary taps used the app’s stock touch handler.

## Replay

Run `python3 verify.py` to check the saved evidence. For a live run, stage the packed React and Utils archives in a standalone consumer with the pinned React Native dependencies and the retained iOS debug app in Shutdown. From this directory run:

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" "$PWD/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/cache" stim start --json --reset-cache > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
python3 verify.py "$run/capture.json"
```

The capture checks the resolved utility against the running Metro source map and packed archive, restores the simulator preferences and initial power state, and releases Metro.
