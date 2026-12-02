import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Resolve the rendered native component before selecting host behavior.",
  `import { host } from "../rn-host";

/** Adapt string tags passed to a React element factory. */
export function resolveNativeHostType(type: unknown) {
  return typeof type === "string" && /^[a-z][\\w$-]*$/.test(type) ? host(type) : type;
}
`,
);
