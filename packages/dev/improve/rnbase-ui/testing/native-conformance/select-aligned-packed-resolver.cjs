const { appendFileSync } = require("node:fs");
const { join } = require("node:path");

module.exports = (request, options) => {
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
