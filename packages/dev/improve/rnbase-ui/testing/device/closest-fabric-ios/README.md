# Fabric selector lookup on iPhone

The retained iPhone 17e simulator ran the pinned React Native 0.88.1 app with Fabric and Hermes against the previous and repaired React and Utils archives. The fixture uses the public native Button and host components, stock Fabric text and view refs, and the public `closest` utility. The capture verifies the fixture and package bytes against the Metro source map. [Fixture](App.jsx.template) · [Observations and archive hashes](observations.json)

| Observation                                                                    | Packed baseline                                | Packed repair                          |
| ------------------------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------- |
| A Fabric text node has its mounted paragraph as parent                         | Yes                                            | Yes                                    |
| The text node finds the nearer matching button and a matching test-ID ancestor | No                                             | Yes                                    |
| The descendant tap reaches the button with the touched view as its source      | Yes                                            | Yes                                    |
| The listener resolves the touched view to its nearest button                   | No                                             | Yes                                    |
| A connected target finds the app root and the Fabric document element          | No                                             | Yes                                    |
| A removed target has no parent and retains its owner document                  | Yes                                            | Yes                                    |
| The removed target returns null and the two roots still match directly         | Null from the target, no positive root matches | Null from the target, both roots match |
| `[` from the retained detached target                                          | Returns null                                   | Throws `SyntaxError`                   |

The device emitted a single touch event for the tap. The stock JavaScript Fabric replay also delivered a pointer-down sample to the descendant and checked the original pointer assertions. The browser ShadowRoot and slot residuals are tracked in the utility inventory. [Originals and renderer coverage](../../native-conformance/shadow-dom-native-boundaries.md)

## Reproduce

Run `python3 verify.py` to check the saved observations. For a live replay, use the retained Fabric app with the simulator in Shutdown. Stage each archive pair with a React Native 0.88.1 consumer dependency tree that includes css-select 6.0.0 and its dependencies.

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" "$PWD/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
```

Each capture restores the simulator to Shutdown, restores the app preferences, and stops its own Metro session.
