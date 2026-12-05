# Visually hidden Utils in an Android window

The verification starts at `f067679469ff3dc8c2ee92551f0675965ec9b28e`. The Base UI pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the `visuallyHidden.test.tsx` blob is `a2e114489efbd864ff0a7df0eb20ec42d0dc0904`. The separate Utils runner uses the three original declarations at lines 13, 40 and 55 and retains all eleven exact titles and partial classifications. [Pinned utility suite](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/utils/src/visuallyHidden.test.tsx)

The packed styles enter stock React Native 0.88.1 component commits. The C++ Yoga fixture calculates frames from those commits. The JVM harness lays out the resulting stock React Native Views, horizontal and vertical ScrollViews and ReactEditTexts in a mounted API 35 Window at density 1. View dimensions, window coordinates, visibility, focus, offsets and event payloads are read from the mounted Android classes. The harness applies the committed 20-point translation through `View.setTranslationY` because the Android JNI transform parser is unavailable in the JVM. The host frames are a projection of the calculated Yoga layout. Installed Fabric layout transport, device input and paint remain outside this measurement.

## All eight width variants at line 13

Each stock viewport measured `100 × 100`. The mounted native content measured `100 × 100` and the native `scrollToEnd` command left the offset at `(0, 0)`, with neither horizontal direction scrollable. Both the native scroller and translated content reported their requested layout directions.

| Scroller | Content | `visuallyHidden` content width and end x | `visuallyHiddenInputPinned` content width and end x |
| -------- | ------- | ---------------------------------------- | --------------------------------------------------- |
| LTR      | LTR     | `100`, `0`                               | `100`, `0`                                          |
| LTR      | RTL     | `100`, `0`                               | `100`, `0`                                          |
| RTL      | LTR     | `100`, `0`                               | `100`, `0`                                          |
| RTL      | RTL     | `100`, `0`                               | `100`, `0`                                          |

The 1-point editor sat at `(0, -1)` relative to the translated child, and the pinned editor measured zero at `(0, 0)`. A normal-flow 160-point editor widened real content to 160 points and scrolled to x = 60 in both scroller directions. The original `scrollWidth`, `clientWidth` and CSS transformed containing block remain browser assertions.

## Both focus variants at line 40

The stock vertical viewport measured `300 × 160` with 5000 points of content and a 2000-point top inset in its content View. A React Native scroll command established y = 1500. The shipped TextInput ref then sent `focus` and `blur` through its stock manager. Android reported exact focus/blur targets, native offsets and `topScroll` payloads.

| Editor                                                   | Stock configuration           | Offset at real focus |
| -------------------------------------------------------- | ----------------------------- | -------------------- |
| `visuallyHidden`, `[0, -1, 1, 1]` local bounds           | Default                       | 0                    |
| `visuallyHiddenInputPinned`, `[0, 0, 0, 0]` local bounds | Default                       | 0                    |
| `visuallyHidden`                                         | `scrollsChildToFocus={false}` | 1500                 |
| `visuallyHiddenInputPinned`                              | `scrollsChildToFocus={false}` | 1500                 |
| Visible `100 × 40` editor at y = 2000                    | Default                       | 1880                 |

The initial parent replay explicitly expected 1500 with the default ScrollView and failed both focus rows, with the other nine passing. The mounted case now checks the default result and the independent scroller-policy control for each style. The default React Native Android scroller calculates scrolling for every focused descendant, including the zero-size editor. Supplying the documented scroller setting preserves focus while removing `topScroll` in these tests. No product style change is warranted for this scoped scroller policy. The original `window.scrollY`, native HTML form validation and a default no-scroll outcome remain outside the Android equivalent. The retained iPhone capture already shows both hidden editors keeping y = 1500. [iPhone measurement and prior style correction](../../device/visually-hidden/README.md)

## Offscreen host at line 55

The stock View at the fixture window edge measured `[0, -1, 1, 1]`, giving bottom zero and no global visible extent. A second fixture placed the same style under a containing View at `[10, 60]`. The hidden View measured `[10, 59, 1, 1]` and the following sibling still started at local y = 26. A 1-point normal-flow control occupied `[0, 0, 1, 1]` at the window edge and moved the sibling to y = 27. The nested result establishes native parent-relative placement. The original CSS fixed-position and DOM `getBoundingClientRect()` calculations remain browser assertions.

## Package identity and reproduction

| Fresh packed archive | SHA-256                                                            |
| -------------------- | ------------------------------------------------------------------ |
| React                | `96be71445e51cc85b2c1fb96b8f81e51f7bf827af05d29e7f4b2602eda63f974` |
| Utils                | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The packed Utils audit maps 182 passing rows across 27 suites, with 16 partial and one open of 183 pinned rows. The three visuallyHidden declarations bind exactly eight, two and one titles. The remaining declarations and classifications match the parent. All eleven fallback renderer cases pass. The packed React neighbors pass 133 tests in eight suites, including hidden Button and Checkbox tab eligibility, form consumers and Toast viewport interactions. Three mounted NavigationMenu 3558 and 3622 variants also pass on the extended Yoga harness. Workspace and packed strict fixture compilers each check 441 fixture files with 62 public module resolutions.

Stage matching tarballs as described in the [packed resolver setup](../composite-form-space.md#reproduce-with-isolated-package-archives). Use the [Android JVM prerequisites](README.md) and a fresh exchange directory. Compile the Yoga harness from the same React Native source used by the fixture. Start the runner and the JVM test concurrently.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
rn_package="$(cd "$fixture" && node -p 'require.resolve("react-native/package.json")')"
yoga_root="$(dirname "$rn_package")/ReactCommon/yoga"
find "$yoga_root/yoga" -name '*.cpp' -print0 |
  xargs -0 "${CXX:-c++}" -std=c++20 -O2 -I "$yoga_root" \
    "$fixture/android-focus-scope/navigation-menu-yoga.cpp" -o "$exchange/yoga"

SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_VISUALLY_HIDDEN_EXCHANGE="$exchange" RNBASE_VISUALLY_HIDDEN_YOGA="$exchange/yoga" \
  RNBASE_UTILS_RUNTIME_REPORT_FILE="$exchange/utils.json" \
  node "$fixture/__run-utils.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='utils--visuallyHidden'

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*VisuallyHiddenWindowTest.measuresPackedHiddenStylesInStockScrollViews' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PvisuallyHiddenExchange="$exchange"
```

Omit the test pattern to run the full packed utility census with the mounted variant. Ordinary discovery retains a renderer fallback. The raw requests, responses, package resolution log, utility results and parent counterexample are in `~/Library/Caches/rnbase-ui/visually-hidden-android-f0676794`.
