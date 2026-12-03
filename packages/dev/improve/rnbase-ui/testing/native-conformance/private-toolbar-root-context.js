import { dirname, resolve } from "node:path";

// Load the same context instance as the public Toolbar.Root in workspace and packed runs.
const toolbarEntry = require.resolve("@rnbase-ui/react/toolbar");
const contextPath = resolve(dirname(toolbarEntry), "../../toolbar/root/ToolbarRootContext.js");

export const { useToolbarRootContext } = require(contextPath);
