import type {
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
    widthCm: Math.max(80, Math.round(maxX - minX)),
    depthCm: Math.max(80, Math.round(maxZ - minZ)),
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
  const w = Math.max(120, Math.min(1200, Math.round(widthCm)));
  const d = Math.max(120, Math.min(1200, Math.round(depthCm)));
  const hw = w / 2;
  const hd = d / 2;

  const maxCw = Math.max(40, w - 90);
  const maxCd = Math.max(40, d - 90);
  const cw = Math.max(
    40,
    Math.min(maxCw, Math.round(cutoutWidthCm ?? w * 0.36)),
  );
  const cd = Math.max(
    40,
    Math.min(maxCd, Math.round(cutoutDepthCm ?? d * 0.36)),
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
        xCm: Math.round(p.xCm),
        zCm: Math.round(p.zCm),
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
      lengthCm: Math.round(lengthCm),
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

export function getWallMountAnchor(
  room: RoomConfig,
  wall: WallId,
): WallMountAnchor {
  const segments = getRoomWallSegments(room);
  const matching = segments
    .filter((s) => s.colorWallId === wall)
    .sort((a, b) => b.lengthCm - a.lengthCm);

  if (matching.length > 0) {
    const seg = matching[0];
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
