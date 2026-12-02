import { cpSync, existsSync } from "node:fs";
import { dirname, join, normalize, relative, resolve, sep } from "node:path";
import ts from "typescript-js";
import { relativeSpecifier, sourceFiles } from "#files";
import { lowerNativeHostFactories } from "#native-hosts";
import { adaptPlatformTypes } from "#types";
import { webPositioning } from "#vendor-web-positioning";

const sourceExtensions = /\.[cm]?[jt]sx?$/;
const browserScripts = new Map([
  ["slider/thumb/prehydrationScript.min.ts", "#prehydration/slider/thumb"],
  ["tabs/indicator/prehydrationScript.min.ts", "#prehydration/tabs/indicator"],
]);

const platformBuilds = ["web", "native", "web-cjs"] as const;

export function compile(
  dist: string,
  platforms: readonly (typeof platformBuilds)[number][] = platformBuilds,
  utilityExports?: ReadonlyMap<string, string>,
) {
  const sources = sourceFiles(dist);
  const sourceSet = new Set(sources);
  const nativeEntries = join(dist, "@exports") + sep;
  const utilities = join(dist, "@base-ui-utils") + sep;
  const webSources = sources.filter(
    (file) => !/\.native\.[jt]sx?$/.test(file) && !file.startsWith(nativeEntries),
  );
  for (const platform of platforms) {
    const native = platform === "native";
    const commonjs = platform === "web-cjs";
    const declarations = join(dist, "types", platform);
    const options: ts.CompilerOptions = {
      allowJs: true,
      declaration: !commonjs,
      declarationDir: commonjs ? undefined : declarations,
      esModuleInterop: commonjs ? true : undefined,
      jsx: ts.JsxEmit.ReactJSX,
      // React Native's default Babel transformer expects namespace re-exports to
      // arrive as a namespace import followed by a named export.
      module: commonjs
        ? ts.ModuleKind.CommonJS
        : native
          ? ts.ModuleKind.ES2015
          : ts.ModuleKind.ESNext,
      moduleResolution: commonjs ? ts.ModuleResolutionKind.Node10 : ts.ModuleResolutionKind.Bundler,
      noCheck: true,
      noEmitOnError: true,
      outDir: join(dist, platform),
      rootDir: dist,
      skipLibCheck: true,
      strict: true,
      target: ts.ScriptTarget.ES2022,
      types: ["react"],
    };
    const compiler = ts.createCompilerHost(options);
    compiler.getCurrentDirectory = () => dist;
    const program = ts.createProgram(native ? sources : webSources, options, compiler);
    const result = program.emit(
      undefined,
      (file, data, bom, onError, sourceFiles) => {
        // The web host can re-export types from the native host.
        const wrongHost =
          (native && file === join(dist, "native/rn-host.js")) ||
          (!native && file.endsWith(".native.js"));
        if (!wrongHost) {
          const output = commonjs ? file.replace(/\.js$/, ".cjs") : file;
          compiler.writeFile(output, data, bom, onError, sourceFiles);
        }
      },
      undefined,
      false,
      {
        before: [
          ...(native ? [lowerNativeHostFactories(program.getTypeChecker(), dist)] : []),
          (context) => rewriteModules(context, native, true, commonjs),
        ],
        afterDeclarations: [(context) => rewriteModules(context, native, false, false)],
      },
    );
    if (result.emitSkipped || result.diagnostics.length) {
      throw new Error(
        ts.formatDiagnosticsWithColorAndContext(result.diagnostics.slice(0, 15), {
          getCanonicalFileName: (file) => file,
          getCurrentDirectory: () => dist,
          getNewLine: () => "\n",
        }),
      );
    }
    const globalTypes = join(dist, "global.d.ts");
    if (!commonjs && existsSync(globalTypes)) {
      cpSync(globalTypes, join(declarations, "global.d.ts"));
    }
  }

  function rewriteModules<T extends ts.SourceFile | ts.Bundle>(
    context: ts.TransformationContext,
    native: boolean,
    runtime: boolean,
    commonjs: boolean,
  ) {
    const { factory } = context;
    const extension = commonjs ? ".cjs" : ".js";
    return (root: T): T => {
      if (!ts.isSourceFile(root)) {
        return root;
      }
      const file = normalize(root.fileName);
      const nativeRenderer =
        native && runtime && file === join(dist, "internals/useRenderElement.tsx");
      let preparedRenderCallback = false;
      const visit: ts.Visitor = (node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
          return factory.updateImportDeclaration(
            node,
            node.modifiers,
            node.importClause,
            rewrite(node.moduleSpecifier),
            node.attributes,
          );
        }
        if (
          ts.isExportDeclaration(node) &&
          node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          return factory.updateExportDeclaration(
            node,
            node.modifiers,
            node.isTypeOnly,
            node.exportClause,
            rewrite(node.moduleSpecifier),
            node.attributes,
          );
        }
        if (
          ts.isImportTypeNode(node) &&
          ts.isLiteralTypeNode(node.argument) &&
          ts.isStringLiteral(node.argument.literal)
        ) {
          return factory.updateImportTypeNode(
            node,
            factory.updateLiteralTypeNode(node.argument, rewrite(node.argument.literal)),
            node.attributes,
            node.qualifier,
            node.typeArguments,
            node.isTypeOf,
          );
        }
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          const [specifier] = node.arguments;
          if (specifier && ts.isStringLiteral(specifier)) {
            return factory.updateCallExpression(node, node.expression, node.typeArguments, [
              rewrite(specifier),
              ...node.arguments.slice(1),
            ]);
          }
        }
        if (
          nativeRenderer &&
          ts.isFunctionDeclaration(node) &&
          node.name?.text === "evaluateRenderProp"
        ) {
          return ts.visitEachChild(node, visitNativeRender, context);
        }
        return ts.visitEachChild(node, visit, context);
      };

      function visitNativeRender(node: ts.Node): ts.VisitResult<ts.Node> {
        if (
          ts.isCallExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === "render" &&
          node.arguments.length === 2
        ) {
          preparedRenderCallback = true;
          const [props, state] = node.arguments;
          return factory.updateCallExpression(node, node.expression, node.typeArguments, [
            factory.createCallExpression(
              factory.createIdentifier("prepareHostRenderProps"),
              undefined,
              [factory.createIdentifier("element"), props],
            ),
            state,
          ]);
        }
        return ts.visitEachChild(node, visitNativeRender, context);
      }

      function rewrite(specifier: ts.StringLiteral) {
        const id = specifier.text;
        if (!native && id === webPositioning) {
          return factory.createStringLiteral(
            relativeSpecifier(file, join(dist, webPositioning + extension)),
            true,
          );
        }
        if (!native && runtime && file === join(dist, "rn-host.tsx") && id === "react-native-web") {
          return factory.createStringLiteral(`./@react-native-web/createElement${extension}`);
        }
        if (id.startsWith("@base-ui/")) {
          throw new Error(`Unpatched upstream import ${id} in ${file.slice(dist.length + 1)}`);
        }
        if (!id.startsWith(".")) {
          return specifier;
        }
        const target = resolve(dirname(file), id);
        if (utilityExports && target.startsWith(utilities) && !file.startsWith(utilities)) {
          const module = relative(utilities, target)
            .replaceAll(sep, "/")
            .replace(sourceExtensions, "");
          const subpath = utilityExports.get(module);
          if (!subpath) {
            throw new Error(`Missing public utility export for ${id} in ${relative(dist, file)}`);
          }
          return factory.createStringLiteral(`@rnbase-ui/utils${subpath.slice(1)}`);
        }
        const explicitExtension = sourceExtensions.test(target);
        // Metro chooses the platform suffix for an extensionless import at runtime.
        if (native && runtime && !explicitExtension) {
          return specifier;
        }
        const baseTarget = target.replace(sourceExtensions, "");
        const location = explicitExtension ? [baseTarget] : [baseTarget, join(target, "index")];
        for (const base of location) {
          const selfBase = file.replace(/\.native\.[jt]sx?$/, "");
          const suffixes =
            native && !explicitExtension && base !== selfBase ? [".native", ""] : [""];
          for (const suffix of suffixes) {
            const original = [".ts", ".tsx", ".js", ".jsx", ".d.ts"]
              .map((extension) => base + suffix + extension)
              .find((candidate) => sourceSet.has(candidate));
            if (original) {
              const script = runtime
                ? browserScripts.get(original.slice(dist.length + 1))
                : undefined;
              const output = original.replace(/(?:\.d)?\.[jt]sx?$/, extension);
              return factory.createStringLiteral(script ?? relativeSpecifier(file, output));
            }
          }
        }
        throw new Error(`Cannot resolve ${id} from ${file.slice(dist.length + 1)}`);
      }

      const rewritten = ts.visitEachChild(root, visit, context);
      if (nativeRenderer) {
        if (!preparedRenderCallback) {
          throw new Error(
            `Cannot find the render callback invocation in ${file.slice(dist.length + 1)}`,
          );
        }
        const prepareRender = factory.createImportDeclaration(
          undefined,
          factory.createImportClause(
            false,
            undefined,
            factory.createNamedImports([
              factory.createImportSpecifier(
                false,
                undefined,
                factory.createIdentifier("prepareHostRenderProps"),
              ),
            ]),
          ),
          factory.createStringLiteral(relativeSpecifier(file, join(dist, "rn-host"))),
        );
        return factory.updateSourceFile(rewritten, [prepareRender, ...rewritten.statements]) as T;
      }
      return (runtime ? rewritten : adaptPlatformTypes(context, rewritten, dist, native)) as T;
    };
  }
}
