# @rnbase-ui/utils

Shared hooks, stores, and platform utilities for React and React Native.

```sh
npm install @rnbase-ui/utils
```

```ts
import { clamp } from "@rnbase-ui/utils/clamp";

const progress = clamp(0.75, 0, 1);
```

Each utility has its own subpath. For example, import `useStableCallback` from `@rnbase-ui/utils/useStableCallback`, `Store` from `@rnbase-ui/utils/store`, or `platform` from `@rnbase-ui/utils/platform`.

Use React 18 or 19 on the web and add React DOM when using the `store` entry. Metro selects native utilities with React Native 0.88 or later. DOM helpers require a DOM host, and the `store` inspection panel renders in the browser.

See the [RNBase UI project](https://github.com/VRCodeApp/rnbase-ui#readme) for more examples.
