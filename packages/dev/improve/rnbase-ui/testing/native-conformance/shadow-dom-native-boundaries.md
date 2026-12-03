# Fabric ancestry and selector boundaries

React Native 0.88.1 installs its own `Element`, `Document`, `Node` and `Text` globals. In `testing/native/shadow-dom-fabric.native.test.tsx`, the stock JavaScript Fabric renderer mounts a host, a nested text node and a sibling. The test records Fabric commits and supplies the corresponding results at the unavailable `NativeDOMCxx` boundary. The installed React Native public instances, getters and instance-handle resolution run unchanged. The separate renderer ancestry check walks the committed Fiber tree. This replay has no device or C++ renderer execution.

The test selects the real `@rnbase-ui/utils/shadowDom` native export. `parentNode` reaches the mounted parent. `Document.getElementById('match')` identifies a host with that `nativeID`. Looking up `'.match'` or an absent ID returns null. After React removes the target, the retained host still has its owner document, has no parent, and acts as its own root. The same document still resolves the mounted ancestor and sibling by ID.

Stock Fabric has no `Element.matches` selector API. The same bridge supports exact IDs and native tag names such as `RN:RCTView`. These APIs cannot evaluate the browser class, tag, or attribute selectors exercised by the originals. The packed baseline threw `current.matches is not a function` on both connected ancestry and a detached host. The native patch calls a matcher only when the element supplies one. It follows the parent links and returns null at their end. The published native declaration still accepts an element host and a string selector. The text-node test exercises the underlying JavaScript separately from that declaration.

## Original assertions

The five cases in pinned `packages/utils/src/shadowDom.test.ts` remain open in the utility inventory.

| Line | Native observation                                                                                                                                  | Browser assertion still open                                                                 |
| ---: | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
|   10 | The stock text node and its host parents resolve through the Fabric ancestry.                                                                       | A positive `button` selector match across two ShadowRoots.                                   |
|   24 | The installed classes expose neither slot assignment nor ShadowRoot attachment.                                                                     | The `[data-testid="shadow-ancestor"]` match along a slot-assigned composed path.             |
|   39 | An unmounted Fabric host terminates without trying to match its owner document. Exact ID controls distinguish the retained host from mounted hosts. | A detached DOM element tested against a document root that positively matches `.match`.      |
|   47 | The stock element lacks a selector parser.                                                                                                          | The syntax error for `[` from the browser's selector matcher.                                |
|   53 | The separate native event tests cover the composed path with a supplied parent.                                                                     | A pointer event retargeted across a ShadowRoot and the positive match on the outer `button`. |

The regression fixture sits in the native renderer suite. It does not register any new upstream titles.

```sh
vp run build:rn
vp run test:rn:native -- --runTestsByPath shadow-dom-fabric.native.test.tsx
vp run test:rn:native-utils
```
