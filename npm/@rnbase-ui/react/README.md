# @rnbase-ui/react

Unstyled Base UI components for React Native and the web.

```sh
npm install @rnbase-ui/react
```

```tsx
import { Button } from "@rnbase-ui/react/button";

export function SaveButton() {
  return <Button>Save</Button>;
}
```

Import from the package root or a component subpath. The web build uses React and React DOM 18 or 19. Metro uses the native build with React Native 0.88 or later and its matching React version. React Native TypeScript projects can add `"react-native"` to `compilerOptions.customConditions`.

Android app builds autolink the native hardware keyboard module. See the [RNBase UI project](https://github.com/VRCodeApp/rnbase-ui#readme) for native overlay setup and examples.
