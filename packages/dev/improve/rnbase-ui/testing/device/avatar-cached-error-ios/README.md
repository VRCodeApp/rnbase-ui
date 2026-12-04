# Cached Avatar image errors on iOS

The pinned Base UI test expects a cached image failure to reach `onLoadingStatusChange("error")` with no `idle` callback. An iPhone 17e simulator exercised that sequence with a real cached HTTP response and the packed public Avatar. The browser fixture discovers the failure synchronously from `complete` and `naturalWidth`. The native image decoder delivers an error event. [Original test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/avatar/image/AvatarImage.test.tsx#L202) · [Native counterpart](../../native-conformance/avatar.native.test.tsx)

| Action                                                           | Total HTTP requests | Result                                                |
| ---------------------------------------------------------------- | ------------------: | ----------------------------------------------------- |
| Load corrupt PNG bytes using a stock Image                       |                   1 | Decode error. The URL entered the iOS cache.          |
| Mount a cache-only Avatar for the same URL                       |                   1 | Loading, then error. Fallback visible.                |
| Mount a cache-only Avatar for a fresh URL                        |                   1 | Loading, then resource unavailable. Fallback visible. |
| Reload the original URL after the server switches to a valid PNG |                   2 | Loading, then loaded. Avatar visible.                 |
| Mount a cache-only Avatar for the refreshed URL                  |                   2 | Loading, then loaded. Avatar visible.                 |

The replay measured cumulative requests after each native callback. It distinguished a cached decode failure from a cache miss. The package bytes and Metro source map were verified, and the app preferences, cache contents and simulator shutdown state were restored. [Fixture](App.jsx.template) · [Device observations and package hashes](receipt.json)

Run `python3 replay.py` here to verify the recorded result. For a live replay, redirect the JSON-lines output of `python3 serve.py` to a new file. Stage the fixture and both package archives with the shared staging script, start Stim and open the retained Fabric app with agent-device using that Metro port. In the staged app directory, run `python3 /path/to/replay.py --session SESSION --requests /path/to/requests.ndjson` using Stim’s agent-device state directory. Each launch uses a fresh image URL. [HTTP fixture](serve.py) · [Staging script](../select-ios-page-scroll/stage.py)
