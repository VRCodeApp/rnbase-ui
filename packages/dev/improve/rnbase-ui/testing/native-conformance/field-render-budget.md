# Uncontrolled Field render budget

The generated native case retains all three edits (`a`, `ab`, `abc`) and both render-count assertions from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The fixture uses the public `Field.Control` and a render callback returning `TextInput`. The first edit may trigger one extra render to publish dirty and filled state. The second and third edits must leave the render count unchanged.

| Public package          | After mount | After `a` | After `abc` |
| ----------------------- | ----------: | --------: | ----------: |
| `489c9d5` baseline      |           2 |         4 |           6 |
| With native edit repair |           2 |         3 |           3 |

The registration regression verifies that an accepted edit takes ownership from a second control in the same Field. Submission returns the latest accepted text after a canceled edit and again after editing resumes. The controlled case still counts one render per subsequent accepted value from the caller.

The focused conformance run passed 930 tests across 59 suites. The separate native forms suite passed 26 tests. The native consumer typecheck, RN build, and targeted native forms JSSG tests passed.

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run.cjs \
  --testPathPattern='--field--control--|field-registration\.native\.test' \
  --testNamePattern='uncontrolled input changes|controlled input changes|latest accepted edit'
```
