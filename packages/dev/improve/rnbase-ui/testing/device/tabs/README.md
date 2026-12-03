# Tabs geometry on iOS Fabric

Use the retained React Native 0.88.1 Fabric Debug executable on an exclusive iPhone simulator. The fixture stages the public React and Utils archives and uses Stim for its Metro workspace. No native rebuild is required when the app's native dependencies match.

```sh
vp run build:rn
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-tabs.XXXXXX")"
bash "$testing/device/collections/stage.sh" "$run/app" "$testing/device/tabs/App.jsx.template"
cd "$run/app"
stim start --json > "$run/metro.json"
python3 "$testing/device/tabs/replay.py" --app "$PWD" --metro "$run/metro.json" \
  --udid "$simulator_udid" --bundle-id "$installed_bundle_id" --evidence "$run/evidence"
stim logs --errors
stim stop
```

Pass `--probe layout`, `--probe transforms`, `--probe scroll`, `--probe perf`, or `--probe longhands` to replay particular sections. The fixture uses real agent-device taps for selection and real swipes in the nested scroller. For the transformed list it calls the native ScrollView's `scrollTo` command, matching the pinned test's programmatic scroll. Each sample reads the current Fabric viewport rectangles and public indicator state. The layout and scroll probes also capture native layout, content extent and scroll offset. The sample control updates a separate status component so sampling leaves the Tabs tree alone.

In each axis the inactive tab supplies a negative control for overlap. The previous indicator rectangle supplies a second control when the active tab moves. Clearing the selection removes both indicators' measured state. The 100-tab performance fixture resizes one inactive tab from its own state under StrictMode, keeping the rest of the fixture out of that update.
The frame and offset assertions allow one point for layout rounding.

## Pinned indicator declarations

The source is `tabs/indicator/TabsIndicator.test.tsx` at the pinned Base UI revision. This table identifies each existing geometry row and the corresponding device checks. The existing renderer tests retain the exact upstream mapping.

| Pinned declaration                                                                       | Native replay checkpoint                                                                                                                          | Remaining upstream assertion                                 |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| should set CSS variables corresponding to the active tab                                 | Initial horizontal and vertical draws check four offsets, two dimensions and both indicator frames                                                | Computed CSS custom properties                               |
| should update the position and movement variables when the active tab changes            | LTR horizontal, vertical and RTL taps move the selected and indicator frames and verify physical direction. Controlled selection returns to C     | Computed CSS custom properties                               |
| should update the position variables when the tab list is resized                        | The 36-point list resize grows the active tab and both indicators in both axes                                                                    | Computed CSS custom properties                               |
| should account for scroll and border when the tab list is transformed                    | Scaled, bordered list scrolls 78 points in each axis. All four content-relative offsets agree with independently measured frames and scroll       | Computed CSS custom properties                               |
| accounts for a scrolled container between the tab list and the active tab                | Horizontal and vertical swipes move the viewport frames without changing the selected tab's local layout                                          | Covered on native                                            |
| overlays the active tab when an ancestor has a 2D rotation                               | Both indicator frames overlap the rotated active tab, and its local offsets remain stable                                                         | Covered on native                                            |
| overlays the active tab when an ancestor has a size-preserving flip                      | A horizontal flip moves the active tab and both indicator frames to the same position                                                             | Covered on native                                            |
| sets transformed offsets relative to the tab list when the list is not the offset parent | A rotated static list uses a distinct containing block and retains list-relative indicator offsets                                                | Computed CSS custom properties                               |
| overlays the active tab when an ancestor has a 3D rotation (#4837)                       | Perspective and Y rotation change the viewport width while both indicator frames overlap                                                          | Covered on native                                            |
| follows the active tab when it has its own transform translation                         | Numeric X and Y translations move the native tab and both indicators by the same amounts                                                          | Covered on native                                            |
| follows the active tab when the translate longhand uses percentages                      | Fabric resolves 50% and 25% translations against the selected tab's dimensions. Both indicators overlap before and after clearing the translation | CSS percentage translate longhand                            |
| updates position when a different tab resizes                                            | The inactive B resize moves the selected tab and both indicators in each axis                                                                     | Computed CSS custom properties                               |
| keeps observing a tab whose rendered element type changes                                | B's native tag changes and its later resize moves both indicators in each axis                                                                    | HTML anchor host identity and computed CSS custom properties |
| falls back to offset positions when the tab list is scaled to zero                       | The viewport frames collapse and public logical offsets and size stay finite and unchanged                                                        | Computed CSS custom properties and HTML hidden attribute     |
| updates position when a new tab is inserted and then resized                             | Insertion and a separate subsequent resize both move the selected tab and both indicators on each axis                                            | Computed CSS custom properties                               |
| updates all indicators when a different tab resizes                                      | Both indicators track the selected tab in the sibling resize checkpoints                                                                          | Computed CSS custom properties                               |
| perf: single tab resize does not fan out excessive indicator rerenders                   | Two indicators each render fewer than five times when one of 100 tabs resizes under StrictMode                                                    | Computed CSS custom properties                               |

The inline pre-hydration script, CSP and browser hydration rows remain browser-only. Tabs List keyboard traversal, disabled focus, and accessibility name announcements retain their existing residuals. The RTL replay verifies touch selection and frame direction, while the upstream RTL keyboard tests still require independent OS focus evidence.

## Standalone CSS transforms

The `longhands` probe mounts three 80 × 32 point tabs and selects the third, whose native layout starts at `(160, 0)`. It samples an untransformed mount, then mounts the three candidate lists with their native transforms already applied. The replay preserves the pinned requirement that each indicator edge be within one point of the corresponding active tab edge. The first two cases also confirm that the indicator has a visible, nonzero frame. The inactive first tab and the previous, untransformed indicator frame are negative controls for each case.

| Pinned declaration                                                            | Fabric result                                                                                                         | Browser residual                                    |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 382 · overlays the active tab when an ancestor uses the rotate longhand       | Native 40° ancestor rotation. The tab and indicator measure 81.85 × 75.94 points at the same position.                | CSS `rotate: 40deg` and the HTML `hidden` attribute |
| 392 · overlays the active tab when an ancestor uses a flipping scale longhand | Native horizontal ancestor flip. The active tab and indicator move 160 points left and keep their 80 × 32 point size. | CSS `scale: -1 1` and the HTML `hidden` attribute   |
| 446 · follows the active tab when it uses the translate longhand              | The active tab and indicator move 12 points right and 4 points down, with both dimensions unchanged.                  | CSS `translate: 12px 4px`                           |

The iPhone 17e simulator ran the retained iOS 27.2 Fabric app. Its Metro source map matched the installed public Tabs export and native indicator implementation byte for byte to the React archive. The screenshot shows the indicator border over all three active tabs. Physical-device verification remains open. [Fabric measurements, screen samples and package identity](./longhand-observations.json)

## Regression

On the retained iPhone 17e, applying the percentage translation increased the measured content width from 234 to 288 points. Clearing it restored 234 points and left the indicator's published right edge at 61 instead of 7. The corresponding renderer control reproduces that split with the first extent read returning Fabric's old width. The native patch schedules a follow-up measurement for tab translation changes and deduplicates an unchanged result through the existing layout equality check. With the rebuilt public archive, both indicators publish 7 after clearing. [Recorded measurements](./observations.json)

The rebuilt archive passed 39 simulator samples, including both scroll paths and the horizontal RTL layout. The 100-tab resize produced four renders per indicator. All 229 focused renderer cases passed in 12 suites, and the strict native consumer and packaging-tool checks passed. The retained executable's checksum matched across the replay. The agent-device claim and isolated Metro port were released, and the simulator returned to its initial shutdown state.
