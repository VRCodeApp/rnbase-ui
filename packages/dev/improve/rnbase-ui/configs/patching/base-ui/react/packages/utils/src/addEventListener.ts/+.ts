import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  nativeDeclaration(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../internals/nativeEventTypes.native.js",
        `type EventOptions = boolean | {
  capture?: boolean;
  once?: boolean;
  passive?: boolean;
  signal?: AbortSignal;
};

type Listener<Target, Event> = ((this: Target, event: Event) => void) | {
  handleEvent(event: Event): void;
};

interface EventTargetWithListeners<Event> {
  addEventListener(type: string, listener: Listener<this, Event>, options?: EventOptions): void;
  removeEventListener(type: string, listener: Listener<this, Event>, options?: EventOptions): void;
}`,
      );
      module.replace(
        "export declare function addEventListener <",
        `export declare function addEventListener<Event, Target extends EventTargetWithListeners<Event>>(
  target: Target,
  type: string,
  listener: Listener<Target, Event>,
  options?: EventOptions,
): () => void;`,
      );
      module.remove(
        "import from ../rn-host.native.js",
        "type EventTargetWithListeners",
        "type KnownEventTarget",
        "type EventMap",
        "type TypedEventListener",
        "export declare function addEventListener (",
        "export { } ;",
      );
    });
  },
});
