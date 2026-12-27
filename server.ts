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
const DATA_DIR = path.resolve(
  process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data"),
);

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

function resolveWorkspacePaths(): { dataFile: string; tmpFile: string } {
  const dataFile = path.resolve(DATA_DIR, "workspace.json");
  const tmpFile = path.resolve(DATA_DIR, "workspace.json.tmp");
  const prefix = DATA_DIR.endsWith(path.sep) ? DATA_DIR : `${DATA_DIR}${path.sep}`;
  if (!dataFile.startsWith(prefix) || !tmpFile.startsWith(prefix)) {
    throw new Error("Ruta de almacenamiento fuera del directorio de datos permitido.");
  }
  return { dataFile, tmpFile };
}

function stripForbiddenKeys(value: unknown, depth = 0): unknown {
  if (depth > 10) return null;
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return typeof value === "number" && !Number.isFinite(value) ? 0 : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => stripForbiddenKeys(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") {
        continue;
      }
      if (key === "productUrl") {
        out[key] = sanitizeHttpUrl(val);
      } else {
        out[key] = stripForbiddenKeys(val, depth + 1);
      }
    }
    return out;
  }
  return null;
}

function sanitizeWorkspacePayload(
  raw: unknown,
): { activeRoomId: string; rooms: Array<Record<string, unknown>> } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.rooms) || obj.rooms.length === 0) return null;

  const rooms: Array<Record<string, unknown>> = [];
  for (let i = 0; i < Math.min(obj.rooms.length, 40); i++) {
    const r = obj.rooms[i];
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    const roomRec = r as Record<string, unknown>;
    const id =
      typeof roomRec.id === "string" && roomRec.id.trim()
        ? roomRec.id.trim().slice(0, 100)
        : `room-${i + 1}`;
    const name =
      typeof roomRec.name === "string" && roomRec.name.trim()
        ? roomRec.name.trim().slice(0, 100)
        : `Habitación ${i + 1}`;
    const roomConfig =
      roomRec.room && typeof roomRec.room === "object" && !Array.isArray(roomRec.room)
        ? stripForbiddenKeys(roomRec.room)
        : {};
    const furniture = Array.isArray(roomRec.furniture)
      ? (stripForbiddenKeys(roomRec.furniture.slice(0, 150)) as unknown[])
      : [];
    const frames = Array.isArray(roomRec.frames)
      ? (stripForbiddenKeys(roomRec.frames.slice(0, 150)) as unknown[])
      : [];
    const architecture = Array.isArray(roomRec.architecture)
      ? (stripForbiddenKeys(roomRec.architecture.slice(0, 100)) as unknown[])
      : [];

    rooms.push({
      id,
      name,
      room: roomConfig,
      furniture,
      frames,
      architecture,
    });
  }

  if (rooms.length === 0) return null;
  const rawActiveId =
    typeof obj.activeRoomId === "string" ? obj.activeRoomId.trim() : "";
  const activeRoomId = rooms.some((r) => r.id === rawActiveId)
    ? rawActiveId
    : String(rooms[0].id);

  return { activeRoomId, rooms };
}

function readStoredWorkspace(): {
  workspace: { activeRoomId: string; rooms: Array<Record<string, unknown>> } | null;
  updatedAt: string | null;
} {
  const { dataFile } = resolveWorkspacePaths();
  if (!fs.existsSync(dataFile)) {
    return { workspace: null, updatedAt: null };
  }
  const rawText = fs.readFileSync(dataFile, "utf8");
  const parsed = JSON.parse(rawText) as {
    workspace?: unknown;
    updatedAt?: unknown;
  };
  const sanitized = sanitizeWorkspacePayload(parsed?.workspace ?? parsed);
  if (!sanitized) {
    return { workspace: null, updatedAt: null };
  }
  const updatedAt =
    typeof parsed?.updatedAt === "string" && parsed.updatedAt
      ? parsed.updatedAt
      : null;
  return { workspace: sanitized, updatedAt };
}

function writeStoredWorkspace(workspace: {
  activeRoomId: string;
  rooms: Array<Record<string, unknown>>;
}): string {
  const { dataFile, tmpFile } = resolveWorkspacePaths();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const updatedAt = new Date().toISOString();
  const payload = JSON.stringify({ version: 1, updatedAt, workspace }, null, 2);
  fs.writeFileSync(tmpFile, payload, "utf8");
  fs.renameSync(tmpFile, dataFile);
  return updatedAt;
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

  // Persistent NAS / server workspace storage shared across all devices on the network
  app.get("/api/workspace", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const stored = readStoredWorkspace();
      res.json(stored);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`Error leyendo workspace guardado en ${DATA_DIR}: ${msg}`);
      res.status(500).json({
        error: "No se pudo leer el proyecto guardado en el servidor.",
      });
    }
  });

  const handleSaveWorkspace = (req: express.Request, res: express.Response) => {
    res.setHeader("Cache-Control", "no-store");
    const candidate =
      req.body && typeof req.body === "object" && "workspace" in req.body
        ? (req.body as { workspace?: unknown }).workspace
        : req.body;

    const sanitized = sanitizeWorkspacePayload(candidate);
    if (!sanitized) {
      res.status(400).json({
        error: "Formato de habitaciones no válido para guardar.",
      });
      return;
    }

    try {
      const updatedAt = writeStoredWorkspace(sanitized);
      res.json({ ok: true, updatedAt });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`Error guardando workspace en ${DATA_DIR}: ${msg}`);
      res.status(500).json({
        error:
          "No se pudo escribir el proyecto en el volumen del servidor. Comprueba los permisos de DATA_DIR.",
      });
    }
  };

  app.put("/api/workspace", handleSaveWorkspace);
  app.post("/api/workspace", handleSaveWorkspace);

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
      4500,
    );
    const rawCatalog = Array.isArray(req.body?.catalogSummary)
      ? req.body.catalogSummary
      : [];
    const catalogLines = rawCatalog
      .slice(0, 32)
      .map((entry: unknown) => {
        if (!entry || typeof entry !== "object") return "";
        const c = entry as Record<string, unknown>;
        if (c.kind === "frame") {
          return `${c.id}|cuadro|${c.name}|${c.retailer}|${c.w}x${c.h}cm|${c.finish}|${c.motif}|${c.price}€`;
        }
        return `${c.id}|${c.category}|${c.name}|${c.retailer}|${c.w}x${c.d}x${c.h}cm|${c.color}|${c.price}€`;
      })
      .filter(Boolean)
      .join("\n")
      .slice(0, 3600);

    const systemInstruction = `Eres un interiorista experto en diseño nórdico/mediterráneo en Nordik Studio AR. Responde SIEMPRE en JSON válido y en español conciso (2-3 frases en "reply").

COORDENADAS 3D (cm):
- Centro (0,0). -X=Oeste, +X=Este, -Z=Norte(fondo), +Z=Sur(frente).
- rotationDeg: 0=mira Sur(+Z), 180=mira Norte(-Z), 90=mira Este(+X), 270=mira Oeste(-X).
- Coloca los muebles SIEMPRE dentro de floorPolygonCm (respeta recortes en L) dejando ≥20cm a paredes y paso libre.
- Cuadros/ventanas/puertas/radiadores en pared: wall="north"|"south"|"west"|"east", offsetXCm dentro de wallSpansCm, centerYCm (cuadro 145, ventana 145, puerta 102, radiador 44).

REGLAS:
- Usa productos del catálogo abajo con su "catalogId" exacto cuando encajen; si no, crea piezas realistas con retailer "Estudio".
- autoApply=true si pide añadir, poner, colocar, amueblar, pintar o quitar; autoApply=false si solo pide ideas/propuestas (rellena igualmente "actions" para aplicar con 1 clic).
- Para quitar un elemento concreto usa remove_item con su targetType y targetId exacto.

FORMATO JSON EXACTO:
{"reply":"string","autoApply":boolean,"summary":"string","actions":[...]}
Tipos de acción en "actions" (cada una con "type" y "label"):
- add_furniture: {type,label,catalogId?,name,series,retailer("IKEA"|"Leroy Merlin"|"Estudio"),category("sofa"|"table"|"sideboard"|"bookshelf"|"bed"|"chair"|"lamp"|"plant"|"rug"),widthCm,depthCm,heightCm,xCm,zCm,rotationDeg,colorHex,priceEur}
- add_frame: {type,label,catalogId?,name,wall,widthCm,heightCm,offsetXCm,centerYCm,finish("oak"|"black"|"white"|"walnut"|"gold"),motif("bauhaus"|"horizon"|"botanical"|"arches"|"monochrome"|"nordic-grid"),hasMat,priceEur}
- add_architecture: {type,label,archKind("window"|"french-window"|"radiator"|"door"|"column"|"round-column"|"partition"|"outlet"),name,wall?,widthCm,depthCm,heightCm,offsetXCm?,centerYCm?,xCm?,zCm?,rotationDeg?,colorHex?}
- paint_wall: {type,label,wallTarget("north"|"south"|"west"|"east"|"all"),colorHex}
- set_floor_tone: {type,label,floorTone("oak-natural"|"oak-light"|"ash-grey")}
- remove_item: {type,label,targetType("furniture"|"frame"|"architecture"),targetId}
- clear_furniture: {type,label}
- clear_frames: {type,label,wall?}

ESTANCIA ACTUAL:
${roomContextJson}

CATÁLOGO (id|tipo|nombre|tienda|medidas|color/acabado|precio):
${catalogLines}`;

    const historyLines = safeHistory
      .slice(-6)
      .map(
        (turn: { role: "user" | "assistant"; content: string }) =>
          `${turn.role === "user" ? "Usuario" : "IA"}: ${turn.content}`,
      );
    const fullInput =
      historyLines.length > 0
        ? `Historial:\n${historyLines.join("\n")}\n\nUsuario:\n${rawMessage}`
        : rawMessage;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const interaction = await runGeminiInteractionWithRetry(ai, {
        model: "gemini-3.5-flash-lite",
        input: fullInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "minimal" },
        response_format: {
          type: "text",
          mime_type: "application/json",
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
