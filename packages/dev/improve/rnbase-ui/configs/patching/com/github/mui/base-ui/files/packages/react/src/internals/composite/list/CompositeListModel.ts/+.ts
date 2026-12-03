import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const connectionChecks = root.findAll({ rule: { pattern: "!node.isConnected" } });
    if (connectionChecks.length !== 2) {
      throw new Error(
        `Native collection patch drift in ${file}: expected two connection predicates`,
      );
    }
    connectionChecks.forEach((check) => edits.push(check.replace("node.isConnected === false")));
    edits.push(
      one("a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1").replace(
        "compareNativeOrder(a, b)",
      ),
      one("automaticItems.sort((a, b) => sortByDocumentPosition(a.element, b.element));").replace(
        "automaticItems.sort((a, b) => compare(a.element, b.element));",
      ),
    );
    edits.push(
      one("const [items, automaticNodes] = getCompositeListSnapshot(this.#registrations);")
        .replace(`
    // On hosts without document order, ref updates can reorder the registrations even
    // when the items are unchanged. Preserve the last snapshot for those updates, but
    // let a changed set of items take its order from the newly committed registrations.
    const registrations = this.#registrations;
    const previousOrder = previousItems && previousItems.length === registrations.size &&
      previousItems.every((item) => registrations.has(item.element))
      ? new Map<Element, number>(previousItems.map((item) => [item.element, item.index]))
      : null;
    const [items, automaticNodes] = getCompositeListSnapshot(
      registrations,
      (a, b) => sortByDocumentPosition(a, b) ||
        (previousOrder ? previousOrder.get(a)! - previousOrder.get(b)! : 0),
    );`),
    );
    const snapshot = root.findAll({
      rule: {
        kind: "function_declaration",
        has: { field: "name", regex: "^getCompositeListSnapshot$" },
      },
    })[0];
    const params = snapshot?.field("parameters");
    if (!params) {
      throw new Error(`Native collection patch drift in ${file}: missing snapshot parameters`);
    }
    edits.push(
      params.replace(
        `${params.text().slice(0, -1)}  compare: (a: Element, b: Element) => number,\n)`,
      ),
    );
    const anchor = importFrom("./CompositeListContext");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { compareNativeOrder } from './compareNativeOrder.native';`,
      ),
    );
    edits.push(
      one("textRef?.current?.textContent ?? item.element.textContent").replace(
        "textRef?.current?.textContent ?? item.element.textContent ?? null",
      ),
    );
    const flushMethods = root
      .findAll<"method_definition">({
        rule: { kind: "method_definition" },
      })
      .filter((node) => node.field("name")?.text() === "flush");
    if (flushMethods.length !== 1) {
      throw new Error(`Native collection patch drift in ${file}: expected one flush method`);
    }
    const [flush] = flushMethods;
    edits.push({
      startPos: flush.range().start.index,
      endPos: flush.range().start.index,
      insertedText: `hasNativeReorder() {
    return !isInDocumentOrder(this.#observedNodes);
  }

  `,
    });
    return root.commitEdits(edits);
  },
});
