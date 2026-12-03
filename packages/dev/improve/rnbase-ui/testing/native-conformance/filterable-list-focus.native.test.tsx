import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import type { ReactNode } from "react";
import { registerSharedHelper } from "#shared-upstream";

const filterListFocus = { blur: null as null | (() => Promise<void>) };
afterEach(async () => {
  await filterListFocus.blur?.();
  filterListFocus.blur = null;
});

for (const [name, component] of Object.entries({ Menu, Select })) {
  registerSharedHelper(
    `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx`,
    "filterablePopupConformanceTests",
    {
      [name]: component,
      filterListFocus,
      wrapList: (children: ReactNode) => <PortalHost>{children}</PortalHost>,
    },
    { nativeFile: "filterable-list-focus.native.test.tsx" },
  );
}
