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
  try {
    fs.writeFileSync(tmpFile, payload, "utf8");
    fs.renameSync(tmpFile, dataFile);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup failure
    }
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EACCES" || code === "EPERM" || code === "EXDEV") {
      fs.writeFileSync(dataFile, payload, "utf8");
    } else {
      throw err;
    }
  }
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
      const archAction: Record<string, unknown> = {
        type,
        label,
        archKind,
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim().slice(0, 80)
            : label,
        wall,
        widthCm: Math.max(
          5,
          Math.min(
            350,
            Math.round(
              (Number.isFinite(Number(raw.widthCm))
                ? Number(raw.widthCm)
                : archKind === "door"
                  ? 82
                  : archKind === "radiator"
                    ? 90
                    : 140) * 10,
            ) / 10,
          ),
        ),
        depthCm: Math.max(
          4,
          Math.min(
            250,
            Math.round(
              (Number.isFinite(Number(raw.depthCm))
                ? Number(raw.depthCm)
                : archKind === "column" || archKind === "round-column"
                  ? 36
                  : 12) * 10,
            ) / 10,
          ),
        ),
        heightCm: Math.max(
          5,
          Math.min(
            350,
            Math.round(
              (Number.isFinite(Number(raw.heightCm))
                ? Number(raw.heightCm)
                : archKind === "door"
                  ? 203
                  : archKind === "radiator"
                    ? 60
                    : 125) * 10,
            ) / 10,
          ),
        ),
        offsetXCm: clampInt(raw.offsetXCm, -450, 450, 0),
        centerYCm: clampInt(raw.centerYCm, 20, 240, archKind === "door" ? 102 : archKind === "radiator" ? 44 : 145),
        xCm: clampInt(raw.xCm, -500, 500, 0),
        zCm: clampInt(raw.zCm, -500, 500, 0),
        rotationDeg: ((clampInt(raw.rotationDeg, -360, 360, 0) % 360) + 360) % 360,
        colorHex: sanitizeHexColor(raw.colorHex, "#f5f4f0"),
      };
      if (typeof raw.wallIndex === "number" && Number.isFinite(raw.wallIndex)) {
        archAction.wallIndex = clampInt(raw.wallIndex, 0, 20, 0);
      }
      cleaned.push(archAction);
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

const VALID_ROOM_SHAPES = new Set([
  "rectangle",
  "l-ne",
  "l-nw",
  "l-se",
  "l-sw",
  "chamfer-ne",
  "chamfer-nw",
  "alcove",
  "custom",
]);

const ALLOWED_ROOM_MEDIA_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

function sanitizeRoomMediaFile(raw: unknown): {
  mimeType: string;
  data: string;
  name: string;
  byteLength: number;
} | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const mimeType =
    typeof obj.mimeType === "string" ? obj.mimeType.trim().toLowerCase() : "";
  if (!ALLOWED_ROOM_MEDIA_MIMES.has(mimeType)) return null;

  const rawData = typeof obj.data === "string" ? obj.data.trim() : "";
  // Strip optional data URI prefix if present, then strictly validate base64 characters
  const base64 = rawData.replace(/^data:[a-z0-9/+.-]+;base64,/i, "").replace(/\s+/g, "");
  if (!base64 || base64.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return null;
  }

  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const byteLength = Math.floor((base64.length * 3) / 4) - padding;
  if (byteLength <= 0 || byteLength > 8 * 1024 * 1024) {
    return null;
  }

  const name =
    typeof obj.name === "string"
      ? obj.name.replace(/[\r\n\t]/g, " ").trim().slice(0, 80)
      : "archivo";

  return { mimeType, data: base64, name, byteLength };
}

function sanitizeExtractedRoomPayload(
  parsed: Record<string, unknown>,
  options: { preferredName?: string; includeFurniture: boolean },
) {
  const rawRoom =
    parsed.room && typeof parsed.room === "object"
      ? (parsed.room as Record<string, unknown>)
      : parsed;

  const widthCm = clampInt(rawRoom.widthCm, 160, 1100, 420);
  const depthCm = clampInt(rawRoom.depthCm, 160, 1100, 340);
  const heightCm = clampInt(rawRoom.heightCm, 200, 420, 260);

  let shapeType =
    typeof rawRoom.shapeType === "string" && VALID_ROOM_SHAPES.has(rawRoom.shapeType)
      ? rawRoom.shapeType
      : "rectangle";

  let cutoutWidthCm: number | undefined;
  let cutoutDepthCm: number | undefined;
  if (
    shapeType !== "rectangle" &&
    shapeType !== "custom"
  ) {
    const maxCutW = Math.max(60, Math.round(widthCm * 0.58));
    const maxCutD = Math.max(60, Math.round(depthCm * 0.58));
    cutoutWidthCm = clampInt(rawRoom.cutoutWidthCm, 50, maxCutW, Math.round(widthCm * 0.34));
    cutoutDepthCm = clampInt(rawRoom.cutoutDepthCm, 50, maxCutD, Math.round(depthCm * 0.34));
  }

  let customPolygonCm: Array<{ xCm: number; zCm: number }> | undefined;
  if (shapeType === "custom" && Array.isArray(rawRoom.customPolygonCm)) {
    const pts: Array<{ xCm: number; zCm: number }> = [];
    for (const pt of rawRoom.customPolygonCm.slice(0, 20)) {
      if (!pt || typeof pt !== "object") continue;
      const p = pt as Record<string, unknown>;
      const x = Number(p.xCm);
      const z = Number(p.zCm);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      pts.push({
        xCm: Math.round(Math.max(-600, Math.min(600, x))),
        zCm: Math.round(Math.max(-600, Math.min(600, z))),
      });
    }
    if (pts.length >= 3) {
      // Center around (0, 0) and ensure clockwise winding in XZ
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of pts) {
        if (p.xCm < minX) minX = p.xCm;
        if (p.xCm > maxX) maxX = p.xCm;
        if (p.zCm < minZ) minZ = p.zCm;
        if (p.zCm > maxZ) maxZ = p.zCm;
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const centered = pts.map((p) => ({
        xCm: Math.round(p.xCm - cx),
        zCm: Math.round(p.zCm - cz),
      }));
      let area2 = 0;
      for (let i = 0; i < centered.length; i++) {
        const a = centered[i];
        const b = centered[(i + 1) % centered.length];
        area2 += a.xCm * b.zCm - b.xCm * a.zCm;
      }
      if (Math.abs(area2) >= 20000) {
        // Positive shoelace area in XZ (x right, z down) is clockwise
        customPolygonCm = area2 < 0 ? centered.reverse() : centered;
      } else {
        shapeType = "rectangle";
      }
    } else {
      shapeType = "rectangle";
    }
  } else if (shapeType === "custom") {
    shapeType = "rectangle";
  }

  const rawWallColors =
    rawRoom.wallColors && typeof rawRoom.wallColors === "object"
      ? (rawRoom.wallColors as Record<string, unknown>)
      : {};
  const defaultWallColor = sanitizeHexColor(rawWallColors.north, "#f2efe9");
  const wallColors = {
    north: sanitizeHexColor(rawWallColors.north, defaultWallColor),
    south: sanitizeHexColor(rawWallColors.south, defaultWallColor),
    west: sanitizeHexColor(rawWallColors.west, defaultWallColor),
    east: sanitizeHexColor(rawWallColors.east, defaultWallColor),
  };

  const floorTone =
    typeof rawRoom.floorTone === "string" && VALID_FLOOR_TONES.has(rawRoom.floorTone)
      ? rawRoom.floorTone
      : "oak-natural";

  const baseboardStyle =
    rawRoom.baseboardStyle === "oak" || rawRoom.baseboardStyle === "none"
      ? rawRoom.baseboardStyle
      : "white";

  const room = {
    widthCm,
    depthCm,
    heightCm,
    shapeType,
    ...(cutoutWidthCm !== undefined ? { cutoutWidthCm } : {}),
    ...(cutoutDepthCm !== undefined ? { cutoutDepthCm } : {}),
    ...(customPolygonCm ? { customPolygonCm } : {}),
    wallColors,
    floorTone,
    baseboardStyle,
    lightingPreset: "day",
    wallVisibilityMode: "auto",
  };

  const architecture: Array<Record<string, unknown>> = [];
  const rawArchList = Array.isArray(parsed.architecture) ? parsed.architecture : [];
  for (let i = 0; i < Math.min(24, rawArchList.length); i++) {
    const item = rawArchList[i];
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const kind =
      typeof raw.kind === "string" && VALID_ARCH_KINDS.has(raw.kind)
        ? raw.kind
        : null;
    if (!kind) continue;

    const isFloor =
      kind === "column" || kind === "round-column" || kind === "partition";
    const defaultDims: Record<
      string,
      { w: number; d: number; h: number; y: number; color: string; label: string }
    > = {
      window: { w: 130, d: 10, h: 125, y: 145, color: "#f6f5f0", label: "Ventana" },
      "french-window": {
        w: 160,
        d: 10,
        h: 215,
        y: 108,
        color: "#f6f5f0",
        label: "Balconera",
      },
      door: { w: 82, d: 10, h: 205, y: 103, color: "#f3f1ec", label: "Puerta de paso" },
      radiator: { w: 100, d: 11, h: 60, y: 46, color: "#f5f4f0", label: "Radiador" },
      outlet: { w: 14, d: 2, h: 8, y: 32, color: "#f5f4f0", label: "Enchufe" },
      column: { w: 35, d: 35, h: heightCm, y: Math.round(heightCm / 2), color: "#ebe7df", label: "Columna" },
      "round-column": {
        w: 36,
        d: 36,
        h: heightCm,
        y: Math.round(heightCm / 2),
        color: "#ebe7df",
        label: "Columna redonda",
      },
      partition: { w: 120, d: 12, h: Math.min(240, heightCm), y: 120, color: "#ebe7df", label: "Tabique" },
    };
    const def = defaultDims[kind];

    const archW = clampInt(raw.widthCm, kind === "outlet" ? 8 : 20, 400, def.w);
    const archD =
      kind === "round-column"
        ? archW
        : clampInt(raw.depthCm, 2, 180, def.d);
    const archH =
      kind === "column" || kind === "round-column"
        ? heightCm
        : clampInt(raw.heightCm, kind === "outlet" ? 8 : 30, heightCm, def.h);
    const wall =
      !isFloor
        ? typeof raw.wall === "string" && VALID_WALL_IDS.has(raw.wall)
          ? raw.wall
          : "north"
        : undefined;
    const centerYCm =
      kind === "door" || kind === "french-window"
        ? Math.round(archH / 2)
        : clampInt(raw.centerYCm, 15, heightCm - 15, def.y);

    const el: Record<string, unknown> = {
      id: `media-arch-${i + 1}`,
      name:
        typeof raw.name === "string" && raw.name.trim()
          ? raw.name.trim().slice(0, 60)
          : def.label,
      kind,
      placement: isFloor ? "floor" : "wall",
      ...(wall ? { wall } : {}),
      widthCm: archW,
      depthCm: archD,
      heightCm: archH,
      offsetXCm: isFloor ? 0 : clampInt(raw.offsetXCm, -480, 480, 0),
      centerYCm,
      xCm: isFloor ? clampInt(raw.xCm, -500, 500, 0) : 0,
      zCm: isFloor ? clampInt(raw.zCm, -500, 500, 0) : 0,
      rotationDeg: isFloor ? clampInt(raw.rotationDeg, -360, 360, 0) : 0,
      colorHex: sanitizeHexColor(raw.colorHex, def.color),
    };
    if (
      !isFloor &&
      typeof raw.wallIndex === "number" &&
      Number.isFinite(raw.wallIndex)
    ) {
      el.wallIndex = clampInt(raw.wallIndex, 0, 19, 0);
    }
    architecture.push(el);
  }

  const furniture: Array<Record<string, unknown>> = [];
  const rawFurnList =
    options.includeFurniture && Array.isArray(parsed.furniture)
      ? parsed.furniture
      : [];
  for (let i = 0; i < Math.min(18, rawFurnList.length); i++) {
    const item = rawFurnList[i];
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const category =
      typeof raw.category === "string" && VALID_FURNITURE_CATEGORIES.has(raw.category)
        ? raw.category
        : "sideboard";
    const name =
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : "Mueble detectado";
    furniture.push({
      id: `media-furn-${i + 1}`,
      name,
      series:
        typeof raw.series === "string" && raw.series.trim()
          ? raw.series.trim().slice(0, 40)
          : "Plano",
      retailer: "Estudio",
      category,
      widthCm: clampInt(raw.widthCm, 25, 320, 120),
      depthCm: clampInt(raw.depthCm, 20, 260, 60),
      heightCm: clampInt(raw.heightCm, 2, 240, category === "rug" ? 2 : 75),
      xCm: clampInt(raw.xCm, -500, 500, 0),
      zCm: clampInt(raw.zCm, -500, 500, 0),
      rotationDeg: clampInt(raw.rotationDeg, -360, 360, 0),
      colorHex: sanitizeHexColor(raw.colorHex, "#d5cbbd"),
      priceEur: clampInt(raw.priceEur, 0, 5000, 0),
    });
  }

  const extractedName =
    typeof parsed.name === "string" && parsed.name.trim()
      ? parsed.name.trim().slice(0, 60)
      : "Habitación importada";

  const confidence =
    parsed.confidence === "high" ||
    parsed.confidence === "medium" ||
    parsed.confidence === "low"
      ? parsed.confidence
      : "medium";

  const sourceType =
    parsed.sourceType === "floorplan" ||
    parsed.sourceType === "photos" ||
    parsed.sourceType === "mixed"
      ? parsed.sourceType
      : "mixed";

  const notes =
    typeof parsed.notes === "string" && parsed.notes.trim()
      ? parsed.notes.trim().slice(0, 420)
      : "Estancia reconstruida a partir de los archivos subidos. Puedes ajustar medidas y elementos en el visor 3D.";

  return {
    name: options.preferredName?.trim().slice(0, 60) || extractedName,
    confidence,
    sourceType,
    notes,
    room,
    architecture,
    furniture,
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable("x-powered-by");
  const jsonDefaultParser = express.json({ limit: "1mb" });
  const jsonMediaParser = express.json({ limit: "25mb" });
  app.use((req, res, next) => {
    if (req.path === "/api/ai/room-from-media") {
      jsonMediaParser(req, res, next);
      return;
    }
    jsonDefaultParser(req, res, next);
  });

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

  const SHAPE_LABELS_ES: Record<string, string> = {
    rectangle: "Planta rectangular",
    "l-ne": "Planta en L (recorte en esquina Noreste)",
    "l-nw": "Planta en L (recorte en esquina Noroeste)",
    "l-se": "Planta en L (recorte en esquina Sureste)",
    "l-sw": "Planta en L (recorte en esquina Suroeste)",
    "chamfer-ne": "Planta con chaflán Noreste",
    "chamfer-nw": "Planta con chaflán Noroeste",
    "alcove-n": "Planta con alcoba/hornacina Norte",
    custom: "Planta poligonal a medida",
  };

  const WALL_NAMES_ES: Record<string, string> = {
    north: "Norte",
    south: "Sur",
    west: "Oeste",
    east: "Este",
  };

  const ARCH_KIND_ES: Record<string, string> = {
    window: "Ventana",
    "french-window": "Balconera/ventanal",
    radiator: "Radiador",
    door: "Puerta",
    column: "Pilar cuadrado",
    "round-column": "Columna circular",
    partition: "Tabique interior",
    outlet: "Enchufe",
  };

  function buildArchitecturalRoomBrief(rawContext: unknown): string {
    if (!rawContext || typeof rawContext !== "object") {
      return "Estancia sin datos geométricos detallados.";
    }
    const ctx = rawContext as Record<string, unknown>;
    const roomName =
      typeof ctx.roomName === "string" && ctx.roomName.trim()
        ? ctx.roomName.trim()
        : "Estancia";
    const shapeType =
      typeof ctx.shapeType === "string" ? ctx.shapeType : "rectangle";
    const shapeDesc = SHAPE_LABELS_ES[shapeType] ?? "Planta a medida";
    const w = typeof ctx.widthCm === "number" ? Math.round(ctx.widthCm) : 0;
    const d = typeof ctx.depthCm === "number" ? Math.round(ctx.depthCm) : 0;
    const h = typeof ctx.heightCm === "number" ? Math.round(ctx.heightCm) : 265;
    const areaSqM =
      typeof ctx.areaSqM === "number" && Number.isFinite(ctx.areaSqM)
        ? ctx.areaSqM
        : Number(((w * d) / 10000).toFixed(1));

    const sizeTag =
      areaSqM < 10
        ? "espacio compacto (<10 m²)"
        : areaSqM <= 18
          ? "espacio mediano (10-18 m²)"
          : "espacio amplio (>18 m²)";
    const ratio = w > 0 && d > 0 ? Math.max(w / d, d / w) : 1;
    const proportionTag =
      ratio >= 1.45 ? ", proporción alargada/estrecha" : ", proporción equilibrada";

    const lines: string[] = [
      `- Estancia: ${roomName} | ${shapeDesc} | ${areaSqM} m² (${sizeTag}${proportionTag})`,
      `- Medidas envolventes: ${w} cm ancho (E-O) × ${d} cm fondo (N-S) × ${h} cm altura`,
    ];

    if (Array.isArray(ctx.walls) && ctx.walls.length > 0) {
      const wallSummary = ctx.walls
        .slice(0, 12)
        .map((wallEntry: unknown) => {
          if (!wallEntry || typeof wallEntry !== "object") return "";
          const wl = wallEntry as Record<string, unknown>;
          const label =
            typeof wl.label === "string" && wl.label.trim()
              ? wl.label.trim()
              : `Pared ${Number(wl.index ?? 0) + 1}`;
          const len =
            typeof wl.lengthCm === "number"
              ? `${Number(wl.lengthCm.toFixed(1))} cm`
              : "";
          const innerTag = wl.isInner ? " [pared interior del recorte/L]" : "";
          return `${label}: ${len}${innerTag}`;
        })
        .filter(Boolean);
      if (wallSummary.length > 0) {
        lines.push(`- Disposición de paredes (${wallSummary.length}): ${wallSummary.join(" | ")}`);
      }
    }

    if (Array.isArray(ctx.existingArchitecture) && ctx.existingArchitecture.length > 0) {
      const archSummary = ctx.existingArchitecture
        .slice(0, 14)
        .map((a: unknown) => {
          if (!a || typeof a !== "object") return "";
          const item = a as Record<string, unknown>;
          const kind =
            typeof item.kind === "string"
              ? ARCH_KIND_ES[item.kind] ?? item.kind
              : "Elemento";
          const wall =
            typeof item.wall === "string"
              ? `pared ${WALL_NAMES_ES[item.wall] ?? item.wall}`
              : "en planta";
          const size =
            typeof item.w === "number" && typeof item.h === "number"
              ? `${Math.round(item.w)}×${Math.round(item.h)}cm`
              : "";
          return `${kind} (${wall}${size ? `, ${size}` : ""})`;
        })
        .filter(Boolean);
      if (archSummary.length > 0) {
        lines.push(`- Huecos y estructura fija: ${archSummary.join("; ")}`);
      }
    }

    if (Array.isArray(ctx.existingFurniture) && ctx.existingFurniture.length > 0) {
      lines.push(`- Muebles actuales en el plano: ${ctx.existingFurniture.length}`);
    } else {
      lines.push("- Estancia actualmente vacía de muebles (lista para distribuir)");
    }

    return lines.join("\n");
  }

  function shouldEnableWebSearch(
    rawMessage: string,
    explicitToggle: unknown,
  ): boolean {
    const normalized = stripAccents(rawMessage).trim();

    const explicitWebAsk =
      /\b(internet|web|online|google|busca\w*\s+(en\s+)?(internet|la\s+web|online|ideas|tendencias|inspiracion|ejemplos))\b/.test(
        normalized,
      );
    if (explicitWebAsk) return true;

    const isPureRemoval =
      /^(quita|borra|elimina|vacia|limpia|retira)\b/.test(normalized) &&
      !/\b(ideas|diseno|inspiraci|distribucion|estilo|tendencia|busca)\b/.test(
        normalized,
      );

    if (explicitToggle === true) {
      return !isPureRemoval;
    }
    if (explicitToggle === false) {
      return false;
    }

    return /\b(busca|buscar|ideas|inspiraci\w*|tendencia\w*|ejemplos|referencia\w*|diseno|distribucion|como distribuir|como decorar|como amueblar|estilo\w*|propuesta\w*|propon\w*|recomienda\w*|sugiere\w*)\b/.test(
      normalized,
    );
  }

  function extractJsonObjectFromText(
    rawText: string,
  ): Record<string, unknown> | null {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    try {
      const direct = JSON.parse(cleaned);
      if (direct && typeof direct === "object" && !Array.isArray(direct)) {
        return direct as Record<string, unknown>;
      }
    } catch {
      // Fall through to balanced-brace extraction
    }

    const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      try {
        const fenced = JSON.parse(fenceMatch[1].trim());
        if (fenced && typeof fenced === "object" && !Array.isArray(fenced)) {
          return fenced as Record<string, unknown>;
        }
      } catch {
        // Continue to brace scanner
      }
    }

    const firstBrace = rawText.indexOf("{");
    if (firstBrace === -1) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = firstBrace; i < rawText.length; i++) {
      const ch = rawText[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          const candidate = rawText.slice(firstBrace, i + 1);
          try {
            const parsed = JSON.parse(candidate);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              return parsed as Record<string, unknown>;
            }
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  interface WebDesignResult {
    title: string;
    url: string;
    snippet: string;
    publisher: string;
  }

  function decodeXmlEntities(raw: string): string {
    return raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      })
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      })
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&apos;|&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function unwrapSearchUrl(rawLink: string): string | null {
    const decoded = rawLink.replace(/&amp;/g, "&").trim();
    try {
      const parsed = new URL(decoded);
      if (
        parsed.hostname.endsWith("bing.com") &&
        parsed.pathname.includes("apiclick")
      ) {
        const target = parsed.searchParams.get("url");
        if (target) {
          return sanitizeHttpUrl(target);
        }
      }
      return sanitizeHttpUrl(decoded);
    } catch {
      return sanitizeHttpUrl(decoded);
    }
  }

  function buildRoomWebSearchQueries(
    rawContext: unknown,
    rawMessage: string,
  ): string[] {
    const ctx =
      rawContext && typeof rawContext === "object"
        ? (rawContext as Record<string, unknown>)
        : {};
    const roomName =
      typeof ctx.roomName === "string" ? ctx.roomName.trim().toLowerCase() : "";
    const msgNorm = stripAccents(rawMessage);
    const roomNorm = stripAccents(roomName);

    let roomKeyword = "salón";
    if (roomNorm.includes("dormitorio") || msgNorm.includes("dormitorio")) {
      roomKeyword = "dormitorio";
    } else if (
      roomNorm.includes("despacho") ||
      roomNorm.includes("oficina") ||
      roomNorm.includes("estudio") ||
      msgNorm.includes("despacho") ||
      msgNorm.includes("teletrabajo")
    ) {
      roomKeyword = "despacho";
    } else if (roomNorm.includes("comedor") || msgNorm.includes("comedor")) {
      roomKeyword = "salón comedor";
    } else if (roomNorm.includes("habitacion") || msgNorm.includes("habitacion")) {
      roomKeyword = "habitación";
    }

    const shapeType =
      typeof ctx.shapeType === "string" ? ctx.shapeType : "rectangle";
    const w = typeof ctx.widthCm === "number" ? ctx.widthCm : 0;
    const d = typeof ctx.depthCm === "number" ? ctx.depthCm : 0;
    const areaSqM =
      typeof ctx.areaSqM === "number" && Number.isFinite(ctx.areaSqM)
        ? ctx.areaSqM
        : w > 0 && d > 0
          ? (w * d) / 10000
          : 0;
    const ratio = w > 0 && d > 0 ? Math.max(w / d, d / w) : 1;

    let shapeKeyword = "";
    if (shapeType.startsWith("l-")) {
      shapeKeyword = "en L";
    } else if (shapeType.startsWith("chamfer")) {
      shapeKeyword = "con chaflán";
    } else if (shapeType.startsWith("alcove")) {
      shapeKeyword = "con rincón";
    } else if (shapeType === "custom") {
      shapeKeyword = "planta irregular";
    } else if (ratio >= 1.45) {
      shapeKeyword = "alargado";
    } else if (areaSqM > 0 && areaSqM < 11) {
      shapeKeyword = "pequeño";
    } else if (areaSqM > 20) {
      shapeKeyword = "grande";
    } else {
      shapeKeyword = "rectangular";
    }

    const styleKeywords = [
      "nordico",
      "japandi",
      "mediterraneo",
      "minimalista",
      "industrial",
      "boho",
      "moderno",
      "rustico",
      "calido",
      "elegante",
      "cuadros",
      "iluminacion",
      "colores",
      "pintura",
      "paredes",
      "alfombra",
      "almacenaje",
    ].filter((kw) => msgNorm.includes(kw));

    const roundedArea = areaSqM >= 5 ? `${Math.round(areaSqM)} m2` : "";
    const q1 = [
      "distribuir",
      roomKeyword,
      shapeKeyword,
      roundedArea,
      "ideas decoración",
    ]
      .filter(Boolean)
      .join(" ");

    const q2 = Array.from(
      new Set(
        [
          "ideas",
          "decoración",
          roomKeyword,
          ...styleKeywords.slice(0, 2),
          styleKeywords.length === 0 ? shapeKeyword : "",
          "paredes",
          "distribución",
          "muebles",
        ]
          .filter(Boolean)
          .join(" ")
          .split(/\s+/),
      ),
    ).join(" ");

    return Array.from(new Set([q1, q2])).slice(0, 2);
  }

  async function fetchRssResults(
    url: string,
    provider: "bing" | "google",
  ): Promise<WebDesignResult[]> {
    try {
      const resp = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "es-ES,es;q=0.9",
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) return [];
      const xml = await resp.text();
      const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
      const results: WebDesignResult[] = [];

      for (const m of itemMatches.slice(0, 10)) {
        const block = m[1];
        const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
        const rawLink = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "";
        const rawDesc =
          block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? "";
        const rawSource =
          block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? "";

        const title = decodeXmlEntities(rawTitle);
        const safeUrl = unwrapSearchUrl(rawLink);
        if (!title || !safeUrl) continue;

        let publisher = decodeXmlEntities(rawSource);
        if (!publisher) {
          try {
            publisher = new URL(safeUrl).hostname.replace(/^www\./, "");
          } catch {
            publisher = provider === "bing" ? "Web" : "Google News";
          }
        }
        const snippet =
          provider === "bing"
            ? decodeXmlEntities(rawDesc).slice(0, 240)
            : title;

        results.push({
          title: title.slice(0, 130),
          url: safeUrl,
          snippet,
          publisher: publisher.slice(0, 50),
        });
      }
      return results;
    } catch {
      return [];
    }
  }

  async function searchInteriorDesignWeb(
    rawContext: unknown,
    rawMessage: string,
  ): Promise<{ results: WebDesignResult[]; queries: string[] }> {
    const queries = buildRoomWebSearchQueries(rawContext, rawMessage);
    const fetches: Array<Promise<WebDesignResult[]>> = [];

    for (const q of queries) {
      fetches.push(
        fetchRssResults(
          `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=es-ES`,
          "bing",
        ),
      );
      fetches.push(
        fetchRssResults(
          `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=es&gl=ES&ceid=ES:es`,
          "google",
        ),
      );
    }

    const batches = await Promise.all(fetches);
    const all = batches.flat();

    const designTerms = [
      "salon",
      "dormitorio",
      "despacho",
      "habitacion",
      "decora",
      "distribui",
      "distribucion",
      "interioris",
      "mueble",
      "sofa",
      "pared",
      "cuadro",
      "color",
      "nordic",
      "japandi",
      "luz",
      "espacio",
      "casa",
      "planta",
      "arquitect",
    ];
    const noisyTerms = [
      "apps de inteligencia artificial",
      "videojuego",
      "futbol",
      "politica",
      "bolsa",
    ];

    const seenKeys = new Set<string>();
    const scored: Array<{ item: WebDesignResult; score: number }> = [];

    for (const item of all) {
      const key = item.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .slice(0, 60);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);

      const hay = stripAccents(`${item.title} ${item.snippet} ${item.publisher}`);

      if (noisyTerms.some((bad) => hay.includes(bad))) continue;

      let score = 0;
      for (const term of designTerms) {
        if (hay.includes(term)) score += 2;
      }
      if (item.snippet.length > item.title.length + 25) score += 3;
      if (
        /(elmueble|interiores|arquitecturaydiseno|hola|adspain|revistaad|micasa|idealista|fotocasa|elle|houzz|westwing|leroy|ikea)/i.test(
          `${item.publisher} ${item.url}`,
        )
      ) {
        score += 4;
      }
      if (score >= 4) {
        scored.push({ item, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return {
      results: scored.slice(0, 6).map((s) => s.item),
      queries,
    };
  }

  const CURATED_INTERIOR_DESIGN_PLAYBOOK = `CRITERIOS PROFESIONALES DE INTERIORISMO Y ZONIFICACIÓN:
- Planta en L: divide el espacio en 2 zonas claras aprovechando el ángulo de la L (brazo principal para pieza protagonista como sofá/cama; brazo secundario o rincón interior para comedor compacto, rincón lectura con butaca+lámpara de pie, o escritorio perpendicular a la luz). Usa las paredes interiores de la L (con wallIndex) para aparadores estrechos, estanterías o cuadros sin invadir el giro de paso.
- Estancias compactas (<11 m²) o estrechas: paleta luminosa reflectante (#F6F3EC, #EFECE5, #E9E2D4), muebles de fondo contenido (≤85 cm), circulación limpia en un solo eje de 75-90 cm, y cuadros verticales para elevar visualmente el techo.
- Paleta 60-30-10 y estilos: 60% base neutra cálida (lino, arena, blanco roto, greige), 30% madera natural (roble/nogal) y textiles piedra/crudo, 10% acento (verde salvia #9AA89B, terracota #B77457, azul petróleo #4F6A7A, grafito #2F3130). Domina Nórdico cálido, Japandi, Mediterráneo minimalista y Contemporáneo orgánico.
- Iluminación en 3 capas y arte mural: respeta la luz natural (no bloquees ventanas con muebles altos), añade lámpara de pie/ambiente en esquina, y coloca cuadros cubriendo ~2/3 del ancho del mueble inferior (centro a 145-150 cm; dípticos/trípticos con 8-12 cm entre marcos).
- Ergonomía: paso libre ≥65-80 cm, mesa de centro a 40-50 cm del sofá, alfombra que recoja las patas delanteras del sofá/cama, escritorio idealmente perpendicular a la ventana.`;

  // Server-side Gemini interior design chatbot with live Internet design search & structured floorplan actions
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

    const roomBrief = buildArchitecturalRoomBrief(req.body?.roomContext);
    const roomContextJson = JSON.stringify(req.body?.roomContext ?? {}).slice(
      0,
      4500,
    );
    const rawCatalog = Array.isArray(req.body?.catalogSummary)
      ? req.body.catalogSummary
      : [];
    const catalogLines = rawCatalog
      .slice(0, 36)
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
      .slice(0, 4400);

    const enableWebSearch = shouldEnableWebSearch(
      rawMessage,
      req.body?.useWebSearch,
    );

    let webResults: WebDesignResult[] = [];
    let searchQueries: string[] = [];
    if (enableWebSearch) {
      const liveSearch = await searchInteriorDesignWeb(
        req.body?.roomContext,
        rawMessage,
      );
      webResults = liveSearch.results;
      searchQueries = liveSearch.queries;
    }

    const webResearchBlock =
      webResults.length > 0
        ? `\nRESULTADOS REALES BUSCADOS EN INTERNET PARA ESTA ESTANCIA (consultas: ${searchQueries.join(" | ")}):\n${webResults
            .map(
              (r, i) =>
                `${i + 1}. [${r.publisher}] ${r.title}\n   Extracto: ${r.snippet}`,
            )
            .join("\n")}\n\nINSTRUCCIÓN DE SÍNTESIS WEB: Inspírate en estas referencias reales de interiorismo y adáptalas con rigor a las medidas exactas, la forma de planta y la disposición de paredes de esta habitación. Incluye 2-4 ideas concretas y aplicables en "designIdeas" y tradúcelas a piezas colocables en "actions".`
        : "";

    const systemInstruction = `Eres un arquitecto interiorista senior en Nordik Studio AR. Responde SIEMPRE en JSON válido y en español conciso y práctico (2-4 frases en "reply").

${CURATED_INTERIOR_DESIGN_PLAYBOOK}

RESUMEN ARQUITECTÓNICO DE LA ESTANCIA:
${roomBrief}${webResearchBlock}

COORDENADAS 3D (cm):
- Centro (0,0). -X=Oeste, +X=Este, -Z=Norte(fondo), +Z=Sur(frente).
- rotationDeg: 0=mira Sur(+Z, respaldo al Norte), 180=mira Norte(-Z, respaldo al Sur), 90=mira Este(+X, respaldo al Oeste), 270=mira Oeste(-X, respaldo al Este).
- Cuadros/ventanas/puertas/radiadores en pared: wall="north"|"south"|"west"|"east" (y wallIndex opcional de "walls" para paredes interiores de habitaciones en L), offsetXCm dentro del largo de esa pared, centerYCm (cuadro 145, ventana 145, puerta 102, radiador 44).

DISTRIBUCIÓN ÓPTIMA Y CERO SOLAPAMIENTOS (OBLIGATORIO):
- Calcula las coordenadas exactas considerando el tamaño completo (widthCm×depthCm rotado) para que TODAS las esquinas queden dentro de floorPolygonCm (nunca sobre paredes ni en el recorte de una L).
- NUNCA superpongas muebles entre sí ni con existingFurniture ni con columnas/tabiques de existingArchitecture (deja ≥10cm entre piezas y ≥60cm de paso).
- NUNCA bloquees puertas o ventanales (deja ≥80cm libres frente a puertas/balconeras).
- Pega sofás, camas, aparadores y estanterías mirando hacia el interior a 5-8cm de la pared libre más adecuada (ej. sofá contra pared Norte con zCm = minZ + depthCm/2 + 6 y rotationDeg = 0).
- Mesitas de noche: usa SIEMPRE mesitas compactas de catálogo (40-48cm ancho × 35-48cm fondo × 50-70cm alto, NUNCA cómodas grandes de 80-160cm) y colócalas flanqueando ambos lados del cabecero de la cama (a ~6cm de cada lateral, misma orientación rotationDeg que la cama y espalda alineada con el cabecero).
- Coloca mesas de centro a ~45cm delante del sofá, alfombras centradas bajo zona de sofá/cama, y lámparas/plantas en esquinas o flanqueando muebles grandes.
- No superpongas cuadros con ventanas, puertas ni con otros cuadros en la misma pared.

REGLAS:
- Usa productos del catálogo abajo con su "catalogId" exacto SOLO cuando coincidan en tipo y escala con lo que pide el usuario. NUNCA sustituyas un tipo de mueble por otro distinto ni de escala equivocada (ej.: no pongas una cómoda en lugar de mesita de noche, ni una estantería en lugar de armario ropero, ni una lámpara de pie en lugar de lámpara de mesa, ni un sillón en lugar de puf/banco/taburete); si el modelo exacto no aparece en el catálogo, crea la pieza con sus medidas reales y retailer "Estudio".
- autoApply=true si pide añadir, poner, colocar, amueblar, pintar, quitar o aplicar directamente; autoApply=false si solo pide buscar ideas/propuestas/inspiración (rellena igualmente "actions" listas para aplicar con 1 clic).
- Para quitar un elemento concreto usa remove_item con su targetType y targetId exacto.

FORMATO JSON EXACTO:
{"reply":"string","autoApply":boolean,"summary":"string","designIdeas":["idea breve 1","idea breve 2"],"actions":[...]}
Tipos de acción en "actions" (cada una con "type" y "label"):
- add_furniture: {type,label,catalogId?,name,series,retailer("IKEA"|"Leroy Merlin"|"Estudio"),category("sofa"|"table"|"sideboard"|"bookshelf"|"bed"|"chair"|"lamp"|"plant"|"rug"),widthCm,depthCm,heightCm,xCm,zCm,rotationDeg,colorHex,priceEur}
- add_frame: {type,label,catalogId?,name,wall,widthCm,heightCm,offsetXCm,centerYCm,finish("oak"|"black"|"white"|"walnut"|"gold"),motif("bauhaus"|"horizon"|"botanical"|"arches"|"monochrome"|"nordic-grid"),hasMat,priceEur}
- add_architecture: {type,label,archKind("window"|"french-window"|"radiator"|"door"|"column"|"round-column"|"partition"|"outlet"),name,wall?,wallIndex?,widthCm,depthCm,heightCm,offsetXCm?,centerYCm?,xCm?,zCm?,rotationDeg?,colorHex?}
- paint_wall: {type,label,wallTarget("north"|"south"|"west"|"east"|"all"),colorHex}
- set_floor_tone: {type,label,floorTone("oak-natural"|"oak-light"|"ash-grey")}
- remove_item: {type,label,targetType("furniture"|"frame"|"architecture"),targetId}
- clear_furniture: {type,label}
- clear_frames: {type,label,wall?}

DATOS COMPLETOS DE LA ESTANCIA (JSON):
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
      const parsed = rawText ? extractJsonObjectFromText(rawText) : null;

      if (!parsed) {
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
      const designIdeas = Array.isArray(parsed.designIdeas)
        ? parsed.designIdeas
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 220))
            .filter((item) => item.length > 0)
            .slice(0, 4)
        : [];
      const sources: GroundedSource[] = webResults.slice(0, 5).map((r) => ({
        url: r.url,
        title: `${r.title.slice(0, 72)}${r.title.length > 72 ? "…" : ""}`,
      }));

      res.json({
        reply,
        autoApply,
        summary,
        actions,
        designIdeas,
        sources,
        searchQueries,
        usedWebSearch: sources.length > 0,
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

  // Multimodal room reconstruction from uploaded photos and floor plans (PDF/JPG/PNG/WebP)
  app.post("/api/ai/room-from-media", async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          "Falta la variable GEMINI_API_KEY en el servidor para analizar fotos y planos.",
      });
      return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const rawFiles = Array.isArray(body.files) ? body.files : [];
    if (rawFiles.length === 0) {
      res.status(400).json({
        error: "Sube al menos una foto o plano (PDF, JPG, PNG o WebP).",
      });
      return;
    }
    if (rawFiles.length > 5) {
      res.status(400).json({
        error: "Puedes analizar hasta 5 archivos a la vez.",
      });
      return;
    }

    const files: Array<{
      mimeType: string;
      data: string;
      name: string;
      byteLength: number;
    }> = [];
    let totalBytes = 0;
    for (const raw of rawFiles) {
      const sanitized = sanitizeRoomMediaFile(raw);
      if (!sanitized) {
        res.status(400).json({
          error:
            "Formato o tamaño no válido. Usa PDF, JPG, PNG o WebP de hasta 8 MB por archivo.",
        });
        return;
      }
      totalBytes += sanitized.byteLength;
      if (totalBytes > 18 * 1024 * 1024) {
        res.status(400).json({
          error: "El tamaño total de los archivos supera el límite de 18 MB.",
        });
        return;
      }
      files.push(sanitized);
    }

    const preferredName =
      typeof body.roomName === "string" ? body.roomName.trim().slice(0, 60) : "";
    const userNotes =
      typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";
    const includeFurniture = body.includeFurniture !== false;

    const systemInstruction = `Eres un arquitecto técnico y especialista en levantamiento de planos 3D para una app de diseño de interiores (Nordik Studio AR).
Tu tarea es analizar cuidadosamente las fotos y/o planos (PDF, JPG, PNG, WebP) aportados por el usuario y reconstruir UNA habitación en 3D con la mayor precisión geométrica posible.

SISTEMA DE COORDENADAS (MUY IMPORTANTE):
- Planta XZ en centímetros, centrada en (0, 0):
  - Pared "north": arriba en el plano (z = -depthCm/2).
  - Pared "south": abajo en el plano (z = +depthCm/2).
  - Pared "west": izquierda en el plano (x = -widthCm/2).
  - Pared "east": derecha en el plano (x = +widthCm/2).
- "offsetXCm" en elementos de pared (door, window, french-window, radiator, outlet) es el desplazamiento horizontal desde el CENTRO de esa pared, mirando la pared desde el interior de la habitación (positivo = derecha, negativo = izquierda).
  - En north: +offsetXCm va hacia +X (este).
  - En south: +offsetXCm va hacia -X (oeste).
  - En east: +offsetXCm va hacia +Z (sur).
  - En west: +offsetXCm va hacia -Z (norte).
- "rotationDeg" de muebles: 0 = frontal mirando hacia +Z (sur), 180 = hacia -Z (norte), 90 = hacia +X (este), -90 = hacia -X (oeste).

PRIORIDADES DE MEDIDA:
1. Si hay un plano PDF o imagen con cotas numéricas (ej. "3,45 m", "420 cm", "12,5 m²"), lee esas cotas EXACTAS y conviértelas a centímetros. Si el plano muestra una vivienda completa con varias estancias y el usuario indica una concreta en sus notas, extrae esa estancia; si no indica cuál, extrae la estancia principal (salón o dormitorio más grande y detallado).
2. Si solo hay fotografías sin plano, estima proporciones realistas usando referencias arquitectónicas estándar europeas (puerta 82×205 cm, cama doble 160×200 cm, sofá 200-220 cm, techo 255-265 cm) y deja constancia breve en "notes" de que son medidas estimadas.
3. Si la planta es en L, chaflán o entrante, usa el "shapeType" adecuado ("rectangle"|"l-ne"|"l-nw"|"l-se"|"l-sw"|"chamfer-ne"|"chamfer-nw"|"alcove") con cutoutWidthCm y cutoutDepthCm, o "custom" con vértices "customPolygonCm" en sentido horario centrados en (0,0).
4. Detecta puertas ("door"), ventanas ("window"), balconeras/puertas de terraza ("french-window"), radiadores ("radiator"), pilares/columnas ("column" o "round-column") y tabiques ("partition") con su posición real.
5. ${
      includeFurniture
        ? 'Incluye en "furniture" los muebles principales visibles en las fotos/plano con medidas realistas en cm, posición (xCm, zCm) dentro de la planta sin solaparse con paredes ni columnas, y colorHex aproximado.'
        : 'Devuelve "furniture": [] (el usuario ha pedido la habitación vacía sin muebles).'
    }

RESPONDE EXCLUSIVAMENTE EN JSON VÁLIDO con esta estructura exacta:
{
  "name": "string (ej. Salón comedor, Dormitorio principal)",
  "confidence": "high" | "medium" | "low",
  "sourceType": "floorplan" | "photos" | "mixed",
  "notes": "string breve en español (máx. 2 frases) indicando si las medidas salen de cotas del plano o estimación visual y qué elementos clave se han detectado",
  "room": {
    "widthCm": number,
    "depthCm": number,
    "heightCm": number,
    "shapeType": "rectangle" | "l-ne" | "l-nw" | "l-se" | "l-sw" | "chamfer-ne" | "chamfer-nw" | "alcove" | "custom",
    "cutoutWidthCm": number (solo si l-*/chamfer-*/alcove),
    "cutoutDepthCm": number (solo si l-*/chamfer-*/alcove),
    "customPolygonCm": [{"xCm": number, "zCm": number}] (solo si shapeType === "custom"),
    "wallColors": { "north": "#hex", "south": "#hex", "west": "#hex", "east": "#hex" },
    "floorTone": "oak-natural" | "oak-light" | "ash-grey",
    "baseboardStyle": "white" | "oak" | "none"
  },
  "architecture": [
    {
      "name": "string",
      "kind": "window" | "french-window" | "door" | "radiator" | "column" | "round-column" | "partition" | "outlet",
      "wall": "north" | "south" | "west" | "east" (solo elementos de pared),
      "widthCm": number,
      "depthCm": number,
      "heightCm": number,
      "offsetXCm": number (solo pared),
      "centerYCm": number (solo pared),
      "xCm": number (solo suelo: column/round-column/partition),
      "zCm": number (solo suelo),
      "rotationDeg": number (solo suelo),
      "colorHex": "#hex"
    }
  ],
  "furniture": [
    {
      "name": "string",
      "category": "sofa" | "table" | "sideboard" | "bookshelf" | "bed" | "chair" | "lamp" | "plant" | "rug",
      "widthCm": number,
      "depthCm": number,
      "heightCm": number,
      "xCm": number,
      "zCm": number,
      "rotationDeg": number,
      "colorHex": "#hex"
    }
  ]
}`;

    const fileListSummary = files
      .map((f, idx) => `${idx + 1}. ${f.name} (${f.mimeType})`)
      .join("\n");
    const promptLines = [
      `Archivos adjuntos (${files.length}):\n${fileListSummary}`,
      preferredName ? `Nombre deseado por el usuario: ${preferredName}` : "",
      userNotes ? `Indicaciones y medidas aportadas por el usuario: ${userNotes}` : "",
      includeFurniture
        ? "Extrae la geometría, arquitectura y muebles visibles."
        : "Extrae solo la geometría y arquitectura (deja furniture vacío).",
    ].filter(Boolean);

    const multimodalInput: Array<
      | { type: "image"; mime_type: string; data: string }
      | { type: "document"; mime_type: string; data: string }
      | { type: "text"; text: string }
    > = [
      ...files.map((f) =>
        f.mimeType === "application/pdf"
          ? ({
              type: "document",
              mime_type: "application/pdf",
              data: f.data,
            } as const)
          : ({
              type: "image",
              mime_type: f.mimeType,
              data: f.data,
            } as const),
      ),
      {
        type: "text",
        text: promptLines.join("\n\n"),
      },
    ];

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const interaction = await runGeminiInteractionWithRetry(ai, {
        model: "gemini-helium",
        input: multimodalInput as Parameters<
          GoogleGenAI["interactions"]["create"]
        >[0]["input"],
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "medium" },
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
      const parsed = rawText ? extractJsonObjectFromText(rawText) : null;

      if (!parsed) {
        res.status(502).json({
          error:
            "No se pudo interpretar el plano o las fotos. Prueba con una imagen más nítida o añade una nota con las medidas.",
        });
        return;
      }

      const result = sanitizeExtractedRoomPayload(parsed, {
        preferredName,
        includeFurniture,
      });

      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const status =
        typeof (error as { status?: unknown })?.status === "number"
          ? (error as { status: number }).status
          : 0;
      console.error(`Error en /api/ai/room-from-media: ${msg}`);

      if (status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "Límite temporal de cuota de la IA alcanzado. Espera unos segundos e inténtalo de nuevo.",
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
          "No se pudieron analizar los archivos en este momento. Inténtalo de nuevo.",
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
