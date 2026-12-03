export const hostTemplates = [
  new URL("./rn-host.tsx", import.meta.url),
  new URL("./rn-host.native.tsx", import.meta.url),
  new URL("./native-focus-visibility.native.ts", import.meta.url),
] as const;
