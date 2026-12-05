const cases = [];
for (const family of ["AlertDialog", "Dialog", "Popover"]) {
  for (const detached of [false, true]) {
    for (const input of ["mouse", "touch", "keyboard"]) {
      cases.push({
        id: `${family}-${detached ? "detached" : "contained"}-${input}`,
        family,
        detached,
        input,
      });
    }
  }
}
for (const detached of [false, true]) {
  for (const input of ["mouse", "touch"]) {
    cases.push({
      id: `Popover-${detached ? "detached" : "contained"}-outside-${input}`,
      family: "Popover",
      detached,
      input,
      outside: true,
    });
  }
}
for (const input of ["mouse", "touch", "keyboard"]) {
  cases.push({ id: `stock-button-${input}`, input });
  cases.push({ id: `public-button-${input}`, input, publicButton: true });
}
const filter = new RegExp(process.env.RNBASE_DETACHED_ACTIVE_FILTER ?? ".");
module.exports = cases.filter(({ id }) => filter.test(id));
