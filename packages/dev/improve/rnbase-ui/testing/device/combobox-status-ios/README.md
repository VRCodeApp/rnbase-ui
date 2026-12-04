# Combobox status text and iOS announcements

The pinned Base UI test checks the status role and the exact text `Searching…` on mount and after 200 ms. On an iPhone 17e simulator running iOS 27.2, the stock Fabric view reported that exact text at both checkpoints. A second view retained a literal word joiner, confirming that the readout preserved invisible characters. The packed renderer also checked the role against the status host. Changing the role or appending a word joiner failed the original case. [Upstream test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/status/ComboboxStatus.iOS.test.tsx#L25) · [Native counterpart](../../native-conformance/combobox-live-regions.native.test.tsx)

| Interaction                                | Original iOS announcement request | Repaired iOS announcement request |
| ------------------------------------------ | --------------------------------- | --------------------------------- |
| Mount a visible status                     | Searching…                        | Searching…                        |
| Mount a closed popup with retained content | Draft                             | None                              |
| Open it                                    | None                              | Draft                             |
| Close it                                   | None                              | None                              |
| Change the hidden text                     | Finished                          | None                              |
| Reopen it                                  | None                              | Finished                          |

The same retained Fabric host survived all five interactions, including the hidden text change. Its identifier appeared in the accessibility snapshot only while the popup was open. The fixture forwards and records calls to the React Native announcement API. Audible VoiceOver speech remains unmeasured. Metro source maps matched the fixture and the native modules loaded from each package archive. The retained app files and preferences matched their original digests after shutdown. [Fixture](App.jsx.template) · [Device measurements and hashes](receipt.json)

Run `python3 replay.py` here to verify the saved evidence. To repeat the live check, stage the fixture with each build’s two package archives, start Stim in the staged app and open the retained Fabric app with agent-device using that Metro port. From the staged app directory, run `python3 /path/to/replay.py --session SESSION --build candidate` using Stim’s agent-device state directory. Use `--build baseline` for the original package. [Staging script](../select-ios-page-scroll/stage.py) · [Replay](replay.py)
