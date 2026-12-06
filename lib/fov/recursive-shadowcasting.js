import FOV from "./fov.js";
import { DIRS } from "../constants.js";
/** Octants used for translating recursive shadowcasting offsets */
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
/**
 * Hex cell corners, expressed as offsets in the same screen-space units as
 * the double-width hex coordinates. A point (dx, dy) maps to the screen-space
 * vector (sqrt(3)*dx, -3*dy); this matches the hex layout in the Display
 * backend, where each cell is offset by sqrt(3)/2*hexSize horizontally and
 * 1.5*hexSize vertically.
 */
const HEX_CORNERS = [
    [0, 2],
    [1, 1],
    [1, -1],
    [0, -2],
    [-1, -1],
    [-1, 1]
];
/** Angular tolerance (in degrees) used when merging and testing shadow arcs */
const ANGLE_EPSILON = 1e-7;
/**
 * @class Recursive shadowcasting algorithm
 * Supports 4/8 topologies, as well as the hexagonal (double-width) topology 6.
 * In topology 6, a cell's shadow is the arc it covers as seen from the
 * observer in screen space (i.e. based on the actual position of the drawn
 * hex cell), and `dir` for the partial views is an index into ROT.DIRS[6].
 * Based on Peter Harkins' implementation of Björn Bergström's algorithm described here: http://www.roguebasin.com/index.php?title=FOV_using_recursive_shadowcasting
 * @augments ROT.FOV
 */
export default class RecursiveShadowcasting extends FOV {
    /**
     * Compute visibility for a 360-degree circle
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {function} callback
     */
    compute(x, y, R, callback) {
        //You can always see your own tile
        callback(x, y, 0, 1);
        if (this._options.topology == 6) {
            this._renderHex(x, y, R, callback);
            return;
        }
        for (let i = 0; i < OCTANTS.length; i++) {
            this._renderOctant(x, y, OCTANTS[i], R, callback);
        }
    }
    /**
     * Compute visibility for a 180-degree arc
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {int} dir Direction to look in (expressed in a ROT.DIRS value);
     * @param {function} callback
     */
    compute180(x, y, R, dir, callback) {
        //You can always see your own tile
        callback(x, y, 0, 1);
        if (this._options.topology == 6) {
            this._renderHex(x, y, R, callback, dir, 180);
            return;
        }
        let previousOctant = (dir - 1 + 8) % 8; //Need to retrieve the previous octant to render a full 180 degrees
        let nextPreviousOctant = (dir - 2 + 8) % 8; //Need to retrieve the previous two octants to render a full 180 degrees
        let nextOctant = (dir + 1 + 8) % 8; //Need to grab to next octant to render a full 180 degrees
        this._renderOctant(x, y, OCTANTS[nextPreviousOctant], R, callback);
        this._renderOctant(x, y, OCTANTS[previousOctant], R, callback);
        this._renderOctant(x, y, OCTANTS[dir], R, callback);
        this._renderOctant(x, y, OCTANTS[nextOctant], R, callback);
    }
    ;
    /**
     * Compute visibility for a 90-degree arc
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {int} dir Direction to look in (expressed in a ROT.DIRS value);
     * @param {function} callback
     */
    compute90(x, y, R, dir, callback) {
        //You can always see your own tile
        callback(x, y, 0, 1);
        if (this._options.topology == 6) {
            this._renderHex(x, y, R, callback, dir, 90);
            return;
        }
        let previousOctant = (dir - 1 + 8) % 8; //Need to retrieve the previous octant to render a full 90 degrees
        this._renderOctant(x, y, OCTANTS[dir], R, callback);
        this._renderOctant(x, y, OCTANTS[previousOctant], R, callback);
    }
    /**
     * Render one octant (45-degree arc) of the viewshed
     * @param {int} x
     * @param {int} y
     * @param {int} octant Octant to be rendered
     * @param {int} R Maximum visibility radius
     * @param {function} callback
     */
    _renderOctant(x, y, octant, R, callback) {
        //Radius incremented by 1 to provide same coverage area as other shadowcasting radiuses
        this._castVisibility(x, y, 1, 1.0, 0.0, R + 1, octant[0], octant[1], octant[2], octant[3], callback);
    }
    /**
     * Actually calculates the visibility
     * @param {int} startX The starting X coordinate
     * @param {int} startY The starting Y coordinate
     * @param {int} row The row to render
     * @param {float} visSlopeStart The slope to start at
     * @param {float} visSlopeEnd The slope to end at
     * @param {int} radius The radius to reach out to
     * @param {int} xx
     * @param {int} xy
     * @param {int} yx
     * @param {int} yy
     * @param {function} callback The callback to use when we hit a block that is visible
     */
    _castVisibility(startX, startY, row, visSlopeStart, visSlopeEnd, radius, xx, xy, yx, yy, callback) {
        if (visSlopeStart < visSlopeEnd) {
            return;
        }
        for (let i = row; i <= radius; i++) {
            let dx = -i - 1;
            let dy = -i;
            let blocked = false;
            let newStart = 0;
            //'Row' could be column, names here assume octant 0 and would be flipped for half the octants
            while (dx <= 0) {
                dx += 1;
                //Translate from relative coordinates to map coordinates
                let mapX = startX + dx * xx + dy * xy;
                let mapY = startY + dx * yx + dy * yy;
                //Range of the row
                let slopeStart = (dx - 0.5) / (dy + 0.5);
                let slopeEnd = (dx + 0.5) / (dy - 0.5);
                //Ignore if not yet at left edge of Octant
                if (slopeEnd > visSlopeStart) {
                    continue;
                }
                //Done if past right edge
                if (slopeStart < visSlopeEnd) {
                    break;
                }
                //If it's in range, it's visible
                if ((dx * dx + dy * dy) < (radius * radius)) {
                    callback(mapX, mapY, i, 1);
                }
                if (!blocked) {
                    //If tile is a blocking tile, cast around it
                    if (!this._lightPasses(mapX, mapY) && i < radius) {
                        blocked = true;
                        this._castVisibility(startX, startY, i + 1, visSlopeStart, slopeStart, radius, xx, xy, yx, yy, callback);
                        newStart = slopeEnd;
                    }
                }
                else {
                    //Keep narrowing if scanning across a block
                    if (!this._lightPasses(mapX, mapY)) {
                        newStart = slopeEnd;
                        continue;
                    }
                    //Block has ended
                    blocked = false;
                    visSlopeStart = newStart;
                }
            }
            if (blocked) {
                break;
            }
        }
    }
    /**
     * Render the viewshed for the hexagonal topology
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {function} callback
     * @param {int} dir Direction to look in (an index into ROT.DIRS[6])
     * @param {int} degrees Width of the view (360, 180 or 90)
     */
    _renderHex(x, y, R, callback, dir = 0, degrees = 360) {
        let shadows = [];
        let coneDir = ((dir % 6) + 6) % 6;
        for (let r = 1; r <= R; r++) {
            let cells = [];
            let offsets = this._hexRing(r);
            for (let i = 0; i < offsets.length; i++) {
                let dx = offsets[i][0];
                let dy = offsets[i][1];
                if (!this._hexInsideCone(dx, dy, coneDir, degrees)) {
                    continue;
                }
                let arc = this._hexFootprint(dx, dy);
                cells.push({ dx: dx, dy: dy, start: arc[0], end: arc[1], blocks: !this._lightPasses(x + dx, y + dy) });
            }
            /* Within one ring, cells do not overlap each other: decide visibility first, then occlude. */
            for (let i = 0; i < cells.length; i++) {
                let cell = cells[i];
                if (this._hexVisible(shadows, cell.start, cell.end)) {
                    callback(x + cell.dx, y + cell.dy, r, 1);
                }
            }
            for (let i = 0; i < cells.length; i++) {
                let cell = cells[i];
                if (cell.blocks) {
                    this._hexAddShadow(shadows, cell.start, cell.end);
                }
            }
        }
    }
    /**
     * All cell offsets (in double-width coordinates) at a given hex distance
     */
    _hexRing(r) {
        let result = [];
        for (let q = -r; q <= r; q++) {
            for (let s = -r; s <= r; s++) {
                if (Math.max(Math.abs(q), Math.abs(s), Math.abs(q + s)) != r) {
                    continue;
                }
                result.push([2 * q + s, s]); /* axial -> double-width */
            }
        }
        return result;
    }
    /**
     * Screen-space direction of a double-width offset, as degrees (0..360)
     */
    _hexAngle(a, b) {
        let angle = Math.atan2(b, Math.sqrt(3) * a) * 180 / Math.PI;
        if (angle < 0) {
            angle += 360;
        }
        return angle;
    }
    /**
     * Angular arc covered by a hex cell, as seen from the observer in screen space
     */
    _hexFootprint(dx, dy) {
        let angles = [];
        for (let i = 0; i < HEX_CORNERS.length; i++) {
            let corner = HEX_CORNERS[i];
            angles.push(this._hexAngle(dx + corner[0], -3 * dy + corner[1]));
        }
        angles.sort((a, b) => a - b);
        /* The arc spans everything but the largest gap between two corners */
        let gap = -1, index = 0;
        for (let i = 0; i < angles.length; i++) {
            let next = (i + 1 < angles.length ? angles[i + 1] : angles[0] + 360);
            if (next - angles[i] > gap) {
                gap = next - angles[i];
                index = i;
            }
        }
        let start = angles[(index + 1) % angles.length];
        let end = angles[index];
        if (end < start) {
            end += 360;
        }
        return [start, end];
    }
    /**
     * Is a cell offset within the view cone?
     * Angles use the real screen position of the hex cell's center.
     */
    _hexInsideCone(dx, dy, dir, degrees) {
        if (degrees >= 360) {
            return true;
        }
        let d = DIRS[6][dir];
        /* dot products of screen-space vectors, scaled by a positive factor */
        let dot = dx * d[0] + 3 * dy * d[1];
        if (dot < 0) {
            return false;
        } /* behind */
        if (degrees >= 180) {
            return true;
        } /* on the edge counts as visible */
        let det = dy * d[0] - dx * d[1];
        return 3 * det * det <= dot * dot; /* within 45 degrees of the direction */
    }
    /**
     * Split an arc so that it does not cross the 0/360 boundary
     */
    _hexSplitArc(start, end) {
        let s = start, e = end;
        while (s < 0) {
            s += 360;
            e += 360;
        }
        while (s >= 360) {
            s -= 360;
            e -= 360;
        }
        if (e <= 360) {
            return [[s, e]];
        }
        return [[s, 360], [0, e - 360]];
    }
    /**
     * Is any part of the given arc not covered by shadows?
     */
    _hexVisible(shadows, start, end) {
        let arcs = this._hexSplitArc(start, end);
        for (let i = 0; i < arcs.length; i++) {
            let a = arcs[i][0], b = arcs[i][1];
            if (b - a <= ANGLE_EPSILON) {
                continue;
            }
            let covered = 0;
            for (let j = 0; j < shadows.length; j++) {
                let lo = Math.max(shadows[j][0], a);
                let hi = Math.min(shadows[j][1], b);
                if (hi > lo) {
                    covered += hi - lo;
                }
            }
            if (b - a - covered > ANGLE_EPSILON) {
                return true;
            }
        }
        return false;
    }
    /**
     * Add an arc to the list of active shadows
     */
    _hexAddShadow(shadows, start, end) {
        let arcs = this._hexSplitArc(start, end);
        for (let i = 0; i < arcs.length; i++) {
            this._hexMergeArc(shadows, arcs[i][0], arcs[i][1]);
        }
    }
    /**
     * Merge a shadow arc into a sorted set of non-overlapping arcs
     */
    _hexMergeArc(shadows, start, end) {
        if (end - start <= ANGLE_EPSILON) {
            return;
        }
        let ns = start, ne = end;
        let kept = [];
        for (let i = 0; i < shadows.length; i++) {
            let shadow = shadows[i];
            if (shadow[1] < ns - ANGLE_EPSILON || shadow[0] > ne + ANGLE_EPSILON) {
                kept.push(shadow);
            }
            else {
                ns = Math.min(ns, shadow[0]);
                ne = Math.max(ne, shadow[1]);
            }
        }
        kept.push([ns, ne]);
        kept.sort((a, b) => a[0] - b[0]);
        let merged = [];
        for (let i = 0; i < kept.length; i++) {
            let current = kept[i];
            let last = merged[merged.length - 1];
            if (last && current[0] <= last[1] + ANGLE_EPSILON) {
                last[1] = Math.max(last[1], current[1]);
            }
            else {
                merged.push([current[0], current[1]]);
            }
        }
        shadows.length = 0;
        for (let i = 0; i < merged.length; i++) {
            shadows.push(merged[i]);
        }
    }
}
