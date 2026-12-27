import { useMemo, useRef, useState } from "react";
import { Check, Copy, Crosshair, Grid2x2, Trash2 } from "lucide-react";
import type {
  BaseboardStyle,
  FloorPointCm,
  LightingPreset,
  RoomConfig,
  RoomShapeType,
  WallId,
} from "../types/studio";
import {
  ROOM_SHAPE_PRESETS,
  buildPresetPolygonCm,
  computePolygonAreaSqM,
  computePolygonBoundsCm,
  getRoomFloorPolygonCm,
  getRoomWallSegments,
  rectifyRoomPolygonCm,
  updatePolygonWallLengthRectified,
  type RoomWallSegment,
} from "../utils/roomGeometry";

interface RoomDimensionsPanelProps {
  roomName: string;
  room: RoomConfig;
  canDeleteRoom: boolean;
  onRenameRoom: (name: string) => void;
  onUpdateRoom: (patch: Partial<RoomConfig>) => void;
  onDuplicateRoom: () => void;
  onDeleteRoom: () => void;
  onClose: () => void;
}

const SVG_W = 340;
const SVG_H = 240;
const SVG_PAD = 34;

const WALL_DIRECTION_LABEL: Record<WallId, string> = {
  north: "Norte",
  south: "Sur",
  west: "Oeste",
  east: "Este",
};

type LWallRole = "totalW" | "totalD" | "shortW" | "shortD" | "cutW" | "cutD";

const L_SHAPE_WALL_ROLES: Partial<Record<RoomShapeType, LWallRole[]>> = {
  "l-ne": ["shortW", "cutD", "cutW", "shortD", "totalW", "totalD"],
  "l-nw": ["shortW", "totalD", "totalW", "shortD", "cutW", "cutD"],
  "l-se": ["totalW", "shortD", "cutW", "cutD", "shortW", "totalD"],
  "l-sw": ["totalW", "totalD", "shortW", "cutD", "cutW", "shortD"],
};

function getWallDescriptiveLabel(seg: RoomWallSegment, idx: number): string {
  const isDiagonal =
    Math.abs(seg.tx) > 0.2 && Math.abs(seg.tz) > 0.2;
  if (isDiagonal) {
    return `P${idx + 1} · Chaflán`;
  }
  return `P${idx + 1} · ${WALL_DIRECTION_LABEL[seg.colorWallId]}`;
}

export function RoomDimensionsPanel({
  roomName,
  room,
  canDeleteRoom,
  onRenameRoom,
  onUpdateRoom,
  onDuplicateRoom,
  onDeleteRoom,
  onClose,
}: RoomDimensionsPanelProps) {
  const [selectedVertexIdx, setSelectedVertexIdx] = useState<number | null>(
    null,
  );
  const [selectedWallIdx, setSelectedWallIdx] = useState<number | null>(null);
  const [hoveredWallIdx, setHoveredWallIdx] = useState<number | null>(null);
  const [wallDraft, setWallDraft] = useState<{
    index: number;
    value: string;
  } | null>(null);
  const [rectifiedNotice, setRectifiedNotice] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const wallInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const rectifiedTimerRef = useRef<number | null>(null);
  const lockedFrameRef = useRef<{
    minX: number;
    minZ: number;
    scale: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const shapeType: RoomShapeType = room.shapeType ?? "rectangle";
  const polygon = useMemo(() => getRoomFloorPolygonCm(room), [room]);
  const segments = useMemo(() => getRoomWallSegments(room), [room]);
  const bounds = useMemo(() => computePolygonBoundsCm(polygon), [polygon]);
  const areaSqM = useMemo(() => computePolygonAreaSqM(polygon), [polygon]);

  const activePreset = useMemo(
    () =>
      ROOM_SHAPE_PRESETS.find((p) => p.id === shapeType) ??
      ROOM_SHAPE_PRESETS[0],
    [shapeType],
  );

  // Compute SVG transform (locked while dragging so vertices stay glued to pointer)
  const liveFrame = useMemo(() => {
    const padCm = 68;
    const spanX = Math.max(220, bounds.widthCm + padCm * 2);
    const spanZ = Math.max(220, bounds.depthCm + padCm * 2);
    const scale = Math.min(
      (SVG_W - SVG_PAD * 2) / spanX,
      (SVG_H - SVG_PAD * 2) / spanZ,
    );
    const midX = (bounds.minX + bounds.maxX) * 0.5;
    const midZ = (bounds.minZ + bounds.maxZ) * 0.5;
    return {
      minX: midX - spanX * 0.5,
      minZ: midZ - spanZ * 0.5,
      scale,
      offsetX: SVG_W * 0.5 - midX * scale,
      offsetY: SVG_H * 0.5 - midZ * scale,
    };
  }, [bounds]);

  const frame =
    draggingIdx !== null && lockedFrameRef.current
      ? lockedFrameRef.current
      : liveFrame;

  const toSvg = (xCm: number, zCm: number) => ({
    x: xCm * frame.scale + frame.offsetX,
    y: zCm * frame.scale + frame.offsetY,
  });

  const commitCustomPolygon = (nextPoints: FloorPointCm[]) => {
    const nextBounds = computePolygonBoundsCm(nextPoints);
    onUpdateRoom({
      shapeType: "custom",
      customPolygonCm: nextPoints,
      widthCm: Math.max(120, Math.min(1200, nextBounds.widthCm)),
      depthCm: Math.max(120, Math.min(1200, nextBounds.depthCm)),
    });
  };

  const handleSelectShape = (nextShape: RoomShapeType) => {
    setSelectedVertexIdx(null);
    setSelectedWallIdx(null);
    setWallDraft(null);
    if (nextShape === "custom") {
      const basePoly = getRoomFloorPolygonCm(room);
      onUpdateRoom({
        shapeType: "custom",
        customPolygonCm: basePoly,
      });
      return;
    }

    const defaultCw =
      room.cutoutWidthCm ?? Math.round(room.widthCm * 0.36);
    const defaultCd =
      room.cutoutDepthCm ?? Math.round(room.depthCm * 0.36);

    onUpdateRoom({
      shapeType: nextShape,
      cutoutWidthCm: defaultCw,
      cutoutDepthCm: defaultCd,
      customPolygonCm: undefined,
    });
  };

  const handleScaleDimension = (axis: "width" | "depth", rawValue: number) => {
    const nextVal = Math.max(120, Math.min(1200, Math.round(rawValue) || 350));
    if (shapeType === "custom" && polygon.length >= 3) {
      const currentSpan = axis === "width" ? bounds.widthCm : bounds.depthCm;
      if (currentSpan < 10) return;
      const ratio = nextVal / currentSpan;
      const centerX = (bounds.minX + bounds.maxX) * 0.5;
      const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;
      const scaled = polygon.map((p) => ({
        xCm:
          axis === "width"
            ? Math.round((p.xCm - centerX) * ratio + centerX)
            : p.xCm,
        zCm:
          axis === "depth"
            ? Math.round((p.zCm - centerZ) * ratio + centerZ)
            : p.zCm,
      }));
      commitCustomPolygon(scaled);
      return;
    }

    if (axis === "width") {
      const maxCw = Math.max(40, nextVal - 90);
      onUpdateRoom({
        widthCm: nextVal,
        cutoutWidthCm: room.cutoutWidthCm
          ? Math.min(room.cutoutWidthCm, maxCw)
          : undefined,
      });
    } else {
      const maxCd = Math.max(40, nextVal - 90);
      onUpdateRoom({
        depthCm: nextVal,
        cutoutDepthCm: room.cutoutDepthCm
          ? Math.min(room.cutoutDepthCm, maxCd)
          : undefined,
      });
    }
  };

  /**
   * Update the exact length (in cm) of an individual perimeter wall.
   * Preserves crisp 90° geometry for rectangles and L-shaped rooms, and adjusts
   * the endpoint along the wall vector for chamfers, alcoves, and custom polygons.
   */
  const handleSetWallLength = (segIdx: number, rawCm: number) => {
    const seg = segments[segIdx];
    if (!seg || !Number.isFinite(rawCm)) return;

    const targetLen = Math.max(40, Math.min(1200, Math.round(rawCm)));
    if (targetLen === seg.lengthCm) return;

    // 1. Rectangle: editing North/South updates width, East/West updates depth
    if (shapeType === "rectangle") {
      if (seg.colorWallId === "north" || seg.colorWallId === "south") {
        onUpdateRoom({ widthCm: Math.max(120, Math.min(1200, targetLen)) });
      } else {
        onUpdateRoom({ depthCm: Math.max(120, Math.min(1200, targetLen)) });
      }
      return;
    }

    // 2. L-shaped presets: map each of the 6 walls cleanly to its exact orthogonal role
    const lRoles = L_SHAPE_WALL_ROLES[shapeType];
    if (lRoles && lRoles.length === segments.length) {
      const role = lRoles[segIdx];
      const curW = room.widthCm;
      const curD = room.depthCm;
      const curCw = Math.max(
        40,
        Math.min(curW - 90, Math.round(room.cutoutWidthCm ?? curW * 0.36)),
      );
      const curCd = Math.max(
        40,
        Math.min(curD - 90, Math.round(room.cutoutDepthCm ?? curD * 0.36)),
      );

      if (role === "totalW") {
        const nextW = Math.max(130, Math.min(1200, targetLen));
        onUpdateRoom({
          widthCm: nextW,
          cutoutWidthCm: Math.max(40, Math.min(curCw, nextW - 90)),
        });
        return;
      }
      if (role === "totalD") {
        const nextD = Math.max(130, Math.min(1200, targetLen));
        onUpdateRoom({
          depthCm: nextD,
          cutoutDepthCm: Math.max(40, Math.min(curCd, nextD - 90)),
        });
        return;
      }
      if (role === "cutW") {
        const nextCw = Math.max(40, Math.min(1100, targetLen));
        const nextW = Math.max(curW, nextCw + 90);
        onUpdateRoom({
          widthCm: Math.min(1200, nextW),
          cutoutWidthCm: Math.min(nextCw, Math.min(1200, nextW) - 90),
        });
        return;
      }
      if (role === "cutD") {
        const nextCd = Math.max(40, Math.min(1100, targetLen));
        const nextD = Math.max(curD, nextCd + 90);
        onUpdateRoom({
          depthCm: Math.min(1200, nextD),
          cutoutDepthCm: Math.min(nextCd, Math.min(1200, nextD) - 90),
        });
        return;
      }
      if (role === "shortW") {
        const nextShortW = Math.max(90, Math.min(1150, targetLen));
        if (nextShortW <= curW - 40) {
          onUpdateRoom({ cutoutWidthCm: curW - nextShortW });
        } else {
          const nextW = Math.min(1200, nextShortW + curCw);
          onUpdateRoom({
            widthCm: nextW,
            cutoutWidthCm: Math.max(40, nextW - nextShortW),
          });
        }
        return;
      }
      if (role === "shortD") {
        const nextShortD = Math.max(90, Math.min(1150, targetLen));
        if (nextShortD <= curD - 40) {
          onUpdateRoom({ cutoutDepthCm: curD - nextShortD });
        } else {
          const nextD = Math.min(1200, nextShortD + curCd);
          onUpdateRoom({
            depthCm: nextD,
            cutoutDepthCm: Math.max(40, nextD - nextShortD),
          });
        }
        return;
      }
    }

    // 3. Custom, chamfer, or alcove: set exact wall length and automatically rectify
    // all remaining walls so the room stays crisp, closed, and orthogonal (90°).
    const nextPoly = updatePolygonWallLengthRectified(
      polygon,
      seg.index,
      targetLen,
    );
    commitCustomPolygon(nextPoly);
  };

  const handleRectifyRoom = () => {
    setSelectedVertexIdx(null);
    setWallDraft(null);
    if (shapeType === "custom") {
      const straightened = rectifyRoomPolygonCm(polygon, true);
      commitCustomPolygon(straightened);
    } else {
      // Presets are already orthogonal; ensure clean rounded whole-cm dimensions
      onUpdateRoom({
        widthCm: Math.round(room.widthCm),
        depthCm: Math.round(room.depthCm),
        cutoutWidthCm:
          room.cutoutWidthCm !== undefined
            ? Math.round(room.cutoutWidthCm)
            : undefined,
        cutoutDepthCm:
          room.cutoutDepthCm !== undefined
            ? Math.round(room.cutoutDepthCm)
            : undefined,
      });
    }
    setRectifiedNotice(true);
    if (rectifiedTimerRef.current !== null) {
      window.clearTimeout(rectifiedTimerRef.current);
    }
    rectifiedTimerRef.current = window.setTimeout(() => {
      setRectifiedNotice(false);
    }, 1600);
  };

  const commitWallDraft = (segIdx: number) => {
    if (!wallDraft || wallDraft.index !== segIdx) return;
    const parsed = Number(wallDraft.value);
    setWallDraft(null);
    if (Number.isFinite(parsed) && parsed >= 40) {
      handleSetWallLength(segIdx, parsed);
    }
  };

  const handleInsertVertex = (edgeIndex: number) => {
    const base = [...polygon];
    const a = base[edgeIndex];
    const b = base[(edgeIndex + 1) % base.length];
    const mid: FloorPointCm = {
      xCm: Math.round((a.xCm + b.xCm) * 0.5),
      zCm: Math.round((a.zCm + b.zCm) * 0.5),
    };
    const next = [
      ...base.slice(0, edgeIndex + 1),
      mid,
      ...base.slice(edgeIndex + 1),
    ];
    commitCustomPolygon(next);
    setSelectedVertexIdx(edgeIndex + 1);
  };

  const handleDeleteVertex = (vertexIdx: number) => {
    if (polygon.length <= 3) return;
    const next = polygon.filter((_, idx) => idx !== vertexIdx);
    commitCustomPolygon(next);
    setSelectedVertexIdx(null);
  };

  const handleRecenterCustomPolygon = () => {
    const cx = (bounds.minX + bounds.maxX) * 0.5;
    const cz = (bounds.minZ + bounds.maxZ) * 0.5;
    const centered = polygon.map((p) => ({
      xCm: Math.round(p.xCm - cx),
      zCm: Math.round(p.zCm - cz),
    }));
    commitCustomPolygon(centered);
  };

  const handleVertexPointerDown = (
    e: React.PointerEvent<SVGElement>,
    idx: number,
  ) => {
    e.stopPropagation();
    setSelectedVertexIdx(idx);
    setSelectedWallIdx(null);
    setDraggingIdx(idx);
    lockedFrameRef.current = liveFrame;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H;

    const activeFrame = lockedFrameRef.current ?? liveFrame;
    const step = e.shiftKey ? 1 : 5;
    const rawXCm = (svgX - activeFrame.offsetX) / activeFrame.scale;
    const rawZCm = (svgY - activeFrame.offsetY) / activeFrame.scale;

    const snappedX = Math.max(
      -550,
      Math.min(550, Math.round(rawXCm / step) * step),
    );
    const snappedZ = Math.max(
      -550,
      Math.min(550, Math.round(rawZCm / step) * step),
    );

    const next = polygon.map((pt, idx) =>
      idx === draggingIdx ? { xCm: snappedX, zCm: snappedZ } : pt,
    );
    commitCustomPolygon(next);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    setDraggingIdx(null);
    lockedFrameRef.current = null;
    try {
      if (svgRef.current?.hasPointerCapture(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const focusWallInput = (segIdx: number) => {
    setSelectedWallIdx(segIdx);
    setSelectedVertexIdx(null);
    const el = wallInputRefs.current[segIdx];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const selectedVertex =
    selectedVertexIdx !== null ? polygon[selectedVertexIdx] ?? null : null;

  const cutoutWidthVal =
    room.cutoutWidthCm ?? Math.round(room.widthCm * 0.36);
  const cutoutDepthVal =
    room.cutoutDepthCm ?? Math.round(room.depthCm * 0.36);

  const svgPolyPoints = polygon
    .map((p) => {
      const s = toSvg(p.xCm, p.zCm);
      return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
    })
    .join(" ");

  const activeHighlightWall = hoveredWallIdx ?? selectedWallIdx;

  return (
    <div className="bg-[#f6f3ec] border border-[#dfd9cd] px-3 py-3 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_348px] gap-4 items-start">
        {/* Left column: Room name, general dimensions, shapes, per-wall lengths, finishes */}
        <div className="space-y-3 min-w-0">
          {/* Row 1: Name + General Bounding Dimensions + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Nombre de habitación"
                value={roomName}
                onChange={(e) => onRenameRoom(e.target.value)}
                className="bg-white border border-[#cfc8ba] px-2.5 py-1.5 text-xs font-medium text-[#1c1b18] w-36 sm:w-40"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5d574e]">
                Ancho total
                <input
                  type="number"
                  min={120}
                  max={1200}
                  step={1}
                  value={room.widthCm}
                  onChange={(e) =>
                    handleScaleDimension("width", Number(e.target.value))
                  }
                  className="w-16 bg-white border border-[#cfc8ba] px-2 py-1 text-xs font-mono tabular-nums text-[#1c1b18]"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5d574e]">
                Fondo total
                <input
                  type="number"
                  min={120}
                  max={1200}
                  step={1}
                  value={room.depthCm}
                  onChange={(e) =>
                    handleScaleDimension("depth", Number(e.target.value))
                  }
                  className="w-16 bg-white border border-[#cfc8ba] px-2 py-1 text-xs font-mono tabular-nums text-[#1c1b18]"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5d574e]">
                Alto
                <input
                  type="number"
                  min={190}
                  max={450}
                  step={1}
                  value={room.heightCm}
                  onChange={(e) =>
                    onUpdateRoom({
                      heightCm: Math.max(
                        190,
                        Math.min(450, Math.round(Number(e.target.value)) || 260),
                      ),
                    })
                  }
                  className="w-15 bg-white border border-[#cfc8ba] px-2 py-1 text-xs font-mono tabular-nums text-[#1c1b18]"
                />
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onDuplicateRoom}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] cursor-pointer"
                title="Duplicar habitación"
              >
                <Copy className="w-3 h-3" />
                Duplicar
              </button>
              {canDeleteRoom && (
                <button
                  type="button"
                  onClick={onDeleteRoom}
                  className="inline-flex items-center px-2 py-1.5 text-xs border border-[#d8b8b3] bg-white text-[#943225] hover:bg-[#fbefed] cursor-pointer"
                  title="Borrar habitación"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>

          {/* Row 2: Floor Shape Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#5d574e]">
              <span className="font-medium text-[#1c1b18]">
                Forma de la habitación
              </span>
              <span className="font-mono tabular-nums text-[#1c1b18] font-medium whitespace-nowrap shrink-0">
                {areaSqM.toFixed(1)} m² · {segments.length} paredes
              </span>
            </div>
            <div className="flex sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
              {ROOM_SHAPE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectShape(preset.id)}
                  className={`px-2.5 py-1 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                    shapeType === preset.id
                      ? "bg-[#1c1b18] text-white border-[#1c1b18] font-medium"
                      : "bg-white text-[#4c4841] border-[#cfc8ba] hover:border-[#1c1b18]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 3: Individual Per-Wall Measurements Grid */}
          <div className="bg-white border border-[#dfd9cd] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-[#1c1b18] whitespace-nowrap">
                  Medidas de cada pared (cm)
                </span>
                <span className="text-[#756e62] hidden sm:inline truncate">
                  Al editar, las paredes se enderezan automáticamente a 90°
                </span>
              </div>

              <button
                type="button"
                onClick={handleRectifyRoom}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  rectifiedNotice
                    ? "border-[#2d6a4f] bg-[#e9f5ee] text-[#2d6a4f]"
                    : "border-[#cfc8ba] bg-[#faf8f4] text-[#1c1b18] hover:border-[#1c1b18] hover:bg-[#efece5]"
                }`}
                title="Reorganizar y enderezar todas las paredes a ángulos rectos (90°) centrando la planta"
              >
                {rectifiedNotice ? (
                  <>
                    <Check className="w-3 h-3" />
                    Planta recta
                  </>
                ) : (
                  <>
                    <Grid2x2 className="w-3 h-3" />
                    Reorganizar (90°)
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {segments.map((seg, idx) => {
                const isActive = activeHighlightWall === idx;
                const isEditing = wallDraft?.index === idx;
                const displayVal = isEditing
                  ? wallDraft.value
                  : String(seg.lengthCm);
                const isDirty =
                  isEditing &&
                  Number(wallDraft.value) !== seg.lengthCm &&
                  Number(wallDraft.value) >= 40;

                return (
                  <div
                    key={`wall-input-${idx}`}
                    onMouseEnter={() => setHoveredWallIdx(idx)}
                    onMouseLeave={() =>
                      setHoveredWallIdx((prev) => (prev === idx ? null : prev))
                    }
                    className={`flex items-center justify-between gap-1.5 px-2 py-1.5 border transition-colors ${
                      isActive
                        ? "border-[#2d6a4f] bg-[#f2f7f4]"
                        : "border-[#e4dfd5] bg-[#faf9f6]"
                    }`}
                  >
                    <span
                      className={`text-[11px] font-medium truncate ${
                        isActive ? "text-[#2d6a4f]" : "text-[#4c4841]"
                      }`}
                    >
                      {getWallDescriptiveLabel(seg, idx)}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        ref={(el) => {
                          wallInputRefs.current[idx] = el;
                        }}
                        type="number"
                        min={40}
                        max={1200}
                        step={1}
                        aria-label={`Longitud ${getWallDescriptiveLabel(seg, idx)} en cm`}
                        value={displayVal}
                        onFocus={() => {
                          setSelectedWallIdx(idx);
                          setSelectedVertexIdx(null);
                          setWallDraft({
                            index: idx,
                            value: String(seg.lengthCm),
                          });
                        }}
                        onChange={(e) => {
                          setWallDraft({ index: idx, value: e.target.value });
                        }}
                        onBlur={() => commitWallDraft(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitWallDraft(idx);
                            e.currentTarget.blur();
                          } else if (e.key === "Escape") {
                            setWallDraft(null);
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-16 bg-white border border-[#cfc8ba] focus:border-[#2d6a4f] focus:outline-none px-1.5 py-1 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
                      />
                      {isDirty ? (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            commitWallDraft(idx);
                          }}
                          className="p-1 bg-[#2d6a4f] text-white hover:bg-[#23543e] cursor-pointer"
                          title="Aplicar medida"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#756e62]">cm</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Cutout quick fields for presets with cutout OR Custom vertex editor */}
            {activePreset.hasCutout && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#ece7de] text-[11px] text-[#5d574e]">
                <span className="font-medium text-[#1c1b18]">
                  Recorte rápido:
                </span>
                <label className="inline-flex items-center gap-1.5">
                  Ancho recorte
                  <input
                    type="number"
                    min={40}
                    max={Math.max(40, room.widthCm - 90)}
                    step={1}
                    value={cutoutWidthVal}
                    onChange={(e) =>
                      onUpdateRoom({
                        cutoutWidthCm: Math.max(
                          40,
                          Math.min(
                            room.widthCm - 90,
                            Math.round(Number(e.target.value)) || 120,
                          ),
                        ),
                      })
                    }
                    className="w-16 bg-[#faf8f4] border border-[#cfc8ba] px-1.5 py-0.5 text-xs font-mono tabular-nums text-[#1c1b18]"
                  />
                  <span>cm</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  Fondo recorte
                  <input
                    type="number"
                    min={40}
                    max={Math.max(40, room.depthCm - 90)}
                    step={1}
                    value={cutoutDepthVal}
                    onChange={(e) =>
                      onUpdateRoom({
                        cutoutDepthCm: Math.max(
                          40,
                          Math.min(
                            room.depthCm - 90,
                            Math.round(Number(e.target.value)) || 120,
                          ),
                        ),
                      })
                    }
                    className="w-16 bg-[#faf8f4] border border-[#cfc8ba] px-1.5 py-0.5 text-xs font-mono tabular-nums text-[#1c1b18]"
                  />
                  <span>cm</span>
                </label>
              </div>
            )}

            {shapeType === "custom" && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ece7de] text-[11px] text-[#5d574e]">
                {selectedVertex && selectedVertexIdx !== null ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#2d6a4f]">
                      Esquina #{selectedVertexIdx + 1}
                    </span>
                    <label className="inline-flex items-center gap-1">
                      X
                      <input
                        type="number"
                        min={-550}
                        max={550}
                        step={1}
                        value={selectedVertex.xCm}
                        onChange={(e) => {
                          const val = Math.max(
                            -550,
                            Math.min(
                              550,
                              Math.round(Number(e.target.value)) || 0,
                            ),
                          );
                          commitCustomPolygon(
                            polygon.map((p, idx) =>
                              idx === selectedVertexIdx ? { ...p, xCm: val } : p,
                            ),
                          );
                        }}
                        className="w-16 bg-[#faf8f4] border border-[#cfc8ba] px-1.5 py-0.5 text-xs font-mono tabular-nums text-[#1c1b18]"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1">
                      Z
                      <input
                        type="number"
                        min={-550}
                        max={550}
                        step={1}
                        value={selectedVertex.zCm}
                        onChange={(e) => {
                          const val = Math.max(
                            -550,
                            Math.min(
                              550,
                              Math.round(Number(e.target.value)) || 0,
                            ),
                          );
                          commitCustomPolygon(
                            polygon.map((p, idx) =>
                              idx === selectedVertexIdx ? { ...p, zCm: val } : p,
                            ),
                          );
                        }}
                        className="w-16 bg-[#faf8f4] border border-[#cfc8ba] px-1.5 py-0.5 text-xs font-mono tabular-nums text-[#1c1b18]"
                      />
                    </label>
                    {polygon.length > 3 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteVertex(selectedVertexIdx)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#d8b8b3] text-[#943225] hover:bg-[#fbefed] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Quitar
                      </button>
                    )}
                  </div>
                ) : (
                  <span>
                    Arrastra esquinas en el plano o pulsa <strong>+</strong> en
                    una pared para añadir un ángulo.
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRecenterCustomPolygon}
                    className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#cfc8ba] bg-[#faf8f4] text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap cursor-pointer"
                    title="Centrar el polígono en el origen"
                  >
                    <Crosshair className="w-3 h-3" />
                    Centrar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitCustomPolygon(
                        buildPresetPolygonCm(
                          "rectangle",
                          room.widthCm,
                          room.depthCm,
                        ),
                      );
                      setSelectedVertexIdx(null);
                    }}
                    className="px-2 py-0.5 border border-[#cfc8ba] bg-[#faf8f4] text-[#5d574e] hover:text-[#1c1b18] whitespace-nowrap cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Row 4: Baseboards + Lighting */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#e5dfd3] text-[11px] text-[#5d574e]">
            <div className="flex items-center gap-1.5">
              <span>Rodapié:</span>
              {(
                [
                  { id: "white", label: "Blanco" },
                  { id: "oak", label: "Roble" },
                  { id: "none", label: "Sin" },
                ] as Array<{ id: BaseboardStyle; label: string }>
              ).map((bb) => (
                <button
                  key={bb.id}
                  type="button"
                  onClick={() => onUpdateRoom({ baseboardStyle: bb.id })}
                  className={`px-2.5 py-1 text-[11px] border whitespace-nowrap cursor-pointer ${
                    room.baseboardStyle === bb.id
                      ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                      : "bg-white text-[#5d574e] border-[#cfc8ba]"
                  }`}
                >
                  {bb.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span>Luz:</span>
              {(
                [
                  { id: "day", label: "Día" },
                  { id: "warm", label: "Cálida" },
                  { id: "evening", label: "Tarde" },
                ] as Array<{ id: LightingPreset; label: string }>
              ).map((lt) => (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() => onUpdateRoom({ lightingPreset: lt.id })}
                  className={`px-2.5 py-1 text-[11px] border whitespace-nowrap cursor-pointer ${
                    room.lightingPreset === lt.id
                      ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                      : "bg-white text-[#5d574e] border-[#cfc8ba]"
                  }`}
                >
                  {lt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: Enlarged Interactive 2D Blueprint Editor */}
        <div className="space-y-1.5">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            className="w-full h-[228px] sm:h-[248px] bg-white border border-[#cfc8ba] select-none touch-none"
            aria-label="Editor interactivo de planta 2D"
          >
            {/* Subtle architectural background grid */}
            <defs>
              <pattern
                id="blueprint-grid"
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 20 0 L 0 0 0 20"
                  fill="none"
                  stroke="#f1ede5"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width={SVG_W} height={SVG_H} fill="url(#blueprint-grid)" />

            {/* Subtle N / S / O / E room compass orientation labels */}
            <text
              x={SVG_W / 2}
              y={12}
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#9a9285"
              className="pointer-events-none"
            >
              N
            </text>
            <text
              x={SVG_W / 2}
              y={SVG_H - 5}
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#9a9285"
              className="pointer-events-none"
            >
              S
            </text>
            <text
              x={10}
              y={SVG_H / 2 + 3}
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#9a9285"
              className="pointer-events-none"
            >
              O
            </text>
            <text
              x={SVG_W - 10}
              y={SVG_H / 2 + 3}
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#9a9285"
              className="pointer-events-none"
            >
              E
            </text>

            {/* Floor polygon fill */}
            <polygon points={svgPolyPoints} fill="#f4efe5" stroke="none" />

            {/* Wall segments with clickable hitboxes, P1..Pn labels, live cm measurements & + split buttons */}
            {segments.map((seg, idx) => {
              const pA = toSvg(seg.a.xCm, seg.a.zCm);
              const pB = toSvg(seg.b.xCm, seg.b.zCm);
              const midX = (pA.x + pB.x) * 0.5;
              const midY = (pA.y + pB.y) * 0.5;
              const labelX = midX + seg.outwardX * 19;
              const labelY = midY + seg.outwardZ * 16;
              const isHighlighted = activeHighlightWall === idx;

              return (
                <g
                  key={`edge-${seg.index}`}
                  onMouseEnter={() => setHoveredWallIdx(idx)}
                  onMouseLeave={() =>
                    setHoveredWallIdx((prev) => (prev === idx ? null : prev))
                  }
                >
                  {/* Generous clickable hitbox to focus this wall's length input */}
                  <line
                    x1={pA.x}
                    y1={pA.y}
                    x2={pB.x}
                    y2={pB.y}
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      focusWallInput(idx);
                    }}
                  />

                  <line
                    x1={pA.x}
                    y1={pA.y}
                    x2={pB.x}
                    y2={pB.y}
                    stroke={isHighlighted ? "#2d6a4f" : "#1c1b18"}
                    strokeWidth={isHighlighted ? 4 : 2.8}
                    strokeLinecap="square"
                    className="pointer-events-none"
                  />

                  {/* Wall ID + length in cm */}
                  {seg.lengthCm >= 35 && (
                    <text
                      x={labelX}
                      y={labelY + 3}
                      textAnchor="middle"
                      fontSize={isHighlighted ? "10.5" : "9.5"}
                      fontWeight={isHighlighted ? "700" : "600"}
                      fontFamily="monospace"
                      fill={isHighlighted ? "#2d6a4f" : "#4c4841"}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        focusWallInput(idx);
                      }}
                    >
                      P{idx + 1}·{seg.lengthCm}
                    </text>
                  )}

                  {/* Midpoint + handle to split wall and add a new corner */}
                  {seg.lengthCm >= 50 && (
                    <g
                      onClick={(e) => {
                        e.stopPropagation();
                        handleInsertVertex(seg.index);
                      }}
                      className="cursor-pointer"
                    >
                      <title>
                        Añadir esquina en P{idx + 1} ({seg.lengthCm} cm)
                      </title>
                      <rect
                        x={midX - 11}
                        y={midY - 11}
                        width={22}
                        height={22}
                        fill="transparent"
                      />
                      <rect
                        x={midX - 5.5}
                        y={midY - 5.5}
                        width={11}
                        height={11}
                        fill="#ffffff"
                        stroke={isHighlighted ? "#2d6a4f" : "#9e9689"}
                        strokeWidth={1.1}
                      />
                      <line
                        x1={midX - 2.8}
                        y1={midY}
                        x2={midX + 2.8}
                        y2={midY}
                        stroke={isHighlighted ? "#2d6a4f" : "#4c4841"}
                        strokeWidth={1.2}
                      />
                      <line
                        x1={midX}
                        y1={midY - 2.8}
                        x2={midX}
                        y2={midY + 2.8}
                        stroke={isHighlighted ? "#2d6a4f" : "#4c4841"}
                        strokeWidth={1.2}
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Draggable corner vertices with generous touch hitboxes */}
            {polygon.map((pt, idx) => {
              const s = toSvg(pt.xCm, pt.zCm);
              const isSelected = selectedVertexIdx === idx;
              return (
                <g
                  key={`v-${idx}`}
                  onPointerDown={(e) => handleVertexPointerDown(e, idx)}
                  className="cursor-move"
                >
                  <title>
                    Esquina #{idx + 1} ({pt.xCm}, {pt.zCm} cm) — arrastra para
                    mover (Shift = 1 cm)
                  </title>
                  <rect
                    x={s.x - 14}
                    y={s.y - 14}
                    width={28}
                    height={28}
                    fill="transparent"
                  />
                  <rect
                    x={s.x - 6}
                    y={s.y - 6}
                    width={12}
                    height={12}
                    fill={isSelected ? "#2d6a4f" : "#1c1b18"}
                    stroke="#ffffff"
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}
          </svg>
          <p className="text-[11px] text-[#756e62] text-center">
            Pulsa una pared (<strong>P1…P{segments.length}</strong>) para editar
            su longitud · Arrastra esquinas o pulsa <strong>+</strong> para
            añadir ángulos
          </p>
        </div>
      </div>
    </div>
  );
}
