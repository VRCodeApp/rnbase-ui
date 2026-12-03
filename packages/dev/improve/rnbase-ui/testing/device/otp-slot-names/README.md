# iOS OTP slot names

The retained iPhone 17e Fabric app ran identical fixtures from the baseline and candidate React and utils archives. Agent-device read the native accessibility label of each of the six stock `TextField` elements by its identifier, through the `Field.Label` and `OTPField` exports. A stock TextInput whose only naming prop was `accessibilityLabelledBy` had an empty label even though the target text was visible. A stock TextInput given `accessibilityLabel` exposed that text.

| Fixture state                       | Baseline                                                                         | Candidate                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Shared label                        | Slot 1 has the shared name                                                       | All six slots have the shared name                                                        |
| Competing labels                    | Slot 1 keeps the shared name, slots 2 and 3 use their own, slots 4–6 are unnamed | Slot 1 keeps the shared name, slots 2 and 3 use their own, slots 4–6 have the shared name |
| Shared label renamed                | Slot 1 follows the shared label, slot 2 follows its own rename                   | Slots 1 and 4–6 follow the shared label, slot 2 follows its own rename                    |
| Shared label removed                | Only slots 2 and 3 keep their names                                              | Only slots 2 and 3 keep their names                                                       |
| Shared label restored               | Slot 1 gets the new shared name                                                  | All six slots get the new shared name                                                     |
| Explicit native label on first slot | Slot 1 uses its `accessibilityLabel`                                             | Slot 1 uses its `accessibilityLabel`, slots 2–6 keep the shared name                      |

The React Native renderer also checks that the same six input hosts survive these transitions, that the first slot’s `aria-label` stays ignored when the label is removed, and that explicit slot and group ID references keep their scope. Native TextInput naming is verified on the retained iOS simulator. VoiceOver speech, other native environments and raw HTML `label`/`for` delivery remain outside this replay. [Native observations and package hashes](./retained.json)

## Original source audit

The originals come from `packages/react/src/otp-field/input/OTPFieldInput.test.tsx` at Base UI `ecd391a1`.

| Line | Original assertion                                                                                                                     | Coverage                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 852  | Every slot references `Field.Label` by ID. The description ID stays off every slot.                                                    | The existing native `Field.Label` test remains the mapping.                                                                                            |
| 871  | A raw sibling `label` with `htmlFor` matching the OTP root ID gives all six inputs the accessible name `Verification code`.            | The raw HTML association remains browser-only. The overlapping shared `Field.Label` behavior already has the line 852 mapping.                         |
| 893  | First slot is named `Verification code` and lacks `aria-label="Character 1 of 6"`. The second retains `aria-label="Character 2 of 6"`. | The partial replay covers those two name owners through public native props, and also checks the remaining slots, rerenders and label removal.         |
| 915  | With a first-slot `aria-label` and no associated label, exactly one warning reports that the first input ignores the prop.             | Existing native warning test.                                                                                                                          |
| 944  | Adding a raw HTML label suppresses the warning.                                                                                        | Browser-only HTML association.                                                                                                                         |
| 968  | Adding `Field.Label` suppresses the warning.                                                                                           | The existing native test is also run in a fresh process. The baseline had emitted a warning here, hidden in the combined run by warning deduplication. |

`OTPFieldRoot.test.tsx` separately checks that `Field.Label` associates with the first slot, that the description belongs to the group, and that explicit root `aria-labelledby` is forwarded only to the group. Those mappings retain their existing assertions.

## Replay

Build and pack the React and utils archives. Use a compatible retained RN 0.88.1 debug app and clone its JavaScript seed into a fresh directory for each archive pair. The retained simulator binary and its preferences are fingerprinted before launch and checked again after restoration.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/otp-slot-names"
bash "$fixture/../upstream-e2e/stage.sh" "$APP" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT"
cp "$fixture/App.jsx.template" "$APP/App.jsx"
(cd "$APP" && STIM_METRO_PORT="$PORT" STIM_METRO_CACHE="$CACHE" \
  stim start --wait 45 --reset-cache --json > "$METRO_JSON")
python3 "$fixture/replay.py" "$VARIANT" --metro "$METRO_JSON" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$EVIDENCE"
AGENT_DEVICE_STATE_DIR="$(jq -r .agentDevice.stateDir "$METRO_JSON")" \
  agent-device close --platform ios --udid "$SIMULATOR_UDID" --session "otp-slot-names-$VARIANT"
(cd "$APP" && stim stop)
```

`VARIANT` selects `baseline` or `candidate`. The runner records the native snapshots and checks the eight native text fields, including the two controls. Restore the original app preferences and simulator power state after the final run.
