import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;

const menuTrigger = "menu/trigger/MenuTrigger.tsx";
const boundsCheck = "isMouseWithinBounds(mouseEvent, triggerRef.current)";
const releaseCheck = `(press &&
      mouseEvent.button === 0 &&
      mouseEvent.clientX === press.x &&
      mouseEvent.clientY === press.y) ||
      ${boundsCheck}`;
const originalListener = "doc.addEventListener('mouseup', handleDocumentMouseUp, { once: true })";
const pressListener = `doc.addEventListener(
          'mouseup',
          (mouseEvent) => handleDocumentMouseUp(mouseEvent, press),
          { once: true },
        )`;

export function patchMenuTriggerRelease(root: Node, file: string, edits: Edit[]) {
  if (file !== menuTrigger) return;

  function select(scope: Node, pattern: string, description: string) {
    const [match, duplicate] = scope.findAll({ rule: { pattern } });
    if (!match || duplicate) {
      throw new Error(`Menu release patch drift in ${file}: expected one ${description}`);
    }
    return match;
  }

  const handler = select(
    root,
    "const handleDocumentMouseUp = useStableCallback(($$$PARAMETERS) => { $$$STATEMENTS });",
    "mouseup handler",
  );
  const callback = select(handler, "($$$PARAMETERS) => { $$$STATEMENTS }", "mouseup callback");
  const press = select(
    root,
    "(event: React.MouseEvent) => { $$$BEFORE const doc = ownerDocument(event.currentTarget); $$$AFTER }",
    "mousedown handler",
  );

  if (press.find({ rule: { pattern: pressListener } })) {
    select(handler, `if (${releaseCheck}) { return; }`, "stationary release guard");
    return;
  }

  const bounds = select(handler, `if (${boundsCheck}) { return; }`, "current trigger bounds check");
  const listener = select(press, originalListener, "mousedown mouseup listener");
  const parameters = callback.field("parameters");
  if (
    !parameters ||
    !callback.matches({ rule: { pattern: "(mouseEvent: MouseEvent) => { $$$STATEMENTS }" } })
  ) {
    throw new Error(`Menu release patch drift in ${file}: expected the mouseup event parameter`);
  }

  // Opening can move the trigger below a stationary pointer. Cancel only a real drag
  // away from the trigger; a mouseup after hover opening still uses the original bounds.
  const condition = bounds.field("condition");
  if (!condition) {
    throw new Error(`Menu release patch drift in ${file}: expected the mouseup bounds condition`);
  }
  edits.push(
    parameters.replace("(mouseEvent: MouseEvent, press?: { x: number; y: number })"),
    condition.replace(`(${releaseCheck})`),
    listener.replace(
      `const press = { x: event.clientX, y: event.clientY };\n        ${pressListener}`,
    ),
  );
}
