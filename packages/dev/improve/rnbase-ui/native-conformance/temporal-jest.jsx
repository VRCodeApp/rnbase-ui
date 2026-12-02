import { afterEach, describe, expect, it as jestIt } from "@jest/globals";

export { afterEach, describe, expect };

const cleanups = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

export function onTestFinished(cleanup) {
  cleanups.push(cleanup);
}

// The inventory records cases excluded by upstream's registration-time guards.
const skipIf = (condition) => (title, callback) => {
  if (!condition) jestIt(title, callback);
};

export const it = Object.assign((...args) => jestIt(...args), { skipIf });
export const test = it;

export default function createDescribe(title, register) {
  return (parameters) => describe(title, () => register(parameters));
}
