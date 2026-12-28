import type {
  ArchitecturalElement,
  FloorPointCm,
  RoomConfig,
  RoomShapeType,
  WallId,
} from "../types/studio";

export interface RoomShapePresetSpec {
  id: RoomShapeType;
  label: string;
  hasCutout: boolean;
}

export const ROOM_SHAPE_PRESETS: RoomShapePresetSpec[] = [
  { id: "rectangle", label: "Rectángulo", hasCutout: false },
  { id: "l-ne", label: "En L (NE)", hasCutout: true },
  { id: "l-nw", label: "En L (NO)", hasCutout: true },
  { id: "l-se", label: "En L (SE)", hasCutout: true },
  { id: "l-sw", label: "En L (SO)", hasCutout: true },
  { id: "chamfer-ne", label: "Chaflán NE", hasCutout: true },
  { id: "chamfer-nw", label: "Chaflán NO", hasCutout: true },
  { id: "alcove", label: "Alcoba / T", hasCutout: true },
  { id: "custom", label: "Libre", hasCutout: false },
];

export interface PolygonBoundsCm {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  widthCm: number;
  depthCm: number;
}

export const WALL_THICKNESS_M = 0.1;

export interface WallOpeningMetrics {
  segmentIndex: number;
  widthM: number;
  heightM: number;
  s0: number;
  s1: number;
  centerS: number;
  y0: number;
  y1: number;
  centerYM: number;
  offsetXCm: number;
  minCenterS: number;
  maxCenterS: number;
}

export interface RoomWallSegment {
  index: number;
  a: FloorPointCm;
  b: FloorPointCm;
  lengthCm: number;
  tx: number;
  tz: number;
  inwardX: number;
  inwardZ: number;
  outwardX: number;
  outwardZ: number;
  isOpenCutaway: boolean;
  colorWallId: WallId;
}

/**
 * Signed area in XZ plane where +X is East (right) and +Z is South (down).
 * Positive area means clockwise order when viewed from +Y (NW -> NE -> SE -> SW).
 */
export function signedAreaXZ(points: FloorPointCm[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += p1.xCm * p2.zCm - p2.xCm * p1.zCm;
  }
  return sum * 0.5;
}

export function ensureClockwiseXZ(points: FloorPointCm[]): FloorPointCm[] {
  if (points.length < 3) return points;
  if (signedAreaXZ(points) < 0) {
    return [...points].reverse();
  }
  return points;
}

function roundCm(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computePolygonBoundsCm(
  points: FloorPointCm[],
): PolygonBoundsCm {
  if (points.length === 0) {
    return {
      minX: -200,
      maxX: 200,
      minZ: -175,
      maxZ: 175,
      widthCm: 400,
      depthCm: 350,
    };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p.xCm < minX) minX = p.xCm;
    if (p.xCm > maxX) maxX = p.xCm;
    if (p.zCm < minZ) minZ = p.zCm;
    if (p.zCm > maxZ) maxZ = p.zCm;
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    widthCm: Math.max(80, roundCm(maxX - minX)),
    depthCm: Math.max(80, roundCm(maxZ - minZ)),
  };
}

export function computePolygonAreaSqM(points: FloorPointCm[]): number {
  if (points.length < 3) return 0;
  const areaSqCm = Math.abs(signedAreaXZ(points));
  return areaSqCm / 10000;
}

export function buildPresetPolygonCm(
  shapeType: RoomShapeType,
  widthCm: number,
  depthCm: number,
  cutoutWidthCm?: number,
  cutoutDepthCm?: number,
): FloorPointCm[] {
  const w = Math.max(120, Math.min(1200, roundCm(widthCm)));
  const d = Math.max(120, Math.min(1200, roundCm(depthCm)));
  const hw = w / 2;
  const hd = d / 2;

  const maxCw = Math.max(40, w - 90);
  const maxCd = Math.max(40, d - 90);
  const cw = Math.max(
    40,
    Math.min(maxCw, roundCm(cutoutWidthCm ?? w * 0.36)),
  );
  const cd = Math.max(
    40,
    Math.min(maxCd, roundCm(cutoutDepthCm ?? d * 0.36)),
  );

  switch (shapeType) {
    case "l-ne":
      return [
        { xCm: -hw, zCm: -hd },
        { xCm: hw - cw, zCm: -hd },
        { xCm: hw - cw, zCm: -hd + cd },
        { xCm: hw, zCm: -hd + cd },
        { xCm: hw, zCm: hd },
        { xCm: -hw, zCm: hd },
      ];
    case "l-nw":
      return [
        { xCm: -hw + cw, zCm: -hd },
        { xCm: hw, zCm: -hd },
        { xCm: hw, zCm: hd },
        { xCm: -hw, zCm: hd },
        { xCm: -hw, zCm: -hd + cd },
        { xCm: -hw + cw, zCm: -hd + cd },
      ];
    case "l-se":
      return [
        { xCm: -hw, zCm: -hd },
        { xCm: hw, zCm: -hd },
        { xCm: hw, zCm: hd - cd },
        { xCm: hw - cw, zCm: hd - cd },
        { xCm: hw - cw, zCm: hd },
        { xCm: -hw, zCm: hd },
      ];
    case "l-sw":
      return [
        { xCm: -hw, zCm: -hd },
        { xCm: hw, zCm: -hd },
        { xCm: hw, zCm: hd },
        { xCm: -hw + cw, zCm: hd },
        { xCm: -hw + cw, zCm: hd - cd },
        { xCm: -hw, zCm: hd - cd },
      ];
    case "chamfer-ne":
      return [
        { xCm: -hw, zCm: -hd },
        { xCm: hw - cw, zCm: -hd },
        { xCm: hw, zCm: -hd + cd },
        { xCm: hw, zCm: hd },
        { xCm: -hw, zCm: hd },
      ];
    case "chamfer-nw":
      return [
        { xCm: -hw + cw, zCm: -hd },
        { xCm: hw, zCm: -hd },
        { xCm: hw, zCm: hd },
        { xCm: -hw, zCm: hd },
        { xCm: -hw, zCm: -hd + cd },
      ];
    case "alcove": {
      const sideCut = Math.max(30, Math.min(Math.round(cw / 2), Math.round((w - 110) / 2)));
      return [
        { xCm: -hw, zCm: -hd + cd },
        { xCm: -hw + sideCut, zCm: -hd + cd },
        { xCm: -hw + sideCut, zCm: -hd },
        { xCm: hw - sideCut, zCm: -hd },
        { xCm: hw - sideCut, zCm: -hd + cd },
        { xCm: hw, zCm: -hd + cd },
        { xCm: hw, zCm: hd },
        { xCm: -hw, zCm: hd },
      ];
    }
    case "rectangle":
    case "custom":
    default:
      return [
        { xCm: -hw, zCm: -hd },
        { xCm: hw, zCm: -hd },
        { xCm: hw, zCm: hd },
        { xCm: -hw, zCm: hd },
      ];
  }
}

export function getRoomFloorPolygonCm(room: RoomConfig): FloorPointCm[] {
  const shape = room.shapeType ?? "rectangle";
  if (
    shape === "custom" &&
    Array.isArray(room.customPolygonCm) &&
    room.customPolygonCm.length >= 3
  ) {
    const valid = room.customPolygonCm
      .filter(
        (p) =>
          p &&
          typeof p.xCm === "number" &&
          typeof p.zCm === "number" &&
          Number.isFinite(p.xCm) &&
          Number.isFinite(p.zCm),
      )
      .map((p) => ({
        xCm: roundCm(p.xCm),
        zCm: roundCm(p.zCm),
      }));
    if (valid.length >= 3 && Math.abs(signedAreaXZ(valid)) > 500) {
      return ensureClockwiseXZ(valid);
    }
  }

  return ensureClockwiseXZ(
    buildPresetPolygonCm(
      shape,
      room.widthCm,
      room.depthCm,
      room.cutoutWidthCm,
      room.cutoutDepthCm,
    ),
  );
}

export function getRoomWallSegments(room: RoomConfig): RoomWallSegment[] {
  const pts = getRoomFloorPolygonCm(room);
  const segments: RoomWallSegment[] = [];

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.xCm - a.xCm;
    const dz = b.zCm - a.zCm;
    const lengthCm = Math.hypot(dx, dz);
    if (lengthCm < 5) continue;

    const tx = dx / lengthCm;
    const tz = dz / lengthCm;
    // Clockwise in XZ (+X right, +Z down): inward normal is (-tz, tx)
    const inwardX = -tz;
    const inwardZ = tx;
    const outwardX = tz;
    const outwardZ = -tx;

    // Build all perimeter walls (including South) so the 3D room is complete from every angle
    const isOpenCutaway = false;

    let colorWallId: WallId = "north";
    if (inwardX > 0.55) {
      colorWallId = "west";
    } else if (inwardX < -0.55) {
      colorWallId = "east";
    } else if (inwardZ < -0.55) {
      colorWallId = "south";
    } else {
      colorWallId = "north";
    }

    segments.push({
      index: i,
      a,
      b,
      lengthCm: roundCm(lengthCm),
      tx,
      tz,
      inwardX,
      inwardZ,
      outwardX,
      outwardZ,
      isOpenCutaway,
      colorWallId,
    });
  }

  return segments;
}

export interface WallMountAnchor {
  anchorXCm: number;
  anchorZCm: number;
  /** Unit vector pointing visually right when facing the wall from inside the room */
  rightX: number;
  rightZ: number;
  /** Unit vector pointing inward into the room from the wall surface */
  inwardX: number;
  inwardZ: number;
  /** Y rotation in radians so local +Z faces inward and local +X faces visual right */
  rotY: number;
  spanCm: number;
}

export interface RoomWallOption {
  index: number;
  wallId: WallId;
  code: string;
  label: string;
  shortLabel: string;
  lengthCm: number;
  isInnerRecess: boolean;
  isDiagonal: boolean;
  segment: RoomWallSegment;
}

const WALL_CARDINAL_NAMES: Record<WallId, { full: string; short: string }> = {
  north: { full: "Norte", short: "N" },
  south: { full: "Sur", short: "S" },
  west: { full: "Oeste", short: "O" },
  east: { full: "Este", short: "E" },
};

export function getWallSegmentMountAnchor(
  seg: RoomWallSegment,
): WallMountAnchor {
  const anchorXCm = (seg.a.xCm + seg.b.xCm) * 0.5;
  const anchorZCm = (seg.a.zCm + seg.b.zCm) * 0.5;
  const rotY = Math.atan2(seg.inwardX, seg.inwardZ);
  // Local +X after rotation.y = rotY is (cos(rotY), 0, -sin(rotY)) = (inwardZ, 0, -inwardX)
  return {
    anchorXCm,
    anchorZCm,
    rightX: seg.inwardZ,
    rightZ: -seg.inwardX,
    inwardX: seg.inwardX,
    inwardZ: seg.inwardZ,
    rotY,
    spanCm: seg.lengthCm,
  };
}

export function resolveWallSegmentIndex(
  room: RoomConfig,
  wall: WallId,
  wallIndex?: number,
): number {
  const segments = getRoomWallSegments(room);
  if (segments.length === 0) return 0;

  if (typeof wallIndex === "number") {
    const exact =
      segments.find((s) => s.index === wallIndex) ?? segments[wallIndex];
    if (exact) return exact.index;
  }

  const matching = segments
    .filter((s) => s.colorWallId === wall)
    .sort((a, b) => b.lengthCm - a.lengthCm);
  if (matching.length > 0) {
    return matching[0].index;
  }
  return segments[0].index;
}

export function getRoomWallOptions(room: RoomConfig): RoomWallOption[] {
  const segments = getRoomWallSegments(room);
  const bounds = computePolygonBoundsCm(getRoomFloorPolygonCm(room));
  const countsByCardinal: Record<WallId, number> = {
    north: 0,
    south: 0,
    west: 0,
    east: 0,
  };
  for (const seg of segments) {
    countsByCardinal[seg.colorWallId] += 1;
  }

  const isSimpleRect =
    segments.length === 4 &&
    countsByCardinal.north === 1 &&
    countsByCardinal.south === 1 &&
    countsByCardinal.west === 1 &&
    countsByCardinal.east === 1;

  return segments.map((seg, orderIdx) => {
    const code = `P${orderIdx + 1}`;
    const isDiagonal = Math.abs(seg.tx) > 0.22 && Math.abs(seg.tz) > 0.22;
    const midX = (seg.a.xCm + seg.b.xCm) * 0.5;
    const midZ = (seg.a.zCm + seg.b.zCm) * 0.5;
    const isInnerRecess =
      !isDiagonal &&
      ((seg.colorWallId === "north" && midZ > bounds.minZ + 12) ||
        (seg.colorWallId === "south" && midZ < bounds.maxZ - 12) ||
        (seg.colorWallId === "west" && midX > bounds.minX + 12) ||
        (seg.colorWallId === "east" && midX < bounds.maxX - 12));

    const cardinal = WALL_CARDINAL_NAMES[seg.colorWallId];

    if (isSimpleRect && !isDiagonal) {
      return {
        index: seg.index,
        wallId: seg.colorWallId,
        code,
        label: cardinal.full,
        shortLabel: cardinal.short,
        lengthCm: seg.lengthCm,
        isInnerRecess: false,
        isDiagonal: false,
        segment: seg,
      };
    }

    const dirFull = isDiagonal
      ? "Chaflán"
      : isInnerRecess
        ? `${cardinal.full} int.`
        : cardinal.full;
    const dirShort = isDiagonal
      ? "Chaf."
      : isInnerRecess
        ? `${cardinal.short} int.`
        : cardinal.short;

    return {
      index: seg.index,
      wallId: seg.colorWallId,
      code,
      label: `${code} · ${dirFull}`,
      shortLabel: `${code}·${dirShort}`,
      lengthCm: seg.lengthCm,
      isInnerRecess,
      isDiagonal,
      segment: seg,
    };
  });
}

export function getWallMountAnchor(
  room: RoomConfig,
  wall: WallId,
  wallIndex?: number,
): WallMountAnchor {
  const segments = getRoomWallSegments(room);
  if (typeof wallIndex === "number") {
    const exact =
      segments.find((s) => s.index === wallIndex) ?? segments[wallIndex];
    if (exact) {
      return getWallSegmentMountAnchor(exact);
    }
  }

  const matching = segments
    .filter((s) => s.colorWallId === wall)
    .sort((a, b) => b.lengthCm - a.lengthCm);

  if (matching.length > 0) {
    return getWallSegmentMountAnchor(matching[0]);
  }

  const bounds = computePolygonBoundsCm(getRoomFloorPolygonCm(room));
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cz = (bounds.minZ + bounds.maxZ) * 0.5;

  if (wall === "south") {
    return {
      anchorXCm: cx,
      anchorZCm: bounds.maxZ,
      rightX: -1,
      rightZ: 0,
      inwardX: 0,
      inwardZ: -1,
      rotY: Math.PI,
      spanCm: bounds.widthCm,
    };
  }
  if (wall === "west") {
    return {
      anchorXCm: bounds.minX,
      anchorZCm: cz,
      rightX: 0,
      rightZ: -1,
      inwardX: 1,
      inwardZ: 0,
      rotY: Math.PI / 2,
      spanCm: bounds.depthCm,
    };
  }
  if (wall === "east") {
    return {
      anchorXCm: bounds.maxX,
      anchorZCm: cz,
      rightX: 0,
      rightZ: 1,
      inwardX: -1,
      inwardZ: 0,
      rotY: -Math.PI / 2,
      spanCm: bounds.depthCm,
    };
  }
  return {
    anchorXCm: cx,
    anchorZCm: bounds.minZ,
    rightX: 1,
    rightZ: 0,
    inwardX: 0,
    inwardZ: 1,
    rotY: 0,
    spanCm: bounds.widthCm,
  };
}

export function isPointInPolygonCm(
  xCm: number,
  zCm: number,
  polygon: FloorPointCm[],
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].xCm;
    const zi = polygon[i].zCm;
    const xj = polygon[j].xCm;
    const zj = polygon[j].zCm;

    const intersect =
      zi > zCm !== zj > zCm &&
      xCm < ((xj - xi) * (zCm - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function clampPointToPolygonCm(
  xCm: number,
  zCm: number,
  polygon: FloorPointCm[],
  marginCm = 20,
): { xCm: number; zCm: number } {
  if (polygon.length < 3) {
    return { xCm, zCm };
  }

  if (isPointInPolygonCm(xCm, zCm, polygon)) {
    return { xCm, zCm };
  }

  // Project onto the nearest polygon edge and push slightly inward
  let bestDistSq = Infinity;
  let bestX = xCm;
  let bestZ = zCm;

  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const dx = b.xCm - a.xCm;
    const dz = b.zCm - a.zCm;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-6) continue;

    const t = Math.max(
      0,
      Math.min(1, ((xCm - a.xCm) * dx + (zCm - a.zCm) * dz) / lenSq),
    );
    const px = a.xCm + t * dx;
    const pz = a.zCm + t * dz;
    const distSq = (xCm - px) ** 2 + (zCm - pz) ** 2;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      const len = Math.sqrt(lenSq);
      const inwardX = -dz / len;
      const inwardZ = dx / len;
      const nudgedX = px + inwardX * marginCm;
      const nudgedZ = pz + inwardZ * marginCm;
      if (isPointInPolygonCm(nudgedX, nudgedZ, polygon)) {
        bestX = nudgedX;
        bestZ = nudgedZ;
      } else {
        bestX = px;
        bestZ = pz;
      }
    }
  }

  return { xCm: bestX, zCm: bestZ };
}

export function getShapeDisplayLabel(room: RoomConfig): string {
  const shape = room.shapeType ?? "rectangle";
  const found = ROOM_SHAPE_PRESETS.find((p) => p.id === shape);
  return found ? found.label : "Rectángulo";
}

type RectEdgeKind = "H" | "V" | "D";

interface RectEdgeVec {
  kind: RectEdgeKind;
  vx: number;
  vz: number;
}

function distributeAxisClosure(
  edges: RectEdgeVec[],
  axis: "x" | "z",
  lockedIdx?: number,
): void {
  const getVal = (e: RectEdgeVec) => (axis === "x" ? e.vx : e.vz);
  const setVal = (e: RectEdgeVec, v: number) => {
    if (axis === "x") e.vx = v;
    else e.vz = v;
  };

  const sumAxis = () => roundCm(edges.reduce((acc, e) => acc + getVal(e), 0));
  let residual = sumAxis();
  if (Math.abs(residual) < 0.05) return;

  const minLen = 35;
  const lockedVal =
    lockedIdx !== undefined && edges[lockedIdx] ? getVal(edges[lockedIdx]) : 0;

  // Helper to absorb -residual across a pool of edge indices while keeping sign & min length
  const absorbAcross = (indices: number[]) => {
    if (Math.abs(residual) < 0.05 || indices.length === 0) return;
    const weights = indices.map((idx) => Math.max(1, Math.abs(getVal(edges[idx]))));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    if (totalWeight <= 0) return;

    let remaining = roundCm(-residual);
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const cur = getVal(edges[idx]);
      const sign = cur >= 0 ? 1 : -1;
      const desiredDelta =
        k === indices.length - 1
          ? remaining
          : roundCm((-residual * weights[k]) / totalWeight);

      // Clamp so edge does not flip sign or collapse below minLen
      const minAllowed = sign > 0 ? minLen : -1150;
      const maxAllowed = sign > 0 ? 1150 : -minLen;
      const clampedNext = roundCm(
        Math.max(minAllowed, Math.min(maxAllowed, cur + desiredDelta)),
      );
      const actualDelta = roundCm(clampedNext - cur);
      setVal(edges[idx], clampedNext);
      remaining = roundCm(remaining - actualDelta);
    }
    residual = sumAxis();
  };

  const allUnlocked = edges
    .map((e, idx) => ({ e, idx }))
    .filter(({ e, idx }) => idx !== lockedIdx && getVal(e) !== 0)
    .map(({ idx }) => idx);

  // When a specific wall was just edited, prefer adjusting opposing-direction walls first
  // so the room grows/shrinks cleanly without shifting sibling walls unnecessarily.
  if (lockedIdx !== undefined && lockedVal !== 0) {
    const lockedSign = lockedVal > 0 ? 1 : -1;
    const opposite = allUnlocked.filter(
      (idx) => (getVal(edges[idx]) > 0 ? 1 : -1) === -lockedSign,
    );
    const sameSide = allUnlocked.filter(
      (idx) => (getVal(edges[idx]) > 0 ? 1 : -1) === lockedSign,
    );
    absorbAcross(opposite);
    if (Math.abs(residual) >= 0.05) absorbAcross(sameSide);
  } else {
    // General rectification: balance across all edges moving on this axis
    const canShrink = allUnlocked.filter(
      (idx) => Math.sign(getVal(edges[idx])) === Math.sign(residual),
    );
    const canGrow = allUnlocked.filter(
      (idx) => Math.sign(getVal(edges[idx])) !== Math.sign(residual),
    );
    if (canShrink.length > 0 && canGrow.length > 0) {
      absorbAcross(allUnlocked);
    } else {
      absorbAcross(canGrow);
      if (Math.abs(residual) >= 0.05) absorbAcross(canShrink);
    }
  }

  // Final safety pass so closure error is strictly 0.0 cm
  if (Math.abs(residual) >= 0.05) {
    const fallbackIdx =
      allUnlocked.sort(
        (a, b) => Math.abs(getVal(edges[b])) - Math.abs(getVal(edges[a])),
      )[0] ?? 0;
    if (edges[fallbackIdx]) {
      setVal(edges[fallbackIdx], roundCm(getVal(edges[fallbackIdx]) - residual));
    }
  }
}

function classifyEdgesForRectification(
  pts: FloorPointCm[],
  strictOrthogonal: boolean,
): RectEdgeVec[] {
  const n = pts.length;
  const raw = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const dx = b.xCm - a.xCm;
    const dz = b.zCm - a.zCm;
    const len = Math.hypot(dx, dz);
    return { dx, dz, len };
  });

  // First pass: identify clear H/V vs potential 45° chamfer diagonals
  const baseKinds: RectEdgeKind[] = raw.map(({ dx, dz }) => {
    const adx = Math.abs(dx);
    const adz = Math.abs(dz);
    if (!strictOrthogonal && adx > 20 && adz > 20) {
      const ratio = adx / adz;
      if (ratio >= 0.72 && ratio <= 1.38) {
        return "D";
      }
    }
    return adx >= adz ? "H" : "V";
  });

  // Keep "D" only if it truly connects an H wall and a V wall (authentic chamfer corner)
  const finalKinds: RectEdgeKind[] = baseKinds.map((kind, i) => {
    if (kind !== "D") return kind;
    const prev = baseKinds[(i - 1 + n) % n];
    const next = baseKinds[(i + 1) % n];
    const connectsPerpendicular =
      (prev === "H" && next === "V") || (prev === "V" && next === "H");
    if (connectsPerpendicular) return "D";
    return Math.abs(raw[i].dx) >= Math.abs(raw[i].dz) ? "H" : "V";
  });

  return raw.map(({ dx, dz, len }, i) => {
    const kind = finalKinds[i];
    const safeLen = Math.max(40, roundCm(len));
    if (kind === "H") {
      return { kind: "H", vx: (dx >= 0 ? 1 : -1) * safeLen, vz: 0 };
    }
    if (kind === "V") {
      return { kind: "V", vx: 0, vz: (dz >= 0 ? 1 : -1) * safeLen };
    }
    return { kind: "D", vx: roundCm(dx), vz: roundCm(dz) };
  });
}

function buildCenteredPolygonFromEdges(
  edges: RectEdgeVec[],
  centerRef?: { xCm: number; zCm: number },
): FloorPointCm[] {
  const built: FloorPointCm[] = [];
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < edges.length; i++) {
    built.push({ xCm: roundCm(cx), zCm: roundCm(cz) });
    cx = roundCm(cx + edges[i].vx);
    cz = roundCm(cz + edges[i].vz);
  }

  const b = computePolygonBoundsCm(built);
  const midX = (b.minX + b.maxX) * 0.5;
  const midZ = (b.minZ + b.maxZ) * 0.5;
  const targetX = centerRef ? centerRef.xCm : 0;
  const targetZ = centerRef ? centerRef.zCm : 0;

  return ensureClockwiseXZ(
    built.map((p) => ({
      xCm: Math.max(-580, Math.min(580, roundCm(p.xCm - midX + targetX))),
      zCm: Math.max(-580, Math.min(580, roundCm(p.zCm - midZ + targetZ))),
    })),
  );
}

/**
 * Reorganizes a room polygon so its walls snap cleanly to straight 0°/90° angles
 * (preserving genuine 45° chamfer corners unless strictOrthogonal is true),
 * closes the loop with zero gap, and centers the floorplan at the origin.
 */
export function rectifyRoomPolygonCm(
  points: FloorPointCm[],
  strictOrthogonal = false,
): FloorPointCm[] {
  if (points.length < 4) return ensureClockwiseXZ(points);
  const clockwise = ensureClockwiseXZ(points);
  const edges = classifyEdgesForRectification(clockwise, strictOrthogonal);

  distributeAxisClosure(edges, "x");
  distributeAxisClosure(edges, "z");

  const result = buildCenteredPolygonFromEdges(edges, { xCm: 0, zCm: 0 });
  if (Math.abs(signedAreaXZ(result)) < 500) {
    return clockwise;
  }
  return result;
}

/**
 * Sets a specific wall segment to `targetLenCm` and immediately rectifies the room
 * so all orthogonal walls stay crisp and straight (90°) while keeping the edited wall exact.
 */
export function updatePolygonWallLengthRectified(
  points: FloorPointCm[],
  wallIndex: number,
  targetLenCm: number,
): FloorPointCm[] {
  const clockwise = ensureClockwiseXZ(points);
  if (clockwise.length < 4 || wallIndex < 0 || wallIndex >= clockwise.length) {
    return clockwise;
  }

  const clampedLen = Math.max(40, Math.min(1150, roundCm(targetLenCm)));
  const edges = classifyEdgesForRectification(clockwise, false);
  const targetEdge = edges[wallIndex];
  if (!targetEdge) return clockwise;

  if (targetEdge.kind === "H") {
    targetEdge.vx = (targetEdge.vx >= 0 ? 1 : -1) * clampedLen;
    targetEdge.vz = 0;
  } else if (targetEdge.kind === "V") {
    targetEdge.vx = 0;
    targetEdge.vz = (targetEdge.vz >= 0 ? 1 : -1) * clampedLen;
  } else {
    const curLen = Math.max(1, Math.hypot(targetEdge.vx, targetEdge.vz));
    targetEdge.vx = roundCm((targetEdge.vx / curLen) * clampedLen);
    targetEdge.vz = roundCm((targetEdge.vz / curLen) * clampedLen);
  }

  distributeAxisClosure(edges, "x", wallIndex);
  distributeAxisClosure(edges, "z", wallIndex);

  const result = buildCenteredPolygonFromEdges(edges, { xCm: 0, zCm: 0 });
  if (Math.abs(signedAreaXZ(result)) < 500) {
    return clockwise;
  }
  return result;
}

export function isRecessedWallOpening(el: ArchitecturalElement): boolean {
  return (
    el.placement === "wall" &&
    (el.kind === "window" || el.kind === "french-window" || el.kind === "door")
  );
}

/**
 * Computes the exact miter-safe opening rectangle along its host wall segment in meters,
 * guaranteed to match both the carved wall opening in StudioViewport and the embedded
 * door/window assembly in proceduralModels.ts.
 */
export function getWallOpeningMetrics(
  el: ArchitecturalElement,
  room: RoomConfig,
  wallThicknessM = WALL_THICKNESS_M,
): WallOpeningMetrics | null {
  if (!isRecessedWallOpening(el)) return null;
  const segments = getRoomWallSegments(room);
  const segCount = segments.length;
  if (segCount === 0) return null;

  const segIndex = resolveWallSegmentIndex(
    room,
    el.wall ?? "north",
    el.wallIndex,
  );
  const posInArr = segments.findIndex((s) => s.index === segIndex);
  const idx = posInArr >= 0 ? posInArr : 0;
  const seg = segments[idx];
  const prev = segments[(idx - 1 + segCount) % segCount];
  const next = segments[(idx + 1) % segCount];

  const cmToM = 0.01;
  const L = seg.lengthCm * cmToM;
  const rh = room.heightCm * cmToM;

  // Compute outer miter projection along segment tangent so openings never pierce a concave corner miter
  const calcMiterProj = (
    outA_x: number,
    outA_z: number,
    outB_x: number,
    outB_z: number,
  ): number => {
    const bx = outA_x + outB_x;
    const bz = outA_z + outB_z;
    const denom = Math.max(0.25, 1 + outA_x * outB_x + outA_z * outB_z);
    const scale = Math.min(wallThicknessM / denom, wallThicknessM * 3);
    return (bx * scale) * seg.tx + (bz * scale) * seg.tz;
  };

  const qStartS = calcMiterProj(
    prev.outwardX,
    prev.outwardZ,
    seg.outwardX,
    seg.outwardZ,
  );
  const qEndS =
    L +
    calcMiterProj(
      seg.outwardX,
      seg.outwardZ,
      next.outwardX,
      next.outwardZ,
    );

  const minS = Math.max(0.04, qStartS + 0.02);
  const maxS = Math.min(L - 0.04, qEndS - 0.02);
  const usableSpan = maxS - minS;
  if (usableSpan < 0.24) return null;

  const widthM = Math.max(0.2, Math.min(usableSpan, el.widthCm * cmToM));
  const maxHeightM = Math.max(0.24, rh - 0.04);
  const heightM = Math.max(0.2, Math.min(maxHeightM, el.heightCm * cmToM));

  const minCenterS = minS + widthM * 0.5;
  const maxCenterS = maxS - widthM * 0.5;
  const rawCenterS = L * 0.5 + el.offsetXCm * cmToM;
  const centerS = Math.max(minCenterS, Math.min(maxCenterS, rawCenterS));

  const floorAnchored = el.kind === "door" || el.kind === "french-window";
  let y0: number;
  let y1: number;
  if (floorAnchored) {
    y0 = 0;
    y1 = heightM;
  } else {
    const rawY0 = el.centerYCm * cmToM - heightM * 0.5;
    y0 = Math.max(0.05, Math.min(rh - 0.04 - heightM, rawY0));
    y1 = y0 + heightM;
  }

  return {
    segmentIndex: seg.index,
    widthM,
    heightM,
    s0: centerS - widthM * 0.5,
    s1: centerS + widthM * 0.5,
    centerS,
    y0,
    y1,
    centerYM: (y0 + y1) * 0.5,
    offsetXCm: (centerS - L * 0.5) / cmToM,
    minCenterS,
    maxCenterS,
  };
}


