# NavigationMenu focus with stock Android flags

The public Trigger and Link refs were mounted in a PortalHost on Android API 35 with React Native 0.88.1. On the parent package a primary mouse release opened the menu, but the trigger had no input focus. Calling the original Link ref’s `focus()` also left focus empty. RN exposes that method on stock View refs even when its imperative focus feature is disabled. Earlier passing replays had enabled imperative View focus and pointer dispatch. [Earlier mouse and Tab measurements](navigation-mouse-tab.md)

The stock Trigger and Link now use the enclosing host’s native focus command for a caller’s focus request. They preserve the forwarded host object. A primary mouse click can focus the trigger through Android’s matched responder release when pointer dispatch is off. A real finger tap opened once and left input focus empty.

| Upstream declaration  | Measured outcome                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List 77               | Right twice reached Middle and Last. After removing First, Left returned to the same Middle ref.                                                                             |
| Root 1492             | A mouse click opened the menu. The original Link took focus through its ref. Escape unmounted the content, returned focus to the same Trigger and emitted one close request. |
| Root 1567, 2411, 2534 | Forward Tab visited both links, the second trigger and Outside. Reverse Tab returned through the trigger to Before. Leaving the menu closed it without taking back focus.    |
| Root 2367, 2504       | Tab traversed the active panel after a trigger switch. Reverse Tab returned to the last link and preserved the active panel.                                                 |
| Root 3295, 3329       | After clicking the trigger, each level’s original link took focus. Down, Down, Up, Up visited both nested triggers and returned to that link across two and three levels.    |
| Root 4234, 4265       | Tab and Shift+Tab moved between nested triggers and links. Inactive panels stayed unmounted.                                                                                 |
| Trigger 167, 200      | The mirrored RTL arrow exposed the mounted link. ArrowDown, Enter and Space each kept the same trigger focused with the link visible on the next animation frame.            |

These thirteen declarations cover fifteen upstream registrations. The following measurements retain qualifications.

- **Root 1520.** Primary mouse release focused the trigger. Clicking Outside activated its Button and dismissed the panel once. Android left input focus empty after the outside click.
- **Root 2031, 2184, 2436 and 4216.** The disabled trigger stayed closed on ArrowDown. Manual exit retained the blurred popup until explicit unmount. Tab moved through an arbitrary Pressable to Outside and from the last nested link to the next top-level trigger. The native checks read expanded state on the hosts. The originals also inspect literal HTML attributes.
- **Root 1545.** Hover opening and dismissal were measured with pointer dispatch enabled. The mounted JVM exchange does not establish hover delivery with default flags, installed Fabric transport, hardware-device delivery or iOS navigation.

## Verification

The default profile disabled generic key events, imperative View focus, imperative events and pointer dispatch. The second profile enabled the last three flags, and the third enabled all four. Every case records the flags reported by the JVM. The suites passed 28, 29 and 33 mounted scenarios respectively. The ordinary renderer passed 361 tests across 31 suites, and both fixture type checks compiled 451 files.

The focus-ref fault in the packed hardware scope broke the expected scripted focus and left the mouse-only and finger controls passing. Removing only responder mouse recognition from the packed trigger broke five of eight checks while the keyboard Escape and finger controls passed. Withholding the native Tab registration broke all nine traversal cases and preserved keyboard Escape. All three controls used the same Android classes as the candidate.

| Public archive             | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| Parent React at `d43791b8` | `4f350b8dc7c3496940a260fb1ae9f6c4d05f97c8d3ad58e57e452665f175aa0b` |
| Candidate React            | `c388db0021e4976af38fed052013ee91937295ebe714f370bec887c7e9a968f9` |
| Utils in both pairs        | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

For the all-default replay, use the existing Gradle and packed renderer commands with `-PnavigationDefaultFlags=true` and `RNBASE_NAVIGATION_DEFAULT_FLAGS=1`. For the stock-key profile use `-PnavigationStockKeyEvents=true` and `RNBASE_NAVIGATION_STOCK_KEYS=1`. Each exchange directory contains the commands, projected host tree, Android events, focus destinations, requests and Jest results. The three passing captures are under `~/Library/Caches/rnbase-ui/navigation-focus-d43791b8/verified-{defaults,stock,opt}`. [Exchange commands](navigation-focus.md#reproduce)

## List 29 page-key propagation

The pinned vertical list contains one trigger. After the trigger took focus through its public ref, ArrowUp and ArrowDown stayed inside the list. On parent `c8e08156`, the ancestor also missed PageDown with Android’s default key settings. The registered stock trigger now forwards hardware PageDown and PageUp from its View listener when generic keys are disabled and lets Android continue handling both phases. With generic keys enabled, React Native supplies the events.

The API 35 replay received one down and one up per page key at the original trigger. Its parent received one keydown, the menu stayed closed, and the same Android View retained focus. A second trigger called `stopPropagation()` and the ancestor received zero calls. Both cases passed with default and generic keys. Replaying the original Android class on the same fixtures removed both page callbacks on stock Android. With generic keys enabled, RN 0.88.1 names the two keys `Unidentified`. The upstream assertion checks the ancestor call count.

The matched React archive has SHA-256 `888b26a7ed34957660d813daaf75a0efcbef3c3936ca228c93a02029cabbdd26`. The Utils archive has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Select `^(list-29|control-page-stop)$` with `RNBASE_NAVIGATION_FOCUS_FILTER` in the [mounted replay](navigation-focus.md#reproduce).
