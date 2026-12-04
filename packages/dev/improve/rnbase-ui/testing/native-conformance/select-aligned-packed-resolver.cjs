const { appendFileSync } = require("node:fs");
const { isAbsolute, join, relative, resolve, sep } = require("node:path");

module.exports = (request, options) => {
  // Generated fixtures also import private contexts by their workspace dist path.
  // Load them from the same archive as the public component that provides the context.
  if (isAbsolute(request) || request.startsWith(".")) {
    // Generated ListboxSeparator fixtures address the same dist tree through node_modules.
    const fromDependency = /^(?:\.\.\/)+node_modules\/@rnbase-ui\/(.+)$/.exec(request)?.[1];
    const fromPackages =
      fromDependency ??
      relative(process.env.SELECT_PEER_ROOT, resolve(options.basedir, request))
        .split(sep)
        .join("/");
    if (/^(react|utils)\/dist\/native\//.test(fromPackages)) {
      const archived = join(
        process.env.SELECT_PACKAGE_STAGE,
        "node_modules/@rnbase-ui",
        fromPackages,
      );
      const resolved = options.defaultResolver(archived, options);
      appendFileSync(
        process.env.SELECT_PACKAGE_RESOLUTION,
        JSON.stringify({ request, resolved }) + "\n",
      );
      return resolved;
    }
  }

  if (/^@rnbase-ui\/(react|utils)(\/|$)/.test(request)) {
    const resolved = options.defaultResolver(request, {
      ...options,
      basedir: process.env.SELECT_PACKAGE_STAGE,
    });
    const manifest = /^@rnbase-ui\/(react|utils)\/package\.json$/.test(request);
    if (
      manifest
        ? !resolved.endsWith(`/node_modules/${request}`)
        : !resolved.includes("/dist/native/")
    ) {
      throw new Error(`Expected a packed native module or manifest for ${request}: ${resolved}`);
    }
    appendFileSync(
      process.env.SELECT_PACKAGE_RESOLUTION,
      JSON.stringify({ request, resolved }) + "\n",
    );
    return resolved;
  }

  const owner = /\/node_modules\/@rnbase-ui\/(react|utils)\//.exec(options.basedir)?.[1];
  if (owner && !request.startsWith(".")) {
    return options.defaultResolver(request, {
      ...options,
      basedir: join(process.env.SELECT_PEER_ROOT, owner),
    });
  }
  return options.defaultResolver(request, options);
};
