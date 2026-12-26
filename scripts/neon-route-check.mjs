// Dependency-free checks for Neon World's walkable route, collider math and
// dynamic-traffic clearance. Run with `npm run test:neon`.
import assert from "node:assert/strict";

const nav = await import("../src/components/worlds/neon/engine/navigation.ts");
const {
  NEON_ROUTE,
  NEON_PLAYER_RADIUS,
  NEON_WALK_SEGMENTS,
  NeonCollisionWorld,
  circleIntersectsCollider,
  deckHeightAt,
  dynamicColliderViolatesWalkRoute,
  pushCircleOutOfCollider,
  resolveNeonWalkPose,
  routeX,
  routeZFromProgress,
  sampleNeonRoute,
  validateNeonWalkRoute,
} = nav;

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}\n    ${error.message}`);
  }
}

const box = (id, x, y, z, w, h, d, extra = {}) => ({
  id,
  kind: "structure",
  x,
  y,
  z,
  w,
  h,
  d,
  ...extra,
});

/* ------------------------------------------------------------- route */

test("route starts at street level and ends on the raised deck", () => {
  const start = sampleNeonRoute(0);
  const end = sampleNeonRoute(1);
  assert.equal(start.z, NEON_ROUTE.startZ);
  assert.equal(start.floorY, 0);
  assert.equal(end.z, NEON_ROUTE.endZ);
  assert.equal(end.floorY, NEON_ROUTE.deckHeight);
  assert.equal(start.surface, "roadway");
  assert.equal(end.surface, "deck");
});

test("ramp midpoint matches the sloped surface", () => {
  const midZ = (NEON_ROUTE.deckStartZ + NEON_ROUTE.deckFullZ) / 2;
  const expected = deckHeightAt(midZ);
  assert.ok(Math.abs(expected - NEON_ROUTE.deckHeight / 2) < 1e-6);
  assert.ok(expected > 1.5 && expected < 1.7);
  // Just before/after the ramp, floor must not jump.
  assert.ok(Math.abs(deckHeightAt(NEON_ROUTE.deckStartZ + 0.01)) < 0.001);
  assert.ok(Math.abs(deckHeightAt(NEON_ROUTE.deckFullZ - 0.01) - 3.2) < 0.001);
});

test("all seven walk surfaces are present and connected end-to-end", () => {
  assert.equal(NEON_WALK_SEGMENTS.length, 7);
  for (let i = 0; i < NEON_WALK_SEGMENTS.length; i += 1) {
    const segment = NEON_WALK_SEGMENTS[i];
    assert.ok(segment.startZ > segment.endZ, `${segment.id} runs toward -Z`);
    assert.ok(segment.halfWidth >= 2.8);
    if (i > 0) {
      assert.equal(
        segment.startZ,
        NEON_WALK_SEGMENTS[i - 1].endZ,
        `gap before ${segment.id}`,
      );
    }
  }
  assert.equal(NEON_WALK_SEGMENTS[0].startZ, NEON_ROUTE.startZ);
  assert.equal(NEON_WALK_SEGMENTS[NEON_WALK_SEGMENTS.length - 1].endZ, NEON_ROUTE.endZ);
});

test("route floor has no discontinuities across fine samples", () => {
  const steps = 4000;
  let previous = deckHeightAt(NEON_ROUTE.startZ);
  for (let i = 1; i <= steps; i += 1) {
    const z = NEON_ROUTE.startZ +
      ((NEON_ROUTE.endZ - NEON_ROUTE.startZ) * i) / steps;
    const floor = deckHeightAt(z);
    assert.ok(
      Math.abs(floor - previous) < 0.03,
      `floor jump at z=${z.toFixed(2)}`,
    );
    previous = floor;
  }
});

test("route mapping is deterministic in both directions", () => {
  const points = [0, 0.13, 0.5001, 0.83, 1];
  const forward = points.map((p) => resolveNeonWalkPose(new NeonCollisionWorld([]), p, 0));
  const backward = points
    .slice()
    .reverse()
    .map((p) => resolveNeonWalkPose(new NeonCollisionWorld([]), p, 0))
    .reverse();
  forward.forEach((pose, index) => {
    assert.ok(Math.abs(pose.x - backward[index].x) < 1e-12);
    assert.ok(Math.abs(pose.z - backward[index].z) < 1e-12);
    assert.ok(Math.abs(pose.floorY - backward[index].floorY) < 1e-12);
  });
});

/* -------------------------------------------------------- collisions */

test("circle-vs-box collision works for axis-aligned and rotated boxes", () => {
  const axis = box("axis", 5, 1, -10, 2, 4, 4); // spans x 4..6
  assert.equal(circleIntersectsCollider(axis, 3.5, -10, 0.6), true);
  assert.equal(circleIntersectsCollider(axis, 3.3, -10, 0.6), false);

  const angle = Math.PI / 4;
  const rotated = box("rot", 5, 1, -10, 4, 4, 1, { rotY: angle });
  // Centre of the rotated box is solid.
  assert.equal(circleIntersectsCollider(rotated, 5, -10, 0.2), true);
  // Follow the rotated local +X axis: just outside the 2m half-width.
  const ax = Math.cos(angle);
  const az = -Math.sin(angle);
  assert.equal(
    circleIntersectsCollider(rotated, 5 + ax * 2.05, -10 + az * 2.05, 0.1),
    true,
  );
  assert.equal(
    circleIntersectsCollider(rotated, 5 + ax * 2.2, -10 + az * 2.2, 0.1),
    false,
  );
});

test("collision resolver pushes circles out of unrotated and rotated solids", () => {
  const cases = [
    box("axis", 0, 1, 0, 2, 4, 2),
    box("rot", 0, 1, 0, 2, 4, 2, { rotY: 0.55 }),
  ];
  for (const collider of cases) {
    const startX = 0.7;
    const startZ = 0.4;
    assert.equal(circleIntersectsCollider(collider, startX, startZ, 0.5), true);
    const pushed = pushCircleOutOfCollider(collider, startX, startZ, 0.5);
    assert.equal(
      circleIntersectsCollider(collider, pushed.x, pushed.z, 0.5),
      false,
      `${collider.id} still overlaps after push`,
    );
  }
});

test("collider vertical slice ignores overhead structures and low decorative grates", () => {
  const overhead = new NeonCollisionWorld([box("overhead", 0, 12, 0, 20, 2, 20)]);
  assert.equal(overhead.collidesAt(0, 0, 0), null);
  const floorGrate = new NeonCollisionWorld([box("grate", 0, 0.012, 0, 4, 0.02, 4)]);
  assert.equal(floorGrate.collidesAt(0, 0, 0), null);
  const curb = new NeonCollisionWorld([box("curb", 0, 0.08, 0, 2, 0.17, 4)]);
  assert.ok(curb.collidesAt(0, 0, 0));
});

test("lateral input is clamped to the validated corridor and cannot leave it", () => {
  const world = new NeonCollisionWorld([]);
  const pose = resolveNeonWalkPose(world, 0.3, 999);
  assert.equal(pose.safe, true);
  assert.equal(pose.boundaryClamped, true);
  assert.equal(pose.corrected, true);
  assert.ok(Math.abs(pose.x - (pose.centerX + pose.allowedHalf)) < 1e-9);
  const left = resolveNeonWalkPose(world, 0.3, -999);
  assert.ok(Math.abs(left.x - (left.centerX - left.allowedHalf)) < 1e-9);
});

test("empty scene passes full static route preflight across every surface", () => {
  const report = validateNeonWalkRoute(new NeonCollisionWorld([]));
  assert.equal(report.valid, true);
  assert.equal(report.violations.length, 0);
  assert.equal(report.segments.length, NEON_WALK_SEGMENTS.length);
  assert.ok(report.samples > 2000);
});

test("a solid spanning the corridor fails preflight and blocks that pose", () => {
  const progress = 0.25;
  const z = routeZFromProgress(progress);
  const wall = box("wall", routeX(z), 2, z, 12, 4, 0.5);
  const world = new NeonCollisionWorld([wall]);
  const report = validateNeonWalkRoute(world);
  assert.equal(report.valid, false);
  assert.ok(report.violations.some((v) => v.kind === "collider" && v.detail.includes("wall")));
  const pose = resolveNeonWalkPose(world, progress, 0);
  assert.equal(pose.safe, false);
  assert.equal(pose.blockedBy, "wall");
});

test("a narrow obstacle is resolved laterally and still blocks the blocked side", () => {
  const progress = 0.35;
  const z = routeZFromProgress(progress);
  const post = box("post", routeX(z) + 0.4, 1.2, z, 0.8, 2.4, 0.8);
  const world = new NeonCollisionWorld([post]);
  const blockedSide = resolveNeonWalkPose(world, progress, 0.2);
  assert.equal(blockedSide.safe, true);
  assert.equal(blockedSide.collision, true);
  assert.equal(blockedSide.corrected, true);
  assert.equal(world.collidesAt(blockedSide.x, blockedSide.z, blockedSide.floorY), null);
  assert.ok(blockedSide.x < routeX(z), "nearest free face is on the left");
});

test("overhead skybridge structures do not block the walkway", () => {
  const z = -158;
  const bridge = box("skybridge", 0, 12.9, z, 48, 2.2, 4.4);
  const deck = box("skybridge-deck", 0, 11.7, z, 48, 0.35, 4.8);
  const world = new NeonCollisionWorld([bridge, deck]);
  const pose = resolveNeonWalkPose(world, (z - NEON_ROUTE.startZ) / (NEON_ROUTE.endZ - NEON_ROUTE.startZ), 0);
  assert.equal(pose.safe, true);
  assert.equal(pose.collision, false);
});

/* ---------------------------------------------------- moving vehicles */

test("ground vehicle in its lane clears the entire walkable corridor", () => {
  for (const dir of [-1, 1]) {
    const car = box("car", dir < 0 ? 6.1 : -6.1, 0.35, -300, 1.2, 0.7, 3.2, {
      kind: "vehicle",
      rotY: dir > 0 ? Math.PI : 0,
    });
    assert.equal(dynamicColliderViolatesWalkRoute(car), false);
  }
});

test("vehicle intruding into the route is detected across every district surface", () => {
  for (const progress of [0.1, 0.3, 0.5, 0.7, 0.86, 0.97]) {
    const z = routeZFromProgress(progress);
    const car = box("intruder", routeX(z), deckHeightAt(z) + 0.4, z, 2.2, 0.8, 4, {
      kind: "vehicle",
    });
    assert.equal(
      dynamicColliderViolatesWalkRoute(car),
      true,
      `intrusion missed at progress ${progress}`,
    );
  }
});

test("flying traffic above the deck does not collide with the visitor", () => {
  const flyer = box("flyer", 0, 21, -600, 2.2, 0.8, 5, { kind: "vehicle" });
  assert.equal(dynamicColliderViolatesWalkRoute(flyer), false);
});

test("deck-level mover outside the corridor does not violate the route", () => {
  const z = -620;
  const mover = box("deck-mover", 11, 3.2 + 0.5, z, 2, 1, 3, { kind: "robot" });
  assert.equal(dynamicColliderViolatesWalkRoute(mover), false);
  const intruder = box("deck-intruder", routeX(z), 3.2 + 0.5, z, 1.6, 1, 2, { kind: "robot" });
  assert.equal(dynamicColliderViolatesWalkRoute(intruder), true);
});

test("visitor eye clearance is independent from collider radius", () => {
  assert.ok(NEON_PLAYER_RADIUS > 0.3 && NEON_PLAYER_RADIUS < 0.5);
});

if (failures.length > 0) {
  console.error(`✗ ${failures.length} neon route checks failed:\n`);
  for (const failure of failures) console.error(`  ${failure}\n`);
  process.exit(1);
}
console.log(`✓ all ${passed} neon route checks passed`);
