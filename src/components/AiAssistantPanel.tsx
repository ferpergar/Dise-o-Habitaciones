import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { getShapeDisplayLabel } from "../utils/roomGeometry";
import type { AiChatMessage, AiRoomAction, RoomProject } from "../types/studio";

interface AiAssistantPanelProps {
  activeRoom: RoomProject;
  messages: AiChatMessage[];
  loading: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onApplyAllActions: (messageId: string, actions: AiRoomAction[]) => void;
  onApplySingleAction: (
    messageId: string,
    actionIndex: number,
    action: AiRoomAction,
  ) => void;
  onUndoMessage: (messageId: string) => void;
  onClearChat: () => void;
}

const WALL_LABELS: Record<string, string> = {
  north: "Norte",
  south: "Sur",
  west: "Oeste",
  east: "Este",
  all: "Todas las paredes",
};

function formatActionDetail(action: AiRoomAction): string {
  switch (action.type) {
    case "add_furniture": {
      const dims =
        action.widthCm && action.depthCm
          ? `${action.widthCm}×${action.depthCm} cm`
          : "";
      const price =
        typeof action.priceEur === "number" && action.priceEur > 0
          ? `${Math.round(action.priceEur)} €`
          : "";
      return [action.retailer, dims, price].filter(Boolean).join(" · ");
    }
    case "add_frame": {
      const wall = action.wall ? `Pared ${WALL_LABELS[action.wall] ?? action.wall}` : "";
      const dims =
        action.widthCm && action.heightCm
          ? `${action.widthCm}×${action.heightCm} cm`
          : "";
      return [wall, dims].filter(Boolean).join(" · ");
    }
    case "add_architecture": {
      const wall =
        action.archKind !== "column" &&
        action.archKind !== "round-column" &&
        action.archKind !== "partition" &&
        action.wall
          ? `Pared ${WALL_LABELS[action.wall] ?? action.wall}`
          : "En planta";
      const dims =
        action.widthCm && action.heightCm
          ? `${action.widthCm}×${action.heightCm} cm`
          : "";
      return [wall, dims].filter(Boolean).join(" · ");
    }
    case "paint_wall": {
      const target = action.wallTarget
        ? WALL_LABELS[action.wallTarget] ?? action.wallTarget
        : "Todas las paredes";
      return `${target} · ${action.colorHex ?? ""}`;
    }
    case "set_floor_tone": {
      const labels: Record<string, string> = {
        "oak-natural": "Roble natural",
        "oak-light": "Roble claro",
        "ash-grey": "Fresno gris",
      };
      return labels[action.floorTone ?? "oak-natural"] ?? "Suelo";
    }
    case "remove_item":
      return "Retirar del plano";
    case "clear_furniture":
      return "Vaciar muebles actuales";
    case "clear_frames":
      return action.wall
        ? `Vaciar cuadros pared ${WALL_LABELS[action.wall] ?? action.wall}`
        : "Vaciar cuadros";
    default:
      return "";
  }
}

function getActionKindTag(action: AiRoomAction): string {
  switch (action.type) {
    case "add_furniture":
      return "Mueble";
    case "add_frame":
      return "Cuadro";
    case "add_architecture":
      return "Estructura";
    case "paint_wall":
      return "Pintura";
    case "set_floor_tone":
      return "Suelo";
    case "remove_item":
    case "clear_furniture":
    case "clear_frames":
      return "Retirar";
    default:
      return "Cambio";
  }
}

export function AiAssistantPanel({
  activeRoom,
  messages,
  loading,
  error,
  onSendMessage,
  onApplyAllActions,
  onApplySingleAction,
  onUndoMessage,
  onClearChat,
}: AiAssistantPanelProps) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, loading]);

  const quickPrompts = useMemo(() => {
    const lower = activeRoom.name.toLowerCase();
    if (lower.includes("dormitorio") || lower.includes("habitaci")) {
      return [
        "¿Qué muebles propones para este dormitorio?",
        "Amuebla el dormitorio en estilo nórdico cálido",
        "Añade cómoda, lámpara de pie y díptico sobre la cama",
        "Pinta la pared norte en verde salvia y añade ventana",
      ];
    }
    if (lower.includes("despacho") || lower.includes("estudio") || lower.includes("oficina")) {
      return [
        "Propón una distribución ergonómica para teletrabajo",
        "Coloca escritorio, librería, silla y planta en el plano",
        "Añade una ventana en la pared norte y cuadros minimalistas",
        "Cambia las paredes a tono lino cálido y suelo roble claro",
      ];
    }
    return [
      "¿Qué muebles propones para esta estancia?",
      "Amuebla el salón desde cero en estilo nórdico",
      "Añade sofá, alfombra, lámpara y cuadros en la pared norte",
      "Incorpora ventana en pared este y pinta las paredes de arena",
    ];
  }, [activeRoom.name]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || loading) return;
    setDraft("");
    onSendMessage(trimmed);
  };

  const shapeLabel =
    activeRoom.room.shapeType && activeRoom.room.shapeType !== "rectangle"
      ? ` · ${getShapeDisplayLabel(activeRoom.room)}`
      : "";

  return (
    <div className="space-y-2">
      {/* Slim header */}
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#e7e2d8] text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#756e62] shrink-0" />
          <span className="font-semibold text-[#1c1b18] truncate">
            Asistente de Interiorismo
          </span>
          <span className="text-[#8a8377] hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-[#5d574e] truncate hidden sm:inline">
            {activeRoom.name} ({activeRoom.room.widthCm}×{activeRoom.room.depthCm} cm
            {shapeLabel})
          </span>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[#6d675d] hover:text-[#1c1b18] border border-[#dfd9cd] bg-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            title="Vaciar conversación de esta estancia"
          >
            <Trash2 className="w-3 h-3" />
            Limpiar chat
          </button>
        )}
      </div>

      {/* Scrollable conversation / empty starter state */}
      <div
        ref={scrollRef}
        className="max-h-[195px] md:max-h-[225px] overflow-y-auto overscroll-contain space-y-2 pr-1"
      >
        {messages.length === 0 ? (
          <div className="space-y-2 py-0.5">
            <p className="text-xs text-[#5d574e] leading-relaxed">
              Coméntame cómo usas <strong className="font-medium text-[#1c1b18]">{activeRoom.name}</strong>, qué estilo prefieres o qué muebles quieres añadir. Puedo proponerte ideas o incorporarlos directamente en el plano 3D.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => onSendMessage(prompt)}
                  className="text-left px-2.5 py-1.5 text-xs bg-white border border-[#dfd9cd] text-[#2f2c27] hover:border-[#1c1b18] hover:bg-[#f6f3ec] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const actions = msg.actions ?? [];
            const appliedSet = new Set(msg.appliedActionIndices ?? []);
            const allApplied =
              Boolean(msg.applied) ||
              (actions.length > 0 && appliedSet.size >= actions.length);

            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[85%] px-2.5 py-2 text-xs space-y-2 ${
                    isUser
                      ? "bg-[#1c1b18] text-[#faf9f6]"
                      : "bg-white border border-[#dfd9cd] text-[#1c1b18]"
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-line">{msg.content}</p>

                  {!isUser && actions.length > 0 && (
                    <div className="border-t border-[#ece7de] pt-1.5 space-y-1.5">
                      <div className="space-y-1">
                        {actions.map((action, idx) => {
                          const isItemApplied = allApplied || appliedSet.has(idx);
                          const detail = formatActionDetail(action);
                          return (
                            <div
                              key={`${msg.id}-act-${idx}`}
                              className="flex items-center justify-between gap-2 bg-[#faf8f4] border border-[#eae4d9] px-2 py-1"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[10px] font-mono uppercase tracking-wide text-[#756e62] shrink-0">
                                    {getActionKindTag(action)}
                                  </span>
                                  <span className="font-medium text-[#1c1b18] truncate">
                                    {action.label}
                                  </span>
                                </div>
                                {detail && (
                                  <div className="text-[11px] text-[#6d675d] truncate tabular-nums">
                                    {detail}
                                  </div>
                                )}
                              </div>

                              {isItemApplied ? (
                                <span className="inline-flex items-center gap-0.5 text-[11px] text-[#4e6b4f] font-medium whitespace-nowrap shrink-0">
                                  <Check className="w-3 h-3" />
                                  En plano
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onApplySingleAction(msg.id, idx, action)
                                  }
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-medium bg-white border border-[#cfc8ba] text-[#1c1b18] hover:border-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Añadir
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {allApplied ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#4e6b4f] font-medium">
                            <Check className="w-3.5 h-3.5" />
                            {msg.autoApplied
                              ? "Incorporado automáticamente al plano"
                              : "Propuesta aplicada al plano"}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onApplyAllActions(msg.id, actions)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#1c1b18] text-[#faf9f6] hover:bg-[#33312c] whitespace-nowrap cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Incorporar todo al plano ({actions.length})
                          </button>
                        )}

                        {msg.canUndo && (
                          <button
                            type="button"
                            onClick={() => onUndoMessage(msg.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[#cfc8ba] bg-white text-[#4c4841] hover:text-[#1c1b18] hover:border-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Deshacer
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs bg-white border border-[#dfd9cd] text-[#5d574e]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1c1b18]" />
              Diseñando propuesta para {activeRoom.name}...
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="px-2.5 py-1.5 text-xs bg-[#fbefed] border border-[#e3c1bc] text-[#8d2d20]">
          {error}
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={loading}
          placeholder={`Escribe para ${activeRoom.name} (ej. "pon un sofá, alfombra y lámpara")...`}
          className="flex-1 min-w-0 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-2.5 py-1.5 text-sm sm:text-xs text-[#1c1b18] placeholder:text-[#8a8377]"
        />
        <button
          type="submit"
          disabled={loading || !draft.trim()}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#1c1b18] text-[#faf9f6] hover:bg-[#33312c] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Enviar</span>
        </button>
      </form>
    </div>
  );
}
