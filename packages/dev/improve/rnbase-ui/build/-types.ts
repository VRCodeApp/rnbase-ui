import { join } from "node:path";
import ts from "typescript-js";
import { relativeSpecifier } from "#files";
import { adaptNativeDeclarations, createDeclarationTypeImports } from "#native-types";

const domRefs = new Map([
  ["Element", "div"],
  ["HTMLElement", "div"],
  ["HTMLButtonElement", "button"],
  ["HTMLAnchorElement", "a"],
  ["HTMLInputElement", "input"],
  ["HTMLTextAreaElement", "textarea"],
  ["HTMLImageElement", "img"],
  ["HTMLSpanElement", "span"],
  ["HTMLLabelElement", "label"],
  ["HTMLParagraphElement", "p"],
  ["HTMLHeadingElement", "h2"],
]);

export function adaptPlatformTypes(
  context: ts.TransformationContext,
  source: ts.SourceFile,
  dist: string,
  native: boolean,
) {
  const { factory } = context;
  const isBaseTypes = source.fileName === join(dist, "internals", "types.ts");
  const isMergeProps = source.fileName === join(dist, "merge-props", "mergeProps.ts");
  const isUseRender = source.fileName === join(dist, "use-render", "useRender.ts");
  const isPublicTypes = source.fileName === join(dist, "types", "index.ts");
  const propsType = native ? "NativeComponentProps" : "WebComponentProps";
  const hostStyleType = native ? "NativeHostStyle" : "WebHostStyle";
  const hostModule = relativeSpecifier(
    source.fileName,
    join(dist, native ? "rn-host.native.js" : "rn-host.js"),
  );
  const hostImports = createDeclarationTypeImports(factory, source);

  function nativeRef(tag: string) {
    return factory.createTypeReferenceNode(hostImports.use(hostModule, "NativeHostRef"), [
      factory.createLiteralTypeNode(factory.createStringLiteral(tag)),
    ]);
  }

  function visitRef(type: ts.TypeNode): ts.TypeNode {
    if (ts.isUnionTypeNode(type)) {
      return factory.updateUnionTypeNode(type, factory.createNodeArray(type.types.map(visitRef)));
    }
    if (!ts.isTypeReferenceNode(type) || !ts.isIdentifier(type.typeName)) {
      return type;
    }
    const ref = type.typeName.text;
    const tag = domRefs.get(ref) ?? (/^HTML\w+Element$/.test(ref) ? "div" : undefined);
    return tag ? nativeRef(tag) : type;
  }

  function referenceName(type: ts.TypeReferenceNode) {
    return ts.isQualifiedName(type.typeName) ? type.typeName.right.text : type.typeName.text;
  }

  function nativeRenderProps(tag: ts.TypeNode) {
    return factory.createTypeReferenceNode(hostImports.use(hostModule, "NativeHostRenderProps"), [
      tag,
    ]);
  }

  function nativeSyntheticEvent(type: ts.TypeReferenceNode) {
    const unknown = factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);
    return factory.createUnionTypeNode([
      factory.updateTypeReferenceNode(
        type,
        type.typeName,
        factory.createNodeArray([unknown, unknown]),
      ),
      factory.createImportTypeNode(
        factory.createLiteralTypeNode(factory.createStringLiteral("react-native")),
        undefined,
        factory.createIdentifier("NativeSyntheticEvent"),
        [unknown],
      ),
    ]);
  }

  function intrinsicTagNames() {
    return factory.createTypeOperatorNode(
      ts.SyntaxKind.KeyOfKeyword,
      factory.createTypeReferenceNode(
        factory.createQualifiedName(
          factory.createQualifiedName(factory.createIdentifier("React"), "JSX"),
          "IntrinsicElements",
        ),
      ),
    );
  }

  function renderTagParameter(parameters: ts.NodeArray<ts.TypeParameterDeclaration> | undefined) {
    return factory.createNodeArray([
      ...(parameters ?? []),
      factory.createTypeParameterDeclaration(
        undefined,
        "TagName",
        intrinsicTagNames(),
        intrinsicTagNames(),
      ),
    ]);
  }

  function nativeRenderOverride(args: ts.NodeArray<ts.TypeNode> | undefined) {
    const [tag, state, props] = args ?? [];
    if (!tag || !state || !props || !ts.isTypeReferenceNode(props)) {
      return args;
    }
    const [host] = props.typeArguments ?? [];
    return referenceName(props) === "ComponentPropsWithRef" &&
      host &&
      ts.isLiteralTypeNode(host) &&
      ts.isStringLiteral(host.literal)
      ? factory.createNodeArray([tag, state, nativeRenderProps(host)])
      : args;
  }

  const visit: ts.Visitor = (node) => {
    if (
      native &&
      ts.isExpressionWithTypeArguments(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "BaseUIComponentProps"
    ) {
      return factory.updateExpressionWithTypeArguments(
        node,
        node.expression,
        nativeRenderOverride(node.typeArguments),
      );
    }
    if (ts.isTypeReferenceNode(node)) {
      const name = referenceName(node);
      if (native && name === "BaseUIComponentProps") {
        return factory.updateTypeReferenceNode(
          node,
          node.typeName,
          nativeRenderOverride(node.typeArguments),
        );
      }
      if (native && ["Ref", "RefAttributes", "ForwardedRef"].includes(name) && node.typeArguments) {
        return factory.updateTypeReferenceNode(
          node,
          node.typeName,
          factory.createNodeArray(node.typeArguments.map(visitRef)),
        );
      }
      if (name === "ComponentPropsWithRef" && (isBaseTypes || isMergeProps || isUseRender)) {
        return factory.createTypeReferenceNode(propsType, node.typeArguments);
      }
      if (native && (isBaseTypes || isMergeProps || isPublicTypes) && name === "SyntheticEvent") {
        return nativeSyntheticEvent(node);
      }
      if (isBaseTypes && name === "CSSProperties") {
        const style = factory.createTypeReferenceNode(hostImports.use(hostModule, hostStyleType));
        return native ? style : factory.createUnionTypeNode([node, style]);
      }
      if (native && (isBaseTypes || isUseRender) && name === "HTMLProps") {
        return nativeRenderProps(factory.createTypeReferenceNode("ElementType"));
      }
      if (native && (isUseRender || isPublicTypes) && name === "HTMLAttributes") {
        const defaultTag = factory.createLiteralTypeNode(factory.createStringLiteral("div"));
        if (isUseRender) {
          const tag = factory.createTypeReferenceNode("TagName");
          return nativeRenderProps(
            factory.createConditionalTypeNode(intrinsicTagNames(), tag, defaultTag, tag),
          );
        }
        return factory.createTypeReferenceNode("Omit", [
          nativeRenderProps(defaultTag),
          factory.createLiteralTypeNode(factory.createStringLiteral("ref")),
        ]);
      }
      if (
        native &&
        isUseRender &&
        (name === "UseRenderParameters" ||
          name === "UseRenderRenderProp" ||
          (ts.isQualifiedName(node.typeName) && name === "Parameters"))
      ) {
        return factory.updateTypeReferenceNode(
          node,
          node.typeName,
          factory.createNodeArray([
            ...(node.typeArguments ?? []),
            factory.createTypeReferenceNode("TagName"),
          ]),
        );
      }
    }
    if (
      native &&
      isUseRender &&
      ts.isPropertySignature(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "defaultTagName"
    ) {
      return factory.updatePropertySignature(
        node,
        node.modifiers,
        node.name,
        node.questionToken,
        factory.createUnionTypeNode([
          factory.createTypeReferenceNode("TagName"),
          factory.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword),
        ]),
      );
    }
    if (native && isUseRender) {
      if (ts.isFunctionDeclaration(node) && node.name?.text === "useRender") {
        const updated = ts.visitEachChild(node, visit, context);
        return factory.updateFunctionDeclaration(
          updated,
          updated.modifiers,
          updated.asteriskToken,
          updated.name,
          renderTagParameter(updated.typeParameters),
          updated.parameters,
          updated.type,
          updated.body,
        );
      }
      if (ts.isInterfaceDeclaration(node) && node.name.text === "UseRenderParameters") {
        const updated = ts.visitEachChild(node, visit, context);
        return factory.updateInterfaceDeclaration(
          updated,
          updated.modifiers,
          updated.name,
          renderTagParameter(updated.typeParameters),
          updated.heritageClauses,
          updated.members,
        );
      }
      if (
        ts.isTypeAliasDeclaration(node) &&
        ["UseRenderRenderProp", "RenderProp", "Parameters"].includes(node.name.text)
      ) {
        const updated = ts.visitEachChild(node, visit, context);
        return factory.updateTypeAliasDeclaration(
          updated,
          updated.modifiers,
          updated.name,
          renderTagParameter(updated.typeParameters),
          updated.type,
        );
      }
    }
    if (native && ts.isTypeParameterDeclaration(node)) {
      if (isUseRender && node.name.text === "RenderedElementType") {
        return factory.updateTypeParameterDeclaration(
          node,
          node.modifiers,
          node.name,
          undefined,
          node.default,
        );
      }
      if ((isBaseTypes || isUseRender) && node.name.text === "RenderFunctionProps") {
        return factory.updateTypeParameterDeclaration(
          node,
          node.modifiers,
          node.name,
          node.constraint,
          factory.createTypeReferenceNode("NativeRenderProps", [
            factory.createTypeReferenceNode("ElementType"),
          ]),
        );
      }
      if (isPublicTypes && node.name.text === "T") {
        return factory.updateTypeParameterDeclaration(
          node,
          node.modifiers,
          node.name,
          node.constraint,
          nativeRef("div"),
        );
      }
    }
    return ts.visitEachChild(node, visit, context);
  };

  const updated = ts.visitEachChild(source, visit, context);
  const additions: ts.Statement[] = [];
  if (isBaseTypes) {
    const hostProps = hostImports.use(
      hostModule,
      native ? "NativeHostRenderProps" : "WebHostProps",
    );
    const hostStyle = hostImports.use(hostModule, hostStyleType);
    const helper = ts.createSourceFile(
      "component-props.ts",
      native
        ? `
      export type NativeRenderProps<Tag extends React.ElementType> = Tag extends string
        ? ${hostProps}<Tag>
        : React.ComponentPropsWithRef<Tag>;

      export type NativeComponentProps<Tag extends React.ElementType> = Tag extends string
        ? Omit<React.ComponentPropsWithRef<Tag>, keyof ${hostProps}<Tag> | "onClick">
            & Omit<${hostProps}<Tag>, "style">
            & {
              onClick?: (event: import("react-native").GestureResponderEvent & {
                preventBaseUIHandler: () => void;
                baseUIHandlerPrevented?: boolean;
              }) => void;
              style?: ${hostStyle} | undefined;
            }
        : React.ComponentPropsWithRef<Tag>;
    `
        : `
      export type ${propsType}<Tag extends React.ElementType> =
        Tag extends string
          ? Omit<React.ComponentPropsWithRef<Tag>, keyof ${hostProps}<Tag> | "style">
              & ${hostProps}<Tag>
              & { style?: React.CSSProperties | ${hostStyle} | undefined; }
          : React.ComponentPropsWithRef<Tag>;
    `,
      ts.ScriptTarget.ES2022,
    );
    for (const statement of helper.statements) {
      stripTemplateLocations(statement);
      additions.push(statement);
    }
  }
  if (isMergeProps || isUseRender) {
    const names = native && isUseRender ? [propsType, "NativeRenderProps"] : [propsType];
    additions.push(typeImport(names, "internals/types.js"));
  }
  additions.push(...hostImports.declarations());
  const platformTypes = additions.length
    ? factory.updateSourceFile(updated, [...additions, ...updated.statements])
    : updated;
  return native ? adaptNativeDeclarations(context, platformTypes, dist, domRefs) : platformTypes;

  function typeImport(names: string[], target: string) {
    return factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        true,
        undefined,
        factory.createNamedImports(
          names.map((name) =>
            factory.createImportSpecifier(false, undefined, factory.createIdentifier(name)),
          ),
        ),
      ),
      factory.createStringLiteral(relativeSpecifier(source.fileName, join(dist, target))),
    );
  }
}

function stripTemplateLocations(node: ts.Node) {
  ts.setTextRange(node, { pos: -1, end: -1 });
  ts.forEachChild(node, stripTemplateLocations);
}
