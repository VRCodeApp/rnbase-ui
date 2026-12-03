const fs = require("node:fs");
const path = require("node:path");

module.exports = (request, options) => {
  const pack = /^@rnbase-ui\/(react|utils)(?:\/(.+))?$/.exec(request);
  if (!pack) return options.defaultResolver(request, options);

  const exchange =
    process.env.RNBASE_TRIGGER_ORDER_ARCHIVES ?? process.env.RNBASE_TRIGGER_ORDER_EXCHANGE;
  const directory = path.join(exchange, "app/node_modules/@rnbase-ui", pack[1]);
  const exports = require(path.join(directory, "package.json")).exports;
  const entry = exports[pack[2] ? `./${pack[2]}` : "."];
  const file = path.join(
    directory,
    typeof entry === "string" ? entry : entry["react-native"].default,
  );
  fs.appendFileSync(path.join(exchange, "resolution.log"), `${request} ${file}\n`);
  return file;
};
