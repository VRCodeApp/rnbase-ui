# Fabric ancestry and selector boundaries

The packed native `@rnbase-ui/utils/shadowDom` export uses Fabric's public node ancestry. It compiles selectors with css-select when an element lacks `matches`. Stock Fabric elements supply their native type name and ID. RNBase hosts also supply their committed semantic tag and attributes, including classes and test IDs. The browser runtime and declaration files in both archives compare byte for byte with the baseline.

The [stock Fabric test](../native/shadow-dom-fabric.native.test.tsx) mounts a parent, text descendant, and sibling. It verifies the public node types and IDs, then looks up the nearest native type and matching ID. Its renderer replays Fabric's committed tree at the `NativeDOMCxx` boundary. The [iPhone replay](../device/closest-fabric-ios/README.md) runs the packed exports with the installed C++ renderer and Hermes.

## Pinned originals

The utility inventory preserves the titles from Base UI `ecd391a1`. The native replay exercises all five closest rows through the packed export. [Pinned suite](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/utils/src/shadowDom.test.ts)

| Line | Original title                                                                   | Native coverage and residual                                                                                                                                                                                                                                                                  |
| ---: | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   10 | finds an ancestor across nested shadow roots from a non-Element node             | A Fabric text node walks through nested native hosts and selects the nearer of two matching buttons. The two ShadowRoot crossings remain browser coverage.                                                                                                                                    |
|   24 | follows the composed tree through slots                                          | Two PortalHost containers and the declaration site have matching ancestors. The projected child finds the selected destination before and after a change of container. The inline sibling finds the declaration site. HTML slot assignment and ShadowRoot attachment remain browser-specific. |
|   39 | returns null for a detached node instead of falling back to the document element | The connected target finds both a `.match` app root and the actual Fabric document element by its native tag. The retained target matches neither after removal. Both roots still match when queried directly. The renderer then removes the class and checks the same app root again.        |
|   47 | preserves native selector validation                                             | An unmatched valid selector returns null and `[` throws a `SyntaxError` on the detached native element.                                                                                                                                                                                       |
|   53 | finds an interactive ancestor outside a composed event target shadow root        | Fabric delivers one descendant pointer-down to the button listener and the resolved target finds its nearest button. A simulator tap verifies the corresponding native touch path. Pointer retargeting across a ShadowRoot remains browser coverage.                                          |

For line 24, forcing Dialog.Portal to render inline fails the first destination check. Keeping the initial container after the prop changes fails the original final identity assertion. Each control passes the other six tests in the shadowDom suite. [Mounted arrangement](closest-fabric-fixture.tsx)

The packed `61530785` baseline failed all four new closest rows. A separate negative control added a fallback from a detached host to its document element and failed the detachment row at the native root assertion. With the repair, the packed utility replay passed 180 of 183 rows in 27 suites with 16 partial rows. The focused packed families passed 253 tests in 26 suites. The native renderer suite passed 229 tests in 21 suites.

```sh
vp run build:rn
vp run test:rn:native --runTestsByPath shadow-dom-fabric.native.test.tsx
vp run test:rn:native-utils
```
