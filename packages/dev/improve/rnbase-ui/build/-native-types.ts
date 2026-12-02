import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript-js";
import { relativeSpecifier } from "#files";

const eventPayloads = new Map([
  ["Event", "NativeEventData"],
  ["ClipboardEvent", "NativeEventData"],
  ["FocusEvent", "NativeFocusEventData"],
  ["InputEvent", "NativeInputEventData"],
  ["KeyboardEvent", "KeyEvent"],
  ["MouseEvent", "NativeMouseEventData"],
  ["PointerEvent", "NativePointerEvent"],
  ["TouchEvent", "NativeTouchEvent"],
  ["UIEvent", "NativeEventData"],
  ["WheelEvent", "NativeScrollEvent"],
]);
const reactNativePayloads = new Set([
  "KeyEvent",
  "NativePointerEvent",
  "NativeScrollEvent",
  "NativeTouchEvent",
]);
const events = "internals/nativeEventTypes.native.js";
const floating = "utils/popups/positioning/floatingTypes.native.js";
const portal = "utils/popups/portal/NativePortalHost.native.js";
const host = "rn-host.native.js";

export function createDeclarationTypeImports(factory: ts.NodeFactory, source: ts.SourceFile) {
  const locals = new Set<string>();
  const named = new Map<string, Map<string, string>>();
  const additions = new Map<string, Map<string, string>>();
  const moduleKey = (module: string) =>
    module.startsWith(".") ? resolve(dirname(source.fileName), module) : module;

  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const clause = statement.importClause;
      if (clause?.name) locals.add(clause.name.text);
      const bindings = clause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) locals.add(bindings.name.text);
      if (bindings && ts.isNamedImports(bindings)) {
        const key = moduleKey(statement.moduleSpecifier.text);
        const moduleNames = named.get(key) ?? new Map<string, string>();
        for (const binding of bindings.elements) {
          const local = binding.name.text;
          const imported = binding.propertyName?.text ?? local;
          locals.add(local);
          moduleNames.set(imported, local);
        }
        named.set(key, moduleNames);
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) locals.add(declaration.name.text);
      }
    } else if (ts.isDeclarationStatement(statement)) {
      const name = ts.getNameOfDeclaration(statement);
      if (name && ts.isIdentifier(name)) locals.add(name.text);
    }
  }

  return {
    use(module: string, name: string) {
      const existing = named.get(moduleKey(module))?.get(name);
      if (existing) return existing;
      const imports = additions.get(module) ?? new Map<string, string>();
      const pending = imports.get(name);
      if (pending) return pending;
      let local = name;
      for (let suffix = 1; locals.has(local); suffix += 1) local = `${name}_${suffix}`;
      locals.add(local);
      imports.set(name, local);
      additions.set(module, imports);
      return local;
    },
    declarations() {
      return Array.from(additions, ([module, names]) =>
        factory.createImportDeclaration(
          undefined,
          factory.createImportClause(
            true,
            undefined,
            factory.createNamedImports(
              [...names.keys()].sort().map((name) => {
                const local = names.get(name)!;
                return factory.createImportSpecifier(
                  false,
                  local === name ? undefined : factory.createIdentifier(name),
                  factory.createIdentifier(local),
                );
              }),
            ),
          ),
          factory.createStringLiteral(module),
        ),
      );
    },
  };
}

// Native variants can reuse types from upstream sources with explicit extensions. Adapt those
// declarations in the native tree too, since a type-only import still pulls in the whole module.
export function adaptNativeDeclarations(
  context: ts.TransformationContext,
  source: ts.SourceFile,
  dist: string,
  domRefs: ReadonlyMap<string, string>,
) {
  const { factory } = context;
  const file = relative(dist, source.fileName).replaceAll("\\", "/");
  const hostImports = createDeclarationTypeImports(factory, source);
  const hostModule = relativeSpecifier(source.fileName, join(dist, host));
  const bindings = new Set<string>();
  const imports = new Map<string, Set<string>>();
  for (const statement of source.statements) {
    if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) {
      bindings.add(statement.name.text);
    }
    if (!ts.isImportDeclaration(statement)) {
      continue;
    }
    const clause = statement.importClause;
    if (clause?.name) {
      bindings.add(clause.name.text);
    }
    if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const binding of clause.namedBindings.elements) {
        bindings.add(binding.name.text);
      }
    }
  }

  function useType(target: string, name: string, args?: readonly ts.TypeNode[]) {
    if (target === host && !file.startsWith("rn-host.native.")) {
      return factory.createTypeReferenceNode(hostImports.use(hostModule, name), args);
    }
    if (!bindings.has(name)) {
      const module = target.endsWith(".js")
        ? relativeSpecifier(source.fileName, join(dist, target))
        : target;
      const names = imports.get(module) ?? new Set<string>();
      names.add(name);
      imports.set(module, names);
    }
    return factory.createTypeReferenceNode(name, args);
  }

  function literal(value: string) {
    return factory.createLiteralTypeNode(factory.createStringLiteral(value));
  }

  function nativeRef(tag: string) {
    return useType(host, "NativeHostRef", [literal(tag)]);
  }

  function withoutHeritageProp(node: ts.InterfaceDeclaration, key: string) {
    const [clause, ...clauses] = node.heritageClauses ?? [];
    const [base, ...bases] = clause?.types ?? [];
    if (!clause || !base) {
      throw new Error(`Missing native props base in ${file} for ${node.name.text}`);
    }
    const alreadyOmitted = ts.isIdentifier(base.expression) && base.expression.text === "Omit";
    const [baseProps, ...omitted] = alreadyOmitted ? (base.typeArguments ?? []) : [];
    const props = alreadyOmitted
      ? baseProps
      : factory.createTypeReferenceNode("BaseUIComponentProps", base.typeArguments);
    const keys = omitted.length
      ? factory.createUnionTypeNode([...omitted, literal(key)])
      : literal(key);
    return factory.updateInterfaceDeclaration(
      node,
      node.modifiers,
      node.name,
      node.typeParameters,
      [
        factory.updateHeritageClause(clause, [
          factory.createExpressionWithTypeArguments(factory.createIdentifier("Omit"), [
            props,
            keys,
          ]),
          ...bases,
        ]),
        ...clauses,
      ],
      node.members,
    );
  }

  const visit: ts.Visitor = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === "@floating-ui/react-dom"
    ) {
      return factory.updateImportDeclaration(
        node,
        node.modifiers,
        node.importClause,
        factory.createStringLiteral(relativeSpecifier(source.fileName, join(dist, floating))),
        node.attributes,
      );
    }
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal) &&
      node.argument.literal.text === "@floating-ui/react-dom"
    ) {
      return factory.updateImportTypeNode(
        node,
        literal(relativeSpecifier(source.fileName, join(dist, floating))),
        node.attributes,
        node.qualifier,
        node.typeArguments,
        node.isTypeOf,
      );
    }
    if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
      const name = node.typeName.text;
      if (name === "UsePositionFloatingReturn" && file === "utils/popups/types.ts") {
        return factory.createTypeReferenceNode(name);
      }
      if (file.startsWith("field/error/FieldError") && name === "ValidityState") {
        return factory.createIndexedAccessTypeNode(
          useType("field/root/FieldRoot.native.js", "FieldValidityData"),
          literal("state"),
        );
      }
      const tag =
        domRefs.get(name) ?? (/^HTML\w+Element$/.test(name) || name === "Node" ? "div" : undefined);
      if (tag && !bindings.has(name)) {
        return nativeRef(tag);
      }
      const payload = eventPayloads.get(name);
      if (payload && !bindings.has(name)) {
        return useType(reactNativePayloads.has(payload) ? "react-native" : events, payload);
      }
      if (name === "NodeListOf" && file === "internals/labelable-provider/useAriaLabelledBy.ts") {
        return factory.createTypeReferenceNode("ArrayLike", [nativeRef("label")]);
      }
      if (name === "CSSStyleDeclaration" && file.startsWith("internals/composite/listIndex")) {
        return factory.createTypeLiteralNode([
          factory.createPropertySignature(
            undefined,
            "visibility",
            factory.createToken(ts.SyntaxKind.QuestionToken),
            factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword),
          ),
        ]);
      }
    }
    if (ts.isTypeReferenceNode(node) && ts.isQualifiedName(node.typeName)) {
      const name = node.typeName.right.text;
      if (
        name === "HTMLProps" &&
        (file === "utils/popups/types.ts" ||
          file.includes("/store/") ||
          file === "utils/popups/store.native.ts")
      ) {
        return useType("internals/types.js", "NativeComponentProps", [literal("div")]);
      }
      if (
        name === "CSSProperties" &&
        (file === "internals/useAnchorPositioning.ts" || file === "internals/useRenderElement.tsx")
      ) {
        return useType(host, "NativeHostStyle");
      }
    }
    if (ts.isTypeQueryNode(node) && file === "unstable-use-media-query/index.ts") {
      return useType("unstable-use-media-query/index.native.js", "NativeMatchMedia");
    }
    if (ts.isTypeAliasDeclaration(node)) {
      if (
        node.name.text === "PortalContainer" &&
        file === "utils/popups/portal/FloatingPortalLite.tsx"
      ) {
        return factory.updateTypeAliasDeclaration(
          node,
          node.modifiers,
          node.name,
          node.typeParameters,
          useType(portal, "NativePortalContainer"),
        );
      }
      if (node.name.text === "ReasonToEvent" && file === "internals/createBaseUIEventDetails.ts") {
        return factory.updateTypeAliasDeclaration(
          node,
          node.modifiers,
          node.name,
          node.typeParameters,
          factory.createUnionTypeNode([
            ts.visitEachChild(node, visit, context).type,
            useType(events, "FallbackEventData"),
          ]),
        );
      }
    }
    if (
      ts.isPropertySignature(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "container" &&
      (file === "drawer/portal/DrawerPortal.tsx" ||
        file === "toast/portal/ToastPortal.tsx" ||
        file === "navigation-menu/portal/NavigationMenuPortal.tsx")
    ) {
      return factory.updatePropertySignature(
        node,
        node.modifiers,
        node.name,
        node.questionToken,
        factory.createUnionTypeNode([
          useType(portal, "NativePortalContainer"),
          factory.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword),
        ]),
      );
    }
    if (ts.isInterfaceDeclaration(node)) {
      switch (node.name.text) {
        case "AccordionItemProps":
          node = withoutHeritageProp(node, "disabled");
          break;
        case "InputProps":
          if (file === "input/Input.tsx") {
            node = withoutHeritageProp(node, "value");
          }
          break;
        case "SliderThumbProps":
          if (file === "slider/thumb/SliderThumb.tsx") {
            node = withoutHeritageProp(node, "tabIndex");
          }
          break;
      }
    }
    return ts.visitEachChild(node, visit, context);
  };

  const updated = ts.visitEachChild(source, visit, context);
  const additions = Array.from(imports, ([module, names]) =>
    factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        true,
        undefined,
        factory.createNamedImports(
          [...names]
            .sort()
            .map((name) =>
              factory.createImportSpecifier(false, undefined, factory.createIdentifier(name)),
            ),
        ),
      ),
      factory.createStringLiteral(module),
    ),
  );
  return factory.updateSourceFile(updated, [
    ...additions,
    ...hostImports.declarations(),
    ...updated.statements,
  ]);
}
