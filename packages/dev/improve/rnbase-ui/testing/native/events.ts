export function cancellablePressEvent() {
  let prevented = false;
  return {
    nativeEvent: { pageX: 0, pageY: 0 },
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented() {
      return prevented;
    },
  };
}

export function nativeKeyEvent(key: string, extra?: { repeat?: boolean; shiftKey?: boolean }) {
  return { ...cancellablePressEvent(), nativeEvent: { key, ...extra }, stopPropagation: jest.fn() };
}
