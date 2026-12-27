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
import type {
  ArchitecturalElement,
  RoomConfig,
  WallId,
} from "../types/studio";
import { getWallMountAnchor } from "../utils/roomGeometry";

interface ArchitecturePanelProps {
  room: RoomConfig;
  activeWall: WallId;
  onChangeActiveWall: (wall: WallId) => void;
  elements: ArchitecturalElement[];
  selectedElement: ArchitecturalElement | null;
  onSelectElement: (id: string | null) => void;
  onAddElement: (template: ArchitecturalTemplate) => void;
  onUpdateElement: (id: string, patch: Partial<ArchitecturalElement>) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onClosePanel?: () => void;
}

const WALL_LABELS: Array<{ id: WallId; label: string; short: string }> = [
  { id: "north", label: "Norte", short: "N" },
  { id: "south", label: "Sur", short: "S" },
  { id: "west", label: "Oeste", short: "O" },
  { id: "east", label: "Este", short: "E" },
];

export function ArchitecturePanel({
  room,
  activeWall,
  onChangeActiveWall,
  elements,
  selectedElement,
  onSelectElement,
  onAddElement,
  onUpdateElement,
  onDuplicateElement,
  onDeleteElement,
  onClosePanel,
}: ArchitecturePanelProps) {
  if (selectedElement) {
    const isWall = selectedElement.placement === "wall";
    const isFloorAnchored =
      selectedElement.kind === "door" ||
      selectedElement.kind === "french-window";
    const isFullHeightColumn =
      selectedElement.kind === "column" ||
      selectedElement.kind === "round-column";
    const wall = selectedElement.wall ?? "north";
    const wallSpanCm = getWallMountAnchor(room, wall).spanCm;
    const maxOffsetCm = Math.max(
      20,
      Math.round((wallSpanCm - selectedElement.widthCm) / 2),
    );
    const maxFloorX = Math.max(20, Math.round(room.widthCm / 2 - 15));
    const maxFloorZ = Math.max(20, Math.round(room.depthCm / 2 - 15));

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
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:pb-0">
            {isWall && (
              <div className="inline-flex border border-[#cfc8ba] bg-white mr-0.5 shrink-0">
                {WALL_LABELS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      onUpdateElement(selectedElement.id, { wall: w.id });
                      onChangeActiveWall(w.id);
                    }}
                    title={`Mover a pared ${w.label}`}
                    className={`px-2 sm:px-1.5 py-1 sm:py-0.5 text-[11px] font-medium cursor-pointer ${
                      wall === w.id
                        ? "bg-[#1c1b18] text-white"
                        : "text-[#5d574e] hover:bg-[#efece5]"
                    }`}
                  >
                    {w.short}
                  </button>
                ))}
              </div>
            )}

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
                  value={selectedElement.offsetXCm}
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
                  Anclado al suelo ({formatCmValue(selectedElement.heightCm)} cm de alto)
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-[#5d574e]">Añadir en pared:</span>
          {WALL_LABELS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => onChangeActiveWall(w.id)}
              className={`px-2 py-0.5 text-xs border whitespace-nowrap cursor-pointer ${
                activeWall === w.id
                  ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                  : "bg-white text-[#5d574e] border-[#cfc8ba]"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>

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
