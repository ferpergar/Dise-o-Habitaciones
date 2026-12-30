import type {
  ArchitecturalElement,
  FloorPointCm,
  FurnitureCategory,
  FurnitureItem,
  RoomConfig,
  WallFrameItem,
  WallId,
} from "../types/studio";
import {
  computePolygonBoundsCm,
  getRoomFloorPolygonCm,
  getRoomWallOptions,
  getRoomWallSegments,
  getWallMountAnchor,
  getWallOpeningMetrics,
  isPointInPolygonCm,
  resolveWallSegmentIndex,
  WALL_THICKNESS_M,
  type RoomWallSegment,
} from "./roomGeometry";

interface Point2D {
  x: number;
  z: number;
}

export interface OrientedBox2D {
  xCm: number;
  zCm: number;
  widthCm: number;
  depthCm: number;
  rotationDeg: number;
  /** True for cylindrical obstacles (e.g. round-column) whose diameter is widthCm */
  isCircle?: boolean;
  /** True when the obstacle is a soft doorway/walkway clearance rather than a solid object */
  softZone?: boolean;
}

const DEG_TO_RAD = Math.PI / 180;
const WALL_BACKED_CATEGORIES = new Set<FurnitureCategory>([
  "sofa",
  "bed",
  "sideboard",
  "bookshelf",
]);
const CORNER_ACCENT_CATEGORIES = new Set<FurnitureCategory>(["lamp", "plant"]);

function normalizeAngleDeg(deg: number): number {
  const n = ((Math.round(deg * 10) / 10) % 360 + 360) % 360;
  return n === 360 ? 0 : n;
}

function roundHalfCm(v: number): number {
  return Math.round(v * 2) / 2;
}

/**
 * Computes the 4 exact world XZ corners of a box matching Three.js `rotation.y = degToRad(rotationDeg)`.
 * Local +Z maps to (sin(rad), cos(rad)) and local +X maps to (cos(rad), -sin(rad)).
 */
export function getObbCorners(box: OrientedBox2D, padCm = 0): Point2D[] {
  const rad = box.rotationDeg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Local +X unit vector in XZ
  const ux = cos;
  const uz = -sin;
  // Local +Z unit vector in XZ
  const vx = sin;
  const vz = cos;

  const hw = box.widthCm * 0.5 + padCm;
  const hd = box.depthCm * 0.5 + padCm;

  return [
    { x: box.xCm - ux * hw - vx * hd, z: box.zCm - uz * hw - vz * hd },
    { x: box.xCm + ux * hw - vx * hd, z: box.zCm + uz * hw - vz * hd },
    { x: box.xCm + ux * hw + vx * hd, z: box.zCm + uz * hw + vz * hd },
    { x: box.xCm - ux * hw + vx * hd, z: box.zCm - uz * hw + vz * hd },
  ];
}

function pointToSegmentDistanceSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return (px - ax) ** 2 + (pz - az) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) ** 2 + (pz - cz) ** 2;
}

function cross2D(ax: number, az: number, bx: number, bz: number): number {
  return ax * bz - az * bx;
}

function segmentsIntersect(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D,
): boolean {
  const rX = b.x - a.x;
  const rZ = b.z - a.z;
  const sX = d.x - c.x;
  const sZ = d.z - c.z;
  const denom = cross2D(rX, rZ, sX, sZ);
  const qpx = c.x - a.x;
  const qpz = c.z - a.z;

  if (Math.abs(denom) < 1e-6) {
    // Collinear check
    if (Math.abs(cross2D(qpx, qpz, rX, rZ)) > 1e-4) return false;
    const minAX = Math.min(a.x, b.x) - 1e-3;
    const maxAX = Math.max(a.x, b.x) + 1e-3;
    const minAZ = Math.min(a.z, b.z) - 1e-3;
    const maxAZ = Math.max(a.z, b.z) + 1e-3;
    const overlapX = Math.max(c.x, d.x) >= minAX && Math.min(c.x, d.x) <= maxAX;
    const overlapZ = Math.max(c.z, d.z) >= minAZ && Math.min(c.z, d.z) <= maxAZ;
    return overlapX && overlapZ;
  }

  const t = cross2D(qpx, qpz, sX, sZ) / denom;
  const u = cross2D(qpx, qpz, rX, rZ) / denom;
  return t >= -1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4;
}

/**
 * Exact 2D overlap test supporting OBB-vs-OBB (SAT), circle-vs-OBB (round columns), and circle-vs-circle.
 */
function circleOverlapsObb(
  circle: OrientedBox2D,
  obb: OrientedBox2D,
  minGapCm: number,
): boolean {
  const radius = circle.widthCm * 0.5 + minGapCm;
  const rad = obb.rotationDeg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = circle.xCm - obb.xCm;
  const dz = circle.zCm - obb.zCm;
  // Project circle center into OBB local frame matching getObbCorners
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  const hw = obb.widthCm * 0.5;
  const hd = obb.depthCm * 0.5;
  const clampedX = Math.max(-hw, Math.min(hw, localX));
  const clampedZ = Math.max(-hd, Math.min(hd, localZ));
  const distSq = (localX - clampedX) ** 2 + (localZ - clampedZ) ** 2;
  return distSq < radius * radius - 1e-4;
}

export function obbsOverlap(
  a: OrientedBox2D,
  b: OrientedBox2D,
  minGapCm = 0,
): boolean {
  if (a.isCircle && b.isCircle) {
    const minDist = a.widthCm * 0.5 + b.widthCm * 0.5 + minGapCm;
    const dx = a.xCm - b.xCm;
    const dz = a.zCm - b.zCm;
    return dx * dx + dz * dz < minDist * minDist - 1e-4;
  }
  if (a.isCircle) {
    return circleOverlapsObb(a, b, minGapCm);
  }
  if (b.isCircle) {
    return circleOverlapsObb(b, a, minGapCm);
  }

  const halfGap = minGapCm * 0.5;
  // Fast bounding-circle rejection
  const rA = Math.hypot(a.widthCm * 0.5 + halfGap, a.depthCm * 0.5 + halfGap);
  const rB = Math.hypot(b.widthCm * 0.5 + halfGap, b.depthCm * 0.5 + halfGap);
  const dx = a.xCm - b.xCm;
  const dz = a.zCm - b.zCm;
  if (dx * dx + dz * dz >= (rA + rB) * (rA + rB)) {
    return false;
  }

  const cornersA = getObbCorners(a, halfGap);
  const cornersB = getObbCorners(b, halfGap);

  const testAxesFrom = (corners: Point2D[]): boolean => {
    for (let i = 0; i < 2; i++) {
      const p1 = corners[i];
      const p2 = corners[i + 1];
      const ax = p2.x - p1.x;
      const az = p2.z - p1.z;
      const len = Math.hypot(ax, az);
      if (len < 1e-6) continue;
      const nx = -az / len;
      const nz = ax / len;

      let minA = Infinity;
      let maxA = -Infinity;
      for (const c of cornersA) {
        const proj = c.x * nx + c.z * nz;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }

      let minB = Infinity;
      let maxB = -Infinity;
      for (const c of cornersB) {
        const proj = c.x * nx + c.z * nz;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }

      if (maxA <= minB + 1e-3 || maxB <= minA + 1e-3) {
        return false; // Separating axis found -> no overlap
      }
    }
    return true;
  };

  return testAxesFrom(cornersA) && testAxesFrom(cornersB);
}

/**
 * Verifies an oriented furniture/element box is 100% inside the room polygon
 * with at least `wallClearanceCm` distance from every wall segment (including concave L-corners).
 */
export function isObbStrictlyInsideRoom(
  box: OrientedBox2D,
  polygon: FloorPointCm[],
  segments: RoomWallSegment[],
  wallClearanceCm: number,
): boolean {
  if (polygon.length < 3) return true;

  // 1. Center must be strictly inside
  if (!isPointInPolygonCm(box.xCm, box.zCm, polygon)) return false;

  const corners = getObbCorners(box, 0);

  // 2. All 4 corners and all 4 edge midpoints must be strictly inside the polygon
  for (let i = 0; i < 4; i++) {
    const c1 = corners[i];
    const c2 = corners[(i + 1) % 4];
    if (!isPointInPolygonCm(c1.x, c1.z, polygon)) return false;
    if (!isPointInPolygonCm((c1.x + c2.x) * 0.5, (c1.z + c2.z) * 0.5, polygon)) {
      return false;
    }
  }

  // 3. No OBB edge may cross any room wall segment (prevents spanning across concave L-notches)
  //    AND no room corner may lie strictly inside the OBB
  const minClearSq = wallClearanceCm * wallClearanceCm;
  for (const seg of segments) {
    const segA: Point2D = { x: seg.a.xCm, z: seg.a.zCm };
    const segB: Point2D = { x: seg.b.xCm, z: seg.b.zCm };

    for (let i = 0; i < 4; i++) {
      const c1 = corners[i];
      const c2 = corners[(i + 1) % 4];

      if (segmentsIntersect(c1, c2, segA, segB)) {
        return false;
      }

      // Check clearance from OBB corner to wall segment
      if (
        pointToSegmentDistanceSq(c1.x, c1.z, segA.x, segA.z, segB.x, segB.z) <
        minClearSq
      ) {
        return false;
      }

      // Check clearance from wall vertex (especially concave inner L-corners!) to OBB edge
      if (
        pointToSegmentDistanceSq(segA.x, segA.z, c1.x, c1.z, c2.x, c2.z) <
        minClearSq
      ) {
        return false;
      }
    }
  }

  // 4. Also reject if any polygon vertex falls inside the OBB
  const rad = -box.rotationDeg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = box.widthCm * 0.5 + wallClearanceCm;
  const hd = box.depthCm * 0.5 + wallClearanceCm;
  for (const v of polygon) {
    const dx = v.xCm - box.xCm;
    const dz = v.zCm - box.zCm;
    const lx = dx * cos + dz * sin;
    const lz = -dx * sin + dz * cos;
    if (Math.abs(lx) < hw - 0.1 && Math.abs(lz) < hd - 0.1) {
      return false;
    }
  }

  return true;
}

/**
 * Extracts impassable floor architectural obstacles (square columns, round columns, and partitions).
 */
export function getFloorArchObstacles(
  architecture: ArchitecturalElement[],
  excludeId?: string,
): OrientedBox2D[] {
  const obstacles: OrientedBox2D[] = [];
  for (const a of architecture) {
    if (a.placement !== "floor") continue;
    if (excludeId && a.id === excludeId) continue;
    const isRound = a.kind === "round-column";
    obstacles.push({
      xCm: a.xCm,
      zCm: a.zCm,
      widthCm: a.widthCm,
      depthCm: isRound ? a.widthCm : a.depthCm,
      rotationDeg: isRound ? 0 : a.rotationDeg,
      isCircle: isRound,
    });
  }
  return obstacles;
}

/**
 * Clamps any oriented box (furniture or floor-placed architecture) so ALL 4 corners and edges
 * stay strictly inside the room floor polygon with at least `wallClearanceCm` clearance from every wall
 * AND never penetrate any impassable blocking obstacles (columns, round columns, partitions, etc.).
 * Supports rectangles, L-shaped rooms, chamfers, alcoves, custom polygons, and arbitrary rotation angles.
 */
export function clampOrientedBoxToRoomCm(
  box: OrientedBox2D,
  room: RoomConfig,
  wallClearanceCm = 2,
  previousValid?: { xCm: number; zCm: number },
  blockingObstacles: OrientedBox2D[] = [],
  obstacleClearanceCm = 2,
): { xCm: number; zCm: number } {
  const polygon = getRoomFloorPolygonCm(room);
  const segments = getRoomWallSegments(room);
  if (polygon.length < 3 || segments.length < 3) {
    return { xCm: box.xCm, zCm: box.zCm };
  }

  const fitsAt = (
    xCm: number,
    zCm: number,
    clearCm = wallClearanceCm,
    obsClearCm = obstacleClearanceCm,
  ): boolean => {
    const candidate: OrientedBox2D = { ...box, xCm, zCm };
    if (!isObbStrictlyInsideRoom(candidate, polygon, segments, clearCm)) {
      return false;
    }
    for (const obs of blockingObstacles) {
      if (obbsOverlap(candidate, obs, obsClearCm)) {
        return false;
      }
    }
    return true;
  };

  // Fast path: already strictly inside and clear of all obstacles
  if (fitsAt(box.xCm, box.zCm)) {
    return { xCm: box.xCm, zCm: box.zCm };
  }

  const rad = box.rotationDeg * DEG_TO_RAD;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const halfSpanX = box.isCircle
    ? box.widthCm * 0.5
    : (absCos * box.widthCm + absSin * box.depthCm) * 0.5;
  const halfSpanZ = box.isCircle
    ? box.widthCm * 0.5
    : (absSin * box.widthCm + absCos * box.depthCm) * 0.5;
  const bounds = computePolygonBoundsCm(polygon);

  // Outer AABB clamp (handles 100% of rectangular rooms smoothly in O(1) with perfect wall sliding!)
  const minAllowedX = bounds.minX + halfSpanX + wallClearanceCm;
  const maxAllowedX = bounds.maxX - halfSpanX - wallClearanceCm;
  const minAllowedZ = bounds.minZ + halfSpanZ + wallClearanceCm;
  const maxAllowedZ = bounds.maxZ - halfSpanZ - wallClearanceCm;

  const clampedX =
    minAllowedX <= maxAllowedX
      ? Math.max(minAllowedX, Math.min(maxAllowedX, box.xCm))
      : (bounds.minX + bounds.maxX) * 0.5;
  const clampedZ =
    minAllowedZ <= maxAllowedZ
      ? Math.max(minAllowedZ, Math.min(maxAllowedZ, box.zCm))
      : (bounds.minZ + bounds.maxZ) * 0.5;

  if (fitsAt(clampedX, clampedZ)) {
    return { xCm: roundHalfCm(clampedX), zCm: roundHalfCm(clampedZ) };
  }

  // Smooth wall & column sliding when dragging from a valid previous position
  const relaxedWall = Math.max(0.5, wallClearanceCm - 0.5);
  const relaxedObs = Math.max(0.5, obstacleClearanceCm - 0.5);
  if (previousValid && fitsAt(previousValid.xCm, previousValid.zCm, relaxedWall, relaxedObs)) {
    // 1. Try sliding purely along X or purely along Z (glides cleanly along cardinal walls & square columns)
    const slideX = fitsAt(clampedX, previousValid.zCm)
      ? { xCm: clampedX, zCm: previousValid.zCm }
      : null;
    const slideZ = fitsAt(previousValid.xCm, clampedZ)
      ? { xCm: previousValid.xCm, zCm: clampedZ }
      : null;

    if (slideX && slideZ) {
      const dX = (slideX.xCm - box.xCm) ** 2 + (slideX.zCm - box.zCm) ** 2;
      const dZ = (slideZ.xCm - box.xCm) ** 2 + (slideZ.zCm - box.zCm) ** 2;
      const chosen = dX <= dZ ? slideX : slideZ;
      return { xCm: roundHalfCm(chosen.xCm), zCm: roundHalfCm(chosen.zCm) };
    }
    if (slideX) {
      return { xCm: roundHalfCm(slideX.xCm), zCm: roundHalfCm(slideX.zCm) };
    }
    if (slideZ) {
      return { xCm: roundHalfCm(slideZ.xCm), zCm: roundHalfCm(slideZ.zCm) };
    }

    // 2. Try sliding along wall tangents & obstacle tangents (chamfers, rotated columns, round columns)
    const moveX = box.xCm - previousValid.xCm;
    const moveZ = box.zCm - previousValid.zCm;
    const tangentDirs: Array<{ tx: number; tz: number }> = segments.map((s) => ({
      tx: s.tx,
      tz: s.tz,
    }));

    for (const obs of blockingObstacles) {
      if (obs.isCircle) {
        const vx = previousValid.xCm - obs.xCm;
        const vz = previousValid.zCm - obs.zCm;
        const vLen = Math.hypot(vx, vz);
        if (vLen > 1e-3) {
          tangentDirs.push({ tx: -vz / vLen, tz: vx / vLen });
        }
      } else if (Math.abs(obs.rotationDeg % 90) > 0.5) {
        const oRad = obs.rotationDeg * DEG_TO_RAD;
        const oc = Math.cos(oRad);
        const os = Math.sin(oRad);
        tangentDirs.push({ tx: oc, tz: -os }, { tx: os, tz: oc });
      }
    }

    let bestSlide: { xCm: number; zCm: number; distSq: number } | null = null;
    for (const dir of tangentDirs) {
      const proj = moveX * dir.tx + moveZ * dir.tz;
      if (Math.abs(proj) < 0.5) continue;
      const sx = previousValid.xCm + dir.tx * proj;
      const sz = previousValid.zCm + dir.tz * proj;
      if (fitsAt(sx, sz)) {
        const distSq = (sx - box.xCm) ** 2 + (sz - box.zCm) ** 2;
        if (!bestSlide || distSq < bestSlide.distSq) {
          bestSlide = { xCm: sx, zCm: sz, distSq };
        }
      }
    }
    if (bestSlide) {
      return { xCm: roundHalfCm(bestSlide.xCm), zCm: roundHalfCm(bestSlide.zCm) };
    }

    // 3. Binary search along ray from previousValid -> (clampedX, clampedZ) so it stops flush against the wall/column
    let lo = 0;
    let hi = 1;
    let bestX = previousValid.xCm;
    let bestZ = previousValid.zCm;
    for (let iter = 0; iter < 9; iter++) {
      const mid = (lo + hi) * 0.5;
      const mx = previousValid.xCm + (clampedX - previousValid.xCm) * mid;
      const mz = previousValid.zCm + (clampedZ - previousValid.zCm) * mid;
      if (fitsAt(mx, mz)) {
        bestX = mx;
        bestZ = mz;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return { xCm: roundHalfCm(bestX), zCm: roundHalfCm(bestZ) };
  }

  // Fallback when no valid previous position exists (e.g. rotation near wall/column, resize, room shrink, new column):
  // Expanding concentric search from clamped target to find nearest strictly valid point inside room
  const stepCm = 4;
  const maxRadiusCm = Math.max(bounds.widthCm, bounds.depthCm);
  for (let r = stepCm; r <= maxRadiusCm; r += stepCm) {
    const dirs = r <= 24 ? 16 : 24;
    let ringBest: { xCm: number; zCm: number; distSq: number } | null = null;
    for (let k = 0; k < dirs; k++) {
      const a = (k * Math.PI * 2) / dirs;
      const cx = clampedX + Math.cos(a) * r;
      const cz = clampedZ + Math.sin(a) * r;
      if (cx < bounds.minX || cx > bounds.maxX || cz < bounds.minZ || cz > bounds.maxZ) {
        continue;
      }
      if (fitsAt(cx, cz)) {
        const distSq = (cx - box.xCm) ** 2 + (cz - box.zCm) ** 2;
        if (!ringBest || distSq < ringBest.distSq) {
          ringBest = { xCm: cx, zCm: cz, distSq };
        }
      }
    }
    if (ringBest) {
      return { xCm: roundHalfCm(ringBest.xCm), zCm: roundHalfCm(ringBest.zCm) };
    }
  }

  // Last resort for tight spaces: try minimal 0.5 cm clearance before returning clamped center
  if (
    (wallClearanceCm > 0.5 || obstacleClearanceCm > 0.5) &&
    fitsAt(clampedX, clampedZ, 0.5, 0.5)
  ) {
    return { xCm: roundHalfCm(clampedX), zCm: roundHalfCm(clampedZ) };
  }

  return { xCm: roundHalfCm(clampedX), zCm: roundHalfCm(clampedZ) };
}

/**
 * Computes minimum distance from any corner of the OBB to the room perimeter.
 */
function minDistanceToWalls(
  box: OrientedBox2D,
  segments: RoomWallSegment[],
): number {
  const corners = getObbCorners(box, 0);
  let bestSq = Infinity;
  for (const c of corners) {
    for (const seg of segments) {
      const dSq = pointToSegmentDistanceSq(
        c.x,
        c.z,
        seg.a.xCm,
        seg.a.zCm,
        seg.b.xCm,
        seg.b.zCm,
      );
      if (dSq < bestSq) bestSq = dSq;
    }
  }
  return Math.sqrt(bestSq);
}

/**
 * Builds floor obstacle boxes from existing furniture & architectural elements.
 * - `solidObstacles`: solid furniture + floor architectural elements (columns, partitions)
 * - `rugObstacles`: existing rugs (so new rugs don't stack on other rugs)
 * - `doorZones`: soft clearance zones in front of doors & french-windows
 */
export function buildFloorObstacleContext(
  room: RoomConfig,
  furniture: FurnitureItem[],
  architecture: ArchitecturalElement[],
): {
  solidObstacles: OrientedBox2D[];
  rugObstacles: OrientedBox2D[];
  doorZones: OrientedBox2D[];
} {
  const solidObstacles: OrientedBox2D[] = [];
  const rugObstacles: OrientedBox2D[] = [];
  const doorZones: OrientedBox2D[] = [];

  for (const f of furniture) {
    const box: OrientedBox2D = {
      xCm: f.xCm,
      zCm: f.zCm,
      widthCm: f.widthCm,
      depthCm: f.depthCm,
      rotationDeg: f.rotationDeg,
    };
    if (f.category === "rug") {
      rugObstacles.push(box);
    } else {
      solidObstacles.push(box);
    }
  }

  for (const a of architecture) {
    if (a.placement === "floor") {
      const isRound = a.kind === "round-column";
      solidObstacles.push({
        xCm: a.xCm,
        zCm: a.zCm,
        widthCm: a.widthCm,
        depthCm: isRound ? a.widthCm : a.depthCm,
        rotationDeg: isRound ? 0 : a.rotationDeg,
        isCircle: isRound,
      });
    } else if (a.kind === "door" || a.kind === "french-window") {
      const wall = a.wall ?? "north";
      const wallIdx = resolveWallSegmentIndex(room, wall, a.wallIndex);
      const anchor = getWallMountAnchor(room, wall, wallIdx);
      const clearanceDepth = a.kind === "door" ? 82 : 70;
      const cx =
        anchor.anchorXCm +
        anchor.rightX * a.offsetXCm +
        anchor.inwardX * (clearanceDepth * 0.5);
      const cz =
        anchor.anchorZCm +
        anchor.rightZ * a.offsetXCm +
        anchor.inwardZ * (clearanceDepth * 0.5);
      doorZones.push({
        xCm: cx,
        zCm: cz,
        widthCm: a.widthCm + 16,
        depthCm: clearanceDepth,
        rotationDeg: normalizeAngleDeg((anchor.rotY * 180) / Math.PI),
        softZone: true,
      });
    }
  }

  return { solidObstacles, rugObstacles, doorZones };
}

export interface FurniturePlacementRequest {
  name?: string;
  category: FurnitureCategory;
  widthCm: number;
  depthCm: number;
  heightCm?: number;
  preferredXCm: number;
  preferredZCm: number;
  preferredRotationDeg: number;
}

function isNightstandRequest(
  req: FurniturePlacementRequest,
  hasBedInRoom: boolean,
): boolean {
  const normName = (req.name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/\b(mesita|noche|nightstand|bedside|velador)\b/.test(normName)) {
    return true;
  }
  if (
    hasBedInRoom &&
    (req.category === "sideboard" || req.category === "table") &&
    req.widthCm <= 58 &&
    req.depthCm <= 55 &&
    (req.heightCm ?? 55) <= 74
  ) {
    return true;
  }
  return false;
}

export interface SolvedFloorPlacement {
  xCm: number;
  zCm: number;
  widthCm: number;
  depthCm: number;
  rotationDeg: number;
}

export function getFurniturePlacementPriority(
  category: FurnitureCategory,
): number {
  switch (category) {
    case "rug":
      return 0;
    case "bed":
      return 1;
    case "sofa":
      return 2;
    case "sideboard":
      return 3;
    case "bookshelf":
      return 4;
    case "table":
      return 5;
    case "chair":
      return 6;
    case "lamp":
      return 7;
    case "plant":
      return 8;
    default:
      return 9;
  }
}

/**
 * Finds the most optimal, 100% collision-free and wall-safe placement for a furniture piece
 * inside any rectangular, L-shaped, chamfered, alcove, or custom room polygon.
 */
export function findOptimalFurniturePlacement(
  room: RoomConfig,
  req: FurniturePlacementRequest,
  existingFurniture: FurnitureItem[],
  existingArchitecture: ArchitecturalElement[],
): SolvedFloorPlacement | null {
  const polygon = getRoomFloorPolygonCm(room);
  const segments = getRoomWallSegments(room);
  const bounds = computePolygonBoundsCm(polygon);
  const { solidObstacles, rugObstacles, doorZones } = buildFloorObstacleContext(
    room,
    existingFurniture,
    existingArchitecture,
  );

  const existingBeds = existingFurniture.filter((f) => f.category === "bed");
  const isNightstand = isNightstandRequest(req, existingBeds.length > 0);
  const isRug = req.category === "rug";
  const isWallBacked = WALL_BACKED_CATEGORIES.has(req.category) || isNightstand;
  const isCornerAccent = CORNER_ACCENT_CATEGORIES.has(req.category);

  // Wall clearance clears the 1.6 cm baseboard + crisp visual breathing room
  const wallClearanceCm = isRug
    ? 8
    : isNightstand
      ? 3
      : isWallBacked
        ? 4.5
        : isCornerAccent
          ? 5
          : 8;
  // Minimum separation between solid furniture / columns (tighter for nightstands beside a bed)
  const minSolidGapCm = isRug
    ? 0
    : isNightstand
      ? 3.5
      : isCornerAccent
        ? 6
        : 10;

  // Rugs cannot overlap walls, structural columns/partitions, or other rugs,
  // but CAN sit naturally underneath sofas/tables/chairs/beds.
  const floorArchObstacles = getFloorArchObstacles(existingArchitecture);

  const hardObstacles = isRug
    ? [...rugObstacles, ...floorArchObstacles]
    : solidObstacles;

  const isHardValid = (candidate: OrientedBox2D): boolean => {
    if (!isObbStrictlyInsideRoom(candidate, polygon, segments, wallClearanceCm)) {
      return false;
    }
    for (const obs of hardObstacles) {
      const gap = isRug && !rugObstacles.includes(obs) ? 2 : minSolidGapCm;
      if (obbsOverlap(candidate, obs, gap)) {
        return false;
      }
    }
    return true;
  };

  const blocksAnyDoor = (candidate: OrientedBox2D): boolean => {
    if (isRug) return false;
    for (const dz of doorZones) {
      if (obbsOverlap(candidate, dz, 0)) return true;
    }
    return false;
  };

  // Compute nearest sofa for small coffee table synergy scoring
  const nearestSofa =
    req.category === "table" && req.widthCm <= 140
      ? existingFurniture.find((f) => f.category === "sofa")
      : undefined;

  const scoreCandidate = (
    cand: OrientedBox2D,
    prefRot: number,
    wallAlignedSeg?: RoomWallSegment,
  ): number => {
    const distFromPreferred = Math.hypot(
      cand.xCm - req.preferredXCm,
      cand.zCm - req.preferredZCm,
    );
    let score = -distFromPreferred * 1.15;

    // Slight preference for keeping AI's intended orientation
    const rotDiff = Math.min(
      Math.abs(cand.rotationDeg - prefRot),
      360 - Math.abs(cand.rotationDeg - prefRot),
    );
    score -= rotDiff * 0.12;

    // Strong penalty for obstructing doors or french windows
    if (blocksAnyDoor(cand)) {
      score -= 420;
    }

    // Check back-to-wall alignment for wall-backed furniture (sofas, beds, sideboards, bookshelves)
    const wallDist = minDistanceToWalls(cand, segments);
    if (isWallBacked) {
      if (wallAlignedSeg) {
        score += 55;
        // Prefer longer walls for big sofas/beds
        score += Math.min(40, wallAlignedSeg.lengthCm * 0.08);
      } else if (wallDist <= 18) {
        score += 24;
      }
      // Bonus when the front (+Z) faces into open interior space
      const rad = cand.rotationDeg * DEG_TO_RAD;
      const frontX = cand.xCm + Math.sin(rad) * (cand.depthCm * 0.5 + 48);
      const frontZ = cand.zCm + Math.cos(rad) * (cand.depthCm * 0.5 + 48);
      if (isPointInPolygonCm(frontX, frontZ, polygon)) {
        score += 40;
      } else {
        score -= 120;
      }
    } else if (isCornerAccent) {
      // Lamps and plants look best tucked near walls/corners rather than floating mid-room
      if (wallDist <= 28) score += 28;
    } else if (req.category === "table") {
      // Freestanding tables benefit from comfortable circulation around them
      if (wallDist >= 30) score += 22;
      if (nearestSofa) {
        const sRad = nearestSofa.rotationDeg * DEG_TO_RAD;
        const idealX =
          nearestSofa.xCm +
          Math.sin(sRad) * (nearestSofa.depthCm * 0.5 + cand.depthCm * 0.5 + 42);
        const idealZ =
          nearestSofa.zCm +
          Math.cos(sRad) * (nearestSofa.depthCm * 0.5 + cand.depthCm * 0.5 + 42);
        const coffeeDist = Math.hypot(cand.xCm - idealX, cand.zCm - idealZ);
        score -= coffeeDist * 0.35;
      }
    }

    return score;
  };

  const searchForDimensions = (
    wCm: number,
    dCm: number,
  ): SolvedFloorPlacement | null => {
    const prefRot = normalizeAngleDeg(req.preferredRotationDeg);

    // 0. Dedicated bedside flanking solver: snap nightstands flush to the left & right of the bed's headboard
    if (isNightstand && existingBeds.length > 0) {
      let bestFlank: OrientedBox2D | null = null;
      let bestFlankScore = -Infinity;

      for (const bed of existingBeds) {
        const bedRot = normalizeAngleDeg(bed.rotationDeg);
        const rad = bedRot * DEG_TO_RAD;
        const fwdX = Math.sin(rad);
        const fwdZ = Math.cos(rad);
        const rightX = Math.cos(rad);
        const rightZ = -Math.sin(rad);

        for (const side of [-1, 1] as const) {
          for (const gapCm of [6, 8, 4, 12, 16]) {
            for (const depthShift of [0, 5]) {
              const sideOffset = side * (bed.widthCm * 0.5 + wCm * 0.5 + gapCm);
              const backOffset = -bed.depthCm * 0.5 + dCm * 0.5 + depthShift;
              const cand: OrientedBox2D = {
                xCm: roundHalfCm(bed.xCm + rightX * sideOffset + fwdX * backOffset),
                zCm: roundHalfCm(bed.zCm + rightZ * sideOffset + fwdZ * backOffset),
                widthCm: wCm,
                depthCm: dCm,
                rotationDeg: bedRot,
              };
              if (!isHardValid(cand)) continue;
              const distToPref = Math.hypot(
                cand.xCm - req.preferredXCm,
                cand.zCm - req.preferredZCm,
              );
              const sc =
                500 -
                distToPref * 0.45 -
                Math.abs(gapCm - 6) * 4 -
                depthShift * 2 -
                (blocksAnyDoor(cand) ? 450 : 0);
              if (sc > bestFlankScore) {
                bestFlankScore = sc;
                bestFlank = cand;
              }
            }
          }
        }
      }

      if (bestFlank) {
        return {
          xCm: bestFlank.xCm,
          zCm: bestFlank.zCm,
          widthCm: wCm,
          depthCm: dCm,
          rotationDeg: bestFlank.rotationDeg,
        };
      }
    }

    // 1. Fast path: AI's exact suggestion is already 100% valid AND doesn't block a door
    const direct: OrientedBox2D = {
      xCm: roundHalfCm(req.preferredXCm),
      zCm: roundHalfCm(req.preferredZCm),
      widthCm: wCm,
      depthCm: dCm,
      rotationDeg: prefRot,
    };
    if (isHardValid(direct) && !blocksAnyDoor(direct)) {
      return {
        xCm: direct.xCm,
        zCm: direct.zCm,
        widthCm: wCm,
        depthCm: dCm,
        rotationDeg: direct.rotationDeg,
      };
    }

    let bestCand: OrientedBox2D | null = null;
    let bestScore = -Infinity;

    const consider = (cand: OrientedBox2D, wallSeg?: RoomWallSegment) => {
      if (!isHardValid(cand)) return;
      const sc = scoreCandidate(cand, prefRot, wallSeg);
      if (sc > bestScore) {
        bestScore = sc;
        bestCand = cand;
      }
    };

    // 2. Wall-hugged inward-facing candidates along EVERY wall segment (works for L-rooms & chamfers!)
    if (isWallBacked || isCornerAccent) {
      const inset = dCm * 0.5 + wallClearanceCm + 0.5;
      for (const seg of segments) {
        const usableSpan = seg.lengthCm - wCm - wallClearanceCm * 2;
        if (usableSpan < 0) continue;
        const rotDeg = normalizeAngleDeg(
          (Math.atan2(seg.inwardX, seg.inwardZ) * 180) / Math.PI,
        );
        const midX = (seg.a.xCm + seg.b.xCm) * 0.5;
        const midZ = (seg.a.zCm + seg.b.zCm) * 0.5;
        const steps = Math.max(1, Math.min(18, Math.ceil(usableSpan / 18)));

        for (let s = 0; s <= steps; s++) {
          const frac = steps === 0 ? 0 : s / steps - 0.5;
          const along = frac * usableSpan;
          const cx = roundHalfCm(midX + seg.tx * along + seg.inwardX * inset);
          const cz = roundHalfCm(midZ + seg.tz * along + seg.inwardZ * inset);
          consider(
            {
              xCm: cx,
              zCm: cz,
              widthCm: wCm,
              depthCm: dCm,
              rotationDeg: rotDeg,
            },
            seg,
          );
        }
      }
    }

    // Build deduplicated orthogonal + preferred candidate rotations
    const candidateRots = Array.from(
      new Set([
        prefRot,
        0,
        90,
        180,
        270,
        ...segments.map((s) =>
          normalizeAngleDeg((Math.atan2(s.inwardX, s.inwardZ) * 180) / Math.PI),
        ),
      ]),
    );

    // 3. Concentric ring refinement around AI's preferred coordinates (preserves layout intent!)
    const ringRadii = [8, 16, 26, 38, 52, 68, 86, 108];
    const ringAngles = 16;
    for (const r of ringRadii) {
      for (let k = 0; k < ringAngles; k++) {
        const theta = (k / ringAngles) * Math.PI * 2;
        const cx = roundHalfCm(req.preferredXCm + Math.cos(theta) * r);
        const cz = roundHalfCm(req.preferredZCm + Math.sin(theta) * r);
        if (!isPointInPolygonCm(cx, cz, polygon)) continue;

        for (const rot of candidateRots.slice(0, 5)) {
          consider({
            xCm: cx,
            zCm: cz,
            widthCm: wCm,
            depthCm: dCm,
            rotationDeg: rot,
          });
        }
      }
    }

    // 4. Full room interior grid search (guarantees finding open space in another arm of an L-room!)
    const gridStep = Math.max(
      16,
      Math.min(28, Math.round(Math.max(bounds.widthCm, bounds.depthCm) / 18)),
    );
    for (
      let gx = Math.ceil(bounds.minX + wallClearanceCm);
      gx <= bounds.maxX - wallClearanceCm;
      gx += gridStep
    ) {
      for (
        let gz = Math.ceil(bounds.minZ + wallClearanceCm);
        gz <= bounds.maxZ - wallClearanceCm;
        gz += gridStep
      ) {
        if (!isPointInPolygonCm(gx, gz, polygon)) continue;
        for (const rot of candidateRots.slice(0, 5)) {
          consider({
            xCm: gx,
            zCm: gz,
            widthCm: wCm,
            depthCm: dCm,
            rotationDeg: rot,
          });
        }
      }
    }

    if (!bestCand) return null;
    const found: OrientedBox2D = bestCand;
    return {
      xCm: found.xCm,
      zCm: found.zCm,
      widthCm: found.widthCm,
      depthCm: found.depthCm,
      rotationDeg: found.rotationDeg,
    };
  };

  // Try full requested dimensions first; if physically impossible to fit without colliding,
  // try slight proportional scaling (86%, 74%) before gracefully skipping.
  const scales = [1, 0.86, 0.74];
  const minW = req.category === "rug" ? 80 : 25;
  const minD = req.category === "rug" ? 60 : 20;

  for (const scale of scales) {
    const wCm = Math.max(minW, Math.round(req.widthCm * scale));
    const dCm = Math.max(minD, Math.round(req.depthCm * scale));
    const solved = searchForDimensions(wCm, dCm);
    if (solved) return solved;
  }

  return null;
}

/**
 * Places a furniture piece optimally; for nightstands when a bed is present, if a small
 * movable accent (lamp or plant) sits in the bedside spot, cleanly relocates that accent
 * to the nearest collision-free spot so both nightstands can flank the bed's headboard.
 */
export function findOptimalFurniturePlacementWithRelocations(
  room: RoomConfig,
  req: FurniturePlacementRequest,
  existingFurniture: FurnitureItem[],
  existingArchitecture: ArchitecturalElement[],
): {
  placement: SolvedFloorPlacement;
  updatedFurniture: FurnitureItem[];
} | null {
  const existingBeds = existingFurniture.filter((f) => f.category === "bed");
  const isNightstand = isNightstandRequest(req, existingBeds.length > 0);

  if (isNightstand && existingBeds.length > 0) {
    const polygon = getRoomFloorPolygonCm(room);
    const segments = getRoomWallSegments(room);
    const isNearAnyBedSide = (p: SolvedFloorPlacement): boolean =>
      existingBeds.some((bed) => {
        const rad = normalizeAngleDeg(bed.rotationDeg) * DEG_TO_RAD;
        const rightX = Math.cos(rad);
        const rightZ = -Math.sin(rad);
        const fwdX = Math.sin(rad);
        const fwdZ = Math.cos(rad);
        const dx = p.xCm - bed.xCm;
        const dz = p.zCm - bed.zCm;
        const alongSide = Math.abs(dx * rightX + dz * rightZ);
        const alongFwd = dx * fwdX + dz * fwdZ;
        return (
          alongSide <= bed.widthCm * 0.5 + p.widthCm * 0.5 + 24 &&
          alongSide >= bed.widthCm * 0.5 + p.widthCm * 0.35 &&
          alongFwd <= 20 &&
          alongFwd >= -bed.depthCm * 0.5 - 10
        );
      });

    // 1. Try direct placement first (zero relocations needed when bedside is already open)
    const direct = findOptimalFurniturePlacement(
      room,
      req,
      existingFurniture,
      existingArchitecture,
    );
    if (direct && isNearAnyBedSide(direct)) {
      return { placement: direct, updatedFurniture: existingFurniture };
    }

    // 2. If bedside was blocked only by movable accents (lamp/plant), try flanking with those accents shifted
    const nonAccentFurniture = existingFurniture.filter(
      (f) => !CORNER_ACCENT_CATEGORIES.has(f.category),
    );
    const candidateWithoutAccents = findOptimalFurniturePlacement(
      room,
      req,
      nonAccentFurniture,
      existingArchitecture,
    );

    if (candidateWithoutAccents && isNearAnyBedSide(candidateWithoutAccents)) {
      const nsBox: OrientedBox2D = {
        xCm: candidateWithoutAccents.xCm,
        zCm: candidateWithoutAccents.zCm,
        widthCm: candidateWithoutAccents.widthCm,
        depthCm: candidateWithoutAccents.depthCm,
        rotationDeg: candidateWithoutAccents.rotationDeg,
      };
      if (isObbStrictlyInsideRoom(nsBox, polygon, segments, 3)) {
        const blockingAccents: FurnitureItem[] = [];
        const keptFurniture: FurnitureItem[] = [];

        for (const item of existingFurniture) {
          if (
            CORNER_ACCENT_CATEGORIES.has(item.category) &&
            obbsOverlap(
              nsBox,
              {
                xCm: item.xCm,
                zCm: item.zCm,
                widthCm: item.widthCm,
                depthCm: item.depthCm,
                rotationDeg: item.rotationDeg,
              },
              4,
            )
          ) {
            blockingAccents.push(item);
          } else {
            keptFurniture.push(item);
          }
        }

        if (blockingAccents.length > 0) {
          const virtualNightstand: FurnitureItem = {
            id: "__pending-ns__",
            name: req.name ?? "Mesita de noche",
            series: "Estudio",
            retailer: "Estudio",
            category: req.category,
            widthCm: candidateWithoutAccents.widthCm,
            depthCm: candidateWithoutAccents.depthCm,
            heightCm: req.heightCm ?? 55,
            xCm: candidateWithoutAccents.xCm,
            zCm: candidateWithoutAccents.zCm,
            rotationDeg: candidateWithoutAccents.rotationDeg,
            colorHex: "#cbb08c",
            priceEur: 0,
          };

          const working = [...keptFurniture, virtualNightstand];
          const relocatedMap = new Map<string, SolvedFloorPlacement>();
          let allRelocated = true;

          for (const accent of blockingAccents) {
            const moved = findOptimalFurniturePlacement(
              room,
              {
                name: accent.name,
                category: accent.category,
                widthCm: accent.widthCm,
                depthCm: accent.depthCm,
                heightCm: accent.heightCm,
                preferredXCm: accent.xCm,
                preferredZCm: accent.zCm,
                preferredRotationDeg: accent.rotationDeg,
              },
              working,
              existingArchitecture,
            );
            if (!moved) {
              allRelocated = false;
              break;
            }
            relocatedMap.set(accent.id, moved);
            working.push({
              ...accent,
              xCm: moved.xCm,
              zCm: moved.zCm,
              widthCm: moved.widthCm,
              depthCm: moved.depthCm,
              rotationDeg: moved.rotationDeg,
            });
          }

          if (allRelocated) {
            const updatedFurniture = existingFurniture.map((item) => {
              const moved = relocatedMap.get(item.id);
              if (!moved) return item;
              return {
                ...item,
                xCm: moved.xCm,
                zCm: moved.zCm,
                widthCm: moved.widthCm,
                depthCm: moved.depthCm,
                rotationDeg: moved.rotationDeg,
              };
            });
            return { placement: candidateWithoutAccents, updatedFurniture };
          }
        }
      }
    }

    if (direct) {
      return { placement: direct, updatedFurniture: existingFurniture };
    }
    return null;
  }

  const solved = findOptimalFurniturePlacement(
    room,
    req,
    existingFurniture,
    existingArchitecture,
  );
  if (!solved) return null;
  return { placement: solved, updatedFurniture: existingFurniture };
}

/**
 * Finds a collision-free, wall-safe floor position for floor architectural elements
 * (columns, round columns, partition walls).
 */
export function findOptimalFloorArchPlacement(
  room: RoomConfig,
  widthCm: number,
  depthCm: number,
  preferredXCm: number,
  preferredZCm: number,
  preferredRotationDeg: number,
  existingFurniture: FurnitureItem[],
  existingArchitecture: ArchitecturalElement[],
): SolvedFloorPlacement | null {
  const polygon = getRoomFloorPolygonCm(room);
  const segments = getRoomWallSegments(room);
  const bounds = computePolygonBoundsCm(polygon);
  const { solidObstacles } = buildFloorObstacleContext(
    room,
    existingFurniture,
    existingArchitecture,
  );
  const rot = normalizeAngleDeg(preferredRotationDeg);

  const isValid = (cand: OrientedBox2D): boolean => {
    if (!isObbStrictlyInsideRoom(cand, polygon, segments, 2)) return false;
    for (const obs of solidObstacles) {
      if (obbsOverlap(cand, obs, 6)) return false;
    }
    return true;
  };

  const direct: OrientedBox2D = {
    xCm: roundHalfCm(preferredXCm),
    zCm: roundHalfCm(preferredZCm),
    widthCm,
    depthCm,
    rotationDeg: rot,
  };
  if (isValid(direct)) {
    return {
      xCm: direct.xCm,
      zCm: direct.zCm,
      widthCm,
      depthCm,
      rotationDeg: rot,
    };
  }

  let best: OrientedBox2D | null = null;
  let bestDist = Infinity;

  const step = 16;
  for (let gx = Math.ceil(bounds.minX + 5); gx <= bounds.maxX - 5; gx += step) {
    for (let gz = Math.ceil(bounds.minZ + 5); gz <= bounds.maxZ - 5; gz += step) {
      if (!isPointInPolygonCm(gx, gz, polygon)) continue;
      const cand: OrientedBox2D = {
        xCm: gx,
        zCm: gz,
        widthCm,
        depthCm,
        rotationDeg: rot,
      };
      if (!isValid(cand)) continue;
      const dist = Math.hypot(gx - preferredXCm, gz - preferredZCm);
      if (dist < bestDist) {
        bestDist = dist;
        best = cand;
      }
    }
  }

  if (!best) return null;
  return {
    xCm: best.xCm,
    zCm: best.zCm,
    widthCm: best.widthCm,
    depthCm: best.depthCm,
    rotationDeg: best.rotationDeg,
  };
}

interface WallRect2D {
  offsetXCm: number;
  centerYCm: number;
  widthCm: number;
  heightCm: number;
}

function wallRectsOverlap(a: WallRect2D, b: WallRect2D, gapCm = 8): boolean {
  const dx = Math.abs(a.offsetXCm - b.offsetXCm);
  const dy = Math.abs(a.centerYCm - b.centerYCm);
  return (
    dx < (a.widthCm + b.widthCm) * 0.5 + gapCm &&
    dy < (a.heightCm + b.heightCm) * 0.5 + gapCm
  );
}

/**
 * Finds a collision-free position on a wall for a frame or wall-mounted architectural element
 * (ensuring it stays inside wall bounds and never overlaps windows, doors, radiators, or other frames).
 */
export function findOptimalWallMountPlacement(
  room: RoomConfig,
  preferredWall: WallId,
  preferredWallIndex: number | undefined,
  itemWidthCm: number,
  itemHeightCm: number,
  preferredOffsetXCm: number,
  preferredCenterYCm: number,
  lockY: boolean,
  existingFrames: WallFrameItem[],
  existingArchitecture: ArchitecturalElement[],
  allowFallbackWall: boolean,
): {
  wall: WallId;
  wallIndex: number;
  offsetXCm: number;
  centerYCm: number;
} | null {
  const wallOptions = getRoomWallOptions(room);
  const primaryIdx = resolveWallSegmentIndex(
    room,
    preferredWall,
    preferredWallIndex,
  );
  const orderedOptions = [
    ...wallOptions.filter((w) => w.index === primaryIdx),
    ...(allowFallbackWall
      ? wallOptions.filter((w) => w.index !== primaryIdx)
      : []),
  ];

  const minWallMargin = 8;

  for (const opt of orderedOptions) {
    const halfLimit = opt.lengthCm * 0.5 - itemWidthCm * 0.5 - minWallMargin;
    if (halfLimit < -2) continue;
    const clampedHalf = Math.max(0, halfLimit);

    const minY = lockY ? itemHeightCm * 0.5 : Math.max(22, itemHeightCm * 0.5 + 14);
    const maxY = lockY
      ? itemHeightCm * 0.5
      : Math.max(minY, room.heightCm - itemHeightCm * 0.5 - 10);
    const clampedY = Math.max(minY, Math.min(maxY, Math.round(preferredCenterYCm)));

    // Gather all existing wall-mounted items on THIS exact wall segment
    const blockers: WallRect2D[] = [];
    for (const f of existingFrames) {
      const fIdx = resolveWallSegmentIndex(room, f.wall);
      if (fIdx !== opt.index) continue;
      const w =
        f.orientation === "landscape"
          ? Math.max(f.widthCm, f.heightCm)
          : Math.min(f.widthCm, f.heightCm);
      const h =
        f.orientation === "landscape"
          ? Math.min(f.widthCm, f.heightCm)
          : Math.max(f.widthCm, f.heightCm);
      blockers.push({
        offsetXCm: f.offsetXCm,
        centerYCm: f.centerYCm,
        widthCm: w,
        heightCm: h,
      });
    }
    for (const a of existingArchitecture) {
      if (a.placement !== "wall") continue;
      const aIdx = resolveWallSegmentIndex(room, a.wall ?? "north", a.wallIndex);
      if (aIdx !== opt.index) continue;
      const y =
        a.kind === "door" || a.kind === "french-window"
          ? a.heightCm * 0.5
          : a.centerYCm;
      blockers.push({
        offsetXCm: a.offsetXCm,
        centerYCm: y,
        widthCm: a.widthCm,
        heightCm: a.heightCm,
      });
    }

    const startOffset = Math.max(
      -clampedHalf,
      Math.min(clampedHalf, Math.round(preferredOffsetXCm)),
    );

    const isFree = (offX: number, cy: number): boolean => {
      const cand: WallRect2D = {
        offsetXCm: offX,
        centerYCm: cy,
        widthCm: itemWidthCm,
        heightCm: itemHeightCm,
      };
      return blockers.every((b) => !wallRectsOverlap(cand, b, 8));
    };

    if (isFree(startOffset, clampedY)) {
      return {
        wall: opt.wallId,
        wallIndex: opt.index,
        offsetXCm: startOffset,
        centerYCm: clampedY,
      };
    }

    // Slide left/right along the wall in 10 cm increments to find the closest collision-free slot
    const yOffsets = lockY ? [0] : [0, 14, -14, 28, -28];
    for (const dy of yOffsets) {
      const testY = Math.max(minY, Math.min(maxY, clampedY + dy));
      for (let delta = 10; delta <= clampedHalf * 2 + 10; delta += 10) {
        for (const sign of [1, -1]) {
          const testX = startOffset + sign * delta;
          if (testX < -clampedHalf || testX > clampedHalf) continue;
          if (isFree(testX, testY)) {
            return {
              wall: opt.wallId,
              wallIndex: opt.index,
              offsetXCm: Math.round(testX),
              centerYCm: Math.round(testY),
            };
          }
        }
      }
    }
  }

  return null;
}

export interface DoorSwingZone {
  doorId: string;
  /** Center of door opening on the interior wall plane (cm) */
  centerXCm: number;
  centerZCm: number;
  /** Hinge pivot point on the interior wall plane (cm) */
  hingeXCm: number;
  hingeZCm: number;
  /** Unit vector along wall from hinge to latch */
  uX: number;
  uZ: number;
  /** Unit vector straight inward into the room */
  vX: number;
  vZ: number;
  /** Physical door leaf swing radius in cm */
  radiusCm: number;
  /** Wall rotation around Y axis matching buildArchitectureGroup */
  rotY: number;
}

/**
 * Computes the exact 90-degree inward opening sweep of a room door on the floor plane.
 * Hinge matches buildArchitectureGroup (left jamb in local wall space, handle on right).
 */
export function getDoorSwingZone(
  el: ArchitecturalElement,
  room: RoomConfig,
  overrideOffsetXCm?: number,
): DoorSwingZone | null {
  if (el.placement !== "wall" || el.kind !== "door") return null;

  const effectiveEl =
    typeof overrideOffsetXCm === "number"
      ? { ...el, offsetXCm: overrideOffsetXCm }
      : el;
  const opening = getWallOpeningMetrics(effectiveEl, room, WALL_THICKNESS_M);
  const segIndex =
    opening?.segmentIndex ??
    resolveWallSegmentIndex(room, effectiveEl.wall ?? "north", effectiveEl.wallIndex);
  const anchor = getWallMountAnchor(room, effectiveEl.wall ?? "north", segIndex);

  const widthCm = opening ? opening.widthM * 100 : effectiveEl.widthCm;
  const offsetXCm = opening ? opening.offsetXCm : effectiveEl.offsetXCm;
  const jambCm = 3.4;
  const radiusCm = Math.max(36, widthCm - jambCm * 2);

  const centerXCm = anchor.anchorXCm + anchor.rightX * offsetXCm;
  const centerZCm = anchor.anchorZCm + anchor.rightZ * offsetXCm;
  const hingeXCm = centerXCm - anchor.rightX * (radiusCm * 0.5);
  const hingeZCm = centerZCm - anchor.rightZ * (radiusCm * 0.5);

  return {
    doorId: el.id,
    centerXCm,
    centerZCm,
    hingeXCm,
    hingeZCm,
    uX: anchor.rightX,
    uZ: anchor.rightZ,
    vX: anchor.inwardX,
    vZ: anchor.inwardZ,
    radiusCm,
    rotY: anchor.rotY,
  };
}

interface SwingPt {
  a: number;
  b: number;
}

function clipConvexPolyHalfPlane(
  poly: SwingPt[],
  isInside: (p: SwingPt) => boolean,
  intersect: (p1: SwingPt, p2: SwingPt) => SwingPt,
): SwingPt[] {
  if (poly.length === 0) return [];
  const out: SwingPt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const currIn = isInside(curr);
    const prevIn = isInside(prev);
    if (currIn) {
      if (!prevIn) out.push(intersect(prev, curr));
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }
  }
  return out;
}

/**
 * Exact intersection test between an oriented furniture box and a door's 90-degree
 * quarter-circle opening sector on the floor plane.
 */
export function obbIntersectsDoorSwing(
  box: OrientedBox2D,
  swing: DoorSwingZone,
  toleranceCm = 1.0,
): boolean {
  const effR = Math.max(10, swing.radiusCm - toleranceCm);
  const eps = 0.5;

  // Fast bounding-circle rejection
  const boxRad = Math.hypot(box.widthCm * 0.5, box.depthCm * 0.5);
  const dCenterSq =
    (box.xCm - swing.hingeXCm) ** 2 + (box.zCm - swing.hingeZCm) ** 2;
  if (dCenterSq > (effR + boxRad) ** 2) {
    return false;
  }

  // Transform OBB corners into door hinge frame (u = along wall, v = inward)
  const corners = getObbCorners(box, 0);
  let poly: SwingPt[] = corners.map((c) => {
    const dx = c.x - swing.hingeXCm;
    const dz = c.z - swing.hingeZCm;
    return {
      a: dx * swing.uX + dz * swing.uZ,
      b: dx * swing.vX + dz * swing.vZ,
    };
  });

  // Clip against first quadrant { a >= eps, b >= eps }
  poly = clipConvexPolyHalfPlane(
    poly,
    (p) => p.a >= eps,
    (p1, p2) => {
      const t = (eps - p1.a) / (p2.a - p1.a || 1e-9);
      return { a: eps, b: p1.b + t * (p2.b - p1.b) };
    },
  );
  poly = clipConvexPolyHalfPlane(
    poly,
    (p) => p.b >= eps,
    (p1, p2) => {
      const t = (eps - p1.b) / (p2.b - p1.b || 1e-9);
      return { a: p1.a + t * (p2.a - p1.a), b: eps };
    },
  );

  if (poly.length < 3) return false;

  // Check if (eps, eps) is inside the clipped polygon
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const pi = poly[i];
    const pj = poly[j];
    const intersect =
      pi.b > eps !== pj.b > eps &&
      eps < ((pj.a - pi.a) * (eps - pi.b)) / (pj.b - pi.b + 1e-9) + pi.a;
    if (intersect) inside = !inside;
  }
  if (inside) return true;

  // Check if any edge of the clipped polygon comes within effR of the hinge (0, 0)
  const rSq = effR * effR;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    if (pointToSegmentDistanceSq(0, 0, p1.a, p1.b, p2.a, p2.b) < rSq) {
      return true;
    }
  }

  return false;
}

