// Tests of the solar mount calculation: node --test src/test/js/   (Node 18 or later; not part of the Maven build)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { compute, buyLength } = require(path.join(__dirname,
  "../../main/resources/META-INF/resources/deviceviews/solarmount/solar-mount-compute.js"));

const ZM9094 = { name: "Powertech ZM9094", lat: -37.133, L: 639, W: 294, T: 23, inset: 160, blen: 100, span: 357 };
const SQUARER = { ...ZM9094, name: "Squarer panel", L: 440, W: 350, inset: 100, span: 410 };
const warnings = r => r.checks.filter(c => !c.ok).map(c => c.t);
const warnsOnly = (p, pattern) => {
  const w = warnings(compute(p));
  assert.equal(w.length, 1, "warnings: " + JSON.stringify(w));
  assert.match(w[0], pattern);
};

test("case 1: Powertech ZM9094 at -37.133", () => {
  const r = compute(ZM9094);
  assert.deepEqual(r.seasons.map(s => s.n), ["Summer", "Autumn", "Winter", "Spring"]);
  assert.deepEqual(r.seasons.map(s => s.tilt), [22, 44, 52, 30]);
  assert.deepEqual(r.seasons.map(s => s.dh), [225, 417, 473, 300]);
  assert.deepEqual(r.seasons.map(s => s.dt), [275, 467, 523, 350]);
  assert.equal(r.panelStart, 230);
  assert.deepEqual([r.r1, r.r2], [390, 709]);
  assert.equal(r.arm, 900);
  assert.equal(r.railLen, 380);
  assert.deepEqual([r.rs1, r.rs2], [77, 303]);
  assert.equal(r.footIn, 11.5);
  assert.deepEqual([r.postAbove, r.postLen], [1200, 1800]);
  assert.equal(r.t42, 2620);
  assert.deepEqual(warnings(r), []);
});

test("case 1 timber: cut from 2.7 m, buy 3.0 m", () => {
  const r = compute(ZM9094);
  assert.equal(r.stock, 2700);
  assert.equal(buyLength(r), 3000);
});

test("case 2: squarer panel, pushed out to keep the rail screws off the pivot hole", () => {
  const r = compute(SQUARER);
  assert.equal(r.panelStart, 285);
  assert.deepEqual([r.r1, r.r2], [385, 625]);
  assert.ok(r.r1 - 25 - 340 >= 20);
  assert.equal(r.arm, 760);
  assert.equal(r.railLen, 435);
  assert.deepEqual(warnings(r), []);
  assert.equal(buyLength(r), 2400);
});

test("timber too long for one length: nothing to buy as one piece", () => {
  const r = compute({ ...ZM9094, L: 2600 });
  assert.equal(r.stock, undefined);
  assert.equal(buyLength(r), null);
});

test("seasons change on southern or northern dates", () => {
  assert.deepEqual(compute(ZM9094).seasons.map(s => s.change), ["1 Dec", "1 Mar", "1 Jun", "1 Sep"]);
  const north = compute({ ...ZM9094, lat: 37.133 });
  assert.equal(north.south, false);
  assert.deepEqual(north.seasons.map(s => s.change), ["1 Jun", "1 Sep", "1 Dec", "1 Mar"]);
  assert.deepEqual(north.seasons.map(s => s.tilt), [22, 44, 52, 30]);
});

test("post grows to keep 300 mm of winter clearance", () => {
  const r = compute({ ...ZM9094, L: 1000 });
  assert.ok(r.postAbove > 1200);
  assert.ok(r.clearance >= 300);
  assert.equal(r.postLen, r.postAbove + 600);
});

test("warning: bracket pairs too close for two rails", () => warnsOnly({ ...ZM9094, L: 400 }, /rails would overlap/));
test("warning: bracket feet land over the arms", () => warnsOnly({ ...ZM9094, span: 300 }, /on top of the arms/));
test("warning: brackets longer than 120", () => {
  warnsOnly({ ...ZM9094, blen: 121 }, /wider than 140 mm/);
  assert.deepEqual(warnings(compute({ ...ZM9094, blen: 120 })), []);
});
test("warning: bracket span not wider than the panel", () => warnsOnly({ ...ZM9094, W: 357 }, /less than the panel width/));
test("warning: bracket distance over half the panel", () => {
  assert.ok(warnings(compute({ ...ZM9094, inset: 320 })).some(w => /more than half the panel length/.test(w)));
});

// Peg holes come this close only when a tilt is limited: at 55 degrees (62 and 70, not limited) they are still 34 apart
test("warning: peg holes closer than 30", () => {
  assert.deepEqual(warnings(compute({ ...ZM9094, lat: -55 })), []);
  assert.ok(warnings(compute({ ...ZM9094, lat: -60 })).some(w => /peg holes are only 12 mm apart/.test(w)));
});
test("warning: tilt limited to 5-70", () => {
  const low = compute({ ...ZM9094, lat: -3 }), high = compute({ ...ZM9094, lat: -60 });
  assert.deepEqual(low.seasons.map(s => s.tilt), [5, 10, 18, 5]);
  assert.deepEqual(high.seasons.map(s => s.tilt), [45, 67, 70, 53]);
  [low, high].forEach(r => assert.ok(warnings(r).some(w => /outside 5–70° and have been limited/.test(w))));
});

test("post: a 100 square post is the reference's, and the default", () => {
  const r = compute({ ...ZM9094, shape: "square", size: 100 });
  const { p: a, ...given } = r, { p: b, ...byDefault } = compute(ZM9094);
  assert.deepEqual(given, byDefault);
  assert.deepEqual([r.armCentres, r.hingeStack, r.pegStack, r.hingeRod, r.pegRod], [226, 268, 184, 300, 220]);
  assert.deepEqual([r.holeWide, r.concrete], [250, 3]);
});
test("post: a round one counts as wide as its diameter", () => {
  const r = compute({ ...ZM9094, shape: "round", size: 125 });
  assert.equal(r.round, true);
  assert.deepEqual([r.armCentres, r.hingeStack, r.pegStack, r.hingeRod, r.pegRod], [251, 293, 209, 325, 245]);
  assert.equal(r.railLen, 380);
  assert.deepEqual([r.rs1, r.rs2], [64.5, 315.5]);   // 251 apart
  assert.deepEqual(r.seasons, compute(ZM9094).seasons);   // the angles and peg depths do not depend on the post
});
test("post: a wide one needs longer rails, and its arms can come under the bracket feet", () => {
  const r = compute({ ...ZM9094, shape: "round", size: 200 });
  assert.equal(r.railLen, 390);
  assert.ok(warnings(r).some(w => /on top of the arms/.test(w)));
  assert.equal(r.holeWide, 350);
});
