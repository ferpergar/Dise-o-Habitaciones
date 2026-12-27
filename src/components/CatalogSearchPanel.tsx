import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, Loader2, Plus, RotateCcw, Search, X } from "lucide-react";
import {
  CATALOG_CATEGORIES,
  CATALOG_RETAILERS,
  CURATED_CATALOG,
  type CatalogCategoryFilter,
  type CatalogFrameProduct,
  type CatalogFurnitureProduct,
  type CatalogProduct,
  type CatalogRetailerFilter,
} from "../data/catalog";
import type {
  IkeaSearchItem,
  LeroySearchItem,
  WallId,
} from "../types/studio";

interface CatalogSearchPanelProps {
  activeRoomName: string;
  activeWall: WallId;
  initialQuery?: {
    retailer: "leroy" | "ikea";
    query: string;
    sizeLabel?: string;
    finish?: string;
  } | null;
  onConsumeInitialQuery?: () => void;
  onAddCatalogFurniture: (item: CatalogFurnitureProduct) => void;
  onAddCatalogFrame: (item: CatalogFrameProduct) => void;
  onAddLeroyFrame: (item: LeroySearchItem) => void;
  onAddIkeaFurniture: (item: IkeaSearchItem) => void;
}

const CATEGORY_LABEL_MAP: Record<CatalogCategoryFilter, string> =
  CATALOG_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item.label;
      return acc;
    },
    {} as Record<CatalogCategoryFilter, string>,
  );

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function CatalogSearchPanel({
  activeRoomName,
  activeWall,
  initialQuery,
  onConsumeInitialQuery,
  onAddCatalogFurniture,
  onAddCatalogFrame,
  onAddLeroyFrame,
  onAddIkeaFurniture,
}: CatalogSearchPanelProps) {
  const [selectedRetailer, setSelectedRetailer] =
    useState<CatalogRetailerFilter>("all");
  const [selectedCategory, setSelectedCategory] =
    useState<CatalogCategoryFilter>("all");
  const [filterText, setFilterText] = useState("");
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);

  // Optional direct live search (IKEA Spain API / Leroy Merlin frame lookup — zero Gemini)
  const [liveMode, setLiveMode] = useState<"none" | "ikea" | "leroy">("none");
  const [liveQueryLabel, setLiveQueryLabel] = useState("");
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [liveIkeaResults, setLiveIkeaResults] = useState<IkeaSearchItem[]>([]);
  const [liveLeroyResults, setLiveLeroyResults] = useState<LeroySearchItem[]>(
    [],
  );

  const wallName =
    activeWall === "north"
      ? "Pared Norte"
      : activeWall === "south"
        ? "Pared Sur"
        : activeWall === "west"
          ? "Pared Oeste"
          : "Pared Este";

  const markRecentlyAdded = (id: string) => {
    setRecentlyAddedId(id);
    window.setTimeout(() => {
      setRecentlyAddedId((prev) => (prev === id ? null : prev));
    }, 1100);
  };

  const exitLiveMode = () => {
    setLiveMode("none");
    setLiveError(null);
    setLiveNotice(null);
    setLiveIkeaResults([]);
    setLiveLeroyResults([]);
  };

  const runLiveSearch = async (
    targetRetailer: "leroy" | "ikea",
    searchText: string,
    sizeLabel?: string,
    frameFinish?: string,
  ) => {
    const trimmed = searchText.trim();
    if (!trimmed && !sizeLabel) return;

    setLoadingLive(true);
    setLiveError(null);
    setLiveNotice(null);
    setLiveMode(targetRetailer);
    setLiveQueryLabel(trimmed || sizeLabel || "");

    try {
      const endpoint =
        targetRetailer === "leroy"
          ? "/api/leroy-merlin/search"
          : "/api/ikea/search";
      const payload =
        targetRetailer === "leroy"
          ? { query: trimmed, sizeLabel, frameFinish }
          : { query: trimmed };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        setLiveError(
          typeof data?.error === "string"
            ? data.error
            : "No se pudo consultar el catálogo.",
        );
        setLiveIkeaResults([]);
        setLiveLeroyResults([]);
        return;
      }

      if (targetRetailer === "leroy") {
        setLiveLeroyResults(Array.isArray(data.items) ? data.items : []);
        setLiveIkeaResults([]);
      } else {
        setLiveIkeaResults(Array.isArray(data.items) ? data.items : []);
        setLiveLeroyResults([]);
      }
      setLiveNotice(typeof data.notice === "string" ? data.notice : null);
    } catch {
      setLiveError("No se pudo conectar con el servidor de búsqueda.");
    } finally {
      setLoadingLive(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setSelectedRetailer(
        initialQuery.retailer === "leroy" ? "Leroy Merlin" : "IKEA",
      );
      if (initialQuery.retailer === "leroy") {
        setSelectedCategory("frame");
      }
      setFilterText(initialQuery.query);
      void runLiveSearch(
        initialQuery.retailer,
        initialQuery.query,
        initialQuery.sizeLabel,
        initialQuery.finish,
      );
      onConsumeInitialQuery?.();
    }
  }, [initialQuery, onConsumeInitialQuery]);

  // Count products per retailer for the top store tabs
  const retailerCounts = useMemo(() => {
    let ikea = 0;
    let leroy = 0;
    for (const item of CURATED_CATALOG) {
      if (item.retailer === "IKEA") ikea += 1;
      else if (item.retailer === "Leroy Merlin") leroy += 1;
    }
    return {
      all: CURATED_CATALOG.length,
      IKEA: ikea,
      "Leroy Merlin": leroy,
    };
  }, []);

  // Count products per category for the currently selected retailer
  const categoryCounts = useMemo(() => {
    const counts: Record<CatalogCategoryFilter, number> = {
      all: 0,
      sofa: 0,
      chair: 0,
      table: 0,
      bookshelf: 0,
      sideboard: 0,
      bed: 0,
      lamp: 0,
      plant: 0,
      rug: 0,
      frame: 0,
    };

    for (const item of CURATED_CATALOG) {
      if (
        selectedRetailer !== "all" &&
        item.retailer !== selectedRetailer
      ) {
        continue;
      }
      counts.all += 1;
      counts[item.category] += 1;
    }
    return counts;
  }, [selectedRetailer]);

  // Filtered curated catalog items
  const filteredCatalog = useMemo(() => {
    const normalizedFilter = normalizeSearch(filterText.trim());

    return CURATED_CATALOG.filter((item) => {
      if (selectedRetailer !== "all" && item.retailer !== selectedRetailer) {
        return false;
      }
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }
      if (!normalizedFilter) return true;

      const haystack = normalizeSearch(
        `${item.name} ${item.series} ${item.retailer} ${CATEGORY_LABEL_MAP[item.category]} ${item.description}`,
      );
      return normalizedFilter
        .split(/\s+/)
        .every((token) => haystack.includes(token));
    });
  }, [selectedRetailer, selectedCategory, filterText]);

  const activeCategorySpec = useMemo(
    () =>
      CATALOG_CATEGORIES.find((c) => c.id === selectedCategory) ??
      CATALOG_CATEGORIES[0],
    [selectedCategory],
  );

  const handleTriggerLiveIkea = () => {
    const targetQuery = filterText.trim() || activeCategorySpec.ikeaLiveQuery;
    void runLiveSearch("ikea", targetQuery);
  };

  const handleAddCuratedProduct = (item: CatalogProduct) => {
    if (item.kind === "frame") {
      onAddCatalogFrame(item);
    } else {
      onAddCatalogFurniture(item);
    }
    markRecentlyAdded(item.id);
  };

  return (
    <div className="space-y-2">
      {/* Row 1: Retailer Tabs + Filter / Live IKEA Search */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
        <div className="overflow-x-auto no-scrollbar max-w-full">
          <div className="inline-flex border border-[#dad4c8] bg-[#f3f0e8] p-0.5 shrink-0">
            {CATALOG_RETAILERS.map((ret) => {
              const active = selectedRetailer === ret.id && liveMode === "none";
              return (
                <button
                  key={ret.id}
                  type="button"
                  onClick={() => {
                    setSelectedRetailer(ret.id);
                    if (liveMode !== "none") exitLiveMode();
                  }}
                  className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    active
                      ? ret.id === "Leroy Merlin"
                        ? "bg-[#2d6a4f] text-white"
                        : "bg-[#1c1b18] text-white"
                      : "text-[#4c4841] hover:text-[#1c1b18]"
                  }`}
                >
                  {ret.label}
                  <span
                    className={`ml-1 text-[10px] tabular-nums ${
                      active ? "text-white/75" : "text-[#8a8377]"
                    }`}
                  >
                    {retailerCounts[ret.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleTriggerLiveIkea();
          }}
          className="flex-1 min-w-0 sm:min-w-[220px] flex items-center gap-1.5"
        >
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={filterText}
              onChange={(e) => {
                setFilterText(e.target.value);
                if (liveMode !== "none" && !e.target.value.trim()) {
                  exitLiveMode();
                }
              }}
              placeholder="Filtrar (ej. silla, BILLY, sofá...)"
              className="w-full bg-white border border-[#d6d0c4] pl-2.5 pr-7 py-1.5 sm:py-1 text-sm sm:text-xs text-[#1c1b18] focus:outline-none focus:border-[#1c1b18]"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => {
                  setFilterText("");
                  if (liveMode !== "none") exitLiveMode();
                }}
                aria-label="Limpiar búsqueda"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#7a7367] hover:text-[#1c1b18] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loadingLive}
            title="Cargar hasta 24 artículos reales en directo desde IKEA España"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loadingLive ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span className="sm:hidden">IKEA</span>
            <span className="hidden sm:inline">
              {filterText.trim()
                ? "Buscar en IKEA"
                : selectedCategory === "all"
                  ? "+ En vivo IKEA"
                  : `+ ${activeCategorySpec.label} en IKEA`}
            </span>
          </button>
        </form>
      </div>

      {/* Row 2: Product Categories Strip */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
        {CATALOG_CATEGORIES.map((cat) => {
          const count = categoryCounts[cat.id];
          const active = selectedCategory === cat.id && liveMode === "none";
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.id);
                if (liveMode !== "none") exitLiveMode();
              }}
              className={`px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? "bg-[#1c1b18] text-white border-[#1c1b18] font-medium"
                  : "bg-white text-[#4c4841] border-[#dfd9cd] hover:border-[#1c1b18] hover:text-[#1c1b18]"
              }`}
            >
              {cat.label}
              <span
                className={`ml-1 tabular-nums ${
                  active ? "text-[#d4cfc5]" : "text-[#8a8377]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Search Banner (when user triggers live IKEA or Leroy lookup) */}
      {liveMode !== "none" && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f5f2ea] border border-[#dfd9cd] px-2.5 py-1.5 text-[11px] text-[#4c4841]">
          <span>
            {loadingLive
              ? `Consultando ${liveMode === "ikea" ? "IKEA España" : "Leroy Merlin"}…`
              : liveMode === "ikea"
                ? `Resultados en vivo de IKEA España para "${liveQueryLabel}" (${liveIkeaResults.length})`
                : `Marcos Leroy Merlin para "${liveQueryLabel}" (${liveLeroyResults.length})`}
          </span>
          <button
            type="button"
            onClick={exitLiveMode}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1c1b18] hover:underline whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Volver al catálogo
          </button>
        </div>
      )}

      {liveError && (
        <div className="border border-[#e3c3be] bg-[#fcf4f3] px-3 py-1.5 text-xs text-[#8f2e22]">
          {liveError}
        </div>
      )}

      {liveNotice && !liveError && liveMode !== "none" && (
        <div className="border border-[#e2d7be] bg-[#fbf8f0] px-2.5 py-1 text-[11px] text-[#6a5632]">
          {liveNotice}
        </div>
      )}

      {/* Product Grid: Curated Catalog View */}
      {liveMode === "none" && (
        <>
          {filteredCatalog.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#e5dfd3] bg-[#faf8f4] px-3 py-2.5 text-xs text-[#6d675d]">
              <span>
                No hay productos en esta categoría con &ldquo;{filterText}
                &rdquo;.
              </span>
              {filterText.trim() && (
                <button
                  type="button"
                  onClick={() => void runLiveSearch("ikea", filterText)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  Buscar &ldquo;{filterText.trim()}&rdquo; en IKEA España
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 sm:max-h-56 overflow-y-auto overscroll-contain pr-0.5 sm:pr-1">
              {filteredCatalog.map((item) => {
                const isAdded = recentlyAddedId === item.id;
                const dimensions =
                  item.kind === "frame"
                    ? `${item.widthCm}×${item.heightCm} cm`
                    : `${item.widthCm}×${item.depthCm}×${item.heightCm} cm`;

                return (
                  <div
                    key={item.id}
                    className="border border-[#e2dcd0] bg-white p-2 flex flex-col justify-between gap-1.5 hover:border-[#b9b1a2] transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 mt-0.5 border border-black/15 shrink-0"
                            style={{ backgroundColor: item.colorHex }}
                            aria-hidden="true"
                          />
                          <h4 className="text-xs font-semibold text-[#1c1b18] leading-snug truncate">
                            {item.name}
                          </h4>
                        </div>
                        <span className="text-xs font-mono font-semibold text-[#1c1b18] whitespace-nowrap tabular-nums">
                          {item.priceEur.toFixed(2)} €
                        </span>
                      </div>

                      <div className="text-[11px] text-[#6d675d] mt-0.5 tabular-nums truncate">
                        <span
                          className={
                            item.retailer === "Leroy Merlin"
                              ? "text-[#2d6a4f] font-medium"
                              : "text-[#1c1b18] font-medium"
                          }
                        >
                          {item.retailer}
                        </span>{" "}
                        · {CATEGORY_LABEL_MAP[item.category]} · {dimensions}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#f2eee6]">
                      <button
                        type="button"
                        onClick={() => handleAddCuratedProduct(item)}
                        className={`inline-flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          isAdded
                            ? "bg-[#2d6a4f] text-white"
                            : "bg-[#1c1b18] text-white hover:bg-[#33312c]"
                        }`}
                        title={
                          item.kind === "frame"
                            ? `Colgar en ${wallName}`
                            : `Añadir a ${activeRoomName}`
                        }
                      >
                        {isAdded ? (
                          <>
                            <Check className="w-3 h-3" />
                            {item.kind === "frame" ? "Colgado" : "Añadido"}
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            {item.kind === "frame"
                              ? `Colgar (${wallName.replace("Pared ", "")})`
                              : `Añadir a ${activeRoomName}`}
                          </>
                        )}
                      </button>

                      {item.productUrl && (
                        <a
                          href={item.productUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[11px] text-[#6d675d] hover:text-[#1c1b18] hover:underline whitespace-nowrap"
                        >
                          Ficha
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Live IKEA Results Grid */}
      {liveMode === "ikea" && liveIkeaResults.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 sm:max-h-56 overflow-y-auto overscroll-contain pr-0.5 sm:pr-1">
          {liveIkeaResults.map((item, idx) => {
            const key = `live-ikea-${item.name}-${idx}`;
            const isAdded = recentlyAddedId === key;
            return (
              <div
                key={key}
                className="border border-[#e2dcd0] bg-white p-2 flex flex-col justify-between gap-1.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 mt-0.5 border border-black/15 shrink-0"
                        style={{ backgroundColor: item.colorHex }}
                        aria-hidden="true"
                      />
                      <h4 className="text-xs font-semibold text-[#1c1b18] leading-snug truncate">
                        {item.name}
                      </h4>
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#1c1b18] whitespace-nowrap tabular-nums">
                      {item.priceEur.toFixed(2)} €
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6d675d] mt-0.5 tabular-nums truncate">
                    IKEA · {item.widthCm}×{item.depthCm}×{item.heightCm} cm
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#f2eee6]">
                  <button
                    type="button"
                    onClick={() => {
                      onAddIkeaFurniture(item);
                      markRecentlyAdded(key);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      isAdded
                        ? "bg-[#2d6a4f] text-white"
                        : "bg-[#1c1b18] text-white hover:bg-[#33312c]"
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3 h-3" />
                        Añadido
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        Añadir a {activeRoomName}
                      </>
                    )}
                  </button>
                  {item.productUrl && (
                    <a
                      href={item.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] text-[#6d675d] hover:text-[#1c1b18] hover:underline whitespace-nowrap"
                    >
                      Ficha
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Leroy Merlin Frame Lookup Results Grid */}
      {liveMode === "leroy" && liveLeroyResults.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 sm:max-h-56 overflow-y-auto overscroll-contain pr-0.5 sm:pr-1">
          {liveLeroyResults.map((item, idx) => {
            const key = `live-leroy-${item.name}-${idx}`;
            const isAdded = recentlyAddedId === key;
            return (
              <div
                key={key}
                className="border border-[#e2dcd0] bg-white p-2 flex flex-col justify-between gap-1.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#1c1b18] leading-snug truncate">
                      {item.name}
                    </h4>
                    <span className="text-xs font-mono font-semibold text-[#2d6a4f] whitespace-nowrap tabular-nums">
                      {item.priceEur.toFixed(2)} €
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6d675d] mt-0.5 tabular-nums truncate">
                    Leroy Merlin · {item.widthCm}×{item.heightCm} cm ·{" "}
                    {item.series}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#f2eee6]">
                  <button
                    type="button"
                    onClick={() => {
                      onAddLeroyFrame(item);
                      markRecentlyAdded(key);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      isAdded
                        ? "bg-[#2d6a4f] text-white"
                        : "bg-[#1c1b18] text-white hover:bg-[#33312c]"
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3 h-3" />
                        Colgado
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        Colgar ({wallName.replace("Pared ", "")})
                      </>
                    )}
                  </button>
                  {item.productUrl && (
                    <a
                      href={item.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] text-[#2d6a4f] hover:underline whitespace-nowrap"
                    >
                      Ficha
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
