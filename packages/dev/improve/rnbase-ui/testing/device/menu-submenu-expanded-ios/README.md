# iOS Menu submenu expanded state

On an iPhone 17e simulator running iOS 27.2, tapping **More** opened a submenu with **Alpha** and **Beta**. The platform accessibility tree then reported the value `expanded` on **More**. Tapping **Alpha** closed both menus and cleared the value on **Open menu**. Both runs produced the same sequence across eight snapshots. The Metro source map matched 236 React package modules and 37 utility package modules to their archives. The retained app and preferences matched their original hashes after shutdown. [Recorded accessibility snapshots and package hashes](receipt.json)

| After         | Open menu value | More value | Visible submenu items |
| ------------- | --------------- | ---------- | --------------------- |
| Initial mount | Empty           | Hidden     | None                  |
| Tap Open menu | expanded        | Empty      | None                  |
| Tap More      | expanded        | expanded   | Alpha, Beta           |
| Tap Alpha     | Empty           | Hidden     | None                  |

The pinned browser pointer case checks the trigger’s HTML `aria-expanded` attribute. This replay checks the accessible value exported by iOS after touch input. Separate packed renderer checks deliver Enter and ArrowRight, observe the focus request on Alpha by host identity, and verify that the submenu trigger omits the expanded state. Physical keyboard routing, VoiceOver speech and its timing remain open. [Pinned browser tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/submenu-trigger/MenuSubmenuTrigger.voiceOver.test.tsx#L48) · [Packed renderer cases](../../native-conformance/menu-submenu-voiceover.native.test.tsx)

Run `python3 replay.py` to check the captured values and visible controls. For a fresh run, use the standalone consumer staging script with the archive directory, dependencies and this fixture, then start Stim and open the app in an agent-device session. With both menus closed, run `python3 replay.py --session SESSION`. Each press uses the center of the matching control’s measured bounds. [Fixture](App.jsx.template) · [Consumer staging script and argument order](../select-ios-page-scroll/stage.py)
