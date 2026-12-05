import { appendFileSync } from "node:fs";
// oxlint-disable-next-line vite-plus/prefer-vite-plus-imports -- Use the Vitest instance that runs the pinned upstream tests.
import { afterEach, beforeEach, expect } from "vitest";

let original;
let events;
const eventTypes = new Set([
  "focusin",
  "input",
  "change",
  "compositionstart",
  "compositionend",
  "keydown",
  "click",
]);
const open = () => Boolean(document.querySelector('[role="tooltip"]'));

beforeEach(() => {
  events = [];
  original = Object.getOwnPropertyDescriptor(window.EventTarget.prototype, "dispatchEvent").value;
  window.EventTarget.prototype.dispatchEvent = function (event) {
    if (!eventTypes.has(event.type)) return original.call(this, event);
    const before = open();
    const result = original.call(this, event);
    events.push({
      type: event.type,
      target: this.nodeName,
      ...(event.type === "click" && { label: this.textContent }),
      key: event.key,
      isComposing: event.isComposing,
      defaultPrevented: event.defaultPrevented,
      openBefore: before,
      openAfter: open(),
    });
    return result;
  };
});

afterEach(() => {
  window.EventTarget.prototype.dispatchEvent = original;
  appendFileSync(
    process.env.RNBASE_DISMISS_IME_WEB_TRACE,
    JSON.stringify({ test: expect.getState().currentTestName, events }) + "\n",
  );
});
