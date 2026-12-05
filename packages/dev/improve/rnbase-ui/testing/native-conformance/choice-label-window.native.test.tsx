import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(420_000);
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Text, View } = require("react-native") as typeof import("react-native");
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { CheckboxGroup } =
  require("@rnbase-ui/react/checkbox-group") as typeof import("@rnbase-ui/react/checkbox-group");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");
const { Switch } = require("@rnbase-ui/react/switch") as typeof import("@rnbase-ui/react/switch");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");

const surface = 1;
const exchange = process.env.RNBASE_CHOICE_LABEL_EXCHANGE;
const expectStaleName = process.env.RNBASE_CHOICE_LABEL_BASELINE === "1";
const filter = new RegExp(process.env.RNBASE_CHOICE_LABEL_FILTER ?? ".");
const choices = ["checkbox", "radio", "switch"] as const;
type Choice = (typeof choices)[number];
type Frame = { name: string; tree: ProjectedNode };
type Node = NonNullable<ReturnType<typeof fabric.find>>;
type ProjectedNode = {
  tag: number;
  name: string;
  text?: string;
  props: Record<string, unknown>;
  children: ProjectedNode[];
};
type Reading = {
  tag: number;
  nodeId: string;
  labeledByNodeId: string;
  nativeID: string | null;
  labelTag: string | null;
  nameTag: string | null;
  hintTag: string | null;
  tooltip: string | null;
  description: string | null;
  text: string | null;
  visible: boolean;
  className: string;
  checkable: boolean;
  label: { testID: string; nodeId: string; text: string | null; description: string | null } | null;
};
type Readings = Record<string, Reading>;
const props = [
  "nativeID",
  "testID",
  "accessibilityLabel",
  "accessibilityHint",
  "accessibilityLabelledBy",
  "accessibilityRole",
  "accessibilityState",
  "role",
  "accessible",
  "importantForAccessibility",
];
const textHosts = new Set(["RCTText", "Text", "Paragraph"]);

function textOf(node: Node): string {
  const text = (node.props as { text?: string } | undefined)?.text;
  return text ?? node.children.map(textOf).join("");
}

function project(node: Node): ProjectedNode {
  const committed = node.props as Record<string, unknown> | undefined;
  const isText = textHosts.has(node.name);
  return {
    tag: node.tag,
    name: node.name,
    ...(isText && { text: textOf(node) }),
    props: Object.fromEntries(
      props.flatMap((prop) => (committed?.[prop] == null ? [] : [[prop, committed[prop]]])),
    ),
    children: isText
      ? []
      : node.children
          .filter((child) => child.name === "RCTView" || textHosts.has(child.name))
          .map(project),
  };
}

function ChoiceControl({
  choice,
  ...control
}: {
  choice: Choice;
  id: string;
  testID: string;
  "aria-labelledby"?: string;
}) {
  if (choice === "checkbox") return <Checkbox.Root {...control} />;
  if (choice === "switch") return <Switch.Root {...control} />;
  return <Radio.Root {...control} value="a" />;
}

function ChoiceField({
  choice,
  phase,
  linked,
}: {
  choice: Choice;
  phase: "single" | "a" | "b" | "removed";
  linked?: boolean;
}) {
  const label = phase === "single" ? "Label" : `Label ${phase.toUpperCase()}`;
  const child = (
    <Field.Item>
      {phase !== "removed" && (
        <Field.Label key={phase} testID={`field-label-${phase}`}>
          {label}
        </Field.Label>
      )}
      <ChoiceControl
        choice={choice}
        id={`${choice}-input${phase === "single" ? "" : `-${phase}`}`}
        testID="choice"
      />
    </Field.Item>
  );
  return (
    <View testID="surface">
      {/* Unregistered native text may share the visual text, but has a different native ID. */}
      <Text nativeID="outside-label" testID="outside">
        {linked ? "Label B" : "Label"}
      </Text>
      <Field.Root>{choice === "radio" ? <RadioGroup>{child}</RadioGroup> : child}</Field.Root>
    </View>
  );
}

const apples = [
  ["All", "parent"],
  ["Fuji", "fuji"],
  ["Gala", "gala"],
] as const;
function SharedField() {
  return (
    <View testID="surface">
      <Field.Root name="apples">
        <Field.Label testID="group-label">Apples</Field.Label>
        <CheckboxGroup allValues={["fuji", "gala"]} testID="group">
          {apples.map(([name, value]) => (
            <Field.Item key={value}>
              <Field.Label testID={`${value}-label`}>{name}</Field.Label>
              <Checkbox.Root
                testID={value}
                parent={value === "parent"}
                value={value === "parent" ? undefined : value}
              />
            </Field.Item>
          ))}
        </CheckboxGroup>
      </Field.Root>
    </View>
  );
}

function DeclaredOrder({ order }: { order: string }) {
  return (
    <View testID="surface">
      <Text nativeID="label-a" testID="label-a">
        Label A
      </Text>
      <Text nativeID="label-b" testID="label-b">
        Label B
      </Text>
      <Checkbox.Root id="order-control" testID="choice" aria-labelledby={order} />
    </View>
  );
}

function DescribedRadio({
  message,
  withExternalText,
}: {
  message?: string;
  withExternalText?: boolean;
}) {
  return (
    <View testID="surface">
      {withExternalText && (
        <>
          <Text nativeID="external-description" testID="external-description">
            External group text
          </Text>
          <Text nativeID="radio-description" testID="radio-description">
            External radio text
          </Text>
        </>
      )}
      <Field.Root name="apple">
        <RadioGroup testID="group" defaultValue={[]} aria-describedby="external-description">
          {message && <Field.Description testID="group-description">{message}</Field.Description>}
          <Field.Item>
            <Field.Label>Fuji</Field.Label>
            <Radio.Root testID="radio" value="fuji-apple" aria-describedby="radio-description" />
          </Field.Item>
        </RadioGroup>
      </Field.Root>
    </View>
  );
}

const roles = {
  checkbox: "android.widget.CheckBox",
  radio: "android.widget.RadioButton",
  switch: "android.widget.Switch",
};

function expectAssociation(reading: Readings, control: string, target: string, name: string) {
  const owner = reading[control]!;
  const label = reading[target]!;
  expect(label.nativeID).toEqual(expect.stringMatching(/\S/));
  expect(owner.labelTag).toBe(label.nativeID);
  expect(owner.labeledByNodeId).toBe(label.nodeId);
  expect(label.text).toBe(name);
  expect(label.visible).toBe(true);
  expect(owner.label).toMatchObject({ testID: target, nodeId: label.nodeId, text: name });
  expect(owner.nodeId).not.toBe(label.nodeId);
}

async function frame(name: string, children: React.ReactElement): Promise<Frame> {
  await React.act(async () => fabric.renderer.render(children, surface, null, true));
  const root = fabric.find(surface, "surface");
  if (!root) throw new Error("Missing committed Fabric surface");
  return { name, tree: project(root) };
}

async function readReplay(id: string, frames: Frame[]): Promise<Record<string, Readings>> {
  const input = join(exchange!, `${id}-tree.json`);
  writeFileSync(`${input}.tmp`, JSON.stringify(frames));
  renameSync(`${input}.tmp`, input);
  const output = join(exchange!, `${id}-nodes.json`);
  const deadline = Date.now() + 360_000;
  while (!existsSync(output) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return JSON.parse(readFileSync(output, "utf8"));
}

const cases = [
  "group-959",
  ...choices.map((choice) => `${choice}-initial`),
  ...choices.map((choice) => `${choice}-retarget`),
  "declared-order",
  "radio-description-1548",
];
const enabled = cases.filter((name) => filter.test(name));
beforeAll(() => {
  if (exchange) writeFileSync(join(exchange, "choice-label-cases.json"), JSON.stringify(enabled));
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

function platformTest(
  id: string,
  run: () => Promise<void>,
  title = `Android choice labels — ${id}`,
) {
  (exchange && enabled.includes(id) ? test : test.skip)(title, run);
}

platformTest("group-959", async () => {
  const { first } = await readReplay("group-959", [await frame("first", <SharedField />)]);
  const ids = new Set();
  for (const [name, id] of apples) {
    const control = first![id]!;
    const label = first![`${id}-label`]!;
    expectAssociation(first!, id, `${id}-label`, name);
    expect(control).toMatchObject({
      description: name,
      className: roles.checkbox,
      checkable: true,
    });
    ids.add(control.nativeID);
    ids.add(label.nativeID);
    expect(control.label?.nodeId).not.toBe(first!["group-label"]!.nodeId);
  }
  expect(ids.size).toBe(6);
});

for (const choice of choices)
  platformTest(`${choice}-initial`, async () => {
    const { first } = await readReplay(`${choice}-initial`, [
      await frame("first", <ChoiceField choice={choice} phase="single" />),
    ]);
    expectAssociation(first!, "choice", "field-label-single", "Label");
    expect(first!.choice).toMatchObject({
      nativeID: `${choice}-input`,
      description: "Label",
      className: roles[choice],
      checkable: true,
    });
    expect(first!.choice!.label?.nodeId).not.toBe(first!.outside!.nodeId);
  });

for (const choice of choices)
  platformTest(`${choice}-retarget`, async () => {
    const { before, after, removed } = await readReplay(`${choice}-retarget`, [
      await frame("before", <ChoiceField choice={choice} phase="a" linked />),
      await frame("after", <ChoiceField choice={choice} phase="b" linked />),
      await frame("removed", <ChoiceField choice={choice} phase="removed" linked />),
    ]);
    expectAssociation(before!, "choice", "field-label-a", "Label A");
    expectAssociation(after!, "choice", "field-label-b", "Label B");
    const original = before!.choice!;
    expect(original).toMatchObject({ nativeID: `${choice}-input-a`, description: "Label A" });
    expect(after!.choice).toMatchObject({
      tag: original.tag,
      nodeId: original.nodeId,
      nativeID: `${choice}-input-b`,
      description: "Label B",
    });
    expect(after!["field-label-a"]).toBeUndefined();
    expect(after!.choice!.label?.nodeId).not.toBe(after!.outside!.nodeId);
    expect(removed!.choice).toMatchObject({
      tag: original.tag,
      nodeId: original.nodeId,
      labeledByNodeId: removed!.outside!.labeledByNodeId,
      label: null,
      labelTag: null,
      nameTag: expectStaleName ? null : "",
    });
    expect(removed!["field-label-b"]).toBeUndefined();
    if (expectStaleName) expect(removed!.choice!.description).toBe("Label B");
    else expect(removed!.choice!.description ?? "").toBe("");
  });

platformTest("declared-order", async () => {
  const { forward, reversed, missing } = await readReplay("declared-order", [
    await frame("forward", <DeclaredOrder order="label-a label-b" />),
    await frame("reversed", <DeclaredOrder order="label-b label-a" />),
    await frame("missing", <DeclaredOrder order="missing label-b" />),
  ]);
  expectAssociation(forward!, "choice", "label-a", "Label A");
  expectAssociation(reversed!, "choice", "label-b", "Label B");
  expect(reversed!.choice!.nodeId).toBe(forward!.choice!.nodeId);
  expect(missing!.choice).toMatchObject({
    labelTag: "missing",
    labeledByNodeId: missing!["label-b"]!.labeledByNodeId,
    label: null,
  });
});

platformTest(
  "radio-description-1548",
  async () => {
    async function descriptionFrame(name: string, message?: string, withExternalText = false) {
      const state = await frame(
        name,
        <DescribedRadio message={message} withExternalText={withExternalText} />,
      );
      const description = fabric.find(surface, "group-description");
      const id = description?.props?.nativeID;
      if (message) {
        expect(id).toEqual(expect.stringMatching(/\S/));
        expect(textOf(description!)).toBe(message);
      } else expect(description).toBeUndefined();
      expect(fabric.find(surface, "group")?.props).not.toHaveProperty("aria-describedby");
      expect(fabric.find(surface, "radio")?.props).not.toHaveProperty("aria-describedby");
      return state;
    }
    const { original, withTargets, updated, removed } = await readReplay("radio-description-1548", [
      await descriptionFrame("original", "Group description"),
      await descriptionFrame("withTargets", "Group description", true),
      await descriptionFrame("updated", "Updated description", true),
      await descriptionFrame("removed", undefined, true),
    ]);
    expect(withTargets!["external-description"]).toMatchObject({
      nativeID: "external-description",
      text: "External group text",
    });
    expect(withTargets!["radio-description"]).toMatchObject({
      nativeID: "radio-description",
      text: "External radio text",
    });
    expect(updated!["group-description"]).toMatchObject({
      nativeID: original!["group-description"]!.nativeID,
      text: "Updated description",
    });
    expect(removed!["group-description"]).toBeUndefined();
    for (const id of ["group", "radio"]) {
      const { tag, nodeId } = original![id]!;
      expect(original![id]).toMatchObject({
        hintTag: "Group description",
        tooltip: "Group description",
      });
      expect(withTargets![id]).toMatchObject({
        tag,
        nodeId,
        hintTag: "Group description",
        tooltip: "Group description",
      });
      expect(updated![id]).toMatchObject({
        tag,
        nodeId,
        hintTag: "Updated description",
        tooltip: "Updated description",
      });
      expect(removed![id]).toMatchObject({ tag, nodeId, hintTag: null, tooltip: null });
    }
    expect(original!.radio).toMatchObject({
      description: "Fuji",
      className: roles.radio,
      checkable: true,
    });
    expect(removed!.radio).toMatchObject({
      description: "Fuji",
      className: roles.radio,
      checkable: true,
    });
  },
  "Android RadioGroup descriptions project the shared Field.Description as a native tooltip",
);
