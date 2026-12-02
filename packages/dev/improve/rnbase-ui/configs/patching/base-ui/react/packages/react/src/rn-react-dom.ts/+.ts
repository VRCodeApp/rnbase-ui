import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default {
  preserveHostImports: true,
  ...createModule(
    "Adapt portal creation and synchronous callbacks at the React DOM boundary.",
    `export { createPortal, flushSync } from "react-dom";
`,
  ),
};
