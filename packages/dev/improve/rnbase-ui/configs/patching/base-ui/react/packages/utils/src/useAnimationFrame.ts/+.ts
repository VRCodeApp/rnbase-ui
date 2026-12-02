import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, before, matching } = createPatchEdits(root, file);
    const scheduler = one(
      root
        .findAll({ rule: { kind: "class_declaration" } })
        .filter((node) => node.field("name")?.text() === "Scheduler"),
      "animation frame scheduler",
    );
    const policyComment = one(
      scheduler.findAll({ rule: { kind: "comment", regex: "never calls the native" } }),
      "animation frame cancellation policy",
    );
    const clockComment = one(
      scheduler.findAll({
        rule: { kind: "comment", regex: "In a test environment with fake timers" },
      }),
      "animation frame clock policy",
    );
    const state = one(
      requireNode(scheduler.field("body"), "body")
        .children()
        .filter((member) => member.field("name")?.text() === "isScheduled"),
      "scheduled animation frame state",
    );
    edits.push(
      policyComment.replace(
        "/* Share each native frame across callbacks and release it once its final consumer cancels. */",
      ),
      clockComment.replace(
        "/* A test can replace the animation-frame clock while a frame is pending. */",
      ),
      state.replace("cancelFrame: (() => void) | null = null"),
      matching("this.isScheduled = false").replace("this.cancelFrame = null"),
      matching("if (!this.isScheduled || didRAFChange) { $$$BODY }").replace(
        `if (!this.cancelFrame || didRAFChange) {
      this.cancelPendingFrame();
      const cancel = globalThis.cancelAnimationFrame.bind(globalThis);
      const handle = requestAnimationFrame((timestamp) => {
        if (this.cancelFrame === cancelFrame) this.tick(timestamp);
      });
      const cancelFrame = () => cancel(handle);
      this.cancelFrame = cancelFrame;
    }`,
      ),
      matching("this.callbacksCount -= 1;").replace(
        `this.callbacksCount -= 1;
    if (this.callbacksCount === 0) {
      this.cancelPendingFrame();
      this.callbacks = [];
      this.startId = this.nextId;
    }`,
      ),
      matching("previous.callbacks = [];").replace(
        "previous.cancelPendingFrame();\n  previous.callbacks = [];",
      ),
    );
    const body = scheduler.field("body");
    before(
      requireNode(body, "body").children().at(-1)!,
      `
  cancelPendingFrame() {
    const cancel = this.cancelFrame;
    this.cancelFrame = null;
    cancel?.();
  }
`,
    );
    return root.commitEdits(edits);
  },
});
