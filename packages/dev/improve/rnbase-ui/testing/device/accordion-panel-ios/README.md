# AccordionPanel exit and Activity on iPhone

This audit follows two declarations in `AccordionPanel.test.tsx` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`.

| Declaration                                                                                                              | Pinned check                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CSS transitions › keeps the closing panel visible until its exit transition completes when switching items`             | With the first panel open and both set to `keepMounted`, press Trigger 2. The original panel is ending, remains visible and exposes a pixel-valued CSS height while the second is already open. The first hides at completion. [Line 137](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/accordion/panel/AccordionPanel.test.tsx#L137-L205) |
| `React.Activity › does not replay open keyframe animations from inline styles when revealing a panel opened by the user` | Press the trigger from an initially closed state, wait for the entrance to finish, hide and reveal the same React Activity, then inspect the original panel's open attribute and animation list. [Line 209](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/accordion/panel/AccordionPanel.test.tsx#L209-L282)                               |

## Native counterpart

The retained iPhone 17e runs iOS 27.2 and RN 0.88.1 Fabric with React 19.3.1 and Hermes. Agent-device drives the public triggers and the Activity toggle. The fixture records public native refs, `getBoundingClientRect`, the component's emitted state props and motion callbacks. The simulator framebuffer recording checks painted heights separately. A colored marker outside the panels identifies each phase. The agent-device recording wrapper timed out before input on the first attempt. The direct framebuffer recorder completed the capture with the same fixture and agent-device input. [Fixture](App.jsx.template) · [Input replay](capture.py) · [Layout and paint verifier](verify.py)

- The exit fixture begins with a 96-point first panel and a closed 72-point second panel. Its `onExit` callback applies a 300 ms linear React Native Animated height to the retained public render host. Its negative archive disables only the `Accordion.Panel` exit hold. The same callback and second-panel trigger still run.
- The Activity fixture passes the animated height through the public inline `style` prop. A user's opening starts a 100 ms sequence through 48 and 96 points. The fixture uses the real `React.Activity` component. The control deliberately runs the same entrance when Activity reconnects effects for an already-open panel. Both trials begin closed and use the same trigger, duration, Activity toggle, and panel geometry.

The source browser tests constrain inline CSS keyframes, transition detection, the CSS height custom property, `hidden` and `getAnimations()`. The RN counterparts use consumer-supplied Animated motion, the public exit hold and mounted native bounds. Both source suites skip jsdom, and Activity also skips React versions below 19. This replay covers the installed RN Fabric Activity path. Browser CSS discovery, serialization and animation lists are outside that path. The server-side and `hiddenUntilFound` neighbors were outside these trials.

## Measured exit

Trigger 2 delivered one `trigger-press` with value `[1]`. Panel 1 kept host 1 and started at `(48, 224, 142, 96)` in logical points. It reported ending style and disabled pointer input while panel 2 was already open at 72 points tall. Eight intermediate Fabric heights ranged from 85 to 10.33 points. In 18 video frames the green panel painted 71–72 rows while the red panel shrank from 85 to 5 rows. The completion callback succeeded after 303.6 ms, and panel 1 retained host 1 with `display: none` and zero bounds. Panel 2 settled at `(48, 272, 142, 72)` on its original host.

The no-hold archive starts the same callback and cancels it after 6.8 ms. It removes the ending style before the original renderer assertion and produces neither intermediate native heights nor intermediate red-and-green frames. The second panel still opens on its original host. The two exact renderer cases pass on the baseline, while only the exit case fails against the no-hold archive.

## Measured Activity reveal

The user's trigger press set value `[0]` and started one entrance. The baseline video sampled a 25-row intermediate frame and then the full 96 rows. Host 1 stayed connected and open with zero bounds and no blue paint while Activity was hidden. The first revealed frame measured and painted the full 96-point panel at its original `(48, 224, 142, 96)` bounds. The same host stayed open with no starting style and no second entrance callback.

The replay control reconnects the same host and starts a second consumer animation even though Accordion still reports open and idle. Fabric sampled reveal heights of 10.67, 43.33, 63.33 and 95 points before reaching 96. The camera showed seven intermediate frames below 94 rows, followed by 95 and then 96. This detects an entrance replay independently of ref continuity and the open attribute.

The baseline showed no native mismatch for either audited declaration. The mounted measurements apply to this iPhone simulator and retained RN version.

## Reproduce

The staged baseline reuses the archives from `e5fdc6e1`. A new `vp run build:rn` and `pnpm pack --ignore-scripts` at `14fc7aeb60cc8a8cda8756dd1ceae43b68731b74` reproduced both archive hashes. Metro's maps verified 51 native React modules and 17 native utils modules in each lane. The fixture hash is `19699b175c32f727dd686deaea93fab28c274d160faef58571b3bb4ce07d2311`. The checked observations include the Metro source map, packed AccordionPanel, video and retained app hashes. [Archive and sample receipts](observations.json)

| Archive                     | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| React baseline              | `364815f8e21824b6588e3598032649d633765d989314a2cd38fd315172003807` |
| React without the exit hold | `10a07355a1a83afa87bf26f90e116bf24e06440752d49939c6c5d04128ae4aee` |
| Utils in both lanes         | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The raw recordings, Stim traces, renderer reports and paired archives are under `~/Library/Caches/rnbase-ui/accordion-panel-14fc7aeb/replay`. Stage a fresh standalone RN 0.88.1 consumer with the exact fixture and archive pair. The `no-exit-hold` directory name selects the switch-only replay, and its Jest command is expected to exit nonzero. The baseline also runs the two Activity trials. [Consumer stager](../select-ios-page-scroll/stage.py) · [Archive control](make-control.py)

```sh
python3 "$fixture/make-control.py" "$run/baseline/archives" "$run/no-exit-hold/archives"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$lane/resolution.jsonl" \
  node "$suite/__run.cjs" --testPathPattern '^.*disclosure\.native\.test\.tsx$' \
    --testNamePattern 'Accordion.Panel.*(keeps the closing panel visible|does not replay open keyframe animations from inline styles when revealing a panel opened by the user)' \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$lane/jest.json"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$udid"
python3 "$fixture/verify.py" "$run" > "$run/observations.json"
```

The inventory matched one passing renderer execution to each of the two pinned titles. Both successful Stim runtime error queries were empty. The simulator was restored to Shutdown and released with matching app and preference hashes. Stim released the owned listener on port 8082.
