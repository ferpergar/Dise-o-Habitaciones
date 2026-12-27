import { useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Copy,
  Crosshair,
  Eye,
  LayoutGrid,
  Plus,
  RotateCw,
  Search,
  Trash2,
} from "lucide-react";
import {
  ARTWORK_MOTIFS,
  FRAME_FINISHES,
  GALLERY_PRESETS,
  STANDARD_FRAMES,
  WALL_PAINT_SWATCHES,
  getEffectiveFrameDimensions,
} from "../data/standards";
import type {
  FrameFinish,
  RoomConfig,
  StandardFrameSpec,
  WallFrameItem,
  WallId,
} from "../types/studio";
import { getWallMountAnchor } from "../utils/roomGeometry";

interface WallDesignerPanelProps {
  room: RoomConfig;
  activeWall: WallId;
  onChangeActiveWall: (wall: WallId) => void;
  onChangeWallColor: (wall: WallId, hex: string) => void;
  onToggleEyeLevelGuide: () => void;
  frames: WallFrameItem[];
  selectedFrame: WallFrameItem | null;
  onSelectFrame: (id: string | null) => void;
  onAddStandardFrame: (spec: StandardFrameSpec, finish: FrameFinish) => void;
  onApplyPreset: (presetId: string, finish: FrameFinish) => void;
  onUpdateFrame: (id: string, patch: Partial<WallFrameItem>) => void;
  onDuplicateFrame: (id: string) => void;
  onDeleteFrame: (id: string) => void;
  onClearWall: (wall: WallId) => void;
  onCenterWallGroup: (
    wall: WallId,
    axis: "horizontal" | "vertical" | "both",
  ) => void;
  onLookupLeroyPrice: (sizeLabel: string, finishLabel: string) => void;
}

const WALL_LABELS: Record<WallId, string> = {
  north: "Pared Norte",
  south: "Pared Sur",
  west: "Pared Oeste",
  east: "Pared Este",
};

export function WallDesignerPanel({
  room,
  activeWall,
  onChangeActiveWall,
  onChangeWallColor,
  onToggleEyeLevelGuide,
  frames,
  selectedFrame,
  onSelectFrame,
  onAddStandardFrame,
  onApplyPreset,
  onUpdateFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onClearWall,
  onCenterWallGroup,
  onLookupLeroyPrice,
}: WallDesignerPanelProps) {
  const [subTab, setSubTab] = useState<"standards" | "presets" | "paint">(
    "standards",
  );
  const [defaultFinish, setDefaultFinish] = useState<FrameFinish>("oak");

  const wallFrames = frames.filter((f) => f.wall === activeWall);
  const wallSpanCm = getWallMountAnchor(room, activeWall).spanCm;
  const maxOffsetCm = Math.max(40, Math.round(wallSpanCm / 2 - 25));
  const wallMidYCm = Math.round(room.heightCm / 2);

  return (
    <div className="space-y-2">
      {/* Compact top bar: Wall selector + mode tabs */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-1.5 sm:gap-2 border-b border-[#e7e2d8] pb-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(["north", "south", "west", "east"] as WallId[]).map((wallId) => {
            const count = frames.filter((f) => f.wall === wallId).length;
            const active = activeWall === wallId;
            return (
              <button
                key={wallId}
                type="button"
                onClick={() => onChangeActiveWall(wallId)}
                className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-[#1c1b18] text-[#faf9f6]"
                    : "bg-[#efece5] text-[#4c4841] hover:bg-[#e5e0d6]"
                }`}
              >
                {WALL_LABELS[wallId]} ({count})
              </button>
            );
          })}

          <button
            type="button"
            onClick={onToggleEyeLevelGuide}
            className={`inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              room.showEyeLevelGuide
                ? "border-[#1c1b18] text-[#1c1b18] bg-[#f4f1ea]"
                : "border-[#dcd6ca] text-[#6d675d] hover:text-[#1c1b18]"
            }`}
            title="Mostrar línea de altura de museo a 145 cm del suelo"
          >
            <Eye className="w-3 h-3" />
            145 cm
          </button>

          {wallFrames.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => onCenterWallGroup(activeWall, "horizontal")}
                title="Centrar horizontalmente todo el conjunto de cuadros en esta pared"
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#dcd6ca] bg-white text-[#4c4841] hover:border-[#1c1b18] hover:text-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlignCenterVertical className="w-3 h-3" />
                Conjunto H
              </button>
              <button
                type="button"
                onClick={() => onCenterWallGroup(activeWall, "vertical")}
                title="Centrar verticalmente todo el conjunto de cuadros en esta pared"
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#dcd6ca] bg-white text-[#4c4841] hover:border-[#1c1b18] hover:text-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlignCenterHorizontal className="w-3 h-3" />
                Conjunto V
              </button>
            </>
          )}
        </div>

        {!selectedFrame && (
          <div className="flex items-center gap-2 sm:gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSubTab("standards")}
              className={`px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === "standards"
                  ? "text-[#1c1b18] border-b-2 border-[#1c1b18]"
                  : "text-[#6d675d] hover:text-[#1c1b18]"
              }`}
            >
              Estándares
            </button>
            <button
              type="button"
              onClick={() => setSubTab("presets")}
              className={`px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === "presets"
                  ? "text-[#1c1b18] border-b-2 border-[#1c1b18]"
                  : "text-[#6d675d] hover:text-[#1c1b18]"
              }`}
            >
              Composiciones
            </button>
            <button
              type="button"
              onClick={() => setSubTab("paint")}
              className={`px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === "paint"
                  ? "text-[#1c1b18] border-b-2 border-[#1c1b18]"
                  : "text-[#6d675d] hover:text-[#1c1b18]"
              }`}
            >
              Pintura
            </button>
          </div>
        )}
      </div>

      {/* Either Selected Frame Inspector (no prices shown) OR Compact Add Bar */}
      {selectedFrame ? (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="font-semibold text-[#1c1b18] truncate">
                {selectedFrame.name}
              </span>
              <span className="text-[#8a8377]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#5d574e] tabular-nums whitespace-nowrap">
                {(() => {
                  const d = getEffectiveFrameDimensions(selectedFrame);
                  return `${d.displayWidthCm} × ${d.displayHeightCm} cm`;
                })()}
              </span>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:pb-0">
              <button
                type="button"
                onClick={() =>
                  onUpdateFrame(selectedFrame.id, { offsetXCm: 0 })
                }
                title="Centrar horizontalmente en la pared (0 cm)"
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlignCenterVertical className="w-3 h-3" />
                Centrar H
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateFrame(selectedFrame.id, { centerYCm: wallMidYCm })
                }
                title={`Centrar verticalmente en la pared (${wallMidYCm} cm)`}
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlignCenterHorizontal className="w-3 h-3" />
                Centrar V
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateFrame(selectedFrame.id, {
                    offsetXCm: 0,
                    centerYCm: wallMidYCm,
                  })
                }
                title={`Centrar horizontal y verticalmente (0 cm, ${wallMidYCm} cm)`}
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crosshair className="w-3 h-3" />
                Ambos
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateFrame(selectedFrame.id, {
                    orientation:
                      selectedFrame.orientation === "portrait"
                        ? "landscape"
                        : "portrait",
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                Girar
              </button>
              <button
                type="button"
                onClick={() => onDuplicateFrame(selectedFrame.id)}
                className="inline-flex items-center px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] shrink-0 cursor-pointer"
                title="Duplicar cuadro"
              >
                <Copy className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteFrame(selectedFrame.id)}
                className="inline-flex items-center px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs border border-[#d8b8b3] bg-white text-[#943225] hover:bg-[#fbefed] shrink-0 cursor-pointer"
                title="Quitar cuadro"
              >
                <Trash2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onSelectFrame(null)}
                className="px-2 py-1.5 sm:py-1 text-xs text-[#6d675d] hover:text-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 items-center">
            <label className="block text-[11px] text-[#5d574e]">
              <div className="flex justify-between mb-0.5">
                <span>Horizontal</span>
                <span className="font-mono tabular-nums text-[#1c1b18]">
                  {selectedFrame.offsetXCm > 0 ? "+" : ""}
                  {selectedFrame.offsetXCm} cm
                </span>
              </div>
              <input
                type="range"
                min={-maxOffsetCm}
                max={maxOffsetCm}
                step={2}
                value={selectedFrame.offsetXCm}
                onChange={(e) =>
                  onUpdateFrame(selectedFrame.id, {
                    offsetXCm: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <label className="block text-[11px] text-[#5d574e]">
              <div className="flex justify-between items-center mb-0.5">
                <span>Altura</span>
                <span className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateFrame(selectedFrame.id, { centerYCm: 145 })
                    }
                    className="underline text-[#5d574e] hover:text-[#1c1b18] cursor-pointer"
                    title="Altura estándar de museo (145 cm)"
                  >
                    145
                  </button>
                  <span className="font-mono tabular-nums text-[#1c1b18]">
                    {selectedFrame.centerYCm} cm
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={Math.min(230, room.heightCm - 25)}
                step={1}
                value={selectedFrame.centerYCm}
                onChange={(e) =>
                  onUpdateFrame(selectedFrame.id, {
                    centerYCm: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <div className="flex items-center gap-1 flex-wrap">
              {FRAME_FINISHES.map((fin) => (
                <button
                  key={fin.id}
                  type="button"
                  onClick={() =>
                    onUpdateFrame(selectedFrame.id, { finish: fin.id })
                  }
                  title={fin.label}
                  className={`w-5 h-5 border cursor-pointer ${
                    selectedFrame.finish === fin.id
                      ? "border-[#1c1b18] ring-1 ring-[#1c1b18]"
                      : "border-[#c7c0b3]"
                  }`}
                  style={{ backgroundColor: fin.hex }}
                />
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateFrame(selectedFrame.id, {
                    hasMat: !selectedFrame.hasMat,
                  })
                }
                className={`ml-0.5 px-2 py-0.5 text-[11px] border whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedFrame.hasMat
                    ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                    : "bg-white text-[#5d574e] border-[#cfc8ba]"
                }`}
              >
                Paspartú
              </button>
            </div>

            <select
              aria-label="Lámina u obra"
              value={selectedFrame.motif}
              onChange={(e) =>
                onUpdateFrame(selectedFrame.id, {
                  motif: e.target.value as WallFrameItem["motif"],
                })
              }
              className="w-full bg-white border border-[#cfc8ba] px-2 py-1 text-xs text-[#1c1b18]"
            >
              {ARTWORK_MOTIFS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <>
          {subTab === "standards" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#5d574e]">
                <div className="flex items-center gap-1.5">
                  <span>Marco:</span>
                  {FRAME_FINISHES.map((fin) => (
                    <button
                      key={fin.id}
                      type="button"
                      onClick={() => setDefaultFinish(fin.id)}
                      title={fin.label}
                      className={`w-4 h-4 border cursor-pointer ${
                        defaultFinish === fin.id
                          ? "border-[#1c1b18] ring-1 ring-[#1c1b18]"
                          : "border-[#c7c0b3]"
                      }`}
                      style={{ backgroundColor: fin.hex }}
                    />
                  ))}
                </div>
                <span className="truncate hidden sm:inline">
                  Pulsa un estándar para colgar o la lupa para precio Leroy Merlin
                </span>
              </div>

              <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {STANDARD_FRAMES.map((spec) => (
                  <div
                    key={spec.code}
                    className="min-w-[138px] shrink-0 border border-[#e2dcd0] bg-white px-2 py-1.5 flex items-center justify-between gap-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => onAddStandardFrame(spec, defaultFinish)}
                      className="text-left flex-1 min-w-0 cursor-pointer group"
                      title={`Colgar ${spec.label} (${spec.leroySeries})`}
                    >
                      <div className="flex items-center gap-1 text-xs font-semibold text-[#1c1b18] group-hover:underline tabular-nums whitespace-nowrap">
                        <Plus className="w-3 h-3 shrink-0 text-[#5d574e]" />
                        {spec.label}
                      </div>
                      <div className="text-[11px] text-[#2d6a4f] font-mono tabular-nums">
                        ~{spec.leroyRefPriceEur.toFixed(2)} €
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const finishLabel =
                          FRAME_FINISHES.find((f) => f.id === defaultFinish)
                            ?.label ?? "roble";
                        onLookupLeroyPrice(spec.code, finishLabel);
                      }}
                      title={`Consultar precio real en Leroy Merlin (${spec.label})`}
                      className="p-1 text-[#5d574e] hover:text-[#1c1b18] hover:bg-[#f4f1ea] shrink-0 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === "presets" && (
            <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {GALLERY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id, defaultFinish)}
                  className="min-w-[190px] shrink-0 text-left border border-[#e2dcd0] bg-white hover:border-[#1c1b18] px-2.5 py-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1c1b18] whitespace-nowrap">
                    <LayoutGrid className="w-3 h-3 shrink-0" />
                    {preset.name}
                  </div>
                  <p className="text-[11px] text-[#6d675d] mt-0.5 truncate">
                    {preset.subtitle}
                  </p>
                </button>
              ))}
            </div>
          )}

          {subTab === "paint" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {WALL_PAINT_SWATCHES.map((swatch) => {
                  const isSelected =
                    (room.wallColors[activeWall] ?? "#f3f1eb").toLowerCase() ===
                    swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onChangeWallColor(activeWall, swatch.hex)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? "border-[#1c1b18] bg-[#f4f1ea] text-[#1c1b18] font-medium"
                          : "border-[#dfd9cd] bg-white text-[#5d574e]"
                      }`}
                    >
                      <span
                        className="w-3 h-3 border border-black/20 inline-block"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      {swatch.name}
                    </button>
                  );
                })}
              </div>

              {wallFrames.length > 0 && (
                <button
                  type="button"
                  onClick={() => onClearWall(activeWall)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#d8b8b3] text-[#943225] bg-white hover:bg-[#fbefed] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Vaciar pared
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
