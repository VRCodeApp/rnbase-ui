import { createModule } from "#patch";

export default createModule(
  "Carry menu and submenu ownership into the native portal host.",
  `import * as React from "react";
import { ContextMenuRootContext } from "../../context-menu/root/ContextMenuRootContext";
import { FilterDropdownGroupContext } from "../../filter-dropdown/group/FilterDropdownGroupContext";
import {
  FilterDropdownItemContext,
  FilterDropdownRootContext,
  FilterDropdownValueContext,
} from "../../filter-dropdown/root/FilterDropdownRootContext";
import { MenubarContext } from "../../menubar/MenubarContext";
import { ToolbarRootContext } from "../../toolbar/root/ToolbarRootContext";
import { MenuFilterProviderContext } from "../filter-provider/MenuFilterProviderContext";
import { MenuFilterImplContext } from "../filter-root/MenuFilterContext";
import { MenuPositionerContext } from "../positioner/MenuPositionerContext";
import { MenuRootContext, useMenuRootContext } from "../root/MenuRootContext";
import { MenuSubmenuRootContext } from "../submenu-root/MenuSubmenuRootContext";
import { MenuPortalContext } from "./MenuPortalContext";

const menuContexts = [
  MenuRootContext,
  MenuSubmenuRootContext,
  ContextMenuRootContext,
  MenuPositionerContext,
  MenuFilterImplContext,
  MenuFilterProviderContext,
  FilterDropdownRootContext,
  FilterDropdownItemContext,
  FilterDropdownValueContext,
  FilterDropdownGroupContext,
  MenubarContext,
  ToolbarRootContext,
] as React.Context<unknown>[];

export function useNativeMenuPortalBridge(keepMounted: boolean) {
  const values = menuContexts.map((context) => React.use(context));
  return (children: React.ReactNode) =>
    menuContexts.reduceRight<React.ReactNode>(
      (nested, Context, index) => (
        <Context.Provider value={values[index]}>{nested}</Context.Provider>
      ),
      <MenuPortalContent keepMounted={keepMounted}>{children}</MenuPortalContent>,
    );
}

function MenuPortalContent({ keepMounted, children }: React.PropsWithChildren<{ keepMounted: boolean }>) {
  // The destination owns a separate subtree until the source portal's layout cleanup runs.
  // Apply the mount decision here too, before a released popup can render another state.
  const { store } = useMenuRootContext();
  const mounted = store.useState('mounted');
  if (!mounted && !keepMounted) return null;
  return <MenuPortalContext.Provider value={keepMounted}>{children}</MenuPortalContext.Provider>;
}
`,
);
