import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Type native utility refs against React Native views without importing the React package.",
  `import type { ComponentRef } from 'react';
import type { TextInput, View } from 'react-native';

export type NativeHostRef<Tag> = Tag extends 'input' | 'textarea'
  ? ComponentRef<typeof TextInput>
  : ComponentRef<typeof View>;
`,
);
