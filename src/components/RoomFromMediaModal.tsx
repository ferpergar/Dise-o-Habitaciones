import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  FileImage,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  ArchitecturalElement,
  ExtractedRoomResult,
  FurnitureItem,
  RoomConfig,
} from "../types/studio";
import {
  computePolygonAreaSqM,
  computePolygonBoundsCm,
  getRoomFloorPolygonCm,
  getRoomWallSegments,
  getShapeDisplayLabel,
  getWallMountAnchor,
  resolveWallSegmentIndex,
} from "../utils/roomGeometry";
import { getDoorSwingZone } from "../utils/aiLayoutSolver";

interface RoomFromMediaModalProps {
  open: boolean;
  onClose: () => void;
  activeRoomName: string;
  onApplyExtractedRoom: (
    result: ExtractedRoomResult,
    mode: "create" | "replace",
  ) => void;
}

interface QueuedMediaFile {
  id: string;
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
  sizeKb: number;
}

const MAX_FILES = 5;
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_DIM = 1600;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(new Error(`No se pudo leer el archivo ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

async function prepareMediaFile(file: File): Promise<QueuedMediaFile> {
  const lower = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || lower.endsWith(".pdf");
  const isImage =
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp)$/i.test(lower);

  if (!isPdf && !isImage) {
    throw new Error(
      `"${file.name}" no es compatible. Usa archivos PDF, JPG, PNG o WebP.`,
    );
  }

  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(
        `"${file.name}" supera el límite de 8 MB para planos PDF.`,
      );
    }
    const dataUrl = await readFileAsDataUrl(file);
    const base64 = dataUrl.split(",")[1] ?? "";
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      mimeType: "application/pdf",
      data: base64,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
    };
  }

  // Downscale large camera photos via canvas so uploads stay crisp & fast
  const rawDataUrl = await readFileAsDataUrl(file);
  const compressed = await new Promise<{
    dataUrl: string;
    mimeType: string;
    byteLength: number;
  }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        1,
        MAX_IMAGE_DIM / Math.max(img.width || 1, img.height || 1),
      );
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No se pudo procesar la imagen en el navegador."));
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      // Keep PNG when small & crisp (CAD floor plans), otherwise JPEG 0.86
      const outMime =
        file.type === "image/png" && targetW * targetH <= 1_400_000
          ? "image/png"
          : "image/jpeg";
      const outUrl = canvas.toDataURL(
        outMime,
        outMime === "image/jpeg" ? 0.86 : undefined,
      );
      const base64 = outUrl.split(",")[1] ?? "";
      const approxBytes = Math.floor((base64.length * 3) / 4);
      resolve({ dataUrl: outUrl, mimeType: outMime, byteLength: approxBytes });
    };
    img.onerror = () =>
      reject(new Error(`No se pudo decodificar la imagen "${file.name}".`));
    img.src = rawDataUrl;
  });

  if (compressed.byteLength > MAX_PDF_BYTES) {
    throw new Error(`"${file.name}" sigue superando 8 MB tras optimizarla.`);
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    mimeType: compressed.mimeType,
    data: compressed.dataUrl.split(",")[1] ?? "",
    previewUrl: compressed.dataUrl,
    sizeKb: Math.max(1, Math.round(compressed.byteLength / 1024)),
  };
}

function FloorplanPreviewSvg({
  room,
  architecture,
  furniture,
}: {
  room: RoomConfig;
  architecture: ArchitecturalElement[];
  furniture: FurnitureItem[];
}) {
  const polygon = getRoomFloorPolygonCm(room);
  const segments = getRoomWallSegments(room);
  const bounds = computePolygonBoundsCm(polygon);

  const svgW = 340;
  const svgH = 230;
  const pad = 34;
  const spanX = Math.max(120, bounds.maxX - bounds.minX);
  const spanZ = Math.max(120, bounds.maxZ - bounds.minZ);
  const scale = Math.min((svgW - pad * 2) / spanX, (svgH - pad * 2) / spanZ);
  const offX = (svgW - spanX * scale) * 0.5 - bounds.minX * scale;
  const offZ = (svgH - spanZ * scale) * 0.5 - bounds.minZ * scale;

  const toX = (xCm: number) => xCm * scale + offX;
  const toY = (zCm: number) => zCm * scale + offZ;

  const polyPoints = polygon.map((p) => `${toX(p.xCm)},${toY(p.zCm)}`).join(" ");

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-[210px] sm:h-[230px] bg-white border border-[#dcd6ca] select-none"
      aria-label="Vista previa 2D de la planta detectada"
    >
      {/* Floor polygon */}
      <polygon
        points={polyPoints}
        fill="#f5f1e8"
        stroke="#1c1b18"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />

      {/* Furniture footprints */}
      {furniture.map((f) => {
        const cx = toX(f.xCm);
        const cy = toY(f.zCm);
        const fw = Math.max(6, f.widthCm * scale);
        const fd = Math.max(6, f.depthCm * scale);
        const isRug = f.category === "rug";
        return (
          <g
            key={f.id}
            transform={`translate(${cx}, ${cy}) rotate(${-f.rotationDeg})`}
          >
            <rect
              x={-fw / 2}
              y={-fd / 2}
              width={fw}
              height={fd}
              fill={isRug ? "#e7dfd1" : "#ded7ca"}
              fillOpacity={isRug ? 0.55 : 0.85}
              stroke={isRug ? "#a89f90" : "#6d675d"}
              strokeWidth={1}
              strokeDasharray={isRug ? "3 2" : undefined}
            />
          </g>
        );
      })}

      {/* Floor architectural obstacles (columns / partitions) */}
      {architecture
        .filter((a) => a.placement === "floor")
        .map((a) => {
          const cx = toX(a.xCm);
          const cy = toY(a.zCm);
          if (a.kind === "round-column") {
            return (
              <circle
                key={a.id}
                cx={cx}
                cy={cy}
                r={Math.max(4, (a.widthCm * 0.5) * scale)}
                fill="#1c1b18"
                fillOpacity={0.85}
              />
            );
          }
          const aw = Math.max(5, a.widthCm * scale);
          const ad = Math.max(5, a.depthCm * scale);
          return (
            <g
              key={a.id}
              transform={`translate(${cx}, ${cy}) rotate(${-a.rotationDeg})`}
            >
              <rect
                x={-aw / 2}
                y={-ad / 2}
                width={aw}
                height={ad}
                fill="#1c1b18"
                fillOpacity={0.85}
              />
            </g>
          );
        })}

      {/* Wall openings: windows, french-windows, doors + door swing arcs */}
      {architecture
        .filter((a) => a.placement === "wall")
        .map((a) => {
          const wallIdx = resolveWallSegmentIndex(
            room,
            a.wall ?? "north",
            a.wallIndex,
          );
          const anchor = getWallMountAnchor(room, a.wall ?? "north", wallIdx);
          const halfW = a.widthCm * 0.5;
          const x1 = toX(
            anchor.anchorXCm + anchor.rightX * (a.offsetXCm - halfW),
          );
          const y1 = toY(
            anchor.anchorZCm + anchor.rightZ * (a.offsetXCm - halfW),
          );
          const x2 = toX(
            anchor.anchorXCm + anchor.rightX * (a.offsetXCm + halfW),
          );
          const y2 = toY(
            anchor.anchorZCm + anchor.rightZ * (a.offsetXCm + halfW),
          );

          if (a.kind === "door") {
            const swing = getDoorSwingZone(a, room);
            let arcPath = "";
            if (swing) {
              const hx = toX(swing.hingeXCm);
              const hy = toY(swing.hingeZCm);
              const lx = toX(swing.hingeXCm + swing.uX * swing.radiusCm);
              const ly = toY(swing.hingeZCm + swing.uZ * swing.radiusCm);
              const ox = toX(swing.hingeXCm + swing.vX * swing.radiusCm);
              const oy = toY(swing.hingeZCm + swing.vZ * swing.radiusCm);
              const rPx = swing.radiusCm * scale;
              // Determine SVG sweep direction from cross product of U and V
              const cross = swing.uX * swing.vZ - swing.uZ * swing.vX;
              const sweepFlag = cross >= 0 ? 1 : 0;
              arcPath = `M ${hx} ${hy} L ${lx} ${ly} A ${rPx} ${rPx} 0 0 ${sweepFlag} ${ox} ${oy} Z`;
            }
            return (
              <g key={a.id}>
                {arcPath && (
                  <path
                    d={arcPath}
                    fill="#b45309"
                    fillOpacity={0.14}
                    stroke="#b45309"
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                  />
                )}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#fcfbf8"
                  strokeWidth={4}
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#b45309"
                  strokeWidth={2}
                />
              </g>
            );
          }

          if (a.kind === "window" || a.kind === "french-window") {
            return (
              <g key={a.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#ffffff"
                  strokeWidth={4.2}
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#0369a1"
                  strokeWidth={2.2}
                />
              </g>
            );
          }

          return (
            <line
              key={a.id}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#78716c"
              strokeWidth={3}
            />
          );
        })}

      {/* Wall dimension labels */}
      {segments.map((seg) => {
        const mx = toX((seg.a.xCm + seg.b.xCm) * 0.5);
        const my = toY((seg.a.zCm + seg.b.zCm) * 0.5);
        const lx = Math.max(24, Math.min(svgW - 24, mx + seg.outwardX * 16));
        const ly = Math.max(12, Math.min(svgH - 10, my + seg.outwardZ * 14));
        return (
          <text
            key={seg.index}
            x={lx}
            y={ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={9.5}
            fontWeight={600}
            fill="#4c4841"
          >
            {Math.round(seg.lengthCm)} cm
          </text>
        );
      })}
    </svg>
  );
}

export function RoomFromMediaModal({
  open,
  onClose,
  activeRoomName,
  onApplyExtractedRoom,
}: RoomFromMediaModalProps) {
  const [files, setFiles] = useState<QueuedMediaFile[]>([]);
  const [roomName, setRoomName] = useState("");
  const [notes, setNotes] = useState("");
  const [includeFurniture, setIncludeFurniture] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractedRoomResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !analyzing) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, analyzing, onClose]);

  const handleAddFiles = useCallback(
    async (incoming: FileList | File[]) => {
      setError(null);
      const list = Array.from(incoming);
      if (list.length === 0) return;

      const remaining = MAX_FILES - files.length;
      if (remaining <= 0) {
        setError(`Máximo ${MAX_FILES} archivos por análisis.`);
        return;
      }

      const slice = list.slice(0, remaining);
      const prepared: QueuedMediaFile[] = [];
      for (const file of slice) {
        try {
          prepared.push(await prepareMediaFile(file));
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar uno de los archivos.",
          );
        }
      }

      if (prepared.length > 0) {
        setFiles((prev) => [...prev, ...prepared].slice(0, MAX_FILES));
      }
      if (list.length > remaining) {
        setError(`Se han añadido los primeros ${remaining} archivos (máx. ${MAX_FILES}).`);
      }
    },
    [files.length],
  );

  const handleAnalyze = async () => {
    if (files.length === 0 || analyzing) return;
    setAnalyzing(true);
    setError(null);

    try {
      const response = await fetch("/api/ai/room-from-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: files.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            data: f.data,
          })),
          roomName: roomName.trim(),
          notes: notes.trim(),
          includeFurniture,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : "Error analizando los archivos.",
        );
      }

      setResult(payload as ExtractedRoomResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo analizar el plano o las fotos.",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleResetAll = () => {
    setResult(null);
    setError(null);
  };

  const handleConfirm = (mode: "create" | "replace") => {
    if (!result) return;
    onApplyExtractedRoom(result, mode);
    setResult(null);
    setFiles([]);
    setRoomName("");
    setNotes("");
    setError(null);
    onClose();
  };

  if (!open) return null;

  const confidenceLabel =
    result?.confidence === "high"
      ? "Alta (cotas detectadas)"
      : result?.confidence === "low"
        ? "Estimada (sin cotas)"
        : "Media (proporciones)";

  const areaSqM = result
    ? computePolygonAreaSqM(getRoomFloorPolygonCm(result.room))
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crear habitación desde fotos y planos"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[88vh] bg-[#fcfbf8] border-t sm:border border-[#dcd6ca] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4 border-b border-[#e5dfd4]">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[#1c1b18]">
              Crear habitación desde fotos o plano
            </h2>
            <p className="text-xs text-[#6d675d] mt-0.5">
              Sube un plano (PDF, JPG, PNG) y/o fotos de la estancia para reconstruirla en 3D
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={analyzing}
            aria-label="Cerrar"
            className="p-1.5 text-[#5d574e] hover:text-[#1c1b18] disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
          {!result ? (
            <>
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.length) {
                    void handleAddFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? "border-[#b45309] bg-[#fdf6ec]"
                    : "border-[#cfc8ba] bg-[#f6f3ec] hover:border-[#8a8377]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void handleAddFiles(e.target.files);
                    }
                    e.target.value = "";
                  }}
                />
                <Upload className="w-6 h-6 mx-auto text-[#5d574e] mb-2" />
                <p className="text-xs sm:text-sm font-medium text-[#1c1b18]">
                  Arrastra aquí planos o fotos, o haz clic para seleccionar
                </p>
                <p className="text-[11px] text-[#6d675d] mt-1">
                  PDF, JPG, PNG o WebP · Hasta {MAX_FILES} archivos (máx. 8 MB por archivo)
                </p>
              </div>

              {/* Uploaded files list */}
              {files.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {files.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center gap-2.5 bg-white border border-[#dcd6ca] p-2"
                    >
                      {f.previewUrl ? (
                        <img
                          src={f.previewUrl}
                          alt={f.name}
                          className="w-11 h-11 object-cover border border-[#e5dfd4] shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 bg-[#f6f3ec] border border-[#e5dfd4] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5 text-[#b45309]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#1c1b18] truncate">
                          {f.name}
                        </p>
                        <p className="text-[11px] text-[#6d675d] tabular-nums">
                          {f.mimeType === "application/pdf" ? "Plano PDF" : "Imagen"} ·{" "}
                          {f.sizeKb >= 1024
                            ? `${(f.sizeKb / 1024).toFixed(1)} MB`
                            : `${f.sizeKb} KB`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFiles((prev) => prev.filter((item) => item.id !== f.id));
                        }}
                        aria-label={`Quitar ${f.name}`}
                        className="p-1.5 text-[#756e62] hover:text-[#b91c1c] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Optional Name & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#4c4841]">
                    Nombre de la estancia (opcional)
                  </span>
                  <input
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Ej. Dormitorio principal, Salón..."
                    maxLength={60}
                    className="w-full bg-white border border-[#cfc8ba] px-2.5 py-1.5 text-xs text-[#1c1b18] focus:outline-none focus:border-[#1c1b18]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#4c4841]">
                    Referencia o estancia a extraer (opcional)
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ej. Dormitorio 2 del plano, techo 265 cm..."
                    maxLength={500}
                    className="w-full bg-white border border-[#cfc8ba] px-2.5 py-1.5 text-xs text-[#1c1b18] focus:outline-none focus:border-[#1c1b18]"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#3b3832] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeFurniture}
                  onChange={(e) => setIncludeFurniture(e.target.checked)}
                  className="accent-[#1c1b18] w-3.5 h-3.5"
                />
                Incluir también los muebles detectados en las fotos o el plano
              </label>
            </>
          ) : (
            /* Step 2: Extracted 2D preview + quick verification */
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
                <FloorplanPreviewSvg
                  room={result.room}
                  architecture={result.architecture}
                  furniture={result.furniture}
                />

                <div className="space-y-2.5 text-xs">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#6d675d]">
                      Nombre de la habitación
                    </span>
                    <input
                      type="text"
                      value={result.name}
                      onChange={(e) =>
                        setResult({ ...result, name: e.target.value.slice(0, 60) })
                      }
                      className="w-full bg-white border border-[#cfc8ba] px-2.5 py-1.5 text-xs font-medium text-[#1c1b18]"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="block bg-[#f6f3ec] border border-[#e5dfd4] p-2">
                      <span className="block text-[10px] text-[#6d675d]">Ancho (cm)</span>
                      <input
                        type="number"
                        min={160}
                        max={1100}
                        value={result.room.widthCm}
                        onChange={(e) => {
                          const v = Math.max(160, Math.min(1100, Number(e.target.value) || 160));
                          setResult({ ...result, room: { ...result.room, widthCm: v } });
                        }}
                        className="w-full bg-transparent text-xs font-semibold text-[#1c1b18] tabular-nums focus:outline-none mt-0.5"
                      />
                    </label>
                    <label className="block bg-[#f6f3ec] border border-[#e5dfd4] p-2">
                      <span className="block text-[10px] text-[#6d675d]">Fondo (cm)</span>
                      <input
                        type="number"
                        min={160}
                        max={1100}
                        value={result.room.depthCm}
                        onChange={(e) => {
                          const v = Math.max(160, Math.min(1100, Number(e.target.value) || 160));
                          setResult({ ...result, room: { ...result.room, depthCm: v } });
                        }}
                        className="w-full bg-transparent text-xs font-semibold text-[#1c1b18] tabular-nums focus:outline-none mt-0.5"
                      />
                    </label>
                    <label className="block bg-[#f6f3ec] border border-[#e5dfd4] p-2">
                      <span className="block text-[10px] text-[#6d675d]">Alto (cm)</span>
                      <input
                        type="number"
                        min={200}
                        max={420}
                        value={result.room.heightCm}
                        onChange={(e) => {
                          const v = Math.max(200, Math.min(420, Number(e.target.value) || 260));
                          setResult({ ...result, room: { ...result.room, heightCm: v } });
                        }}
                        className="w-full bg-transparent text-xs font-semibold text-[#1c1b18] tabular-nums focus:outline-none mt-0.5"
                      />
                    </label>
                  </div>

                  <div className="bg-[#f6f3ec] border border-[#e5dfd4] p-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[#6d675d]">Planta y superficie</span>
                      <span className="font-semibold text-[#1c1b18] tabular-nums">
                        {getShapeDisplayLabel(result.room)} · {areaSqM.toFixed(1)} m²
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#6d675d]">Precisión</span>
                      <span className="font-medium text-[#1c1b18]">
                        {confidenceLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#6d675d]">Elementos detectados</span>
                      <span className="font-medium text-[#1c1b18] tabular-nums">
                        {result.architecture.length} arq. · {result.furniture.length} muebles
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#4c4841] bg-[#f6f3ec] border-l-2 border-[#b45309] px-3 py-2">
                {result.notes}
              </p>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6d675d]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#b45309] inline-block" />
                  Puertas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#0369a1] inline-block" />
                  Ventanas / Balconeras
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-[#1c1b18] inline-block" />
                  Columnas / Tabiques
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-[#ded7ca] border border-[#6d675d] inline-block" />
                  Muebles
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 border-t border-[#e5dfd4] bg-[#f6f3ec]">
          {!result ? (
            <>
              <span className="text-[11px] text-[#6d675d] inline-flex items-center gap-1.5">
                <FileImage className="w-3.5 h-3.5" />
                {files.length === 0
                  ? "Puedes combinar un plano PDF con fotos reales"
                  : `${files.length} archivo${files.length > 1 ? "s" : ""} listo${files.length > 1 ? "s" : ""} para analizar`}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={analyzing}
                  className="px-3 py-1.5 text-xs text-[#5d574e] hover:text-[#1c1b18] disabled:opacity-40 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={files.length === 0 || analyzing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] disabled:opacity-40 cursor-pointer"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Analizando plano...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Analizar y generar
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#5d574e] hover:text-[#1c1b18] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Cambiar archivos
              </button>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => handleConfirm("replace")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#cfc8ba] bg-white text-[#1c1b18] hover:border-[#1c1b18] cursor-pointer"
                  title={`Sustituir el contenido de "${activeRoomName}"`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Aplicar a actual
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirm("create")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Crear nueva habitación
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
