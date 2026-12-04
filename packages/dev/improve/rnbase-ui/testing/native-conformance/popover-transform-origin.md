# Native Popover transform origin

The native Positioner supplies a measured `ViewStyle.transformOrigin` to its public host. The existing style merge gives a caller's style object, array, or state callback precedence over the calculated origin, and a render element's style takes precedence over the part style. Local `dir` and static native `style.direction` can override inherited direction for alignment. Static styles are available before placement, which determines the state passed to style callbacks.

All 19 declarations have exact-title native mappings. The previous catalog had 11 browser-only rows and eight native placement replays that omitted the origin assertion. The pinned fixture uses a 72 × 36 anchor and a 52 × 24 popup unless a case specifies another size. The native fixture supplies the same sizes, positions relative to a 400 × 300 collision boundary, and measurements through mounted Trigger and Arrow hosts and the Positioner's layout event. [Pinned cases](../../../../../../repos/com/github/mui/base-ui/packages/react/src/popover/positioner/PopoverPositioner.test.tsx#L296) · [Native replay](popover-transform-origin.native.test.tsx)

| Pinned line | Placement or anchor relationship                               | Pinned CSS value or formula                         | Native pivot in points |
| ----------- | -------------------------------------------------------------- | --------------------------------------------------- | ---------------------- |
| 301         | Centered bottom                                                | Half popup width, `0px`                             | (26, 0)                |
| 316         | Bottom start                                                   | `0% 0px`                                            | (0, 0)                 |
| 331         | Bottom start in RTL                                            | `100% 0px`                                          | (52, 0)                |
| 350         | Bottom start with local RTL                                    | `100% 0px`                                          | (52, 0)                |
| 365         | Bottom end                                                     | `100% 0px`                                          | (52, 0)                |
| 380         | Bottom end in RTL                                              | `0% 0px`                                            | (0, 0)                 |
| 399         | Right start                                                    | `0px 0%`                                            | (0, 0)                 |
| 414         | Left end with a 7-point gap                                    | `calc(100% + 7px) 100%`                             | (59, 24)               |
| 431         | Bottom start with a 7-point gap                                | `0% -7px`                                           | (0, −7)                |
| 446         | Top start with a 7-point gap                                   | `0% calc(100% + 7px)`                               | (0, 31)                |
| 463         | Bottom start moved 7 points along the anchor                   | `0% 0px`                                            | (0, 0)                 |
| 485         | Bottom start flush with a 2-point anchor despite arrow padding | `0% 0px`                                            | (0, 0)                 |
| 507         | Bottom end after alignment flips                               | `100% 0px`                                          | (240, 0)               |
| 531         | Bottom start shifted left by one point                         | `0% 0px`                                            | (0, 0)                 |
| 566         | Bottom start shifted left                                      | Anchor center relative to popup x, `0px`            | (199, 0)               |
| 598         | Bottom end shifted right                                       | Anchor center relative to popup x, `0px`            | (41, 0)                |
| 630         | Right start shifted up                                         | `0px`, anchor center relative to popup y            | (0, 97)                |
| 663         | Bottom start with a measured 10-point arrow                    | Half anchor width, `0px`                            | (36, 0)                |
| 683         | Bottom placement shifted into the anchor                       | Half popup width, anchor center relative to popup y | (26, 1)                |

Each pinned replay checks placement and projects two points from the mounted Positioner host's style after React Native's JavaScript origin parser. With `scaleX: 0.5` and `scaleY: 1.5`, the expected pivot stays fixed and a second point 16 points to the right and 12 points down moves to eight points right and 18 down. The fixture covers a clamped horizontal arrow whose center is four points from the anchor center and a moving anchor whose pivot changes while the popup's coordinates stay fixed.

The packed React and Utils archives ran with React 19.3.1 and React Native 0.88.1. The fixture and both archives resolved these peers to the same installed modules. The populated inventory matched all 19 upstream titles and seven native controls. The preceding archive failed all 19 upstream replays. Eighteen reached the scale check, and the local RTL case placed the popup at x=50 and expected x=70. The already supported state-style override passed on both archives.

All 297 tests passed across 20 focused packed suites, including shared positioning and the neighboring popup families. The archives had SHA-256 digests `8af248b7d7f24e2c6b66baba64798fae7edc95cf66cfd8093c9184c78b04d74c` for React and `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` for Utils.

Independent copies of the packed native runtime failed when the emitted origin was forced to the center, when placement ignored local direction, when a clamped arrow was replaced by the anchor center, and when a one-point shift was treated as a large shift. Those changes failed 12 of 12, one of one, one of one, and one of one selected assertions, respectively.

The inventory retains literal `--transform-origin` serialization as browser coverage. The first iPhone replay measured local RTL, out-of-bounds pivots and a caller override. A second replay measured all 19 placements and exposed a scaled arrow whose center moved 1.17 points on line 663. Reading the arrow's local Fabric layout holds its center to within one screen pixel and restores the clamped horizontal arrow's pivot from 8 to 10 points. The repaired renderer suite includes a fractional arrow whose pivot is 9.75 points. [First iPhone replay](../device/popover-origin/README.md) · [All 19 placements and measured arrows](../device/popover-origin/placements/README.md)
