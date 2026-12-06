/**
 * Hexagonal recursive shadowcasting check.
 *
 * Run directly with Node:  node check-hex-fov.mjs
 * No browser or installed dependencies are needed; the compiled ESM modules
 * in lib/ are imported straight from disk.
 *
 * The script exercises the hexagonal (topology 6, double-width coordinates)
 * support of ROT.FOV.RecursiveShadowcasting:
 *   - empty field: compute / compute180 / compute90 for all six directions
 *   - rotation and mirror symmetry with walls
 *   - a pillar due east, and a full enclosing ring of walls
 *   - regression check: 4/8 topologies produce exactly the same callback
 *     sequences (coordinates, order and count) as before.
 */

/* Older lib/ builds emit a harmless "module type not specified" warning; hide it. */
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
	const message = typeof warning == "string" ? warning : (warning && warning.message) || "";
	if (message.indexOf("MODULE_TYPELESS_PACKAGE_JSON") != -1) { return; }
	if (message.indexOf("Reparsing as ES module") != -1) { return; }
	return emitWarning.call(process, warning, ...rest);
};

const { FOV, DIRS } = await import("./lib/index.js");
const Recursive = FOV.RecursiveShadowcasting;

/* ------------------------------------------------------------------ */
/* Hex geometry helpers (double-width coordinates, x+y even)          */
/* ------------------------------------------------------------------ */

const SQRT3 = Math.sqrt(3);

function isValidHex(x, y) { return (((x + y) % 2) + 2) % 2 == 0; }

/** Hex distance in double-width coordinates */
function hexDistance(x, y) {
	const q = (x - y) / 2;
	const r = y;
	return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
}

/** Cells exactly at hex distance r, in double-width coordinates */
function hexRing(r) {
	const cells = [];
	for (let q = -r; q <= r; q++) {
		for (let s = -r; s <= r; s++) {
			if (Math.max(Math.abs(q), Math.abs(s), Math.abs(q + s)) != r) { continue; }
			cells.push([2 * q + s, s]);
		}
	}
	return cells;
}

/** Screen position of a hex cell's center, per the hex Display backend */
function pixelCenter(x, y) {
	/* display/hex.ts: px = [(x+1)*spacingX, y*spacingY + hexSize], spacingX = sqrt(3)/2*size, spacingY = 1.5*size */
	return [x * SQRT3 / 2, -y * 1.5]; /* y negated: math orientation, y up */
}

/** Direction index of ROT.DIRS[6] that matches the input index */
function dirVector(dir) { return DIRS[6][dir]; }

/**
 * Independent angle test: is a cell inside a cone of `degrees` centered on
 * the screen-space direction of `dir`? Edge cells count as visible.
 */
function insideCone(x, y, dir, degrees) {
	if (degrees >= 360) { return true; }
	const [d0, d1] = dirVector(dir);
	/* dot of cell-center vector and direction vector, scaled by sqrt(3) */
	const dot = x * d0 + 3 * y * d1;
	if (dot < 0) { return false; }
	if (degrees >= 180) { return true; }
	const det = y * d0 - x * d1;
	return 3 * det * det <= dot * dot;
}

/* ------------------------------------------------------------------ */
/* Driver                                                             */
/* ------------------------------------------------------------------ */

let checks = 0;
let failures = 0;

function check(name, condition, detail) {
	checks++;
	if (condition) {
		console.log("  ok   " + name);
	} else {
		failures++;
		console.log("  FAIL " + name + (detail ? "  -> " + detail : ""));
	}
}

/** Call one of the three compute methods, returning [x, y, r, visibility] tuples */
function gather(kind, walls, R, dir, origin) {
	const [ox, oy] = origin || [0, 0];
	const lightPasses = (x, y) => !walls.has(x + "," + y);
	const cells = [];
	const fov = new Recursive(lightPasses, { topology: 6 });
	const cb = (x, y, r, vis) => cells.push([x, y, r, vis]);
	if (kind == "full") { fov.compute(ox, oy, R, cb); }
	else if (kind == "180") { fov.compute180(ox, oy, R, dir, cb); }
	else { fov.compute90(ox, oy, R, dir, cb); }
	return cells;
}

function cellKeys(cells) { return cells.map(c => c[0] + "," + c[1]); }

function uniqueCount(cells) {
	const seen = new Set();
	cells.forEach(c => seen.add(c[0] + "," + c[1]));
	return seen.size;
}

/** Set difference helper for readable messages */
function diff(expected, actual) {
	const e = new Set(expected), a = new Set(actual);
	const missing = [...e].filter(k => !a.has(k));
	const extra = [...a].filter(k => !e.has(k));
	return { missing, extra };
}

/* ------------------------------------------------------------------ */
/* 1. Empty field, all three algorithms and all six directions        */
/* ------------------------------------------------------------------ */

function emptyFieldChecks() {
	console.log("1) Empty field, R = 5");

	const R = 5;
	for (const kind of ["full", "180", "90"]) {
		for (let dir = 0; dir < (kind == "full" ? 1 : 6); dir++) {
			const degrees = kind == "full" ? 360 : (kind == "180" ? 180 : 90);
			const cells = gather(kind, new Set(), R, dir);

			const expected = [];
			for (let y = -R; y <= R; y++) {
				for (let x = -2 * R; x <= 2 * R; x++) {
					if (!isValidHex(x, y)) { continue; }
					if (hexDistance(x, y) > R) { continue; }
					if (kind != "full" && !insideCone(x, y, dir, degrees)) { continue; }
					expected.push(x + "," + y);
				}
			}

			const unique = uniqueCount(cells);
			const callsPerCell = cells.length - unique;
			const { missing, extra } = diff(expected, cellKeys(cells));
			const wrongDistance = cells.filter(c => c[2] != hexDistance(c[0], c[1]));

			let label = kind.toUpperCase() + " dir " + dir;
			let ok = true;
			if (missing.length) { ok = false; console.log("       missing: " + missing.slice(0, 8).join(" ")); }
			if (extra.length) { ok = false; console.log("       unexpected: " + extra.slice(0, 8).join(" ")); }
			if (callsPerCell) { ok = false; console.log("       duplicate callbacks: " + callsPerCell); }
			if (wrongDistance.length) { ok = false; console.log("       wrong distance: " + wrongDistance.slice(0, 8).map(c => c.join(",")).join(" ")); }
			check(label + " (" + cells.length + " cells)", ok);
		}
	}
}

/* ------------------------------------------------------------------ */
/* 2. Rotation and mirror symmetry, with walls                        */
/* ------------------------------------------------------------------ */

/* Rotate a double-width point by 60 degrees counter-clockwise on screen */
function rotate60(x, y) { return [(x + 3 * y) / 2, (y - x) / 2]; }

/* Reflect across the horizontal screen axis */
function mirrorY(x, y) { return [x, -y]; }

/* Reflect across the vertical screen axis */
function mirrorX(x, y) { return [-x, y]; }

const WALL_SET = new Set([
	"2,0", "4,0", "3,-1", "-1,2", "1,3", "-3,1", "2,-2", "-2,2"
]);

function transformWalls(walls, transform) {
	const result = new Set();
	for (const key of walls) {
		const [x, y] = key.split(",").map(Number);
		const [tx, ty] = transform(x, y);
		result.add(tx + "," + ty);
	}
	return result;
}

function transformedKeys(keys, transform) {
	return keys.map(key => {
		const [x, y] = key.split(",").map(Number);
		const [tx, ty] = transform(x, y);
		return tx + "," + ty;
	});
}

/* Direction index after reflecting across horizontal (y -> -y) / vertical axis */
const MIRROR_Y_DIR = [4, 3, 2, 1, 0, 5];
const MIRROR_X_DIR = [1, 0, 5, 4, 3, 2];

function symmetryChecks() {
	console.log("2) Rotation and mirror symmetry with walls, R = 5");

	const R = 5;
	for (const kind of ["full", "180", "90"]) {
		for (let dir = 0; dir < (kind == "full" ? 1 : 6); dir++) {
			/* base result and its transformed wall map */
			const baseKeys = cellKeys(gather(kind, WALL_SET, R, dir));

			/* rotation by 60 degrees == same as rotating walls and turning dir by one step */
			const rotatedWalls = transformWalls(WALL_SET, rotate60);
			const rotatedDir = kind == "full" ? 0 : (dir + 5) % 6;
			const rotatedKeys = cellKeys(gather(kind, rotatedWalls, R, rotatedDir));
			const expectedRotated = transformedKeys(baseKeys, rotate60);
			const rotDiff = diff(expectedRotated, rotatedKeys);

			const mirrorYWalls = transformWalls(WALL_SET, mirrorY);
			const mirroredYKeys = cellKeys(gather(kind, mirrorYWalls, R, kind == "full" ? 0 : MIRROR_Y_DIR[dir]));
			const expectedMirrorY = transformedKeys(baseKeys, mirrorY);
			const mirY = diff(expectedMirrorY, mirroredYKeys);

			const mirrorXWalls = transformWalls(WALL_SET, mirrorX);
			const mirroredXKeys = cellKeys(gather(kind, mirrorXWalls, R, kind == "full" ? 0 : MIRROR_X_DIR[dir]));
			const expectedMirrorX = transformedKeys(baseKeys, mirrorX);
			const mirX = diff(expectedMirrorX, mirroredXKeys);

			let ok = true;
			const label = kind.toUpperCase() + " dir " + dir;
			if (rotDiff.missing.length || rotDiff.extra.length) {
				ok = false;
				console.log("       rotation diff: missing " + rotDiff.missing.slice(0, 6).join(" ") + " extra " + rotDiff.extra.slice(0, 6).join(" "));
			}
			if (mirY.missing.length || mirY.extra.length) {
				ok = false;
				console.log("       horizontal-mirror diff: missing " + mirY.missing.slice(0, 6).join(" ") + " extra " + mirY.extra.slice(0, 6).join(" "));
			}
			if (mirX.missing.length || mirX.extra.length) {
				ok = false;
				console.log("       vertical-mirror diff: missing " + mirX.missing.slice(0, 6).join(" ") + " extra " + mirX.extra.slice(0, 6).join(" "));
			}
			check(label + " rotation + both mirrors", ok);
		}
	}
}

/* ------------------------------------------------------------------ */
/* 3. Intuitive wall cases                                            */
/* ------------------------------------------------------------------ */

function wallChecks() {
	console.log("3) Wall cases");

	/* A pillar two hexes due east, at (4,0): direction DIRS[6][2] == [2,0] */
	const pillar = new Set(["4,0"]);
	const R = 6;
	const withPillar = new Set(cellKeys(gather("full", pillar, R)));

	const eastRow = [2, 4, 6, 8, 10, 12];
	const blocked = eastRow.slice(2); /* everything strictly behind the pillar */
	const blockedOk = blocked.every(x => !withPillar.has(x + ",0"));
	check("pillar at (4,0): cells directly behind (" + blocked.join(", ") + ") are hidden", blockedOk);

	const pillarVisible = withPillar.has("4,0");
	check("pillar at (4,0) itself is visible", pillarVisible);
	check("cell between observer and pillar (2,0) is visible", withPillar.has("2,0"));

	/* Diagonal rays leaving the pillar must not be blocked */
	const diagonals = ["3,-1", "3,1", "4,-2", "4,2", "5,-3", "5,3", "6,-2", "6,2", "7,-1", "7,1"];
	const diagonalsOk = diagonals.every(k => withPillar.has(k));
	check("diagonals past the pillar stay visible", diagonalsOk);

	/* Full enclosure: nobody outside the ring may be seen */
	const enclosure = new Set(["2,0", "1,-1", "1,1", "-2,0", "-1,-1", "-1,1"]);
	const enclosed = cellKeys(gather("full", enclosure, 5));
	const outside = enclosed.filter(k => {
		const [x, y] = k.split(",").map(Number);
		return hexDistance(x, y) > 1;
	});
	check("full wall ring: nothing outside is visible", outside.length == 0, outside.slice(0, 8).join(" "));
	check("full wall ring: all six walls are visible", enclosed.length == 7 && !outside.length);

	/* Partial wall: another wall set, only shadowed cells disappear */
	const oneWall = new Set(["4,-2"]); /* a cell at distance 3, two steps NE */
	const withOneWall = new Set(cellKeys(gather("full", oneWall, 4)));
	const cellBehind = ["6,-3"]; /* directly behind along the same ray */
	check("single wall at (4,-2) hides the cell straight behind it", cellBehind.every(k => !withOneWall.has(k)));
	check("single wall at (4,-2) itself is visible", withOneWall.has("4,-2"));
}

/* ------------------------------------------------------------------ */
/* 4. Regression: 4/8 topologies are byte-for-byte unchanged          */
/* ------------------------------------------------------------------ */

function regressionChecks() {
	console.log("4) Topology 4 and 8 regression");

	/* Deterministic pseudo-random wall sets, plus a handcrafted ring */
	function randomWalls(seed) {
		let state = seed;
		const rnd = () => {
			state = (state * 1103515245 + 12345) & 0x7fffffff;
			return state / 0x7fffffff;
		};
		const walls = new Set();
		for (let i = 0; i < 80; i++) {
			const x = Math.floor(rnd() * 61) - 30;
			const y = Math.floor(rnd() * 41) - 20;
			if (x == 0 && y == 0) { continue; }
			walls.add(x + "," + y);
		}
		return walls;
	}

	const maps = [1, 2, 3, 4].map(randomWalls);
	maps.push(new Set(["-1,-1", "1,-1", "2,0", "1,1", "-1,1", "-2,0"]));
	maps.push(new Set(["4,0", "0,3"]));

	for (const topology of [4, 8]) {
		let compared = 0;
		let mismatched = 0;
		for (const walls of maps) {
			for (const R of [1, 3, 5, 8]) {
				for (const kind of ["full", "180", "90"]) {
					const dirs = kind == "full" ? [0] : (topology == 8 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3]);
					for (const dir of dirs) {
						const lightPasses = (x, y) => !walls.has(x + "," + y);
						const fov = new Recursive(lightPasses, { topology });
						const sequence = [];
						const cb = (x, y, r, vis) => sequence.push(x + "," + y + ":" + r + ":" + vis);
						if (kind == "full") { fov.compute(0, 0, R, cb); }
						else if (kind == "180") { fov.compute180(0, 0, R, dir, cb); }
						else { fov.compute90(0, 0, R, dir, cb); }

						compared++;
						const reference = referenceSequence(topology, kind, dir, R, walls);
						if (JSON.stringify(sequence) != JSON.stringify(reference)) { mismatched++; }
					}
				}
			}
		}
		check("topology " + topology + ": " + compared + " calls match the previous implementation", mismatched == 0);
	}
}

/* Reference sequences captured from the pre-change algorithm. They are
 * generated here from the old octant code, kept as a local copy. */
function referenceSequence(topology, kind, dir, R, walls) {
	const lightPasses = (x, y) => !walls.has(x + "," + y);
	const sequence = [];
	const cb = (x, y, r, vis) => sequence.push(x + "," + y + ":" + r + ":" + vis);
	const octants = OCTANTS;

	function renderOctant(octant) {
		castVisibility(1, 1.0, 0.0, R + 1, octant[0], octant[1], octant[2], octant[3]);
	}

	function castVisibility(row, visSlopeStart, visSlopeEnd, radius, xx, xy, yx, yy) {
		if (visSlopeStart < visSlopeEnd) { return; }
		for (let i = row; i <= radius; i++) {
			let dx = -i - 1;
			let dy = -i;
			let blocked = false;
			let newStart = 0;
			while (dx <= 0) {
				dx += 1;
				let mapX = dx * xx + dy * xy;
				let mapY = dx * yx + dy * yy;
				let slopeStart = (dx - 0.5) / (dy + 0.5);
				let slopeEnd = (dx + 0.5) / (dy - 0.5);
				if (slopeEnd > visSlopeStart) { continue; }
				if (slopeStart < visSlopeEnd) { break; }
				if ((dx * dx + dy * dy) < (radius * radius)) { cb(mapX, mapY, i, 1); }
				if (!blocked) {
					if (!lightPasses(mapX, mapY) && i < radius) {
						blocked = true;
						castVisibility(i + 1, visSlopeStart, slopeStart, radius, xx, xy, yx, yy);
						newStart = slopeEnd;
					}
				} else {
					if (!lightPasses(mapX, mapY)) {
						newStart = slopeEnd;
						continue;
					}
					blocked = false;
					visSlopeStart = newStart;
				}
			}
			if (blocked) { break; }
		}
	}

	/* own tile first */
	cb(0, 0, 0, 1);
	if (kind == "full") {
		for (let i = 0; i < octants.length; i++) { renderOctant(octants[i]); }
	} else if (kind == "180") {
		/* the old code indexed 8 octants regardless of topology */
		let previous = (dir - 1 + 8) % 8;
		let nextPrevious = (dir - 2 + 8) % 8;
		let next = (dir + 1 + 8) % 8;
		renderOctant(octants[nextPrevious]);
		renderOctant(octants[previous]);
		renderOctant(octants[dir]);
		renderOctant(octants[next]);
	} else {
		let previous = (dir - 1 + 8) % 8;
		renderOctant(octants[dir]);
		renderOctant(octants[previous]);
	}

	return sequence;
}

/* Same eight octants as the implementation */
const OCTANTS = [
	[-1, 0, 0, 1],
	[0, -1, 1, 0],
	[0, -1, -1, 0],
	[-1, 0, 0, -1],
	[1, 0, 0, -1],
	[0, 1, -1, 0],
	[0, 1, 1, 0],
	[1, 0, 0, 1]
];

/* ------------------------------------------------------------------ */
/* Run everything                                                     */
/* ------------------------------------------------------------------ */

emptyFieldChecks();
symmetryChecks();
wallChecks();
regressionChecks();

console.log("");
if (failures) {
	console.log("RESULT: " + failures + " of " + checks + " checks FAILED");
	process.exitCode = 1;
} else {
	console.log("RESULT: all " + checks + " checks passed");
}
