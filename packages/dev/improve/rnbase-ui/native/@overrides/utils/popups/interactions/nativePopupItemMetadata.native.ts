interface NativePopupItemMetadata {
  id?: string | undefined;
  disabled?: boolean | undefined;
  hidden?: boolean | undefined;
}

export const nativePopupItemMetadata = new WeakMap<Element, NativePopupItemMetadata>();
