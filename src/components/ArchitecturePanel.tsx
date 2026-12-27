import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Copy,
  Plus,
  RotateCw,
  Trash2,
} from "lucide-react";
import {
  DecimalCmInput,
  formatCmValue,
  roundCmValue,
} from "./DecimalCmInput";
import {
  ARCHITECTURAL_COLOR_SWATCHES,
  ARCHITECTURAL_TEMPLATES,
  type ArchitecturalTemplate,
} from "../data/standards";
import type { ArchitecturalElement, RoomConfig } from "../types/studio";
import {
  computePolygonBoundsCm,
  getRoomFloorPolygonCm,
  getRoomWallOptions,
  getWallMountAnchor,
  resolveWallSegmentIndex,
  type RoomWallOption,
} from "../utils/roomGeometry";

interface ArchitecturePanelProps {
  room: RoomConfig;
  activeWallIndex: number;
  onChangeActiveWallIndex: (wallIndex: number) => void;
  elements: ArchitecturalElement[];
  selectedElement: ArchitecturalElement | null;
  onSelectElement: (id: string | null) => void;
  onAddElement: (template: ArchitecturalTemplate) => void;
  onUpdateElement: (id: string, patch: Partial<ArchitecturalElement>) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onClosePanel?: () => void;
}

function MiniWallSelectorSvg({
  room,
  wallOptions,
  selectedWallIndex,
  onSelectWall,
}: {
  room: RoomConfig;
  wallOptions: RoomWallOption[];
  selectedWallIndex: number;
  onSelectWall: (opt: RoomWallOption) => void;
}) {
  const polygon = getRoomFloorPolygonCm(room);
  const bounds = computePolygonBoundsCm(polygon);
  const svgW = 112;
  const svgH = 82;
  const pad = 16;
  const spanX = Math.max(100, bounds.maxX - bounds.minX);
  const spanZ = Math.max(100, bounds.maxZ - bounds.minZ);
  const scale = Math.min((svgW - pad * 2) / spanX, (svgH - pad * 2) / spanZ);
  const offsetX = (svgW - spanX * scale) * 0.5 - bounds.minX * scale;
  const offsetZ = (svgH - spanZ * scale) * 0.5 - bounds.minZ * scale;

  const toX = (xCm: number) => xCm * scale + offsetX;
  const toY = (zCm: number) => zCm * scale + offsetZ;

  const polyPoints = polygon.map((p) => `${toX(p.xCm)},${toY(p.zCm)}`).join(" ");

  return (
    <svg
      width={svgW}
      height={svgH}
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="bg-white border border-[#dcd6ca] shrink-0 select-none"
      aria-label="Plano interactivo de paredes"
    >
      <polygon points={polyPoints} fill="#f4efe5" stroke="none" />
      {wallOptions.map((opt) => {
        const seg = opt.segment;
        const x1 = toX(seg.a.xCm);
        const y1 = toY(seg.a.zCm);
        const x2 = toX(seg.b.xCm);
        const y2 = toY(seg.b.zCm);
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        const lx = Math.max(10, Math.min(svgW - 10, mx + seg.outwardX * 10));
        const ly = Math.max(9, Math.min(svgH - 4, my + seg.outwardZ * 10));
        const isActive = opt.index === selectedWallIndex;

        return (
          <g
            key={opt.index}
            onClick={() => onSelectWall(opt)}
            className="cursor-pointer"
          >
            <title>
              {opt.label} ({formatCmValue(opt.lengthCm)} cm)
            </title>
            {/* Generous invisible hit area for easy tap/click */}
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="transparent"
              strokeWidth={11}
            />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isActive ? "#b45309" : "#6d675d"}
              strokeWidth={isActive ? 3.2 : 1.75}
              strokeLinecap="round"
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={8.5}
              fontWeight={isActive ? 700 : 500}
              fill={isActive ? "#b45309" : "#5d574e"}
              style={{ pointerEvents: "none" }}
            >
              {opt.code}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ArchitecturePanel({
  room,
  activeWallIndex,
  onChangeActiveWallIndex,
  elements,
  selectedElement,
  onSelectElement,
  onAddElement,
  onUpdateElement,
  onDuplicateElement,
  onDeleteElement,
  onClosePanel,
}: ArchitecturePanelProps) {
  const wallOptions = getRoomWallOptions(room);
  const effectiveActiveWallIdx = wallOptions.some(
    (w) => w.index === activeWallIndex,
  )
    ? activeWallIndex
    : (wallOptions[0]?.index ?? 0);
  const hasExtraWalls = wallOptions.length > 4;

  if (selectedElement) {
    const isWall = selectedElement.placement === "wall";
    const isFloorAnchored =
      selectedElement.kind === "door" ||
      selectedElement.kind === "french-window";
    const isFullHeightColumn =
      selectedElement.kind === "column" ||
      selectedElement.kind === "round-column";
    const wall = selectedElement.wall ?? "north";
    const currentWallIndex = resolveWallSegmentIndex(
      room,
      wall,
      selectedElement.wallIndex,
    );
    const currentWallOpt =
      wallOptions.find((w) => w.index === currentWallIndex) ?? wallOptions[0];
    const wallSpanCm = getWallMountAnchor(room, wall, currentWallIndex).spanCm;
    const maxOffsetCm = Math.max(
      10,
      roundCmValue((wallSpanCm - selectedElement.widthCm) / 2),
    );
    const maxFloorX = Math.max(20, Math.round(room.widthCm / 2 - 15));
    const maxFloorZ = Math.max(20, Math.round(room.depthCm / 2 - 15));

    const moveElementToWall = (opt: RoomWallOption) => {
      const nextMaxOffset = Math.max(
        0,
        roundCmValue((opt.lengthCm - selectedElement.widthCm) / 2),
      );
      const clampedOffset = Math.max(
        -nextMaxOffset,
        Math.min(nextMaxOffset, selectedElement.offsetXCm),
      );
      onUpdateElement(selectedElement.id, {
        wall: opt.wallId,
        wallIndex: opt.index,
        offsetXCm: clampedOffset,
      });
      onChangeActiveWallIndex(opt.index);
    };

    return (
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-[#1c1b18] truncate">
              {selectedElement.name}
            </span>
            <span className="text-[#8a8377]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#5d574e] tabular-nums whitespace-nowrap">
              {isFullHeightColumn
                ? selectedElement.kind === "round-column"
                  ? `Ø ${formatCmValue(selectedElement.widthCm)} × ${formatCmValue(room.heightCm)} cm`
                  : `${formatCmValue(selectedElement.widthCm)}×${formatCmValue(selectedElement.depthCm)} × ${formatCmValue(room.heightCm)} cm`
                : isWall
                  ? `${formatCmValue(selectedElement.widthCm)}×${formatCmValue(selectedElement.heightCm)} cm`
                  : `${formatCmValue(selectedElement.widthCm)}×${formatCmValue(selectedElement.depthCm)}×${formatCmValue(selectedElement.heightCm)} cm`}
            </span>
            {isWall && currentWallOpt && (
              <>
                <span className="text-[#8a8377]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#8d5211] font-medium whitespace-nowrap">
                  {currentWallOpt.label}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() =>
                isWall
                  ? onUpdateElement(selectedElement.id, { offsetXCm: 0 })
                  : onUpdateElement(selectedElement.id, { xCm: 0 })
              }
              title="Centrar horizontalmente"
              className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AlignCenterVertical className="w-3 h-3" />
              Centrar H
            </button>

            {(!isWall || !isFloorAnchored) && (
              <button
                type="button"
                onClick={() =>
                  isWall
                    ? onUpdateElement(selectedElement.id, {
                        centerYCm: roundCmValue(room.heightCm / 2),
                      })
                    : onUpdateElement(selectedElement.id, { zCm: 0 })
                }
                title={
                  isWall
                    ? "Centrar en altura de pared"
                    : "Centrar en profundidad (Z = 0)"
                }
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlignCenterHorizontal className="w-3 h-3" />
                Centrar V
              </button>
            )}

            {!isWall && selectedElement.kind !== "round-column" && (
              <button
                type="button"
                onClick={() =>
                  onUpdateElement(selectedElement.id, {
                    rotationDeg: (selectedElement.rotationDeg + 45) % 360,
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                45°
              </button>
            )}

            <button
              type="button"
              onClick={() => onDuplicateElement(selectedElement.id)}
              title="Duplicar elemento"
              className="inline-flex items-center px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] shrink-0 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteElement(selectedElement.id)}
              title="Eliminar elemento"
              className="inline-flex items-center px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs border border-[#d8b8b3] bg-white text-[#943225] hover:bg-[#fbefed] shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onSelectElement(null)}
              className="px-2 py-1.5 sm:py-1 text-xs text-[#6d675d] hover:text-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Listo
            </button>
          </div>
        </div>

        {/* All walls switcher for wall-mounted elements (including inner L & custom walls) */}
        {isWall && (
          <div className="flex items-center gap-2 bg-[#f6f3ec] border border-[#e3ddd2] px-2 py-1.5">
            {hasExtraWalls && (
              <MiniWallSelectorSvg
                room={room}
                wallOptions={wallOptions}
                selectedWallIndex={currentWallIndex}
                onSelectWall={moveElementToWall}
              />
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[11px] text-[#5d574e]">
                Pared ({wallOptions.length} disponibles):
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {wallOptions.map((opt) => {
                  const isActive = opt.index === currentWallIndex;
                  return (
                    <button
                      key={opt.index}
                      type="button"
                      onClick={() => moveElementToWall(opt)}
                      title={`Mover a ${opt.label} (${formatCmValue(opt.lengthCm)} cm)`}
                      className={`px-2 py-0.5 text-[11px] border whitespace-nowrap cursor-pointer ${
                        isActive
                          ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                          : "bg-white text-[#5d574e] border-[#cfc8ba] hover:border-[#1c1b18]"
                      }`}
                    >
                      <span>{hasExtraWalls ? opt.label : opt.label}</span>
                      <span
                        className={`ml-1 font-mono text-[10px] ${
                          isActive ? "text-[#d4cdc2]" : "text-[#8a8377]"
                        }`}
                      >
                        {formatCmValue(opt.lengthCm)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Dimensions + Color Swatches + Sliders */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#5d574e]">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1">
              {selectedElement.kind === "round-column" ? "Diám." : "Ancho"}
              <DecimalCmInput
                min={5}
                max={350}
                step={0.5}
                ariaLabel={
                  selectedElement.kind === "round-column"
                    ? "Diámetro en cm"
                    : "Ancho en cm"
                }
                value={selectedElement.widthCm}
                onCommit={(nextW) =>
                  onUpdateElement(
                    selectedElement.id,
                    selectedElement.kind === "round-column"
                      ? { widthCm: nextW, depthCm: nextW }
                      : { widthCm: nextW },
                  )
                }
                className="w-16 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-1.5 py-0.5 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
              />
              <span className="text-[10px] text-[#756e62]">cm</span>
            </label>

            {!isWall && selectedElement.kind !== "round-column" && (
              <label className="inline-flex items-center gap-1">
                Fondo
                <DecimalCmInput
                  min={5}
                  max={250}
                  step={0.5}
                  ariaLabel="Fondo en cm"
                  value={selectedElement.depthCm}
                  onCommit={(nextD) =>
                    onUpdateElement(selectedElement.id, { depthCm: nextD })
                  }
                  className="w-16 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-1.5 py-0.5 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
                />
                <span className="text-[10px] text-[#756e62]">cm</span>
              </label>
            )}

            {!isFullHeightColumn && (
              <label className="inline-flex items-center gap-1">
                Alto
                <DecimalCmInput
                  min={5}
                  max={room.heightCm}
                  step={0.5}
                  ariaLabel="Alto en cm"
                  value={selectedElement.heightCm}
                  onCommit={(nextH) =>
                    onUpdateElement(selectedElement.id, { heightCm: nextH })
                  }
                  className="w-16 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-1.5 py-0.5 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
                />
                <span className="text-[10px] text-[#756e62]">cm</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span>Acabado:</span>
            {ARCHITECTURAL_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                title={sw.name}
                onClick={() =>
                  onUpdateElement(selectedElement.id, { colorHex: sw.hex })
                }
                className={`w-4 h-4 border cursor-pointer ${
                  selectedElement.colorHex.toLowerCase() === sw.hex.toLowerCase()
                    ? "border-[#1c1b18] ring-1 ring-[#1c1b18]"
                    : "border-[#bfb8aa]"
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          {isWall ? (
            <>
              <label className="text-[11px] text-[#5d574e]">
                <div className="flex justify-between mb-0.5">
                  <span>Posición en pared</span>
                  <span className="font-mono tabular-nums text-[#1c1b18]">
                    {formatCmValue(selectedElement.offsetXCm)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={-maxOffsetCm}
                  max={maxOffsetCm}
                  step={0.5}
                  value={Math.max(
                    -maxOffsetCm,
                    Math.min(maxOffsetCm, selectedElement.offsetXCm),
                  )}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, {
                      offsetXCm: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </label>

              {isFloorAnchored ? (
                <div className="flex items-center text-[11px] text-[#756e62]">
                  Anclado al suelo ({formatCmValue(selectedElement.heightCm)} cm
                  de alto)
                </div>
              ) : (
                <label className="text-[11px] text-[#5d574e]">
                  <div className="flex justify-between mb-0.5">
                    <span>Altura centro</span>
                    <span className="font-mono tabular-nums text-[#1c1b18]">
                      {formatCmValue(selectedElement.centerYCm)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={Math.max(60, room.heightCm - 25)}
                    step={0.5}
                    value={selectedElement.centerYCm}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        centerYCm: Number(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </label>
              )}
            </>
          ) : (
            <>
              <label className="text-[11px] text-[#5d574e]">
                <div className="flex justify-between mb-0.5">
                  <span>Horizontal (X)</span>
                  <span className="font-mono tabular-nums text-[#1c1b18]">
                    {formatCmValue(selectedElement.xCm)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={-maxFloorX}
                  max={maxFloorX}
                  step={0.5}
                  value={selectedElement.xCm}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, {
                      xCm: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </label>
              <label className="text-[11px] text-[#5d574e]">
                <div className="flex justify-between mb-0.5">
                  <span>Profundidad (Z)</span>
                  <span className="font-mono tabular-nums text-[#1c1b18]">
                    {formatCmValue(selectedElement.zCm)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={-maxFloorZ}
                  max={maxFloorZ}
                  step={0.5}
                  value={selectedElement.zCm}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, {
                      zCm: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </label>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 bg-[#f6f3ec] border border-[#dfd9cd] px-2.5 py-2">
      <div className="flex items-start justify-between gap-2.5 text-xs">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {hasExtraWalls && (
            <MiniWallSelectorSvg
              room={room}
              wallOptions={wallOptions}
              selectedWallIndex={effectiveActiveWallIdx}
              onSelectWall={(opt) => onChangeActiveWallIndex(opt.index)}
            />
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[#5d574e]">
                Añadir en pared ({wallOptions.length} paredes):
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#756e62] tabular-nums">
                  {elements.length}{" "}
                  {elements.length === 1 ? "elemento" : "elementos"}
                </span>
                {onClosePanel && (
                  <button
                    type="button"
                    onClick={onClosePanel}
                    className="px-2 py-0.5 text-xs text-[#6d675d] hover:text-[#1c1b18] cursor-pointer"
                  >
                    Listo
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {wallOptions.map((opt) => {
                const isActive = opt.index === effectiveActiveWallIdx;
                return (
                  <button
                    key={opt.index}
                    type="button"
                    onClick={() => onChangeActiveWallIndex(opt.index)}
                    title={`${opt.label} (${formatCmValue(opt.lengthCm)} cm)`}
                    className={`px-2 py-0.5 text-xs border whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                        : "bg-white text-[#5d574e] border-[#cfc8ba] hover:border-[#1c1b18]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`ml-1 font-mono text-[10px] ${
                        isActive ? "text-[#d4cdc2]" : "text-[#8a8377]"
                      }`}
                    >
                      {formatCmValue(opt.lengthCm)} cm
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ARCHITECTURAL_TEMPLATES.map((tpl) => (
          <button
            key={tpl.kind}
            type="button"
            onClick={() => onAddElement(tpl)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#dcd6ca] bg-white hover:border-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3 text-[#5d574e]" />
            <span className="font-medium text-[#1c1b18]">{tpl.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
