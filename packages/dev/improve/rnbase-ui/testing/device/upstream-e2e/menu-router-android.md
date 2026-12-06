# Android Menu link navigation

The Android 16 emulator replayed the click sequences at lines 235 and 283 of the pinned end-to-end suite. A primary mouse click opened the menu, and a second click navigated to Page one. Android Back restored the original menu heading and history entry. Clicking the trigger once and then the second link navigated to Page two. The driver checked the route pathname and the visible screen text at each destination. [Device observations](menu-router-android-observations.json)

| Original                                                  | Link implementation                                                                | Destination evidence                                                                                                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 235, navigates on click                                   | Stock `Menu.LinkItem` with an absolute application URI                             | Android delivered both URLs through `Linking`. The fixture passed each incoming pathname to the router, which mounted its matching screen. |
| 283, navigates when rendering React Router Link component | `Menu.LinkItem` with `render={<Link to={path} />}` from React Router Native 6.30.6 | Both Link instances received their primary press. The router pushed both original pathnames. Back popped to the original location key.     |

The fixture uses the public Menu and PortalHost exports from the packed React Native build. Each original menu is uncontrolled. Navigating away unmounts its route. Returning remounts it with the trigger visible. The popup host sits inside the router provider. Putting it above that provider placed the portaled Link outside the router context and the first popup produced a `useNavigate` context error.

The two controls changed the second destination independently. Changing the stock item's `href` to Page one sent Android that URI. Changing only the rendered Link's `to` to Page one sent the router there while the item's `href` still pointed to Page two. Each control failed the Page two assertion, and the other link implementation passed with the same fixture. Restoring the destination restored both passes.

The stock replay covers an Android app handling its own URL scheme. The custom replay covers React Router Native's published Link and in-app history. The pinned browser fixture uses React Router 8.5.3's web Link. In the earlier iPhone external-Safari trial, the menu remained open on return, requiring an extra close. [Earlier iPhone results](menu-navigation-observations.json)

## Reproduce

Stage the matched React and Utils tarballs in an isolated React Native 0.88.1 debug app. Use the Android Metro resolver and the emulator mouse setup from the NavigationMenu replay. Install `react-router-native@6.30.6` in this fixture app, save its registry tarball for comparison, and use `MenuRouterAndroidApp.jsx.template` as `App.jsx`. [Staging and mouse setup](navigation-hover-android.md#replay)

Enable pointer dispatch in the debug host and add this intent filter to its exported single-task main Activity. The app's `Linking` subscription passes the path from an incoming Android URL to React Router. Android Back calls `navigate(-1)`.

```xml
<intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="rnbasee2e" />
</intent-filter>
```

Install the debug host on the emulator. Start the staged app's Metro with Stim. For each case, launch a fresh app process to the scenario chooser and run the driver with the same agent-device workspace and state directory that owns the emulator.

```sh
PYTHONPATH="$RUN/grpc" "$RUN/mouse-env/bin/python" "$fixture/menu-router-android.py" \
  --case stock --serial "$SERIAL" --session "$SESSION" --bundle-id "$APP_ID" \
  --app "$RUN/app" --metro "$RUN/metro.json" --discovery "$LIVE_DISCOVERY_FILE" \
  --router-archive "$RUN/react-router-native-6.30.6.tgz" --evidence "$RUN/stock"
```

Repeat with `--case custom` and a new evidence directory. The runner verifies Metro's Menu, host, Utils, router Link and app fixture sources, captures the Android accessibility tree at every checkpoint, and saves the click coordinates and route history.
