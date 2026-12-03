import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        'import type { ImageProps } from "react-native";',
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
        `import type { AvatarImageProps, AvatarImageState } from "./AvatarImage.tsx";

export type { AvatarImageProps, AvatarImageState } from "./AvatarImage.tsx";`,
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
      {
        const body = module.body("export const AvatarImage");
        body.replace(
          "const { className",
          `const {
    className,
    render,
    style,
    keepMounted = false,
    onLoadingStatusChange,
    ...elementProps
  } = componentProps;`,
        );
        body.before(
          "const { setImageLoadingStatus",
          `const { src, srcSet, crossOrigin, referrerPolicy } = elementProps;

const { source } = elementProps as typeof elementProps & { source?: ImageProps["source"] };

const renderedProps = React.isValidElement<ImageProps>(render) ? render.props : undefined;

const resolvedSource = source ?? renderedProps?.source;

const resolvedSrc = src ?? renderedProps?.src;

const resolvedSrcSet = srcSet ?? renderedProps?.srcSet;

const hasSource = Boolean(
    resolvedSource || resolvedSrc || resolvedSrcSet || (keepMounted && render),
  );

const sourceKey = JSON.stringify([
    resolvedSource,
    resolvedSrc,
    resolvedSrcSet,
    crossOrigin,
    referrerPolicy,
  ]);

const request = React.useMemo(() => ({ sourceKey }), [sourceKey]);`,
        );
        body.replace(
          "const { setImageLoadingStatus",
          "const { setImageLoadingStatus } = useAvatarRootContext();",
        );
        body.replace(
          "const [ imageLoadingStatus",
          `const [result, setResult] = React.useState<{
    request: typeof request;
    status: ImageLoadingStatus;
  }>();

const currentRequest = React.useRef<typeof request | null>(request);

const status = result?.request === request ? result.status : hasSource ? "loading" : "error";

const notify = useStableCallback((nextStatus: ImageLoadingStatus) => {
    onLoadingStatusChange?.(nextStatus);
    setImageLoadingStatus(nextStatus);
  });

React.useLayoutEffect(() => {
    currentRequest.current = request;
    return () => {
      currentRequest.current = null;
    };
  }, [request]);

React.useLayoutEffect(() => {
    notify(status);
  }, [status, notify]);

React.useLayoutEffect(() => () => setImageLoadingStatus("idle"), [setImageLoadingStatus]);

function setStatus(nextStatus: ImageLoadingStatus) {
    if (currentRequest.current === request) setResult({ request, status: nextStatus });
  }

const visible = status === "loaded";

const enabled = keepMounted || (hasSource && status !== "error");`,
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
        );
        body.replace(
          "const state",
          `const { mounted, setMounted, transitionStatus } = useTransitionStatus(visible);

React.useLayoutEffect(() => {
    if (!visible && mounted) setMounted(false);
  }, [mounted, setMounted, visible]);

const state: AvatarImageState = {
    imageLoadingStatus: status,
    transitionStatus: visible ? transitionStatus : undefined,
  };`,
        );
        body.replace(
          "const shouldRender",
          `const hiddenProbe = !visible && !keepMounted;

const probeStyle = { position: "absolute", width: 1, height: 1, opacity: 0 } as const;`,
        );
        body.remove(
          "const sourceProps",
          "if ( sizes !==",
          "if ( srcSet !==",
          "if ( src !==",
          "const element",
          "if ( ! shouldRender",
        );
        body.replace(
          "return",
          `const renderImage: typeof render = typeof render === "function"
    ? (props, state) => {
        // Omitted host props should not erase values supplied by the render callback.
        const definedProps = Object.fromEntries(
          Object.entries(props).filter(([, value]) => value !== undefined),
        ) as typeof props;
        return render(definedProps, state);
      }
    : render;

  const element = useRenderElement(
    "img",
    { className, render: renderImage, style: hiddenProbe ? probeStyle : style },
    {
      ref: forwardedRef,
      state,
      enabled,
      props: [
        {
          "aria-hidden": !visible || undefined,
          "data-loading": keepMounted && status === "loading" ? "" : undefined,
          "data-error": keepMounted && status === "error" ? "" : undefined,
          // The same Image performs the load and is revealed on success. A nonzero frame is
          // required on iOS to start the native image request.
          onLoad() {
            setStatus("loaded");
          },
          onError() {
            setStatus("error");
          },
        },
        elementProps,
        hiddenProbe ? { "aria-hidden": true } : undefined,
      ],
      stateAttributesMapping,
    },
  );

  // Keep request identity out of the callback props while replacing stale native Image hosts.
  return element && <React.Fragment key={sourceKey}>{element}</React.Fragment>;`,
        );
      }
      module.remove("export interface AvatarImageState", "export interface AvatarImageProps");
    });
  },
});
