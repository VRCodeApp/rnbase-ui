# @-/dev.improve.rnbase-ui.host

Host templates for the generated `@rnbase-ui/react` package. The native template renders React Native primitives, and the web template uses React Native Web to adapt native props while preserving HTML elements and their behavior.

The web build patches React Native Web’s stylesheet lookup. Client-only sheets use a data attribute, and the runtime reuses the official stylesheet when it is already present.

See the [host test package](../testing/host/README.md) for verification.
