import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        'import { Image, PixelRatio, Platform, StyleSheet, TurboModuleRegistry, type ImageProps, type TurboModule } from "react-native";',
      );
      module.remove(
        "import from ../../internals/types",
        "import from ../../internals/getStateAttributesProps",
      );
      module.replace(
        "import from ../root/AvatarRoot",
        'import type { ImageLoadingStatus } from "../root/AvatarRoot";',
      );
      module.replace(
        "import from ../../internals/useOpenChangeComplete",
        `import type { AvatarImageProps as SharedAvatarImageProps, AvatarImageState } from "./AvatarImage.tsx";

export type { AvatarImageState } from "./AvatarImage.tsx";`,
      );
      module.remove(
        'import type { TransitionStatus } from "../../internals/useTransitionStatus" ;',
        "import from ./useImageLoadingStatus",
      );
      module.replace(
        "const stateAttributesMapping",
        "const stateAttributesMapping = { ...avatarStateAttributesMapping, ...transitionStatusMapping };",
      );
      module.signature(
        "export const AvatarImage",
        `export const AvatarImage = React.forwardRef(function AvatarImage(
  componentProps: AvatarImageProps,
  forwardedRef: React.ForwardedRef<HTMLImageElement>,
) `,
      );
      const body = module.body("export const AvatarImage");
      body.replace(
        "const { className",
        `const { render, keepMounted = false, onExit, onLoadingStatusChange } = componentProps;
  const renderedProps = React.isValidElement<ImageProps>(render) ? render.props : undefined;
  const { source, src, srcSet, crossOrigin, referrerPolicy } = {
    ...(componentProps as AvatarImageProps & ImageProps),
    ...renderedProps,
  };
  const hasSource = Boolean(source || src || srcSet || (keepMounted && render));
  const sourceKey = JSON.stringify([source, src, srcSet, crossOrigin, referrerPolicy]);

  // Give every request its own key, including A -> B -> A. An earlier A may still be exiting.
  const uri = render || keepMounted || onExit || srcSet || crossOrigin || referrerPolicy
    ? undefined
    : stockImageUri(source, src);
  const decodedCache = uri ? getDecodedAvatarCache() : null;
  const decodedDimensions = decodedCache && getDecodedDimensions(componentProps);
  function newRequest(key: number) {
    return {
      sourceKey,
      key,
      warm: uri !== undefined && hasWarmImage(sourceKey),
      decoded: uri && decodedCache && decodedDimensions
        ? claimDecodedImage(decodedCache, uri, decodedDimensions)
        : undefined,
    };
  }
  const [request, setRequest] = React.useState(() => newRequest(0));
  if (request.sourceKey !== sourceKey) {
    setRequest(newRequest(request.key + 1));
  }`,
      );
      body.replace(
        "const { setImageLoadingStatus",
        "const { setImageLoadingStatus, setPreviewOwner } = useAvatarRootContext();",
      );
      body.replace(
        "const [ imageLoadingStatus",
        `const [result, setResult] = React.useState<{
    request: typeof request;
    status: ImageLoadingStatus;
  }>();
  const status = result?.request === request ? result.status : hasSource ? "loading" : "error";
  const visible = status === "loaded";
  const enabled = keepMounted || (hasSource && status !== "error");
  const currentRequest = React.useRef<typeof request | null>(enabled ? request : null);
  const lastVisible = React.useRef<{ key: number; props: AvatarImageProps } | null>(null);
  const [finishedExit, setFinishedExit] = React.useState<number>();
  const [expiredPreview, setExpiredPreview] = React.useState<number>();
  const waiting = status === "loading" && expiredPreview !== request.key;
  const decoded = waiting && !!request.decoded && !!decodedDimensions;
  const preview = waiting && (decoded || (uri !== undefined && request.warm));
  const previous = lastVisible.current;
  const exiting = !visible && !keepMounted && onExit && previous && previous.key !== finishedExit
    ? previous
    : null;

  const notify = useStableCallback((nextStatus: ImageLoadingStatus) => {
    onLoadingStatusChange?.(nextStatus);
    setImageLoadingStatus(nextStatus);
  });

  React.useLayoutEffect(() => {
    currentRequest.current = enabled ? request : null;
    return () => { currentRequest.current = null; };
  }, [enabled, request]);

  React.useLayoutEffect(() => {
    if (visible) {
      lastVisible.current = { key: request.key, props: componentProps };
    } else if (!exiting) {
      lastVisible.current = null;
    }
  }, [componentProps, exiting, request.key, visible]);

  React.useLayoutEffect(() => {
    notify(status);
  }, [status, notify]);

  React.useLayoutEffect(() => () => setImageLoadingStatus("idle"), [setImageLoadingStatus]);
  React.useLayoutEffect(() => {
    if (!preview) return undefined;
    setPreviewOwner(request);
    // A native cache can evict an entry between confirmation and the next mount.
    const timeout = setTimeout(() => setExpiredPreview(request.key), 100);
    return () => {
      clearTimeout(timeout);
      setPreviewOwner((owner) => (owner === request ? null : owner));
    };
  }, [preview, request, setPreviewOwner]);

  function isCurrent() {
    return currentRequest.current === request;
  }

  function setStatus(nextStatus: ImageLoadingStatus) {
    if (!isCurrent()) return;
    if (nextStatus === "error") {
      if (uri !== undefined) warmImages.delete(request.sourceKey);
      if (!keepMounted) currentRequest.current = null;
    } else if (uri !== undefined && nextStatus === "loaded") {
      confirmWarmImage(request.sourceKey, uri);
    }
    setResult((previousResult) =>
      previousResult?.request === request && previousResult.status === nextStatus
        ? previousResult
        : { request, status: nextStatus },
    );
  }`,
      );
      body.remove(
        "const isVisible",
        "const { mounted",
        "const imageRef",
        "const initialCommitRef",
        "useIsoLayoutEffect ( ( ) => { if ( !",
        "const renderedStatusProps",
        "const handleLoadingStatusChange",
        "useIsoLayoutEffect ( ( ) => { if ( imageLoadingStatus",
        "useIsoLayoutEffect ( ( ) => { return",
        "useOpenChangeComplete ( { enabled",
        "const state",
        "const shouldRender",
        "const sourceProps",
        "if ( sizes !==",
        "if ( srcSet !==",
        "if ( src !==",
        "const element",
        "if ( ! shouldRender",
      );
      body.replace(
        "return",
        `return [
    exiting && (
      <NativeAvatarImageHost
        key={exiting.key}
        componentProps={exiting.props}
        imageRef={forwardedRef}
        status={status}
        onExit={onExit}
        onExitComplete={() => setFinishedExit(exiting.key)}
      />
    ),
    enabled && exiting?.key !== request.key && (
      <NativeAvatarImageHost
        key={request.key}
        componentProps={componentProps}
        imageRef={exiting ? null : forwardedRef}
        status={status}
        preview={preview}
        decoded={decoded}
        decodedToken={decodedDimensions ? request.decoded : undefined}
        onDecodedClaimMiss={() => {
          if (isCurrent()) setExpiredPreview(request.key);
        }}
        isCurrent={isCurrent}
        setStatus={setStatus}
      />
    ),
  ];`,
      );
      module.remove("export interface AvatarImageState");
      module.replace(
        "export interface AvatarImageProps",
        `export interface AvatarImageProps extends SharedAvatarImageProps {
  /** Animate the outgoing image, then call complete to remove it. Return cleanup if needed. */
  onExit?: ((complete: () => void) => void | (() => void)) | undefined;
}

const probeStyle = { position: "absolute", width: 1, height: 1, opacity: 0 } as const;
const warmImageLifetime = 10_000;
const warmImageLimit = 64;
const warmImages = new Map<string, { confirmedUntil: number }>();

interface DecodedCache extends TurboModule {
  claimNetworkImage(uri: string, width: number, height: number, scale: number): string | null;
}

export function getDecodedAvatarCache(): DecodedCache | null {
  // This private host needs Fabric's static view config in the bridgeless runtime.
  const runtime = globalThis as typeof globalThis & { RN$Bridgeless?: boolean };
  if (Platform.OS !== "ios" || runtime.RN$Bridgeless !== true) return null;
  const cache = TurboModuleRegistry.get<DecodedCache>("RnbaseAvatarDecodedCache");
  return typeof cache?.claimNetworkImage === "function" ? cache : null;
}

function getDecodedDimensions(props: AvatarImageProps): [number, number, number] | undefined {
  if (props.className != null || typeof props.style === "function") return undefined;
  const image = props as ImageProps;
  if (image.defaultSource || image.blurRadius || image.capInsets || image.tintColor || image.resizeMode === "repeat") {
    return undefined;
  }
  const style = StyleSheet.flatten(image.style);
  // Yoga must use the requested size as the content box. Layout-dependent
  // sizing and image transforms keep using the stock cold/loading path.
  if (style && Object.keys(style).some((key) =>
    !/^(width|height|border(?:[A-Z][a-zA-Z]*)?Radius|backgroundColor|overflow|opacity)$/.test(key),
  )) return undefined;
  const source = image.source;
  const single = typeof source === "object" && !Array.isArray(source) ? source : undefined;
  if (single && "bundle" in single) return undefined;
  const width = style?.width ?? single?.width ?? image.width;
  const height = style?.height ?? single?.height ?? image.height;
  const scale = PixelRatio.get();
  if (typeof width !== "number" || typeof height !== "number" ||
      width <= 0 || height <= 0 || !Number.isInteger(width * scale) || !Number.isInteger(height * scale)) {
    return undefined;
  }
  return [width, height, scale];
}

function claimDecodedImage(cache: DecodedCache, uri: string, dimensions: [number, number, number]) {
  try {
    return cache.claimNetworkImage(uri, ...dimensions) || undefined;
  } catch {
    return undefined;
  }
}

type DecodedImageProps = Omit<ImageProps, "defaultSource" | "source"> & {
  source: ImageProps["source"][];
  defaultSource: { uri: string };
  onDecodedClaimMiss?: () => void;
};
type DecodedImageComponent = React.ComponentType<DecodedImageProps & React.RefAttributes<React.ComponentRef<typeof Image>>>;
let decodedImageComponent: DecodedImageComponent | undefined;

function renderDecodedImage(
  props: ImageProps & React.RefAttributes<React.ComponentRef<typeof Image>>,
  token: string,
  onDecodedClaimMiss: (() => void) | undefined,
) {
  // Reuse the stock iOS view config, including event and accessibility
  // attributes, with the separately registered Fabric image view.
  if (!decodedImageComponent) {
    const { get } = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
    const { __INTERNAL_VIEW_CONFIG } = require("react-native/Libraries/Image/ImageViewNativeComponent");
    decodedImageComponent = get("RnbaseAvatarDecodedImage", () => ({
      ...__INTERNAL_VIEW_CONFIG,
      uiViewClassName: "RnbaseAvatarDecodedImage",
      directEventTypes: {
        ...__INTERNAL_VIEW_CONFIG.directEventTypes,
        topDecodedClaimMiss: { registrationName: "onDecodedClaimMiss" },
      },
      validAttributes: {
        ...__INTERNAL_VIEW_CONFIG.validAttributes,
        defaultSource: true,
        onDecodedClaimMiss: true,
      },
    })) as DecodedImageComponent;
  }
  const { source, style, width, height, resizeMode, ...attributes } = props;
  const resolved = source && typeof source === "object" && !Array.isArray(source) ? source : undefined;
  return React.createElement(decodedImageComponent, {
    ...attributes,
    style: [{ width: resolved?.width ?? width, height: resolved?.height ?? height, overflow: "hidden" }, style],
    resizeMode: resizeMode ?? "cover",
    source: [source],
    defaultSource: { uri: token },
    onDecodedClaimMiss,
  });
}

function stockImageUri(source: ImageProps["source"], src: string | undefined) {
  if (Platform.OS !== "ios" || typeof Image.queryCache !== "function") return undefined;
  let uri;
  if (!source) {
    uri = src;
  } else if (typeof source === "object" && !Array.isArray(source)) {
    if (source.headers || source.body || (source.method && source.method !== "GET") ||
        (source.cache && source.cache !== "default" && source.cache !== "only-if-cached")) {
      return undefined;
    }
    uri = source.uri;
  }
  return uri && /^https?:\\/\\//i.test(uri) ? uri : undefined;
}

function hasWarmImage(key: string) {
  return (warmImages.get(key)?.confirmedUntil ?? 0) > Date.now();
}

function confirmWarmImage(key: string, uri: string) {
  const previous = warmImages.get(key);
  if (previous && (previous.confirmedUntil === 0 || hasWarmImage(key))) return;
  if (previous) warmImages.delete(key);
  if (warmImages.size >= warmImageLimit) {
    const oldest = warmImages.keys().next().value;
    if (oldest !== undefined) warmImages.delete(oldest);
  }
  const entry = { confirmedUntil: 0 };
  warmImages.set(key, entry);
  void Image.queryCache([uri]).then(
    (result) => {
      if (warmImages.get(key) !== entry) return;
      if (result?.[uri]) entry.confirmedUntil = Date.now() + warmImageLifetime;
      else warmImages.delete(key);
    },
    () => {
      if (warmImages.get(key) === entry) warmImages.delete(key);
    },
  );
}

interface NativeAvatarImageHostProps {
  componentProps: AvatarImageProps;
  imageRef: React.ForwardedRef<HTMLImageElement>;
  status: ImageLoadingStatus;
  preview?: boolean;
  decoded?: boolean;
  decodedToken?: string;
  onDecodedClaimMiss?: () => void;
  isCurrent?: () => boolean;
  setStatus?: (status: ImageLoadingStatus) => void;
  onExit?: AvatarImageProps["onExit"];
  onExitComplete?: () => void;
}

function NativeAvatarImageHost({
  componentProps,
  imageRef,
  status,
  preview = false,
  decoded = false,
  decodedToken,
  onDecodedClaimMiss,
  isCurrent,
  setStatus,
  onExit,
  onExitComplete,
}: NativeAvatarImageHostProps) {
  const {
    className,
    render,
    style,
    keepMounted = false,
    onExit: _onExit,
    onLoadingStatusChange: _onLoadingStatusChange,
    ...elementProps
  } = componentProps;
  const { imageLoadingStatus: rootStatus } = useAvatarRootContext();
  // The stock native host can paint its decoded image before delivering onLoad.
  // Keep its layout for decoding and reveal it in the commit that removes the fallback.
  const stockKeepMounted = keepMounted && !render;
  const maskLoadingImage = stockKeepMounted && !(elementProps as ImageProps).defaultSource;
  const visible = status === "loaded" && (!maskLoadingImage || rootStatus === "loaded");
  const accessibleImage = visible || decoded;
  const ending = onExit !== undefined;
  const drawable = visible || preview;
  const hiddenProbe = !drawable && !ending && !keepMounted;
  const { mounted, setMounted, transitionStatus } = useTransitionStatus(drawable);

  React.useLayoutEffect(() => {
    if (!drawable && !ending && mounted) setMounted(false);
  }, [drawable, ending, mounted, setMounted]);

  const runExit = useStableCallback(onExit);
  const finishExit = useStableCallback(onExitComplete);
  React.useLayoutEffect(() => {
    if (!ending) return undefined;
    let active = true;
    const cleanup = runExit(() => {
      if (active) {
        active = false;
        finishExit();
      }
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [ending, finishExit, runExit]);

  const state: AvatarImageState = {
    imageLoadingStatus: status,
    transitionStatus: visible || ending ? transitionStatus : undefined,
  };

  function guardEvent<Event>(handler: ((event: Event) => void) | undefined) {
    return handler && ((event: Event) => {
      if (isCurrent?.()) handler(event);
    });
  }

  let renderImage = render;
  if (decodedToken) {
    renderImage = (props) => renderDecodedImage(
      props as unknown as Parameters<typeof renderDecodedImage>[0],
      decodedToken,
      onDecodedClaimMiss,
    );
  } else if (typeof render === "function") {
    renderImage = (props, imageState) => {
      // Omitted host props should not erase values supplied by the render callback.
      const definedProps = Object.fromEntries(
        Object.entries(props).filter(([, value]) => value !== undefined),
      ) as typeof props;
      return render(definedProps, imageState);
    };
  } else if (React.isValidElement<ImageProps>(render)) {
    renderImage = React.cloneElement(render, {
      onLoad: guardEvent(render.props.onLoad),
      onError: guardEvent(render.props.onError),
    });
  }

  const imageStyle = maskLoadingImage && !visible
    ? (imageState: AvatarImageState) => [
        typeof style === "function" ? style(imageState) : style,
        { opacity: 0 },
      ]
    : style;
  return useRenderElement(
    "img",
    { className, render: renderImage, style: hiddenProbe ? probeStyle : imageStyle },
    {
      ref: imageRef,
      state,
      props: [
        {
          "aria-hidden": !accessibleImage || undefined,
          "data-loading": keepMounted && status === "loading" ? "" : undefined,
          "data-error": keepMounted && status === "error" ? "" : undefined,
          onLoad() { setStatus?.("loaded"); },
          onError() { setStatus?.("error"); },
        },
        elementProps,
        (props) => ({
          ...props,
          ...(hiddenProbe || ending ? { "aria-hidden": true, accessible: false } : undefined),
          ...(stockKeepMounted && !accessibleImage && props['aria-hidden'] === true &&
            props.accessible === undefined ? { accessible: false } : undefined),
          onLoad: guardEvent(props.onLoad),
          onError: guardEvent(props.onError),
        }),
      ],
      stateAttributesMapping,
    },
  );
}`,
      );
    });
  },
});
