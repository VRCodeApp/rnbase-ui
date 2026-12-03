import { createPatchEdits } from "#forms";
import { definePatch, type Node } from "#patch";

export function animatedPresenceEdits(root: Node, file: string) {
  const { after, before, edits, importFrom, matching, one, removeImportBinding } = createPatchEdits(
    root,
    file,
  );
  const isField = file.startsWith("field/error/");
  const isPanel = file.startsWith("tabs/panel/");
  const batch = !isField && !isPanel;
  const visible = isPanel ? "open" : "rendered";
  const hostRef = isPanel ? "panelRef" : isField ? "errorRef" : "indicatorRef";

  const originalRef = matching(`const ${hostRef} = $VALUE;`);
  const status = matching(
    `const { mounted, transitionStatus, setMounted } = useTransitionStatus(${visible});`,
  );
  if (!isPanel) {
    const key = isField ? "ref" : "enabled";
    const value = isField ? hostRef : "!rendered";
    const pair = one(
      root
        .findAll<"pair">({ rule: { kind: "pair" } })
        .filter((node) => node.field("key").text() === key && node.field("value").text() === value),
      "default exit completion guard",
    );
    edits.push(
      pair.replace(
        isField
          ? "enabled: !rendered && onExit == null, ref: errorRef"
          : "enabled: !rendered && onExit == null",
      ),
    );
  }
  const props = one(
    root
      .findAll({ rule: { kind: "rest_pattern" } })
      .filter((node) => node.text() === "...elementProps"),
    "host props",
  );
  before(props, "onEnter, onExit, ");
  after(
    importFrom("../../internals/useOpenChangeComplete"),
    "\nimport { useNativeAnimatedPresence, type NativeAnimation } from '../../internals/useNativeAnimation.native';",
  );
  removeImportBinding("../../internals/useTransitionStatus", "useTransitionStatus");
  edits.push(
    originalRef.replace(""),
    status.replace(`${originalRef.text()}
  const { mounted, transitionStatus, setMounted } = useNativeAnimatedPresence(
    ${visible}, ${hostRef}, onEnter, onExit${batch ? ", true" : ""}
  );`),
  );
  const propertyName = isField ? "match" : "keepMounted";
  const property = one(
    root
      .findAll<"property_signature">({ rule: { kind: "property_signature" } })
      .filter((node) => node.field("name")?.text() === propertyName),
    propertyName,
  );
  after(
    property,
    `;
  /** Starts the native entry animation when the content becomes visible. Return a cleanup to stop it if interrupted. */
  onEnter?: NativeAnimation | undefined;
  /** Retains the content until complete is called. Return a cleanup to stop an interrupted exit. */
  onExit?: NativeAnimation | undefined`,
  );
  return edits;
}

export default definePatch({
  native(root, file) {
    return root.commitEdits(animatedPresenceEdits(root, file));
  },
});
