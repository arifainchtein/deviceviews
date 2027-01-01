// Solar panel post mount calculator: the calculation (2027-01-02). No DOM, so it is tested on its own:
//     node --test src/test/js/
// compute() is the reference calculator's: the source of truth for the design, so change it only together with the tests.
// One addition (2027-01-02, Ari): the post can be round or square and of any size, p.shape and p.size; with the
// reference's 100 x 100 square post, which is also the default, every result is the reference's. Used by calculator.html.
//
// compute(p): p = {name, lat (negative = south), L (panel length along the bracket edge, down the slope), W (width),
//     T (thickness), inset (bracket screw to panel end), blen (bracket length), span (outside edge to outside edge of
//     the bracket feet), shape ("square" or "round"), size (the post's side, or its diameter)}, all mm. Gives the seasons, every part's sizes and hole positions, and checks [{ok, t}].
const SolarMount = (function () {
"use strict";

const ceilTo = (v, s) => Math.ceil(v / s) * s;
const roundTo = (v, s) => Math.round(v / s) * s;
const rad = d => d * Math.PI / 180;

function compute(p) {
  const out = { p, checks: [] };
  const ok = t => out.checks.push({ ok: true, t }), warn = t => out.checks.push({ ok: false, t });
  const phi = Math.abs(p.lat), south = p.lat < 0;
  out.south = south;
  const defs = [
    { n: "Summer", off: -15, mS: "1 Dec", mN: "1 Jun", c: "#d9822b" },
    { n: "Autumn", off: 7, mS: "1 Mar", mN: "1 Sep", c: "#a0522d" },
    { n: "Winter", off: 15, mS: "1 Jun", mN: "1 Dec", c: "#2b6cb0" },
    { n: "Spring", off: -7, mS: "1 Sep", mN: "1 Mar", c: "#4a9a5a" },
  ];
  let clamped = false;
  out.seasons = defs.map(d => {
    let t = Math.round(phi + d.off);
    if (t < 5 || t > 70) { clamped = true; t = Math.min(70, Math.max(5, t)); }
    const dh = Math.round(600 * Math.sin(rad(t)));
    return { ...d, tilt: t, change: south ? d.mS : d.mN, dh, dt: dh + 50 };
  });
  clamped ? warn("Some season angles were outside 5–70° and have been limited.") : ok("All four tilt angles are in a sensible range.");
  const sorted = [...out.seasons].sort((a, b) => a.dh - b.dh);
  let minGap = 1e9; for (let i = 1; i < sorted.length; i++) minGap = Math.min(minGap, sorted[i].dh - sorted[i - 1].dh);
  minGap < 30 ? warn(`Two peg holes are only ${minGap} mm apart. Consider using one hole for both seasons.`) : ok(`Peg holes are at least ${minGap} mm apart.`);

  // arm layout (measured from the arm's hinge end; hinge hole at 40, pivot at 340)
  const panelStart = Math.max(230, ceilTo(385 - p.inset, 5));
  const r1 = panelStart + p.inset, r2 = panelStart + p.L - p.inset;
  const panelEnd = panelStart + p.L;
  const arm = ceilTo(panelEnd + 31, 10);
  Object.assign(out, { panelStart, panelEnd, r1, r2, arm });
  r2 - r1 < 160 ? warn(`The two bracket pairs are only ${r2 - r1} mm apart, so the 140 mm rails would overlap. Use one wide board (at least ${r2 - r1 + 140} mm) instead of two rails.`)
                : ok(`Rails at ${r1} and ${r2} along each arm, ${r2 - r1} apart.`);
  p.inset * 2 >= p.L ? warn("The bracket screw distance is more than half the panel length. Check that measurement.") : null;

  // post: everything beside it goes out from its sides - a spacer then an arm at the hinge, a prop at the peg, each 42.
  // A round post is as wide as its diameter where the rod goes through its centre, so it counts as that wide.
  const postSize = p.size || 100, round = p.shape === "round";
  const armCentres = postSize + 126, hingeStack = postSize + 168, pegStack = postSize + 84;
  const holeWide = Math.max(250, postSize + 150);   // the hole in the ground; 20 kg of concrete fills about 9.5 litres
  const postArea = round ? Math.PI * postSize * postSize / 4 : postSize * postSize;
  const concrete = Math.ceil((Math.PI * holeWide * holeWide / 4 - postArea) * 600 / 9.5e6);
  Object.assign(out, { postSize, round, armCentres, hingeStack, pegStack, hingeRod: hingeStack + 32, pegRod: pegStack + 36, holeWide, concrete });

  // rails
  const railLen = Math.max(ceilTo(postSize + 190, 5), roundTo(p.span + 23, 5));
  const footIn = (railLen - p.span) / 2;
  Object.assign(out, { railLen, footIn, rs1: railLen / 2 - armCentres / 2, rs2: railLen / 2 + armCentres / 2 });
  const footCentre = p.span / 2 - 16;
  footCentre < hingeStack / 2 + 12 ? warn("The bracket feet land on top of the arms, so the M6 bolts would hit the arm. Use 10g screws into the arm for those feet, or fit spacer blocks under the rail.")
                        : ok("The bracket feet clear the arms, so the M6 bolts go straight through the rail.");
  p.blen > 120 ? warn(`The brackets are ${p.blen} mm long. Use a rail board wider than 140 mm so both foot holes land on it.`) : ok("A 140 × 19 rail takes both holes in each bracket foot.");
  p.span <= p.W ? warn("The bracket span is less than the panel width. Check that measurement.") : null;

  // post and ground clearance
  const winter = out.seasons.find(s => s.n === "Winter").tilt;
  const drop = (arm - 40) * Math.sin(rad(winter)) + 21;
  const postAbove = Math.max(1200, ceilTo(50 + drop + 300, 100));
  const clearance = Math.round(postAbove - 50 - drop);
  Object.assign(out, { drop, postAbove, postLen: postAbove + 600, clearance, hingeToGround: postAbove - 50 });
  ok(`Winter ground clearance is about ${clearance} mm, with ${postAbove} mm of post above ground.`);
  ok("The prop's pivot end is rounded to R20, so it clears the first rail at every angle.");

  // timber
  const t42 = 2 * arm + 2 * 350 + 2 * 60;
  const stocks = [2400, 2700, 3000, 3600, 4200, 4800, 5400, 6000];
  const need = t42 + 6 * 4;
  const stock = stocks.find(s => s >= need);
  Object.assign(out, { t42, stock, spare: stock ? stock - need : null, railStock: Math.ceil((2 * railLen + 10) / 100) / 10 });
  return out;
}

// The 42 x 42 length to put on the shopping list. compute().stock is the shortest length the parts can be cut from and
// can be 2700, which shops seldom carry (Ari, 2027-01-02): the cutting list gives that one, the shopping list the next
// length commonly sold. null when it does not fit in one length.
const SOLD_LENGTHS = [2400, 3000, 3600, 4200, 4800, 5400, 6000];
function buyLength(r) {
  if (!r.stock) return null;
  return SOLD_LENGTHS.find(s => s >= r.stock) || null;
}

return { compute, buyLength };
})();

if (typeof module !== "undefined" && module.exports) module.exports = SolarMount;
