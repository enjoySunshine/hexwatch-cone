import FOV, { VisibilityCallback } from "./fov.js";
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
    compute(x: number, y: number, R: number, callback: VisibilityCallback): void;
    /**
     * Compute visibility for a 180-degree arc
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {int} dir Direction to look in (expressed in a ROT.DIRS value);
     * @param {function} callback
     */
    compute180(x: number, y: number, R: number, dir: number, callback: VisibilityCallback): void;
    /**
     * Compute visibility for a 90-degree arc
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {int} dir Direction to look in (expressed in a ROT.DIRS value);
     * @param {function} callback
     */
    compute90(x: number, y: number, R: number, dir: number, callback: VisibilityCallback): void;
    /**
     * Render one octant (45-degree arc) of the viewshed
     * @param {int} x
     * @param {int} y
     * @param {int} octant Octant to be rendered
     * @param {int} R Maximum visibility radius
     * @param {function} callback
     */
    _renderOctant(x: number, y: number, octant: number[], R: number, callback: VisibilityCallback): void;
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
    _castVisibility(startX: number, startY: number, row: number, visSlopeStart: number, visSlopeEnd: number, radius: number, xx: number, xy: number, yx: number, yy: number, callback: VisibilityCallback): void;
    /**
     * Render the viewshed for the hexagonal topology
     * @param {int} x
     * @param {int} y
     * @param {int} R Maximum visibility radius
     * @param {function} callback
     * @param {int} dir Direction to look in (an index into ROT.DIRS[6])
     * @param {int} degrees Width of the view (360, 180 or 90)
     */
    private _renderHex;
    /**
     * All cell offsets (in double-width coordinates) at a given hex distance
     */
    private _hexRing;
    /**
     * Screen-space direction of a double-width offset, as degrees (0..360)
     */
    private _hexAngle;
    /**
     * Angular arc covered by a hex cell, as seen from the observer in screen space
     */
    private _hexFootprint;
    /**
     * Is a cell offset within the view cone?
     * Angles use the real screen position of the hex cell's center.
     */
    private _hexInsideCone;
    /**
     * Split an arc so that it does not cross the 0/360 boundary
     */
    private _hexSplitArc;
    /**
     * Is any part of the given arc not covered by shadows?
     */
    private _hexVisible;
    /**
     * Add an arc to the list of active shadows
     */
    private _hexAddShadow;
    /**
     * Merge a shadow arc into a sorted set of non-overlapping arcs
     */
    private _hexMergeArc;
}
