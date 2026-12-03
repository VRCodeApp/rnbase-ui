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
      one("this.#registrations ??= new Map();").replace(`this.#registrations ??= new Map();
        if (!this.#registrationOrder.has(node)) {
          this.#registrationOrder.set(node, this.#nextRegistrationOrder++);
        }`),
      one("getCompositeListSnapshot(this.#registrations)").replace(`getCompositeListSnapshot(
      this.#registrations,
      (a, b) => sortByDocumentPosition(a, b) ||
        this.#registrationOrder.get(a)! - this.#registrationOrder.get(b)!,
    )`),
      one("automaticItems.sort((a, b) => sortByDocumentPosition(a.element, b.element));").replace(
        "automaticItems.sort((a, b) => compare(a.element, b.element));",
      ),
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
      insertedText: `#registrationOrder = new WeakMap<Element, number>();
  #nextRegistrationOrder = 0;

  hasNativeReorder() {
    return !isInDocumentOrder(this.#observedNodes);
  }

  `,
    });
    return root.commitEdits(edits);
  },
});
