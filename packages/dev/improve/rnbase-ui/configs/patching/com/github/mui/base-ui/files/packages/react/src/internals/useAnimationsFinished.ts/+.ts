import type { Patch } from "#patch";

const orderedCompletions = `
type AnimationCompletion = (next: () => void, waitForCommit: boolean) => void;

const completionsByRoot = new WeakMap<Node, AnimationCompletion[]>();

function enqueueAnimationCompletion(root: Node, completion: AnimationCompletion) {
  const queue = completionsByRoot.get(root);
  if (queue) {
    queue.push(completion);
    return;
  }

  const pending = [completion];
  completionsByRoot.set(root, pending);

  function advance() {
    queueMicrotask(runNext);
  }

  function runNext() {
    const run = pending.shift();
    if (run) {
      run(advance, pending.length > 0);
    } else {
      completionsByRoot.delete(root);
    }
  }

  advance();
}

function useOrderedAnimationCompletion() {
  const mounted = React.useRef(false);
  const continuation = React.useRef<{ version: number; resume: () => void } | null>(null);
  const requestedVersion = React.useRef(0);
  const [version, requestCommit] = React.useState(0);

  React.useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // An animation callback may unmount its own owner. The rest of the root's queue
      // still belongs to the other owners and can resume after that commit.
      const pending = continuation.current;
      continuation.current = null;
      pending?.resume();
    };
  }, []);

  React.useLayoutEffect(() => {
    const pending = continuation.current;
    if (pending && pending.version <= version) {
      continuation.current = null;
      pending.resume();
    }
  }, [version]);

  return useStableCallback((root: Node, fn: () => void, signal: AbortSignal | null) => {
    enqueueAnimationCompletion(root, (advance, waitForCommit) => {
      if (!mounted.current || signal?.aborted) {
        advance();
        return;
      }

      try {
        fn();
      } finally {
        if (waitForCommit && mounted.current) {
          const nextVersion = ++requestedVersion.current;
          continuation.current = { version: nextVersion, resume: advance };
          requestCommit(nextVersion);
        } else {
          advance();
        }
      }
    });
  });
}
`;

export default {
  native(root, file) {
    function find(pattern: string) {
      const nodes = root.findAll({ rule: { pattern } });
      if (nodes.length !== 1) {
        throw new Error(`Native animation completion patch drift in ${file}: ${pattern}`);
      }
      return nodes[0];
    }

    const beforePaint = find("const flushBeforePaint = createFlushBeforePaint();");
    const frame = find("const frame = useAnimationFrame();");
    const wait = root
      .findAll({ rule: { kind: "function_declaration" } })
      .find((node) => node.field("name")?.text() === "waitForAnimations");
    if (!wait) throw new Error(`Missing animation discovery callback in ${file}`);
    return root.commitEdits([
      find("import type * as React from 'react';").replace('import * as React from "react";'),
      find("import * as ReactDOM from 'react-dom';").replace(""),
      beforePaint.replace(beforePaint.text() + "\n" + orderedCompletions),
      frame.replace(frame.text() + "\n  const completeInOrder = useOrderedAnimationCompletion();"),
      find(
        "if (!resolvedElement.hasAttribute(startingStyleAttribute)) { frame.request(exec); return; }",
      ).replace(`if (typeof resolvedElement.hasAttribute !== 'function' ||
          !resolvedElement.hasAttribute(startingStyleAttribute)) {
          frame.request(exec);
          return;
        }`),
      find("const done = () => $BODY;").replace(`const done = (hasFiniteAnimations: boolean) => {
        if (!batch) {
          if (hasFiniteAnimations) {
            completeInOrder(resolvedElement.getRootNode?.() ?? resolvedElement, fnToExecute, signal);
          } else {
            fnToExecute();
          }
          return;
        }

        flushBeforePaint(() => {
          if (!signal?.aborted) fnToExecute();
        });
      };`),
      wait.replace(
        wait
          .text()
          .replace(
            "function waitForAnimations(animations: Animation[]) {",
            "function waitForAnimations(animations: Animation[]) {\n        const finite = animations.filter(isFiniteAnimation);",
          )
          .replace("done();", "done(finite.length > 0);")
          .replace(
            "animations.filter(isFiniteAnimation).map((animation) => animation.finished.then(NOOP))",
            "finite.map((animation) => animation.finished.then(NOOP))",
          ),
      ),
    ]);
  },
} satisfies Patch;
