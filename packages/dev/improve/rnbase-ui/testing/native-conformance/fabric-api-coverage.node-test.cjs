const assert = require("node:assert/strict");
const { test } = require("node:test");
const { fabricApiCoverage, inventory } = require("#inventory");

void test("requires independent exact passing results for the overlapping Fabric API helpers", () => {
  const { cases } = inventory();
  const classes = cases.filter((row) => row.classMembershipAssertions !== undefined);
  const refs = cases.filter((row) => row.browserRenderRefAssertions !== undefined);
  assert.equal(refs.filter(({ status }) => status === "generated-api").length, 464);
  assert.equal(
    refs.filter(({ upstreamRegistration }) => upstreamRegistration === "skipped").length,
    2,
  );
  assert.equal(refs.filter(({ coverageScope }) => coverageScope === "native-internal").length, 2);
  assert.equal(refs.filter(({ remaining }) => remaining).length, 2);
  for (const [line, assertions, variants] of [
    [74, 2, 15],
    [96, 4, 15],
  ]) {
    const group = refs.filter(({ helperLine }) => helperLine === line);
    assert.equal(group.length, 233);
    assert.ok(group.every((row) => row.browserRenderRefAssertions.length === assertions));
    assert.equal(
      group.filter(({ title }) => title.includes("with a non-native button")).length,
      variants,
    );
  }

  function result({ nativeFile, nativeTitle }) {
    const parts = nativeTitle.split(" › ");
    return {
      name: `/test/${nativeFile}`,
      assertionResults: [
        { ancestorTitles: parts.slice(0, -1), title: parts.at(-1), status: "passed" },
      ],
    };
  }
  const [firstClass, ...otherClasses] = classes.map(result);
  const [firstRef, ...otherRefs] = refs.map(result);
  const passing = [firstClass, ...otherClasses, firstRef, ...otherRefs];
  function audit(testResults) {
    return fabricApiCoverage(cases, { testResults });
  }
  assert.deepEqual(audit(passing), {
    partialClassMembership: {
      browserClassOnly: { declarations: 681, membershipAssertions: 1145 },
      upstreamSkippedAdapted: { declarations: 3, membershipAssertions: 5 },
    },
    verifiedRenderRefs: {
      activePublic: {
        registrations: 462,
        callbackRefs: 693,
        browserRepresentationAssertions: 1386,
      },
      nativeInternal: { registrations: 2, callbackRefs: 3, browserRepresentationAssertions: 6 },
      upstreamSkippedAdapted: {
        registrations: 2,
        callbackRefs: 3,
        browserRepresentationAssertions: 6,
      },
    },
    fabricApiInvocations: { distinct: 218, sharedByBoth: 218 },
  });

  assert.throws(() => audit(passing.slice(1)), /Missing Fabric class membership result/);
  assert.throws(
    () => audit([firstClass, ...otherClasses, ...otherRefs]),
    /Missing Fabric render ref result/,
  );
  assert.throws(
    () => audit([...passing, firstRef]),
    /exactly one passing Fabric render ref result/,
  );
  for (const status of ["failed", "pending"]) {
    const ref = {
      ...firstRef,
      assertionResults: [{ ...firstRef.assertionResults[0], status }],
    };
    assert.throws(
      () => audit([firstClass, ...otherClasses, ref, ...otherRefs]),
      /exactly one passing Fabric render ref result/,
    );
  }
  const wrongFile = { ...firstRef, name: "/test/wrong.native.test.jsx" };
  assert.throws(() => audit([...passing, wrongFile]), /exactly one passing Fabric API result/);
});
