import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createPopupWindowHarness, type PopupWindowNode } from "#popup-window-fabric";

jest.setTimeout(240_000);
const fabric = createPopupWindowHarness({});
const { Text, View } = require("react-native") as typeof import("react-native");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { OTPField } =
  require("@rnbase-ui/react/otp-field") as typeof import("@rnbase-ui/react/otp-field");

const exchange = process.env.RNBASE_OTP_LABEL_EXCHANGE!;
const cases = ["field-label", "explicit-labels", "raw-text"];
const slots = ["slot-1", "slot-2", "slot-3", "slot-4", "slot-5", "slot-6"];
const surface = 1;
type Props = React.ComponentProps<typeof OTPField.Input>;
type Label = { testID: string; nodeId: string; text: string | null; description: string | null };
type ViewReading = Label & {
  tag: number;
  label: Label | null;
  labelTag: string | null;
  nameTag: string | null;
  nativeID: string | null;
  labeledByNodeId: string;
  className: string;
  visible: boolean;
  tooltip: string | null;
};
type Frame = { views: Record<string, ViewReading>; traversal: Label[] };
type Projection = {
  tag: number;
  name: string;
  text?: string;
  props: Record<string, unknown>;
  children: Projection[];
};

const textHosts = new Set(["RCTText", "Text", "Paragraph"]);
const views = new Set(["RCTView", "AndroidTextInput", "RnbaseHardwareKeyScope", ...textHosts]);
const accessibilityProps = [
  "testID",
  "nativeID",
  "accessible",
  "role",
  "accessibilityRole",
  "accessibilityLabel",
  "accessibilityLabelledBy",
  "accessibilityHint",
  "importantForAccessibility",
];

function textOf(node: PopupWindowNode): string {
  return typeof node.props?.text === "string"
    ? node.props.text
    : node.children.map(textOf).join("");
}

function project(node: PopupWindowNode): Projection {
  const isText = textHosts.has(node.name);
  return {
    tag: node.tag,
    name: node.name,
    ...(isText && { text: textOf(node) }),
    props: Object.fromEntries(
      accessibilityProps.flatMap((prop) => {
        const value = (node.props as Record<string, unknown> | undefined)?.[prop];
        return value == null ? [] : [[prop, value]];
      }),
    ),
    children: isText ? [] : node.children.filter((child) => views.has(child.name)).map(project),
  };
}

beforeAll(() => writeFileSync(join(exchange, "otp-label-cases.json"), JSON.stringify(cases)));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

function Otp({ inputs, group }: { inputs: Props[]; group?: string }) {
  return (
    <OTPField.Root length={6} id="verification-code" testID="otp-group" aria-labelledby={group}>
      {slots.map((slot, index) => (
        <OTPField.Input key={slot} testID={slot} {...inputs[index]} />
      ))}
    </OTPField.Root>
  );
}

async function capture(name: string, children: React.ReactNode) {
  await React.act(async () =>
    fabric.renderer.render(<View testID="surface">{children}</View>, surface, null, true),
  );
  const root = fabric.find(surface, "surface")!;
  const tree = project(root);
  for (const slot of slots) expect(fabric.find(surface, slot)?.name).toBe("AndroidTextInput");
  return { name, tree };
}

async function inspect(id: string, frames: Awaited<ReturnType<typeof capture>>[]) {
  const input = join(exchange, `${id}-tree.json`);
  writeFileSync(`${input}.tmp`, JSON.stringify(frames));
  renameSync(`${input}.tmp`, input);
  const output = join(exchange, `${id}-nodes.json`);
  const deadline = Date.now() + 180_000;
  while (!existsSync(output) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const readings = JSON.parse(readFileSync(output, "utf8")) as Record<string, Frame>;
  const identities = frames.map(({ name, tree }) => {
    const frame = readings[name]!;
    const visit = (node: Projection): Projection[] => [node, ...node.children.flatMap(visit)];
    const committed = visit(tree);
    expect(committed.some((node) => node.name === "RnbaseHardwareKeyScope")).toBe(
      process.env.RNBASE_OTP_LABEL_NO_BRIDGE !== "1",
    );
    return slots.map((slot) => {
      const view = frame.views[slot]!;
      expect(view).toMatchObject({
        tag: committed.find(({ props }) => props.testID === slot)?.tag,
        className: "android.widget.EditText",
        visible: true,
      });
      expect(frame.traversal).toContainEqual(
        expect.objectContaining({ testID: slot, nodeId: view.nodeId }),
      );
      return view.nodeId;
    });
  });
  for (const ids of identities) {
    expect(new Set(ids).size).toBe(6);
    expect(ids).toEqual(identities[0]);
  }
  return readings;
}

function association(frame: Frame, owner: string, target: string, name: string) {
  const label = frame.views[target]!;
  const node = frame.views[owner]!;
  expect(label.visible).toBe(true);
  expect(label.text).toBe(name);
  expect(node.nodeId).not.toBe(label.nodeId);
  expect(node.labelTag).toBe(label.nativeID);
  expect(node.labeledByNodeId).toBe(label.nodeId);
  expect(node.label).toMatchObject({ testID: target, nodeId: label.nodeId, text: name });
  expect(frame.traversal).toContainEqual(
    expect.objectContaining({ testID: target, nodeId: label.nodeId }),
  );
}

function direct(frame: Frame, id: string, name: string) {
  const view = frame.views[id]!;
  expect(view.label).toBeNull();
  expect(view.description ?? "").toBe(name);
}

it("reads six Field.Label associations and clears withdrawn names on the same Android editors", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  const first = { "aria-label": "Ignored first slot" };
  const duplicate = { "aria-label": "Extra digit" };
  function scene(label?: { text: string; id: string; key: string }, inputs: Props[] = [first]) {
    return (
      <>
        <Text nativeID="foreign-label" testID="foreign-label">
          Verification code
        </Text>
        <Field.Root>
          {label && (
            <Field.Label key={label.key} id={label.id} testID="field-label">
              {label.text}
            </Field.Label>
          )}
          <Field.Description testID="field-description">Enter the code.</Field.Description>
          <Otp inputs={inputs} />
        </Field.Root>
      </>
    );
  }
  const shared = { text: "Verification code", id: "shared-code", key: "first" };
  const mixed = [first, duplicate, duplicate];
  try {
    const frames = [
      await capture("shared", scene(shared)),
      await capture("duplicates", scene(shared, mixed)),
      await capture("renamed", scene({ ...shared, text: "Recovery code" }, mixed)),
      await capture("replaced", scene({ ...shared, key: "replacement", text: "New code" }, mixed)),
    ];
    expect(warn).not.toHaveBeenCalled();
    frames.push(await capture("removed", scene()));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("ignores `aria-label` on the first input");
    frames.push(
      await capture(
        "restored",
        scene({ text: "Sign-in code", id: "sign-in", key: "sign-in" }, [
          { ...first, accessibilityLabel: "Native first digit" },
        ]),
      ),
    );
    frames.push(
      await capture(
        "native-label-removed",
        scene(undefined, [{ ...first, accessibilityLabel: undefined }]),
      ),
    );
    const framesByName = await inspect("field-label", frames);
    const sharedFrame = framesByName.shared!;
    expect(sharedFrame.views["foreign-label"]!.text).toBe("Verification code");
    expect(sharedFrame.views["foreign-label"]!.nodeId).not.toBe(
      sharedFrame.views["field-label"]!.nodeId,
    );
    for (const slot of slots) {
      association(sharedFrame, slot, "field-label", "Verification code");
      expect(sharedFrame.views[slot]!.tooltip).toBeNull();
    }
    expect(sharedFrame.views["slot-1"]!.description).not.toBe("Ignored first slot");
    for (const [frame, name] of [
      ["duplicates", "Verification code"],
      ["renamed", "Recovery code"],
      ["replaced", "New code"],
    ] as const) {
      for (const slot of ["slot-1", "slot-4", "slot-5", "slot-6"])
        association(framesByName[frame]!, slot, "field-label", name);
      for (const slot of ["slot-2", "slot-3"]) direct(framesByName[frame]!, slot, "Extra digit");
    }
    const original = sharedFrame.views["field-label"]!;
    const renamed = framesByName.renamed!.views["field-label"]!;
    const replaced = framesByName.replaced!.views["field-label"]!;
    expect(renamed.nodeId).toBe(original.nodeId);
    expect(replaced.nativeID).toBe(original.nativeID);
    expect(replaced.nodeId).not.toBe(original.nodeId);
    expect(framesByName.removed!.views["field-label"]).toBeUndefined();
    for (const slot of slots) {
      direct(framesByName.removed!, slot, "");
      association(framesByName.restored!, slot, "field-label", "Sign-in code");
    }
    expect(framesByName.restored!.views["slot-1"]!.description).toBe("Native first digit");
    direct(framesByName["native-label-removed"]!, "slot-1", "");
  } finally {
    warn.mockRestore();
  }
});

it("reads actual first-slot and per-slot Android ID destinations independently of the group", async () => {
  function scene(
    includeTarget: boolean,
    key: string,
    withInputs: boolean,
    withField = false,
    firstNativeId = false,
  ) {
    const otp = (
      <Otp
        group={withField ? undefined : "group-label"}
        inputs={
          withInputs
            ? [
                firstNativeId
                  ? { accessibilityLabelledBy: "named-first" }
                  : { "aria-labelledby": "named-first" },
                { "aria-label": "Direct second" },
                { accessibilityLabelledBy: ["named-third", "same-text"] },
                {},
                {},
                { "aria-labelledby": "same-text" },
              ]
            : []
        }
      />
    );
    return (
      <>
        <Text nativeID="same-text" testID="same-text">
          Same name
        </Text>
        <Text nativeID="group-label" testID="group-label">
          Group only
        </Text>
        {includeTarget && (
          <Text key={key} nativeID="named-first" testID="first-target">
            Same name
          </Text>
        )}
        <Text nativeID="named-third" testID="third-target">
          Third digit
        </Text>
        <Field.Root>
          {withField && (
            <Field.Label id="field-own" testID="field-label">
              Field name
            </Field.Label>
          )}
          {otp}
        </Field.Root>
      </>
    );
  }
  const frames = [
    await capture("group-only", scene(true, "first", false)),
    await capture("explicit", scene(true, "first", true)),
    await capture("absent", scene(false, "first", true)),
    await capture("retargeted", scene(true, "next", true)),
    await capture("overrides", scene(true, "next", true, true)),
    await capture("native-first-override", scene(true, "next", true, true, true)),
  ];
  const reads = await inspect("explicit-labels", frames);
  const group = reads["group-only"]!;
  association(group, "otp-group", "group-label", "Group only");
  for (const slot of slots) direct(group, slot, "");
  const explicit = reads.explicit!;
  association(explicit, "slot-1", "first-target", "Same name");
  association(explicit, "slot-3", "third-target", "Third digit");
  association(explicit, "slot-6", "same-text", "Same name");
  direct(explicit, "slot-2", "Direct second");
  expect(explicit.views["first-target"]!.nodeId).not.toBe(explicit.views["same-text"]!.nodeId);
  const absent = reads.absent!;
  expect(absent.views["first-target"]).toBeUndefined();
  expect(absent.views["slot-1"]!.labelTag).toBe("named-first");
  direct(absent, "slot-1", "");
  association(absent, "slot-6", "same-text", "Same name");
  association(reads.retargeted!, "slot-1", "first-target", "Same name");
  expect(reads.retargeted!.views["first-target"]!.nodeId).not.toBe(
    explicit.views["first-target"]!.nodeId,
  );
  const overrides = reads.overrides!;
  association(overrides, "slot-1", "first-target", "Same name");
  expect(overrides.views["slot-1"]!.description ?? "").toBe("");
  association(overrides, "slot-3", "third-target", "Third digit");
  association(overrides, "slot-4", "field-label", "Field name");
  association(overrides, "slot-6", "same-text", "Same name");
  association(reads["native-first-override"]!, "slot-1", "first-target", "Same name");
  expect(reads["native-first-override"]!.views["slot-1"]!.description ?? "").toBe("");
});

it("keeps stock Android text separate from an HTML label-for association", async () => {
  const frame = await capture(
    "matching-text",
    <>
      <Text nativeID="foreign" testID="foreign-label">
        Verification code
      </Text>
      <Otp inputs={[]} />
    </>,
  );
  const { "matching-text": reading } = await inspect("raw-text", [frame]);
  const label = reading!.views["foreign-label"]!;
  expect(label.text).toBe("Verification code");
  expect(reading!.traversal).toContainEqual(expect.objectContaining({ nodeId: label.nodeId }));
  for (const slot of slots) direct(reading!, slot, "");
});
