# @-/dev.improve.rnbase-ui.codemods

The JSSG transform replaces intrinsic JSX and the shared dynamic tag renderer with platform hosts. It also rewrites Base UI imports to the generated module tree. The build invokes the pinned Codemod CLI on staged copies of the sources.

Run `vp run test:rn:ast` from the workspace root to check the upstream render paths and verify that a second transform leaves the output unchanged.
