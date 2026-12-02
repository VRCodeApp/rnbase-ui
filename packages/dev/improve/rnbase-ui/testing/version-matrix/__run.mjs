#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { prepare, readStage } from "#stage";

const [command, argument, option, ...filters] = process.argv.slice(2);
if (!argument) {
  throw new Error(
    "Use prepare <react18|react18-ci|compiler> [tarball], types <stage> [public|colocated], upstream-compile <compiler stage> [built checkout], <consumer|compile|mock-identity> <stage>, or <generated|reference> <stage> <jsdom|chromium|browser> [file filters].",
  );
}
if (command === "prepare") {
  prepare(argument, option);
} else {
  const directory = realpathSync(argument);
  const state = readStage(directory);
  if (command === "generated" || command === "reference") {
    const { runtime } = await import("#runtime");
    await runtime(
      directory,
      state,
      command,
      option,
      filters,
      process.env.RNBASE_UI_MATRIX_RUN_DIRECTORY,
      process.env.RNBASE_UI_MATRIX_FIXTURE_STAGE,
      {
        project: process.env.RNBASE_UI_MATRIX_PROJECT || undefined,
        docsFixture: process.env.RNBASE_UI_MATRIX_DOCS_FIXTURE || undefined,
      },
    );
  } else if (command === "consumer") {
    const { verifyConsumer } = await import("#consumer");
    verifyConsumer(directory, state);
  } else if (command === "types") {
    const { verifyTypes } = await import("#types");
    verifyTypes(directory, state, option);
  } else if (command === "compile") {
    const { compileVariant } = await import("#compiler");
    await compileVariant(directory, state);
  } else if (command === "upstream-compile") {
    const { prepareUpstreamCompiler } = await import("#upstream-compiler");
    prepareUpstreamCompiler(directory, state, option);
  } else if (command === "mock-identity") {
    const { verifyPositioningMock } = await import("#resolution");
    await verifyPositioningMock(directory, state);
  } else {
    throw new Error(`Unknown version matrix command: ${command}`);
  }
}
