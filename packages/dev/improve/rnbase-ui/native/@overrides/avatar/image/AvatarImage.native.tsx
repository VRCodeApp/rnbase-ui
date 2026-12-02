"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { ImageProps } from "react-native";
import { useRenderElement } from "../../internals/useRenderElement";
import { useAvatarRootContext } from "../root/AvatarRootContext";
import type { ImageLoadingStatus } from "../root/AvatarRoot";
import { avatarStateAttributesMapping } from "../root/stateAttributesMapping";
import type { AvatarImageProps, AvatarImageState } from "./AvatarImage.tsx";

export type { AvatarImageProps, AvatarImageState } from "./AvatarImage.tsx";

export const AvatarImage = React.forwardRef(function AvatarImage(
  componentProps: AvatarImageProps,
  forwardedRef: React.ForwardedRef<HTMLImageElement>,
) {
  const {
    className,
    render,
    style,
    keepMounted = false,
    onLoadingStatusChange,
    ...elementProps
  } = componentProps;
  const { src, srcSet, crossOrigin, referrerPolicy } = elementProps;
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
  const request = React.useMemo(() => ({ sourceKey }), [sourceKey]);
  const { setImageLoadingStatus } = useAvatarRootContext();
  const [result, setResult] = React.useState<{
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
  const enabled = keepMounted || (hasSource && status !== "error");
  const state: AvatarImageState = { imageLoadingStatus: status, transitionStatus: undefined };
  const hiddenProbe = !visible && !keepMounted;
  const probeStyle = { position: "absolute", width: 1, height: 1, opacity: 0 } as const;
  return useRenderElement(
    "img",
    hiddenProbe ? { ...componentProps, style: probeStyle } : componentProps,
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
        { key: sourceKey, ...(hiddenProbe && { "aria-hidden": true }) },
      ],
      stateAttributesMapping: avatarStateAttributesMapping,
    },
  );
});

export namespace AvatarImage {
  export type State = AvatarImageState;
  export type Props = AvatarImageProps;
}
