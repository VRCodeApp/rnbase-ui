const cases = /** @type {const} */ ([
  { id: "260", title: "updates the order of items when their containers are reordered" },
  { id: "1079-effect", title: "keeps the tab stop on an item focused in a mount effect" },
  { id: "1079-auto", title: "keeps the tab stop on an item focused with autoFocus" },
  { id: "1105", title: "moves the tab stop to an item that mounts later with autoFocus" },
  { id: "1451", title: "keeps outer metadata and focus navigation when items share a native host" },
  { id: "1451-strict", title: "keeps outer metadata and focus navigation in Strict Mode" },
  { id: "1451-excluded", title: "skips a shared host excluded by the outer item metadata" },
  { id: "ordinary", title: "ordinary outside controls keep independent stock Tab stops" },
]);
const filter = new RegExp(process.env.RNBASE_COMPOSITE_MOUNT_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));

module.exports = { selected };
