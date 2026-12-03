import { requireNode, definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../../internals/use-button");
    edits.push(
      anchor.replace(`${anchor.text()}
import { Button } from '../../button/Button';
import { mergeProps } from '../../merge-props';
import { MenuTrigger } from '../../menu/trigger/MenuTrigger';
import { SwitchRoot } from '../../switch/root/SwitchRoot';
import type { HTMLProps } from '../../internals/types';`),
    );
    const metadata = one("const itemMetadata = React.useMemo($CALLBACK, $DEPS);");
    const renderProp = requireNode(
      root.find({
        rule: { kind: "jsx_attribute", regex: "^render=\\{render\\}$" },
      }),
      "toolbar render prop",
    );
    edits.push(
      metadata.replace(`${metadata.text()}
  const renderElement = React.isValidElement<HTMLProps>(render) ? render : undefined;
  const renderPress = renderElement?.props.onPress;
  const renderClick = renderElement?.props.onClick;
  const buttonRender = renderElement && (renderPress || renderClick)
    ? React.cloneElement(renderElement, { onPress: undefined, onClick: undefined })
    : render;`),
      renderProp.replace("render={buttonRender}"),
    );
    const props = one("render ? { disabled } : EMPTY_OBJECT").parent();
    const getter = requireNode(props, "props")
      .children()
      .find((child) => child.text() === "getButtonProps");
    if (!getter) throw new Error("Native toolbar button patch is missing its props getter");
    edits.push(
      getter.replace(`(merged) => {
          const activations = mergeProps(merged, { onPress: renderPress, onClick: renderClick });
          const { role, ...buttonProps } = getButtonProps({
            ...activations,
            onKeyDown: disabled ? undefined : merged.onKeyDown,
          });
          const rendersComponent = React.isValidElement(render) && typeof render.type !== 'string';
          const ownsActivation = renderElement?.type === Button ||
            renderElement?.type === SwitchRoot ||
            renderElement?.type === MenuTrigger;
          return {
            ...buttonProps,
            // Let the rendered control run its default action and composed callbacks together.
            ...(ownsActivation ? {
              onKeyDown: disabled ? undefined : merged.onKeyDown,
              onKeyUp: merged.onKeyUp,
              onAccessibilityAction: merged.onAccessibilityAction,
              onAccessibilityTap: merged.onAccessibilityTap,
            } : {}),
            // The rendered control needs the logical state before it maps its own host props.
            ...(rendersComponent && disabled ? { disabled } : {}),
            ...(rendersComponent && merged.role === undefined ? {} : { role }),
          };
        }`),
    );
    return root.commitEdits(edits);
  },
});
