import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

const PORT = Number(readCliArg("--port") || process.env.PORT) || 3000;
const HOST = readCliArg("--host") || "0.0.0.0";
const IS_PRODUCTION = process.env.NODE_ENV === "production";

interface GroundedSource {
  url: string;
  title: string;
}

interface LeroyCatalogRecord {
  name: string;
  series: string;
  itemType: "marco" | "cuadro" | "lienzo";
  finish: "oak" | "black" | "white" | "walnut" | "gold";
  widthCm: number;
  heightCm: number;
  priceEur: number;
  hasMat: boolean;
  description: string;
  keywords: string;
}

const LEROY_REFERENCE_CATALOG: LeroyCatalogRecord[] = [
  {
    name: "Marco INSPIRE Milo Roble 21×30 cm",
    series: "INSPIRE Milo",
    itemType: "marco",
    finish: "oak",
    widthCm: 21,
    heightCm: 30,
    priceEur: 6.99,
    hasMat: true,
    description: "Marco A4 en efecto roble natural con paspartú extraíble y fijación vertical u horizontal.",
    keywords: "21x30 a4 roble madera milo marco fotos paspartu",
  },
  {
    name: "Marco INSPIRE Sofia Negro 21×30 cm",
    series: "INSPIRE Sofia",
    itemType: "marco",
    finish: "black",
    widthCm: 21,
    heightCm: 30,
    priceEur: 7.49,
    hasMat: true,
    description: "Perfil estrecho negro mate para láminas A4 y composiciones de galería.",
    keywords: "21x30 a4 negro aluminio sofia marco fotos",
  },
  {
    name: "Marco INSPIRE Milo Roble 30×40 cm",
    series: "INSPIRE Milo",
    itemType: "marco",
    finish: "oak",
    widthCm: 30,
    heightCm: 40,
    priceEur: 9.99,
    hasMat: true,
    description: "Marco nórdico de madera efecto roble con paspartú blanco incluido.",
    keywords: "30x40 roble madera milo paspartu marco fotos",
  },
  {
    name: "Marco INSPIRE Sofia Negro 30×40 cm",
    series: "INSPIRE Sofia",
    itemType: "marco",
    finish: "black",
    widthCm: 30,
    heightCm: 40,
    priceEur: 10.99,
    hasMat: true,
    description: "Marco minimalista en negro mate con frente protector ligero.",
    keywords: "30x40 negro sofia aluminio paspartu marco",
  },
  {
    name: "Marco INSPIRE Clara Blanco 30×40 cm",
    series: "INSPIRE Clara",
    itemType: "marco",
    finish: "white",
    widthCm: 30,
    heightCm: 40,
    priceEur: 8.99,
    hasMat: true,
    description: "Marco blanco galería de líneas limpias ideal para dormitorios y pasillos.",
    keywords: "30x40 blanco clara paspartu galeria marco",
  },
  {
    name: "Marco INSPIRE Milo Roble 40×50 cm",
    series: "INSPIRE Milo",
    itemType: "marco",
    finish: "oak",
    widthCm: 40,
    heightCm: 50,
    priceEur: 13.99,
    hasMat: true,
    description: "Formato medio 40×50 cm en roble natural con paspartú desmontable.",
    keywords: "40x50 roble madera milo paspartu reticula marco",
  },
  {
    name: "Marco INSPIRE Alma Nogal 40×50 cm",
    series: "INSPIRE Alma",
    itemType: "marco",
    finish: "walnut",
    widthCm: 40,
    heightCm: 50,
    priceEur: 15.99,
    hasMat: true,
    description: "Moldura cálida en nogal oscuro con profundidad de galería.",
    keywords: "40x50 nogal madera oscuro alma marco",
  },
  {
    name: "Marco INSPIRE Sofia Negro 40×50 cm",
    series: "INSPIRE Sofia",
    itemType: "marco",
    finish: "black",
    widthCm: 40,
    heightCm: 50,
    priceEur: 14.99,
    hasMat: true,
    description: "Marco 40×50 cm negro mate para retículas simétricas 2×2.",
    keywords: "40x50 negro sofia aluminio reticula marco",
  },
  {
    name: "Marco INSPIRE Clara Roble 50×50 cm",
    series: "INSPIRE Clara",
    itemType: "marco",
    finish: "oak",
    widthCm: 50,
    heightCm: 50,
    priceEur: 15.99,
    hasMat: true,
    description: "Formato cuadrado 50×50 cm en acabado roble claro con paspartú.",
    keywords: "50x50 cuadrado roble madera clara paspartu marco",
  },
  {
    name: "Marco INSPIRE Yumi Champán 50×50 cm",
    series: "INSPIRE Yumi",
    itemType: "marco",
    finish: "gold",
    widthCm: 50,
    heightCm: 50,
    priceEur: 17.99,
    hasMat: true,
    description: "Perfil fino metálico en aluminio champán satinado.",
    keywords: "50x50 cuadrado dorado champan aluminio yumi marco",
  },
  {
    name: "Marco INSPIRE Milo Roble 50×70 cm",
    series: "INSPIRE Milo",
    itemType: "marco",
    finish: "oak",
    widthCm: 50,
    heightCm: 70,
    priceEur: 19.99,
    hasMat: true,
    description: "El estándar más versátil para pósters y trípticos en acabado roble natural.",
    keywords: "50x70 roble madera milo triptico poster paspartu marco",
  },
  {
    name: "Marco INSPIRE Sofia Negro 50×70 cm",
    series: "INSPIRE Sofia",
    itemType: "marco",
    finish: "black",
    widthCm: 50,
    heightCm: 70,
    priceEur: 19.99,
    hasMat: true,
    description: "Marco 50×70 cm negro mate de perfil estilizado con paspartú blanco.",
    keywords: "50x70 negro aluminio sofia poster marco",
  },
  {
    name: "Marco INSPIRE Clara Blanco 50×70 cm",
    series: "INSPIRE Clara",
    itemType: "marco",
    finish: "white",
    widthCm: 50,
    heightCm: 70,
    priceEur: 18.49,
    hasMat: false,
    description: "Acabado blanco mate luminoso para láminas completas 50×70 cm.",
    keywords: "50x70 blanco clara poster marco",
  },
  {
    name: "Marco INSPIRE Alma Nogal 50×70 cm",
    series: "INSPIRE Alma",
    itemType: "marco",
    finish: "walnut",
    widthCm: 50,
    heightCm: 70,
    priceEur: 22.99,
    hasMat: true,
    description: "Moldura en efecto nogal cálido para salones nórdicos y contemporáneos.",
    keywords: "50x70 nogal madera oscuro alma marco",
  },
  {
    name: "Marco INSPIRE Yumi Aluminio Champán 50×70 cm",
    series: "INSPIRE Yumi",
    itemType: "marco",
    finish: "gold",
    widthCm: 50,
    heightCm: 70,
    priceEur: 23.99,
    hasMat: true,
    description: "Marco metálico fino dorado suave con estética de galería.",
    keywords: "50x70 dorado champan aluminio yumi marco",
  },
  {
    name: "Marco INSPIRE Sofia Negro 60×90 cm",
    series: "INSPIRE Sofia",
    itemType: "marco",
    finish: "black",
    widthCm: 60,
    heightCm: 90,
    priceEur: 26.99,
    hasMat: true,
    description: "Gran formato XL en negro mate ideal para dípticos sobre sofá o aparador.",
    keywords: "60x90 negro aluminio sofia xl diptico marco",
  },
  {
    name: "Marco INSPIRE Milo Roble 60×90 cm",
    series: "INSPIRE Milo",
    itemType: "marco",
    finish: "oak",
    widthCm: 60,
    heightCm: 90,
    priceEur: 27.99,
    hasMat: true,
    description: "Marco XL 60×90 cm en roble natural con trasera reforzada y doble anclaje.",
    keywords: "60x90 roble madera milo xl diptico marco",
  },
  {
    name: "Lienzo decorativo INSPIRE Abstracto 60×90 cm",
    series: "INSPIRE Lienzo",
    itemType: "lienzo",
    finish: "oak",
    widthCm: 60,
    heightCm: 90,
    priceEur: 34.99,
    hasMat: false,
    description: "Lienzo textil con relieve sutil y marco caja americano en madera natural.",
    keywords: "60x90 lienzo cuadro decorativo abstracto salon roble",
  },
  {
    name: "Marco INSPIRE Milo Roble 70×100 cm",
    series: "INSPIRE Milo",
    itemType: "marco",
    finish: "oak",
    widthCm: 70,
    heightCm: 100,
    priceEur: 34.99,
    hasMat: true,
    description: "Formato galería XXL 70×100 cm en roble natural para pieza protagonista.",
    keywords: "70x100 xxl galeria roble madera milo marco",
  },
  {
    name: "Marco INSPIRE Sofia Negro 70×100 cm",
    series: "INSPIRE Sofia",
    itemType: "marco",
    finish: "black",
    widthCm: 70,
    heightCm: 100,
    priceEur: 34.99,
    hasMat: true,
    description: "Gran formato 70×100 cm negro mate con protector acrílico ligero.",
    keywords: "70x100 xxl galeria negro aluminio sofia marco",
  },
  {
    name: "Cuadro Panorámico INSPIRE Horizonte 100×40 cm",
    series: "INSPIRE Panorámico",
    itemType: "cuadro",
    finish: "oak",
    widthCm: 100,
    heightCm: 40,
    priceEur: 39.99,
    hasMat: false,
    description: "Formato apaisado 100×40 cm ideal sobre cabecero de cama o sofá de 3 plazas.",
    keywords: "100x40 panoramico cuadro decorativo salon cabecero roble",
  },
  {
    name: "Cuadro Panorámico INSPIRE Minimal 100×40 cm",
    series: "INSPIRE Panorámico",
    itemType: "cuadro",
    finish: "black",
    widthCm: 100,
    heightCm: 40,
    priceEur: 42.99,
    hasMat: false,
    description: "Cuadro panorámico con perfil negro fino para composiciones horizontales.",
    keywords: "100x40 panoramico cuadro decorativo negro salon",
  },
];

function resolveDistDir(): string {
  const candidates = [
    path.resolve(__dirname, "dist"),
    path.resolve(__dirname, "..", "dist"),
    path.resolve(process.cwd(), "dist"),
  ];

  const found = candidates.find((dir) =>
    fs.existsSync(path.join(dir, "index.html")),
  );
  return found ?? candidates[0];
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function stripAccents(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function inferIkeaCategory(
  typeName: string,
  categoryPathNames: string[],
  name: string,
):
  | "sofa"
  | "table"
  | "sideboard"
  | "bookshelf"
  | "bed"
  | "chair"
  | "lamp"
  | "plant"
  | "rug"
  | "frame" {
  const hay = stripAccents(
    [typeName, ...categoryPathNames, name].join(" "),
  );
  if (
    hay.includes("marco") ||
    hay.includes("cuadro") ||
    hay.includes("lamina") ||
    hay.includes("portafoto") ||
    hay.includes("decoracion de pared")
  ) {
    return "frame";
  }
  if (hay.includes("alfombra")) return "rug";
  if (hay.includes("cama") || hay.includes("somier") || hay.includes("canape"))
    return "bed";
  if (
    hay.includes("estanteria") ||
    hay.includes("libreria") ||
    hay.includes("billy") ||
    hay.includes("kallax") ||
    hay.includes("ivar")
  )
    return "bookshelf";
  if (hay.includes("sofa") || hay.includes("chaiselongue")) return "sofa";
  if (
    hay.includes("lampara") ||
    hay.includes("iluminacion") ||
    hay.includes("foco") ||
    hay.includes("pantalla")
  ) {
    return "lamp";
  }
  if (
    hay.includes("planta") ||
    hay.includes("maceta") ||
    hay.includes("fejka") ||
    hay.includes("olivo")
  ) {
    return "plant";
  }
  if (
    hay.includes("butaca") ||
    hay.includes("sillon") ||
    hay.includes("silla") ||
    hay.includes("taburete")
  ) {
    return "chair";
  }
  if (
    hay.includes("aparador") ||
    hay.includes("almacenaje") ||
    hay.includes("mueble tv") ||
    hay.includes("mueble salon") ||
    hay.includes("comoda") ||
    hay.includes("vitrina") ||
    hay.includes("armario") ||
    hay.includes("besta")
  ) {
    return "sideboard";
  }
  return "table";
}

function parseIkeaDimensions(
  measureText: string,
  category: ReturnType<typeof inferIkeaCategory>,
): { widthCm: number; depthCm: number; heightCm: number } {
  const defaults: Record<
    ReturnType<typeof inferIkeaCategory>,
    { widthCm: number; depthCm: number; heightCm: number }
  > = {
    sofa: { widthCm: 198, depthCm: 99, heightCm: 83 },
    table: { widthCm: 120, depthCm: 65, heightCm: 74 },
    sideboard: { widthCm: 160, depthCm: 42, heightCm: 74 },
    bookshelf: { widthCm: 80, depthCm: 32, heightCm: 190 },
    bed: { widthCm: 160, depthCm: 205, heightCm: 100 },
    chair: { widthCm: 80, depthCm: 84, heightCm: 94 },
    lamp: { widthCm: 42, depthCm: 42, heightCm: 150 },
    plant: { widthCm: 48, depthCm: 48, heightCm: 135 },
    rug: { widthCm: 200, depthCm: 140, heightCm: 2 },
    frame: { widthCm: 50, depthCm: 3, heightCm: 70 },
  };

  const base = { ...defaults[category] };
  const cleaned = measureText.replace(/,/g, ".");
  const match = cleaned.match(
    /(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)(?:\s*[x×]\s*(\d+(?:\.\d+)?))?/i,
  );
  if (!match) {
    const single = cleaned.match(/(\d+(?:\.\d+)?)\s*cm/i);
    if (single) {
      const val = Math.round(Number(single[1]));
      if (val >= 15 && val <= 320) {
        if (category === "lamp" || category === "plant") {
          return { ...base, heightCm: val };
        }
        return { ...base, widthCm: val };
      }
    }
    return base;
  }

  const n1 = Math.round(Number(match[1]));
  const n2 = Math.round(Number(match[2]));
  const n3 = match[3] ? Math.round(Number(match[3])) : null;

  if (category === "frame") {
    return {
      widthCm: Math.max(15, Math.min(180, n1 || base.widthCm)),
      depthCm: 3,
      heightCm: Math.max(15, Math.min(180, n2 || base.heightCm)),
    };
  }
  if (category === "rug") {
    return {
      widthCm: Math.max(60, Math.min(350, Math.max(n1, n2) || base.widthCm)),
      depthCm: Math.max(50, Math.min(280, Math.min(n1, n2) || base.depthCm)),
      heightCm: 2,
    };
  }
  if (n3 !== null) {
    return {
      widthCm: Math.max(25, Math.min(320, n1 || base.widthCm)),
      depthCm: Math.max(20, Math.min(240, n2 || base.depthCm)),
      heightCm: Math.max(10, Math.min(240, n3 || base.heightCm)),
    };
  }
  return {
    widthCm: Math.max(25, Math.min(320, n1 || base.widthCm)),
    depthCm: Math.max(20, Math.min(240, n2 || base.depthCm)),
    heightCm: base.heightCm,
  };
}

function mapSpanishColorToHex(colors: string[], fallback = "#d6cab8"): string {
  const joined = stripAccents(colors.join(" "));
  if (joined.includes("negro") || joined.includes("antracita")) return "#2c2c2a";
  if (joined.includes("blanco")) return "#ece9e2";
  if (joined.includes("gris")) return "#a9a69f";
  if (joined.includes("verde")) return "#6f8069";
  if (joined.includes("azul")) return "#6e8194";
  if (joined.includes("amarillo") || joined.includes("ocre")) return "#cfb06a";
  if (joined.includes("rojo") || joined.includes("terracota")) return "#a96957";
  if (joined.includes("marron") || joined.includes("nogal")) return "#8a684c";
  if (joined.includes("beige") || joined.includes("roble") || joined.includes("abedul"))
    return "#d4c3aa";
  return fallback;
}

function searchLeroyLocalCatalog(
  query: string,
  sizeLabel: string,
  frameFinish: string,
) {
  const combined = stripAccents([query, sizeLabel, frameFinish].join(" "));
  const tokens = combined
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  const normalizedSize = stripAccents(sizeLabel).replace(/\s+/g, "");

  const scored = LEROY_REFERENCE_CATALOG.map((item) => {
    const itemSize = `${item.widthCm}x${item.heightCm}`;
    const hay = stripAccents(
      `${item.name} ${item.series} ${item.itemType} ${item.finish} ${itemSize} ${item.description} ${item.keywords}`,
    );

    let score = 0;
    if (normalizedSize && (itemSize === normalizedSize || hay.includes(normalizedSize))) {
      score += 12;
    }
    for (const token of tokens) {
      if (itemSize === token) score += 10;
      else if (hay.includes(token)) score += 3;
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || a.item.priceEur - b.item.priceEur);

  const matched =
    scored[0]?.score > 0
      ? scored.filter((s) => s.score > 0).slice(0, 18)
      : scored.slice(0, 18);

  return matched.map(({ item }) => ({
    name: item.name,
    series: item.series,
    itemType: item.itemType,
    finish: item.finish,
    widthCm: item.widthCm,
    heightCm: item.heightCm,
    priceEur: item.priceEur,
    hasMat: item.hasMat,
    description: item.description,
    productUrl: `https://www.leroymerlin.es/buscador?q=${encodeURIComponent(`${item.series} ${item.widthCm}x${item.heightCm}`)}`,
    retailer: "Leroy Merlin" as const,
  }));
}

const VALID_WALL_IDS = new Set(["north", "south", "west", "east"]);
const VALID_FURNITURE_CATEGORIES = new Set([
  "sofa",
  "table",
  "sideboard",
  "bookshelf",
  "bed",
  "chair",
  "lamp",
  "plant",
  "rug",
]);
const VALID_FRAME_FINISHES = new Set(["oak", "black", "white", "walnut", "gold"]);
const VALID_ARTWORK_MOTIFS = new Set([
  "bauhaus",
  "horizon",
  "botanical",
  "arches",
  "monochrome",
  "nordic-grid",
]);
const VALID_ARCH_KINDS = new Set([
  "window",
  "french-window",
  "radiator",
  "door",
  "column",
  "round-column",
  "partition",
  "outlet",
]);
const VALID_FLOOR_TONES = new Set(["oak-natural", "oak-light", "ash-grey"]);
const VALID_RETAILERS = new Set(["IKEA", "Leroy Merlin", "Estudio"]);
const VALID_ACTION_TYPES = new Set([
  "add_furniture",
  "add_frame",
  "add_architecture",
  "paint_wall",
  "set_floor_tone",
  "remove_item",
  "clear_furniture",
  "clear_frames",
]);

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeAiActions(rawActions: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(rawActions)) return [];
  const cleaned: Array<Record<string, unknown>> = [];

  for (const item of rawActions.slice(0, 14)) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const type = typeof raw.type === "string" ? raw.type.trim() : "";
    if (!VALID_ACTION_TYPES.has(type)) continue;

    const label =
      typeof raw.label === "string" && raw.label.trim()
        ? raw.label.trim().slice(0, 120)
        : type;

    if (type === "add_furniture") {
      const category =
        typeof raw.category === "string" && VALID_FURNITURE_CATEGORIES.has(raw.category)
          ? raw.category
          : "table";
      const retailer =
        typeof raw.retailer === "string" && VALID_RETAILERS.has(raw.retailer)
          ? raw.retailer
          : "IKEA";
      const action: Record<string, unknown> = {
        type,
        label,
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim().slice(0, 90)
            : label,
        series:
          typeof raw.series === "string" && raw.series.trim()
            ? raw.series.trim().slice(0, 50)
            : "Estudio",
        retailer,
        category,
        widthCm: clampInt(raw.widthCm, 25, 320, 120),
        depthCm: clampInt(raw.depthCm, 20, 260, 70),
        heightCm: clampInt(raw.heightCm, 2, 240, category === "rug" ? 2 : 75),
        xCm: clampInt(raw.xCm, -550, 550, 0),
        zCm: clampInt(raw.zCm, -550, 550, 0),
        rotationDeg: ((clampInt(raw.rotationDeg, -360, 360, 0) % 360) + 360) % 360,
        colorHex: sanitizeHexColor(raw.colorHex, "#d6cab8"),
        priceEur: Math.max(0, Math.min(9999, Math.round((Number(raw.priceEur) || 149) * 100) / 100)),
      };
      if (typeof raw.catalogId === "string" && raw.catalogId.trim()) {
        action.catalogId = raw.catalogId.trim().slice(0, 80);
      }
      cleaned.push(action);
    } else if (type === "add_frame") {
      const wall =
        typeof raw.wall === "string" && VALID_WALL_IDS.has(raw.wall)
          ? raw.wall
          : "north";
      const finish =
        typeof raw.finish === "string" && VALID_FRAME_FINISHES.has(raw.finish)
          ? raw.finish
          : "oak";
      const motif =
        typeof raw.motif === "string" && VALID_ARTWORK_MOTIFS.has(raw.motif)
          ? raw.motif
          : "bauhaus";
      const action: Record<string, unknown> = {
        type,
        label,
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim().slice(0, 90)
            : label,
        wall,
        widthCm: clampInt(raw.widthCm, 18, 160, 50),
        heightCm: clampInt(raw.heightCm, 18, 160, 70),
        offsetXCm: clampInt(raw.offsetXCm, -450, 450, 0),
        centerYCm: clampInt(raw.centerYCm, 65, 225, 145),
        finish,
        motif,
        hasMat: typeof raw.hasMat === "boolean" ? raw.hasMat : true,
        priceEur: Math.max(0, Math.min(1500, Math.round((Number(raw.priceEur) || 24.99) * 100) / 100)),
      };
      if (typeof raw.catalogId === "string" && raw.catalogId.trim()) {
        action.catalogId = raw.catalogId.trim().slice(0, 80);
      }
      cleaned.push(action);
    } else if (type === "add_architecture") {
      const archKind =
        typeof raw.archKind === "string" && VALID_ARCH_KINDS.has(raw.archKind)
          ? raw.archKind
          : "window";
      const wall =
        typeof raw.wall === "string" && VALID_WALL_IDS.has(raw.wall)
          ? raw.wall
          : "north";
      cleaned.push({
        type,
        label,
        archKind,
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim().slice(0, 80)
            : label,
        wall,
        widthCm: clampInt(raw.widthCm, 14, 340, archKind === "door" ? 82 : archKind === "radiator" ? 90 : 140),
        depthCm: clampInt(raw.depthCm, 4, 120, archKind === "column" || archKind === "round-column" ? 36 : 12),
        heightCm: clampInt(raw.heightCm, 12, 280, archKind === "door" ? 203 : archKind === "radiator" ? 60 : 125),
        offsetXCm: clampInt(raw.offsetXCm, -450, 450, 0),
        centerYCm: clampInt(raw.centerYCm, 20, 220, archKind === "door" ? 102 : archKind === "radiator" ? 44 : 145),
        xCm: clampInt(raw.xCm, -500, 500, 0),
        zCm: clampInt(raw.zCm, -500, 500, 0),
        rotationDeg: ((clampInt(raw.rotationDeg, -360, 360, 0) % 360) + 360) % 360,
        colorHex: sanitizeHexColor(raw.colorHex, "#f5f4f0"),
      });
    } else if (type === "paint_wall") {
      const wallTarget =
        raw.wallTarget === "all" ||
        (typeof raw.wallTarget === "string" && VALID_WALL_IDS.has(raw.wallTarget))
          ? raw.wallTarget
          : typeof raw.wall === "string" && VALID_WALL_IDS.has(raw.wall)
            ? raw.wall
            : "all";
      cleaned.push({
        type,
        label,
        wallTarget,
        colorHex: sanitizeHexColor(raw.colorHex, "#f3f1eb"),
      });
    } else if (type === "set_floor_tone") {
      const floorTone =
        typeof raw.floorTone === "string" && VALID_FLOOR_TONES.has(raw.floorTone)
          ? raw.floorTone
          : "oak-natural";
      cleaned.push({ type, label, floorTone });
    } else if (type === "remove_item") {
      const targetType =
        raw.targetType === "furniture" ||
        raw.targetType === "frame" ||
        raw.targetType === "architecture"
          ? raw.targetType
          : null;
      const targetId =
        typeof raw.targetId === "string" ? raw.targetId.trim().slice(0, 120) : "";
      if (targetType && targetId) {
        cleaned.push({ type, label, targetType, targetId });
      }
    } else if (type === "clear_furniture") {
      cleaned.push({ type, label });
    } else if (type === "clear_frames") {
      const action: Record<string, unknown> = { type, label };
      if (typeof raw.wall === "string" && VALID_WALL_IDS.has(raw.wall)) {
        action.wall = raw.wall;
      }
      cleaned.push(action);
    }
  }

  return cleaned;
}

const AI_CHAT_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description:
        "Respuesta breve y natural en español explicando la propuesta de interiorismo, la distribución o los cambios aplicados.",
    },
    autoApply: {
      type: "boolean",
      description:
        "true si el usuario pide explícitamente añadir, colocar, amueblar, decorar, pintar o quitar elementos en el plano; false si solo pide ideas, consejos o propuestas para revisar primero.",
    },
    summary: {
      type: "string",
      description:
        "Resumen corto de 1 línea de las acciones propuestas o aplicadas (ej. 'Salón nórdico con sofá, alfombra y mesa de centro').",
    },
    actions: {
      type: "array",
      description:
        "Lista ordenada de acciones concretas sobre la estancia activa (muebles, cuadros, elementos arquitectónicos, pintura, suelo o eliminaciones).",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: [
              "add_furniture",
              "add_frame",
              "add_architecture",
              "paint_wall",
              "set_floor_tone",
              "remove_item",
              "clear_furniture",
              "clear_frames",
            ],
          },
          label: { type: "string" },
          catalogId: { type: "string" },
          name: { type: "string" },
          series: { type: "string" },
          retailer: { type: "string", enum: ["IKEA", "Leroy Merlin", "Estudio"] },
          category: {
            type: "string",
            enum: [
              "sofa",
              "table",
              "sideboard",
              "bookshelf",
              "bed",
              "chair",
              "lamp",
              "plant",
              "rug",
            ],
          },
          widthCm: { type: "number" },
          depthCm: { type: "number" },
          heightCm: { type: "number" },
          xCm: { type: "number" },
          zCm: { type: "number" },
          rotationDeg: { type: "number" },
          colorHex: { type: "string" },
          priceEur: { type: "number" },
          wall: { type: "string", enum: ["north", "south", "west", "east"] },
          wallTarget: {
            type: "string",
            enum: ["north", "south", "west", "east", "all"],
          },
          offsetXCm: { type: "number" },
          centerYCm: { type: "number" },
          finish: {
            type: "string",
            enum: ["oak", "black", "white", "walnut", "gold"],
          },
          motif: {
            type: "string",
            enum: [
              "bauhaus",
              "horizon",
              "botanical",
              "arches",
              "monochrome",
              "nordic-grid",
            ],
          },
          hasMat: { type: "boolean" },
          archKind: {
            type: "string",
            enum: [
              "window",
              "french-window",
              "radiator",
              "door",
              "column",
              "round-column",
              "partition",
              "outlet",
            ],
          },
          floorTone: {
            type: "string",
            enum: ["oak-natural", "oak-light", "ash-grey"],
          },
          targetType: {
            type: "string",
            enum: ["furniture", "frame", "architecture"],
          },
          targetId: { type: "string" },
        },
        required: ["type", "label"],
      },
    },
  },
  required: ["reply", "autoApply", "summary", "actions"],
};

async function runGeminiInteractionWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["interactions"]["create"]>[0],
  maxAttempts = 3,
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.interactions.create(params);
    } catch (err) {
      lastError = err;
      const status =
        typeof (err as { status?: unknown })?.status === "number"
          ? (err as { status: number }).status
          : 0;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        status === 429 ||
        status === 503 ||
        msg.includes("429") ||
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("RESOURCE_EXHAUSTED");
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  // Lightweight healthcheck endpoint for Docker / UGOS Pro
  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  // Direct live IKEA Spain catalog search (no Gemini API key or quota required)
  app.post("/api/ikea/search", async (req, res) => {
    const rawQuery =
      typeof req.body?.query === "string" ? req.body.query.trim() : "";

    if (!rawQuery) {
      res.status(400).json({ error: "El parámetro 'query' es obligatorio." });
      return;
    }

    if (rawQuery.length > 200) {
      res
        .status(400)
        .json({ error: "La consulta no puede superar los 200 caracteres." });
      return;
    }

    const requestedSize = Number(req.body?.size);
    const limit = Number.isFinite(requestedSize)
      ? Math.max(6, Math.min(36, Math.round(requestedSize)))
      : 24;

    try {
      const ikeaApiUrl = `https://sik.search.blue.cdtapps.com/es/es/search-result-page?q=${encodeURIComponent(rawQuery)}&size=${limit}&types=PRODUCT`;
      const upstream = await fetch(ikeaApiUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": "NordikStudioAR/1.0",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        res.status(502).json({
          error: `IKEA España respondió con estado ${upstream.status}. Inténtalo de nuevo.`,
        });
        return;
      }

      const data = (await upstream.json()) as {
        searchResultPage?: {
          products?: {
            main?: {
              items?: Array<{
                product?: {
                  name?: string;
                  typeName?: string;
                  itemMeasureReferenceText?: string;
                  salesPrice?: { numeral?: number };
                  pipUrl?: string;
                  colors?: Array<{ name?: string }>;
                  categoryPath?: Array<{ name?: string }>;
                };
              }>;
            };
          };
        };
      };

      const rawItems = data?.searchResultPage?.products?.main?.items ?? [];
      const items = rawItems.slice(0, limit).map((entry) => {
        const p = entry.product ?? {};
        const series = typeof p.name === "string" && p.name.trim() ? p.name.trim() : "IKEA";
        const typeName =
          typeof p.typeName === "string" && p.typeName.trim() ? p.typeName.trim() : "";
        const measureText =
          typeof p.itemMeasureReferenceText === "string"
            ? p.itemMeasureReferenceText.trim()
            : "";
        const categoryNames = Array.isArray(p.categoryPath)
          ? p.categoryPath
              .map((c) => (typeof c.name === "string" ? c.name : ""))
              .filter(Boolean)
          : [];
        const colorNames = Array.isArray(p.colors)
          ? p.colors
              .map((c) => (typeof c.name === "string" ? c.name : ""))
              .filter(Boolean)
          : [];

        const category = inferIkeaCategory(typeName, categoryNames, series);
        const dims = parseIkeaDimensions(measureText, category);
        const priceEur =
          typeof p.salesPrice?.numeral === "number" &&
          Number.isFinite(p.salesPrice.numeral) &&
          p.salesPrice.numeral > 0
            ? Math.round(p.salesPrice.numeral * 100) / 100
            : 49;

        const descParts = [
          typeName,
          measureText,
          colorNames.length > 0 ? `Color: ${colorNames.join(", ")}` : "",
        ].filter(Boolean);

        return {
          name: typeName ? `${series} · ${typeName}` : series,
          series,
          category,
          description: descParts.join(" · "),
          priceEur,
          widthCm: dims.widthCm,
          depthCm: dims.depthCm,
          heightCm: dims.heightCm,
          colorHex: mapSpanishColorToHex(colorNames),
          productUrl: sanitizeHttpUrl(p.pipUrl),
          retailer: "IKEA",
        };
      });

      const sources: GroundedSource[] = [
        {
          url: `https://www.ikea.com/es/es/search/?q=${encodeURIComponent(rawQuery)}`,
          title: "IKEA España · Catálogo en vivo",
        },
      ];

      res.json({ items, sources, notice: null });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`Error consultando IKEA España: ${msg}`);
      res.status(502).json({
        error: "No se pudo conectar directamente con el catálogo de IKEA España.",
      });
    }
  });

  // Instant local Leroy Merlin Spain INSPIRE frames & wall art reference catalog (no Gemini dependency)
  app.post("/api/leroy-merlin/search", (req, res) => {
    const rawQuery =
      typeof req.body?.query === "string" ? req.body.query.trim() : "";
    const rawSize =
      typeof req.body?.sizeLabel === "string" ? req.body.sizeLabel.trim() : "";
    const rawFinish =
      typeof req.body?.frameFinish === "string"
        ? req.body.frameFinish.trim()
        : "";

    if (!rawQuery && !rawSize) {
      res.status(400).json({
        error: "Debes indicar una consulta ('query') o medida estándar ('sizeLabel').",
      });
      return;
    }

    if (rawQuery.length > 200 || rawSize.length > 40 || rawFinish.length > 60) {
      res.status(400).json({ error: "Parámetros de búsqueda demasiado largos." });
      return;
    }

    const items = searchLeroyLocalCatalog(rawQuery, rawSize, rawFinish);
    const searchUrl = `https://www.leroymerlin.es/buscador?q=${encodeURIComponent(
      [rawQuery || "marco fotos INSPIRE", rawSize].filter(Boolean).join(" "),
    )}`;

    const sources: GroundedSource[] = [
      {
        url: searchUrl,
        title: "Abrir búsqueda en Leroy Merlin España",
      },
    ];

    res.json({
      items,
      sources,
      notice:
        "Catálogo de referencia local de Leroy Merlin (sin API ni cuotas). Pulsa 'Ver ficha' para abrir el buscador oficial en leroymerlin.es.",
    });
  });

  // Server-side Gemini interior design chatbot with structured floorplan actions
  app.post("/api/ai/chat", async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          "El asistente de IA requiere configurar la variable de entorno GEMINI_API_KEY en el servidor.",
      });
      return;
    }

    const rawMessage =
      typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!rawMessage) {
      res.status(400).json({ error: "Escribe un mensaje para el asistente." });
      return;
    }
    if (rawMessage.length > 1500) {
      res
        .status(400)
        .json({ error: "El mensaje no puede superar los 1500 caracteres." });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const safeHistory = rawHistory
      .slice(-10)
      .filter(
        (m: unknown): m is { role: "user" | "assistant"; content: string } =>
          Boolean(
            m &&
              typeof m === "object" &&
              ((m as { role?: unknown }).role === "user" ||
                (m as { role?: unknown }).role === "assistant") &&
              typeof (m as { content?: unknown }).content === "string",
          ),
      )
      .map((m: { role: "user" | "assistant"; content: string }) => ({
        role: m.role,
        content: m.content.trim().slice(0, 700),
      }))
      .filter((m: { content: string }) => m.content.length > 0);

    const roomContextJson = JSON.stringify(req.body?.roomContext ?? {}).slice(
      0,
      9000,
    );
    const catalogSummaryJson = JSON.stringify(
      req.body?.catalogSummary ?? [],
    ).slice(0, 12000);

    const systemInstruction = `Eres un arquitecto de interiores experto en diseño escandinavo y mediterráneo moderno trabajando dentro de Nordik Studio AR.
Respondes SIEMPRE en español natural, cercano y conciso (2-4 frases en "reply"), con criterios reales de circulación, proporción, iluminación y estética.

SISTEMA DE COORDENADAS DEL PLANO 3D (en centímetros):
- Centro geométrico aproximado en (xCm: 0, zCm: 0).
- Eje X: negativo = Oeste (izquierda), positivo = Este (derecha).
- Eje Z: negativo = Norte (pared del fondo), positivo = Sur (pared frontal).
- Rotación en suelo (rotationDeg): 0° = el frente del mueble mira hacia el Sur (+Z, ideal para sofá/cama/aparador pegados a la pared Norte); 180° = mira hacia el Norte (-Z); 90° = mira hacia el Este (+X, ideal pegado a la pared Oeste); 270° = mira hacia el Oeste (-X, ideal pegado a la pared Este).
- Para habitaciones en L, chaflán o polígono: coloca TODOS los muebles estrictamente dentro de los vértices floorPolygonCm de la estancia, evitando la zona recortada y dejando al menos 20 cm respecto a paredes y 60 cm de paso libre.
- Para cuadros y elementos en pared (add_frame / add_architecture de pared): indica "wall" ("north" | "south" | "west" | "east"), "offsetXCm" dentro de [-spanCm/2 + ancho/2, +spanCm/2 - ancho/2], y "centerYCm" (cuadros a ~145 cm, ventanas ~145 cm, puertas ~102 cm, radiadores ~44 cm, enchufes ~35 cm).

REGLAS DE CATÁLOGO Y ACCIONES:
- Prioriza productos reales del catálogo adjunto (catalogSummary) indicando su "catalogId" exacto, nombre, tienda, medidas y precio cuando encajen con lo pedido. Si el usuario pide algo especial que no está en el catálogo, créalo con medidas y precio realistas usando retailer "Estudio".
- Si el usuario pide incorporar, añadir, poner, colocar, amueblar, redecorar, pintar, cambiar suelo o quitar elementos en la estancia: pon "autoApply": true y genera las acciones exactas.
- Si el usuario solo pide ideas, sugerencias, propuestas o consejo sin ordenar todavía cambios: pon "autoApply": false, explica tu propuesta en "reply" y aun así rellena "actions" con los muebles/cambios concretos recomendados para que el usuario pueda incorporarlos con un solo clic.
- Si el usuario pide vaciar y reamueblar desde cero, incluye primero "clear_furniture" (y opcionalmente "clear_frames") antes de los nuevos "add_furniture".
- Para quitar un elemento concreto existente, usa "remove_item" con su "targetType" y su "targetId" exacto del contexto actual.
- Evita solapar muebles nuevos con muebles existentes que no vayas a eliminar.
- Usa colores hex válidos (#rrggbb) acordes a la paleta nórdica/cálida o a lo pedido por el usuario.

ESTADO ACTUAL DE LA ESTANCIA ACTIVA:
${roomContextJson}

CATÁLOGO DE REFERENCIA (IKEA y Leroy Merlin):
${catalogSummaryJson}`;

    const historyLines = safeHistory.map(
      (turn: { role: "user" | "assistant"; content: string }) =>
        `${turn.role === "user" ? "Usuario" : "Diseñador IA"}: ${turn.content}`,
    );
    const fullInput =
      historyLines.length > 0
        ? `Conversación previa en esta estancia:\n${historyLines.join("\n")}\n\nNuevo mensaje del usuario:\n${rawMessage}`
        : rawMessage;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const interaction = await runGeminiInteractionWithRetry(ai, {
        model: "gemini-helium",
        input: fullInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: AI_CHAT_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText =
        "output_text" in interaction &&
        typeof interaction.output_text === "string"
          ? interaction.output_text.trim()
          : "";
      if (!rawText) {
        res.status(502).json({
          error: "El asistente de IA devolvió una respuesta vacía. Inténtalo de nuevo.",
        });
        return;
      }

      const jsonText = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(jsonText) as Record<string, unknown>;
      } catch {
        res.status(502).json({
          error:
            "No se pudo interpretar la respuesta estructurada de la IA. Inténtalo de nuevo.",
        });
        return;
      }

      const reply =
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim()
          : "Aquí tienes mi propuesta para esta estancia.";
      const actions = sanitizeAiActions(parsed.actions);
      const autoApply = Boolean(parsed.autoApply) && actions.length > 0;
      const summary =
        typeof parsed.summary === "string" && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 140)
          : actions.length > 0
            ? `${actions.length} cambios propuestos para la estancia`
            : "";

      res.json({
        reply,
        autoApply,
        summary,
        actions,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const status =
        typeof (error as { status?: unknown })?.status === "number"
          ? (error as { status: number }).status
          : 0;
      console.error(`Error en /api/ai/chat: ${msg}`);

      if (status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "El asistente de IA está temporalmente saturado (límite de cuota). Espera unos segundos e inténtalo de nuevo.",
        });
        return;
      }
      if (status === 401 || status === 403 || msg.includes("API_KEY_INVALID")) {
        res.status(503).json({
          error:
            "La clave GEMINI_API_KEY configurada en el servidor no es válida o no tiene permisos.",
        });
        return;
      }

      res.status(502).json({
        error:
          "No se pudo conectar con el asistente de interiorismo IA en este momento.",
      });
    }
  });

  // Unmatched API routes return JSON 404 rather than index.html
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Ruta API no encontrada." });
  });

  if (IS_PRODUCTION) {
    const distDir = resolveDistDir();
    const indexHtmlPath = path.join(distDir, "index.html");

    app.use(
      express.static(distDir, {
        maxAge: "7d",
        setHeaders(res, filePath) {
          if (filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-cache");
          }
        },
      }),
    );

    // SPA fallback to index.html for client-side routes
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      if (!fs.existsSync(indexHtmlPath)) {
        res
          .status(500)
          .send("Frontend build no encontrado. Ejecuta 'npm run build'.");
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const disableHmr = process.env.DISABLE_HMR === "true";
    if (disableHmr) {
      // Vite 8 still injects /@vite/client and attempts a WebSocket on port 24678 even when
      // hmr/ws are false; serve a WebSocket-free ESM shim preserving CSS & hot-context APIs.
      app.get("/@vite/client", (_req, res) => {
        res.type("application/javascript").send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(
      `Nordik Studio AR escuchando en http://${HOST}:${PORT} (${IS_PRODUCTION ? "production" : "development"})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Recibida señal ${signal}, cerrando servidor...`);
    httpServer.close(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((error) => {
  console.error("Error fatal iniciando el servidor:", error);
  process.exit(1);
});
