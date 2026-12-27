import { useState } from "react";
import { Download, ExternalLink, RotateCcw, Trash2, X } from "lucide-react";
import { getEffectiveFrameDimensions } from "../data/standards";
import type { RoomProject, WallId } from "../types/studio";

interface BudgetModalProps {
  open: boolean;
  onClose: () => void;
  activeRoom: RoomProject;
  allRooms: RoomProject[];
  onDeleteFurniture: (roomId: string, id: string) => void;
  onDeleteFrame: (roomId: string, id: string) => void;
  onExportJson: () => void;
  onResetProject: () => void;
}

const WALL_NAMES: Record<WallId, string> = {
  north: "Pared Norte",
  south: "Pared Sur",
  west: "Pared Oeste",
  east: "Pared Este",
};

export function BudgetModal({
  open,
  onClose,
  activeRoom,
  allRooms,
  onDeleteFurniture,
  onDeleteFrame,
  onExportJson,
  onResetProject,
}: BudgetModalProps) {
  const [scope, setScope] = useState<"active" | "all">("active");

  if (!open) return null;

  const targetRooms = scope === "all" ? allRooms : [activeRoom];

  const framedRows = targetRooms.flatMap((r) =>
    r.frames.map((frame) => ({ roomId: r.id, roomName: r.name, frame })),
  );
  const furnitureRows = targetRooms.flatMap((r) =>
    r.furniture.map((item) => ({ roomId: r.id, roomName: r.name, item })),
  );

  const furnitureTotal = furnitureRows.reduce(
    (sum, row) => sum + row.item.priceEur,
    0,
  );
  const framesTotal = framedRows.reduce(
    (sum, row) => sum + row.frame.priceEur,
    0,
  );
  const leroyTotal =
    furnitureRows
      .filter((row) => row.item.retailer === "Leroy Merlin")
      .reduce((s, row) => s + row.item.priceEur, 0) +
    framedRows
      .filter((row) => row.frame.retailer === "Leroy Merlin")
      .reduce((s, row) => s + row.frame.priceEur, 0);
  const ikeaTotal =
    furnitureRows
      .filter((row) => row.item.retailer === "IKEA")
      .reduce((s, row) => s + row.item.priceEur, 0) +
    framedRows
      .filter((row) => row.frame.retailer === "IKEA")
      .reduce((s, row) => s + row.frame.priceEur, 0);
  const grandTotal = furnitureTotal + framesTotal;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Presupuesto y lista de compra"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] sm:max-h-[85vh] bg-[#fcfbf8] border-t sm:border border-[#dcd6ca] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4 border-b border-[#e5dfd4]">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[#1c1b18]">
              Presupuesto y lista de compra
            </h2>
            <p className="text-xs text-[#6d675d] mt-0.5 tabular-nums">
              {scope === "all"
                ? `${allRooms.length} habitaciones`
                : activeRoom.name}{" "}
              · {furnitureRows.length} muebles · {framedRows.length} cuadros
            </p>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            {allRooms.length > 1 && (
              <div className="inline-flex border border-[#dad4c8] bg-[#f3f0e8] p-0.5">
                <button
                  type="button"
                  onClick={() => setScope("active")}
                  className={`px-2 sm:px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    scope === "active"
                      ? "bg-[#1c1b18] text-white"
                      : "text-[#4c4841]"
                  }`}
                >
                  Esta habitación
                </button>
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={`px-2 sm:px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    scope === "all"
                      ? "bg-[#1c1b18] text-white"
                      : "text-[#4c4841]"
                  }`}
                >
                  Casa ({allRooms.length})
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 sm:p-1.5 text-[#5d574e] hover:text-[#1c1b18] cursor-pointer"
              aria-label="Cerrar presupuesto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6 sm:py-4 space-y-5 sm:space-y-6">
          {/* Summary strip */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 pb-3 sm:pb-4 border-b border-[#ebe6dc]">
            <div>
              <div className="text-[11px] sm:text-xs text-[#6d675d]">
                Leroy Merlin
              </div>
              <div className="text-base sm:text-lg font-mono font-semibold text-[#2d6a4f] tabular-nums mt-0.5">
                {leroyTotal.toFixed(2)} €
              </div>
            </div>
            <div>
              <div className="text-[11px] sm:text-xs text-[#6d675d]">IKEA</div>
              <div className="text-base sm:text-lg font-mono font-semibold text-[#1c1b18] tabular-nums mt-0.5">
                {ikeaTotal.toFixed(2)} €
              </div>
            </div>
            <div>
              <div className="text-[11px] sm:text-xs text-[#6d675d]">
                Total estimado
              </div>
              <div className="text-base sm:text-lg font-mono font-semibold text-[#1c1b18] tabular-nums mt-0.5">
                {grandTotal.toFixed(2)} €
              </div>
            </div>
          </div>

          {/* Wall frames section */}
          <section>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs font-semibold text-[#1c1b18]">
                Paredes y cuadros ({framedRows.length})
              </h3>
              <span className="text-xs font-mono text-[#5d574e] tabular-nums">
                {framesTotal.toFixed(2)} €
              </span>
            </div>

            {framedRows.length === 0 ? (
              <p className="text-xs text-[#7a7367] py-2">
                No hay cuadros colgados todavía.
              </p>
            ) : (
              <div className="divide-y divide-[#ece7de] border-t border-b border-[#ece7de]">
                {framedRows.map(({ roomId, roomName, frame: f }) => {
                  const dim = getEffectiveFrameDimensions(f);
                  return (
                    <div
                      key={`${roomId}-${f.id}`}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#1c1b18] truncate">
                          {f.name}
                        </div>
                        <div className="text-[11px] text-[#6d675d] tabular-nums">
                          {scope === "all" ? `${roomName} · ` : ""}
                          {f.retailer} · {WALL_NAMES[f.wall]} ·{" "}
                          {dim.displayWidthCm}×{dim.displayHeightCm} cm ·{" "}
                          {f.priceSource === "en-vivo"
                            ? "Precio consultado"
                            : "Referencia"}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {f.productUrl && (
                          <a
                            href={f.productUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#2d6a4f] hover:underline"
                            title="Abrir ficha de producto"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <span className="font-mono tabular-nums text-[#1c1b18]">
                          {f.priceEur.toFixed(2)} €
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteFrame(roomId, f.id)}
                          className="text-[#8a8377] hover:text-[#943225] cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Furniture section */}
          <section>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs font-semibold text-[#1c1b18]">
                Mobiliario ({furnitureRows.length})
              </h3>
              <span className="text-xs font-mono text-[#5d574e] tabular-nums">
                {furnitureTotal.toFixed(2)} €
              </span>
            </div>

            {furnitureRows.length === 0 ? (
              <p className="text-xs text-[#7a7367] py-2">
                No hay muebles colocados en la estancia.
              </p>
            ) : (
              <div className="divide-y divide-[#ece7de] border-t border-b border-[#ece7de]">
                {furnitureRows.map(({ roomId, roomName, item }) => (
                  <div
                    key={`${roomId}-${item.id}`}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#1c1b18] truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-[#6d675d] tabular-nums">
                        {scope === "all" ? `${roomName} · ` : ""}
                        {item.retailer} · {item.widthCm}×{item.depthCm}×
                        {item.heightCm} cm
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {item.productUrl && (
                        <a
                          href={item.productUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#4c4841] hover:underline"
                          title="Abrir ficha"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <span className="font-mono tabular-nums text-[#1c1b18]">
                        {item.priceEur.toFixed(2)} €
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteFurniture(roomId, item.id)}
                        className="text-[#8a8377] hover:text-[#943225] cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-3.5 border-t border-[#e5dfd4] bg-[#f5f2eb]">
          <button
            type="button"
            onClick={onResetProject}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs border border-[#d6d0c4] bg-white text-[#5d574e] hover:text-[#1c1b18] whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar proyecto
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 sm:py-1.5 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>
        </div>
      </div>
    </div>
  );
}
