import type {
  ArchitecturalKind,
  ArtworkMotif,
  FrameFinish,
  FrameOrientation,
  FurnitureCategory,
  RetailerName,
  RoomConfig,
  RoomProject,
  RoomTemplateId,
  StandardFrameSpec,
  StudioState,
  WallFrameItem,
  WallId,
} from "../types/studio";

export const CM_TO_M = 0.01;

export const WALL_SHORT_LABELS: Record<WallId, string> = {
  north: "Norte",
  south: "Sur",
  west: "Oeste",
  east: "Este",
};

export const WALL_FULL_LABELS: Record<WallId, string> = {
  north: "Pared Norte",
  south: "Pared Sur",
  west: "Pared Oeste",
  east: "Pared Este",
};

export const FLOOR_TONE_LABELS: Record<RoomConfig["floorTone"], string> = {
  "oak-natural": "Roble natural",
  "oak-light": "Roble claro",
  "ash-grey": "Fresno gris",
};

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export interface ArchitecturalTemplate {
  kind: ArchitecturalKind;
  label: string;
  name: string;
  placement: "wall" | "floor";
  widthCm: number;
  depthCm: number;
  heightCm: number;
  defaultCenterYCm: number;
  colorHex: string;
}

export interface FurnitureTemplate {
  name: string;
  series: string;
  retailer: RetailerName;
  category: FurnitureCategory;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  colorHex: string;
  priceEur: number;
}

export interface GalleryPreset {
  id: string;
  name: string;
  subtitle: string;
  buildFrames: (
    wall: WallId,
    finish: FrameFinish,
  ) => Array<Omit<WallFrameItem, "id">>;
}

export const STANDARD_FRAMES: StandardFrameSpec[] = [
	{
		code: "21x30",
		label: "21 × 30 cm",
		categoryNote: "Formato A4 · Escritorio o agrupación",
		widthCm: 21,
		heightCm: 30,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Milo 21×30",
		leroyRefPriceEur: 6.99,
		ikeaSeries: "RÖDALM 21×30",
		ikeaRefPriceEur: 5.99
	},
	{
		code: "30x40",
		label: "30 × 40 cm",
		categoryNote: "Estándar S · Composición galería",
		widthCm: 30,
		heightCm: 40,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Sofia 30×40",
		leroyRefPriceEur: 9.99,
		ikeaSeries: "LOMVIKEN 30×40",
		ikeaRefPriceEur: 12.99
	},
	{
		code: "40x50",
		label: "40 × 50 cm",
		categoryNote: "Estándar M · Retícula o pared auxiliar",
		widthCm: 40,
		heightCm: 50,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Milo 40×50",
		leroyRefPriceEur: 13.99,
		ikeaSeries: "RÖDALM 40×50",
		ikeaRefPriceEur: 14.99
	},
	{
		code: "50x50",
		label: "50 × 50 cm",
		categoryNote: "Cuadrado · Equilibrio simétrico",
		widthCm: 50,
		heightCm: 50,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Clara 50×50",
		leroyRefPriceEur: 15.99,
		ikeaSeries: "SANNAHED 50×50",
		ikeaRefPriceEur: 16.99
	},
	{
		code: "50x70",
		label: "50 × 70 cm",
		categoryNote: "Estándar L · Póster principal y trípticos",
		widthCm: 50,
		heightCm: 70,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Milo 50×70",
		leroyRefPriceEur: 19.99,
		ikeaSeries: "RÖDALM 50×70",
		ikeaRefPriceEur: 19.99
	},
	{
		code: "60x90",
		label: "60 × 90 cm",
		categoryNote: "Gran formato XL · Pieza protagonista",
		widthCm: 60,
		heightCm: 90,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Sofia 60×90",
		leroyRefPriceEur: 26.99,
		ikeaSeries: "LOMVIKEN 61×91",
		ikeaRefPriceEur: 29.99
	},
	{
		code: "70x100",
		label: "70 × 100 cm",
		categoryNote: "Galería XXL · Sobre sofá o aparador",
		widthCm: 70,
		heightCm: 100,
		defaultOrientation: "portrait",
		leroySeries: "INSPIRE Milo 70×100",
		leroyRefPriceEur: 34.99,
		ikeaSeries: "RÖDALM 70×100",
		ikeaRefPriceEur: 34.99
	},
	{
		code: "100x40",
		label: "100 × 40 cm",
		categoryNote: "Panorámico · Cabecero o sofá amplio",
		widthCm: 100,
		heightCm: 40,
		defaultOrientation: "landscape",
		leroySeries: "Cuadro Panorámico INSPIRE 100×40",
		leroyRefPriceEur: 39.99,
		ikeaSeries: "BJÖRKSTA 140×56",
		ikeaRefPriceEur: 49
	}
];
export const WALL_PAINT_SWATCHES: Array<{ name: string; hex: string }> = [
	{
		name: "Blanco Cal",
		hex: "#f3f1eb"
	},
	{
		name: "Arena Nórdica",
		hex: "#e5ded1"
	},
	{
		name: "Piedra Clara",
		hex: "#dad9d4"
	},
	{
		name: "Salvia Mineral",
		hex: "#d1dad0"
	},
	{
		name: "Arcilla Suave",
		hex: "#dfd1c4"
	},
	{
		name: "Grafito Mate",
		hex: "#3c3e3c"
	}
];
export const FRAME_FINISHES: Array<{ id: FrameFinish; label: string; hex: string; metalness: number; roughness: number }> = [
	{
		id: "oak",
		label: "Roble natural",
		hex: "#c6a477",
		metalness: .04,
		roughness: .68
	},
	{
		id: "black",
		label: "Negro mate",
		hex: "#202020",
		metalness: .12,
		roughness: .48
	},
	{
		id: "white",
		label: "Blanco galería",
		hex: "#f5f4f0",
		metalness: .04,
		roughness: .55
	},
	{
		id: "walnut",
		label: "Nogal oscuro",
		hex: "#5a3e2c",
		metalness: .06,
		roughness: .62
	},
	{
		id: "gold",
		label: "Aluminio champán",
		hex: "#b89f6d",
		metalness: .82,
		roughness: .24
	}
];
export const ARTWORK_MOTIFS: Array<{ id: ArtworkMotif; label: string }> = [
	{
		id: "bauhaus",
		label: "Formas Bauhaus"
	},
	{
		id: "horizon",
		label: "Horizonte Nórdico"
	},
	{
		id: "botanical",
		label: "Botánica Lineal"
	},
	{
		id: "arches",
		label: "Arcos Terracota"
	},
	{
		id: "monochrome",
		label: "Estudio Monocromo"
	},
	{
		id: "nordic-grid",
		label: "Geometría Arena"
	}
];
export const FURNITURE_TEMPLATES: FurnitureTemplate[] = [
	{
		name: "Sofá SÖDERHAMN 3 plazas",
		series: "SÖDERHAMN",
		retailer: "IKEA",
		category: "sofa",
		widthCm: 198,
		depthCm: 99,
		heightCm: 83,
		colorHex: "#d8d2c7",
		priceEur: 599
	},
	{
		name: "Mesa de centro STOCKHOLM",
		series: "STOCKHOLM",
		retailer: "IKEA",
		category: "table",
		widthCm: 120,
		depthCm: 62,
		heightCm: 42,
		colorHex: "#b8956a",
		priceEur: 249
	},
	{
		name: "Aparador BESTÅ Roble",
		series: "BESTÅ",
		retailer: "IKEA",
		category: "sideboard",
		widthCm: 180,
		depthCm: 42,
		heightCm: 74,
		colorHex: "#c9b393",
		priceEur: 315
	},
	{
		name: "Mesita de noche MALM 2 cajones",
		series: "MALM",
		retailer: "IKEA",
		category: "sideboard",
		widthCm: 40,
		depthCm: 48,
		heightCm: 55,
		colorHex: "#cbb08c",
		priceEur: 49
	},
	{
		name: "Armario ropero PAX 2 puertas",
		series: "PAX",
		retailer: "IKEA",
		category: "sideboard",
		widthCm: 100,
		depthCm: 60,
		heightCm: 201,
		colorHex: "#f1efe9",
		priceEur: 295
	},
	{
		name: "Butaca STRANDMON Lino",
		series: "STRANDMON",
		retailer: "IKEA",
		category: "chair",
		widthCm: 82,
		depthCm: 86,
		heightCm: 96,
		colorHex: "#cfc8bc",
		priceEur: 269
	},
	{
		name: "Banco pie de cama STOCKSUND",
		series: "STOCKSUND",
		retailer: "IKEA",
		category: "chair",
		widthCm: 144,
		depthCm: 49,
		heightCm: 47,
		colorHex: "#d5cec2",
		priceEur: 229
	},
	{
		name: "Lámpara de pie LAUTERS",
		series: "LAUTERS",
		retailer: "IKEA",
		category: "lamp",
		widthCm: 42,
		depthCm: 42,
		heightCm: 152,
		colorHex: "#e9e3d7",
		priceEur: 69.99
	},
	{
		name: "Lámpara de mesita ÅRSTID",
		series: "ÅRSTID",
		retailer: "IKEA",
		category: "lamp",
		widthCm: 22,
		depthCm: 22,
		heightCm: 55,
		colorHex: "#f0ece3",
		priceEur: 29.99
	},
	{
		name: "Olivo de interior en maceta",
		series: "FEJKA · Cerámica",
		retailer: "Leroy Merlin",
		category: "plant",
		widthCm: 52,
		depthCm: 52,
		heightCm: 145,
		colorHex: "#66785e",
		priceEur: 54.99
	},
	{
		name: "Alfombra lana LOHALS",
		series: "LOHALS",
		retailer: "IKEA",
		category: "rug",
		widthCm: 240,
		depthCm: 170,
		heightCm: 2,
		colorHex: "#ded5c5",
		priceEur: 129
	}
];
export const ARCHITECTURAL_COLOR_SWATCHES: Array<{ name: string; hex: string }> = [
	{
		name: "Blanco",
		hex: "#f4f2ed"
	},
	{
		name: "Grafito",
		hex: "#2f3133"
	},
	{
		name: "Roble",
		hex: "#c3a074"
	},
	{
		name: "Hormigón",
		hex: "#c4c1ba"
	},
	{
		name: "Arena",
		hex: "#e5ded1"
	}
];
export const ARCHITECTURAL_TEMPLATES: ArchitecturalTemplate[] = [
	{
		kind: "window",
		label: "Ventana",
		name: "Ventana doble hoja",
		placement: "wall",
		widthCm: 140,
		depthCm: 10,
		heightCm: 125,
		defaultCenterYCm: 155,
		colorHex: "#f4f2ed"
	},
	{
		kind: "french-window",
		label: "Ventanal",
		name: "Balconera / Ventanal",
		placement: "wall",
		widthCm: 180,
		depthCm: 12,
		heightCm: 215,
		defaultCenterYCm: 108,
		colorHex: "#2f3133"
	},
	{
		kind: "radiator",
		label: "Radiador",
		name: "Radiador de pared",
		placement: "wall",
		widthCm: 100,
		depthCm: 12,
		heightCm: 60,
		defaultCenterYCm: 48,
		colorHex: "#f4f2ed"
	},
	{
		kind: "door",
		label: "Puerta",
		name: "Puerta de paso",
		placement: "wall",
		widthCm: 84,
		depthCm: 8,
		heightCm: 206,
		defaultCenterYCm: 103,
		colorHex: "#f4f2ed"
	},
	{
		kind: "column",
		label: "Columna",
		name: "Columna estructural",
		placement: "floor",
		widthCm: 36,
		depthCm: 36,
		heightCm: 265,
		defaultCenterYCm: 132,
		colorHex: "#f3f1eb"
	},
	{
		kind: "round-column",
		label: "Pilar redondo",
		name: "Pilar cilíndrico",
		placement: "floor",
		widthCm: 36,
		depthCm: 36,
		heightCm: 265,
		defaultCenterYCm: 132,
		colorHex: "#c4c1ba"
	},
	{
		kind: "partition",
		label: "Tabique",
		name: "Mocheta / Tabique",
		placement: "floor",
		widthCm: 110,
		depthCm: 16,
		heightCm: 265,
		defaultCenterYCm: 132,
		colorHex: "#f3f1eb"
	},
	{
		kind: "outlet",
		label: "Enchufe",
		name: "Base enchufe doble",
		placement: "wall",
		widthCm: 16,
		depthCm: 2,
		heightCm: 9,
		defaultCenterYCm: 32,
		colorHex: "#f4f2ed"
	}
];
export const GALLERY_PRESETS: GalleryPreset[] = [
	{
		id: "triptych-50x70",
		name: "Tríptico 50 × 70",
		subtitle: "3 marcos alineados a 145 cm · Separación 10 cm",
		buildFrames: (wall, finish) => [
			{
				name: "Marco INSPIRE Milo 50×70",
				standardCode: "50x70",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 50,
				heightCm: 70,
				orientation: "portrait",
				offsetXCm: -60,
				centerYCm: 145,
				finish,
				hasMat: true,
				motif: "arches",
				priceEur: 19.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 50×70",
				standardCode: "50x70",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 50,
				heightCm: 70,
				orientation: "portrait",
				offsetXCm: 0,
				centerYCm: 145,
				finish,
				hasMat: true,
				motif: "bauhaus",
				priceEur: 19.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 50×70",
				standardCode: "50x70",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 50,
				heightCm: 70,
				orientation: "portrait",
				offsetXCm: 60,
				centerYCm: 145,
				finish,
				hasMat: true,
				motif: "botanical",
				priceEur: 19.99,
				priceSource: "referencia"
			}
		]
	},
	{
		id: "diptych-60x90",
		name: "Díptico XL 60 × 90",
		subtitle: "2 cuadros de gran formato · Ideal sobre sofá",
		buildFrames: (wall, finish) => [{
			name: "Marco INSPIRE Sofia 60×90",
			standardCode: "60x90",
			series: "INSPIRE Sofia",
			retailer: "Leroy Merlin",
			wall,
			widthCm: 60,
			heightCm: 90,
			orientation: "portrait",
			offsetXCm: -36,
			centerYCm: 148,
			finish,
			hasMat: true,
			motif: "horizon",
			priceEur: 26.99,
			priceSource: "referencia"
		}, {
			name: "Marco INSPIRE Sofia 60×90",
			standardCode: "60x90",
			series: "INSPIRE Sofia",
			retailer: "Leroy Merlin",
			wall,
			widthCm: 60,
			heightCm: 90,
			orientation: "portrait",
			offsetXCm: 36,
			centerYCm: 148,
			finish,
			hasMat: true,
			motif: "monochrome",
			priceEur: 26.99,
			priceSource: "referencia"
		}]
	},
	{
		id: "grid-2x2-40x50",
		name: "Retícula 2×2 (40 × 50)",
		subtitle: "4 marcos simétricos · Estilo galería",
		buildFrames: (wall, finish) => [
			{
				name: "Marco INSPIRE Milo 40×50",
				standardCode: "40x50",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 40,
				heightCm: 50,
				orientation: "portrait",
				offsetXCm: -24,
				centerYCm: 174,
				finish,
				hasMat: true,
				motif: "nordic-grid",
				priceEur: 13.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 40×50",
				standardCode: "40x50",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 40,
				heightCm: 50,
				orientation: "portrait",
				offsetXCm: 24,
				centerYCm: 174,
				finish,
				hasMat: true,
				motif: "botanical",
				priceEur: 13.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 40×50",
				standardCode: "40x50",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 40,
				heightCm: 50,
				orientation: "portrait",
				offsetXCm: -24,
				centerYCm: 116,
				finish,
				hasMat: true,
				motif: "arches",
				priceEur: 13.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 40×50",
				standardCode: "40x50",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 40,
				heightCm: 50,
				orientation: "portrait",
				offsetXCm: 24,
				centerYCm: 116,
				finish,
				hasMat: true,
				motif: "bauhaus",
				priceEur: 13.99,
				priceSource: "referencia"
			}
		]
	},
	{
		id: "nordic-salon-5",
		name: "Galería Nórdica (5 piezas)",
		subtitle: "Mezcla orgánica de 50×70, 40×50 y 30×40 cm",
		buildFrames: (wall, finish) => [
			{
				name: "Marco INSPIRE Milo 50×70",
				standardCode: "50x70",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 50,
				heightCm: 70,
				orientation: "portrait",
				offsetXCm: -58,
				centerYCm: 150,
				finish,
				hasMat: true,
				motif: "horizon",
				priceEur: 19.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 40×50",
				standardCode: "40x50",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 40,
				heightCm: 50,
				orientation: "landscape",
				offsetXCm: 4,
				centerYCm: 165,
				finish,
				hasMat: true,
				motif: "bauhaus",
				priceEur: 13.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Sofia 30×40",
				standardCode: "30x40",
				series: "INSPIRE Sofia",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 30,
				heightCm: 40,
				orientation: "portrait",
				offsetXCm: -4,
				centerYCm: 116,
				finish,
				hasMat: true,
				motif: "botanical",
				priceEur: 9.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 21×30",
				standardCode: "21x30",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 21,
				heightCm: 30,
				orientation: "portrait",
				offsetXCm: 28,
				centerYCm: 120,
				finish,
				hasMat: true,
				motif: "monochrome",
				priceEur: 6.99,
				priceSource: "referencia"
			},
			{
				name: "Marco INSPIRE Milo 50×70",
				standardCode: "50x70",
				series: "INSPIRE Milo",
				retailer: "Leroy Merlin",
				wall,
				widthCm: 50,
				heightCm: 70,
				orientation: "portrait",
				offsetXCm: 70,
				centerYCm: 146,
				finish,
				hasMat: true,
				motif: "arches",
				priceEur: 19.99,
				priceSource: "referencia"
			}
		]
	}
];
export const INITIAL_STUDIO_STATE: StudioState = {
	room: {
		widthCm: 460,
		depthCm: 380,
		heightCm: 265,
		wallColors: {
			north: "#f3f1eb",
			south: "#f3f1eb",
			west: "#ece8df",
			east: "#f3f1eb"
		},
		floorTone: "oak-natural",
		baseboardStyle: "white",
		lightingPreset: "day",
		showEyeLevelGuide: true
	},
	furniture: [
		{
			id: "furn-rug-1",
			name: "Alfombra lana LOHALS",
			series: "LOHALS",
			retailer: "IKEA",
			category: "rug",
			widthCm: 240,
			depthCm: 170,
			heightCm: 2,
			xCm: 0,
			zCm: -10,
			rotationDeg: 0,
			colorHex: "#ded5c5",
			priceEur: 129
		},
		{
			id: "furn-sofa-1",
			name: "Sofá SÖDERHAMN 3 plazas",
			series: "SÖDERHAMN",
			retailer: "IKEA",
			category: "sofa",
			widthCm: 198,
			depthCm: 99,
			heightCm: 83,
			xCm: 0,
			zCm: -125,
			rotationDeg: 0,
			colorHex: "#d8d2c7",
			priceEur: 599
		},
		{
			id: "furn-table-1",
			name: "Mesa de centro STOCKHOLM",
			series: "STOCKHOLM",
			retailer: "IKEA",
			category: "table",
			widthCm: 120,
			depthCm: 62,
			heightCm: 42,
			xCm: 0,
			zCm: -18,
			rotationDeg: 0,
			colorHex: "#b8956a",
			priceEur: 249
		},
		{
			id: "furn-sideboard-1",
			name: "Aparador BESTÅ Roble",
			series: "BESTÅ",
			retailer: "IKEA",
			category: "sideboard",
			widthCm: 180,
			depthCm: 42,
			heightCm: 74,
			xCm: -195,
			zCm: -10,
			rotationDeg: 90,
			colorHex: "#c9b393",
			priceEur: 315
		},
		{
			id: "furn-lamp-1",
			name: "Lámpara de pie LAUTERS",
			series: "LAUTERS",
			retailer: "IKEA",
			category: "lamp",
			widthCm: 42,
			depthCm: 42,
			heightCm: 152,
			xCm: 138,
			zCm: -140,
			rotationDeg: 0,
			colorHex: "#e9e3d7",
			priceEur: 69.99
		},
		{
			id: "furn-plant-1",
			name: "Olivo de interior en maceta",
			series: "FEJKA · Cerámica",
			retailer: "Leroy Merlin",
			category: "plant",
			widthCm: 52,
			depthCm: 52,
			heightCm: 145,
			xCm: -158,
			zCm: -145,
			rotationDeg: 0,
			colorHex: "#66785e",
			priceEur: 54.99
		}
	],
	frames: [
		{
			id: "frame-init-1",
			name: "Marco INSPIRE Milo 50×70",
			standardCode: "50x70",
			series: "INSPIRE Milo",
			retailer: "Leroy Merlin",
			wall: "north",
			widthCm: 50,
			heightCm: 70,
			orientation: "portrait",
			offsetXCm: -60,
			centerYCm: 148,
			finish: "oak",
			hasMat: true,
			motif: "arches",
			priceEur: 19.99,
			priceSource: "referencia"
		},
		{
			id: "frame-init-2",
			name: "Marco INSPIRE Milo 50×70",
			standardCode: "50x70",
			series: "INSPIRE Milo",
			retailer: "Leroy Merlin",
			wall: "north",
			widthCm: 50,
			heightCm: 70,
			orientation: "portrait",
			offsetXCm: 0,
			centerYCm: 148,
			finish: "oak",
			hasMat: true,
			motif: "bauhaus",
			priceEur: 19.99,
			priceSource: "referencia"
		},
		{
			id: "frame-init-3",
			name: "Marco INSPIRE Milo 50×70",
			standardCode: "50x70",
			series: "INSPIRE Milo",
			retailer: "Leroy Merlin",
			wall: "north",
			widthCm: 50,
			heightCm: 70,
			orientation: "portrait",
			offsetXCm: 60,
			centerYCm: 148,
			finish: "oak",
			hasMat: true,
			motif: "botanical",
			priceEur: 19.99,
			priceSource: "referencia"
		},
		{
			id: "frame-init-4",
			name: "Marco INSPIRE Sofia 60×90",
			standardCode: "60x90",
			series: "INSPIRE Sofia",
			retailer: "Leroy Merlin",
			wall: "west",
			widthCm: 60,
			heightCm: 90,
			orientation: "landscape",
			offsetXCm: 0,
			centerYCm: 150,
			finish: "black",
			hasMat: true,
			motif: "horizon",
			priceEur: 26.99,
			priceSource: "referencia"
		}
	],
	architecture: [{
		id: "arch-init-win-1",
		name: "Ventana doble hoja",
		kind: "window",
		placement: "wall",
		wall: "east",
		widthCm: 150,
		depthCm: 10,
		heightCm: 125,
		offsetXCm: 10,
		centerYCm: 158,
		xCm: 0,
		zCm: 0,
		rotationDeg: 0,
		colorHex: "#f4f2ed"
	}, {
		id: "arch-init-rad-1",
		name: "Radiador de pared",
		kind: "radiator",
		placement: "wall",
		wall: "east",
		widthCm: 110,
		depthCm: 12,
		heightCm: 58,
		offsetXCm: 10,
		centerYCm: 46,
		xCm: 0,
		zCm: 0,
		rotationDeg: 0,
		colorHex: "#f4f2ed"
	}]
};
export const STORAGE_KEY = "nordik-studio-ar:v2";
export const WORKSPACE_STORAGE_KEY = "nordik-studio-ar:v3";
export const ROOM_TEMPLATES: Array<{ id: RoomTemplateId; label: string; defaultName: string }> = [
	{
		id: "living",
		label: "Salón",
		defaultName: "Salón"
	},
	{
		id: "bedroom",
		label: "Dormitorio",
		defaultName: "Dormitorio"
	},
	{
		id: "office",
		label: "Despacho",
		defaultName: "Estudio"
	},
	{
		id: "empty",
		label: "Vacía",
		defaultName: "Nueva habitación"
	}
];
export function createRoomFromTemplate(templateId: RoomTemplateId, id: string, name: string): RoomProject {
	if (templateId === "living") return {
		id,
		name,
		room: {
			...INITIAL_STUDIO_STATE.room,
			wallColors: { ...INITIAL_STUDIO_STATE.room.wallColors }
		},
		furniture: INITIAL_STUDIO_STATE.furniture.map((f, idx) => ({
			...f,
			id: `${id}-furn-${idx}`
		})),
		frames: INITIAL_STUDIO_STATE.frames.map((f, idx) => ({
			...f,
			id: `${id}-frame-${idx}`
		})),
		architecture: INITIAL_STUDIO_STATE.architecture.map((a, idx) => ({
			...a,
			id: `${id}-arch-${idx}`
		}))
	};
	if (templateId === "bedroom") return {
		id,
		name,
		room: {
			widthCm: 360,
			depthCm: 340,
			heightCm: 260,
			wallColors: {
				north: "#d1dad0",
				south: "#f3f1eb",
				west: "#f3f1eb",
				east: "#f3f1eb"
			},
			floorTone: "oak-light",
			baseboardStyle: "white",
			lightingPreset: "warm",
			showEyeLevelGuide: true
		},
		furniture: [
			{
				id: `${id}-rug`,
				name: "Alfombra lana LOHALS",
				series: "LOHALS",
				retailer: "IKEA",
				category: "rug",
				widthCm: 220,
				depthCm: 160,
				heightCm: 2,
				xCm: 0,
				zCm: -10,
				rotationDeg: 0,
				colorHex: "#e3dccf",
				priceEur: 129
			},
			{
				id: `${id}-bed-base`,
				name: "Cama doble MALM / Lino",
				series: "MALM",
				retailer: "IKEA",
				category: "bed",
				widthCm: 170,
				depthCm: 200,
				heightCm: 100,
				xCm: 0,
				zCm: -62,
				rotationDeg: 0,
				colorHex: "#c9b08e",
				priceEur: 329
			},
			{
				id: `${id}-lamp`,
				name: "Lámpara de pie LAUTERS",
				series: "LAUTERS",
				retailer: "IKEA",
				category: "lamp",
				widthCm: 42,
				depthCm: 42,
				heightCm: 152,
				xCm: 125,
				zCm: -120,
				rotationDeg: 0,
				colorHex: "#e9e3d7",
				priceEur: 69.99
			},
			{
				id: `${id}-plant`,
				name: "Olivo de interior en maceta",
				series: "FEJKA · Cerámica",
				retailer: "Leroy Merlin",
				category: "plant",
				widthCm: 48,
				depthCm: 48,
				heightCm: 135,
				xCm: -128,
				zCm: -122,
				rotationDeg: 0,
				colorHex: "#66785e",
				priceEur: 54.99
			}
		],
		frames: [{
			id: `${id}-f1`,
			name: "Cuadro Panorámico INSPIRE 100×40",
			standardCode: "100x40",
			series: "INSPIRE Panorámico",
			retailer: "Leroy Merlin",
			wall: "north",
			widthCm: 100,
			heightCm: 40,
			orientation: "landscape",
			offsetXCm: 0,
			centerYCm: 152,
			finish: "oak",
			hasMat: false,
			motif: "horizon",
			priceEur: 39.99,
			priceSource: "referencia"
		}],
		architecture: [{
			id: `${id}-arch-win`,
			name: "Ventana doble hoja",
			kind: "window",
			placement: "wall",
			wall: "east",
			widthCm: 130,
			depthCm: 10,
			heightCm: 120,
			offsetXCm: 0,
			centerYCm: 155,
			xCm: 0,
			zCm: 0,
			rotationDeg: 0,
			colorHex: "#f4f2ed"
		}, {
			id: `${id}-arch-rad`,
			name: "Radiador de pared",
			kind: "radiator",
			placement: "wall",
			wall: "east",
			widthCm: 90,
			depthCm: 12,
			heightCm: 56,
			offsetXCm: 0,
			centerYCm: 46,
			xCm: 0,
			zCm: 0,
			rotationDeg: 0,
			colorHex: "#f4f2ed"
		}]
	};
	if (templateId === "office") return {
		id,
		name,
		room: {
			widthCm: 330,
			depthCm: 290,
			heightCm: 260,
			wallColors: {
				north: "#e5ded1",
				south: "#f3f1eb",
				west: "#f3f1eb",
				east: "#f3f1eb"
			},
			floorTone: "ash-grey",
			baseboardStyle: "white",
			lightingPreset: "day",
			showEyeLevelGuide: true
		},
		furniture: [
			{
				id: `${id}-desk`,
				name: "Escritorio roble STOCKHOLM",
				series: "STOCKHOLM",
				retailer: "IKEA",
				category: "table",
				widthCm: 145,
				depthCm: 70,
				heightCm: 74,
				xCm: 0,
				zCm: -95,
				rotationDeg: 0,
				colorHex: "#b8956a",
				priceEur: 249
			},
			{
				id: `${id}-chair`,
				name: "Butaca STRANDMON Lino",
				series: "STRANDMON",
				retailer: "IKEA",
				category: "chair",
				widthCm: 76,
				depthCm: 78,
				heightCm: 92,
				xCm: 0,
				zCm: -18,
				rotationDeg: 180,
				colorHex: "#cfc8bc",
				priceEur: 269
			},
			{
				id: `${id}-sideboard`,
				name: "Aparador BESTÅ Roble",
				series: "BESTÅ",
				retailer: "IKEA",
				category: "sideboard",
				widthCm: 150,
				depthCm: 40,
				heightCm: 74,
				xCm: -135,
				zCm: 10,
				rotationDeg: 90,
				colorHex: "#c9b393",
				priceEur: 285
			}
		],
		frames: [{
			id: `${id}-f1`,
			name: "Marco INSPIRE Milo 40×50",
			standardCode: "40x50",
			series: "INSPIRE Milo",
			retailer: "Leroy Merlin",
			wall: "north",
			widthCm: 40,
			heightCm: 50,
			orientation: "portrait",
			offsetXCm: -24,
			centerYCm: 155,
			finish: "black",
			hasMat: true,
			motif: "nordic-grid",
			priceEur: 13.99,
			priceSource: "referencia"
		}, {
			id: `${id}-f2`,
			name: "Marco INSPIRE Milo 40×50",
			standardCode: "40x50",
			series: "INSPIRE Milo",
			retailer: "Leroy Merlin",
			wall: "north",
			widthCm: 40,
			heightCm: 50,
			orientation: "portrait",
			offsetXCm: 24,
			centerYCm: 155,
			finish: "black",
			hasMat: true,
			motif: "monochrome",
			priceEur: 13.99,
			priceSource: "referencia"
		}],
		architecture: [{
			id: `${id}-arch-win`,
			name: "Ventana doble hoja",
			kind: "window",
			placement: "wall",
			wall: "east",
			widthCm: 120,
			depthCm: 10,
			heightCm: 120,
			offsetXCm: 0,
			centerYCm: 155,
			xCm: 0,
			zCm: 0,
			rotationDeg: 0,
			colorHex: "#2f3133"
		}]
	};
	return {
		id,
		name,
		room: {
			widthCm: 400,
			depthCm: 350,
			heightCm: 260,
			wallColors: {
				north: "#f3f1eb",
				south: "#f3f1eb",
				west: "#f3f1eb",
				east: "#f3f1eb"
			},
			floorTone: "oak-natural",
			baseboardStyle: "white",
			lightingPreset: "day",
			showEyeLevelGuide: true
		},
		furniture: [],
		frames: [],
		architecture: []
	};
}
export function getEffectiveFrameDimensions(frame: {
  widthCm: number;
  heightCm: number;
  orientation: FrameOrientation;
}): { displayWidthCm: number; displayHeightCm: number } {
	const minDim = Math.min(frame.widthCm, frame.heightCm);
	const maxDim = Math.max(frame.widthCm, frame.heightCm);
	if (frame.orientation === "landscape") return {
		displayWidthCm: maxDim,
		displayHeightCm: minDim
	};
	return {
		displayWidthCm: minDim,
		displayHeightCm: maxDim
	};
}
export function normalizeCategory(raw: string): FurnitureCategory {
	const lower = raw.toLowerCase();
	if (lower.includes("bed") || lower.includes("cama")) return "bed";
	if (lower.includes("bookshelf") || lower.includes("estanter") || lower.includes("librer") || lower.includes("billy") || lower.includes("kallax") || lower.includes("ivar")) return "bookshelf";
	if (lower.includes("sofa") || lower.includes("sofá")) return "sofa";
	if (lower.includes("sideboard") || lower.includes("aparador") || lower.includes("mueble tv")) return "sideboard";
	if (lower.includes("chair") || lower.includes("silla") || lower.includes("butaca")) return "chair";
	if (lower.includes("lamp") || lower.includes("lámpara") || lower.includes("luz")) return "lamp";
	if (lower.includes("plant") || lower.includes("planta")) return "plant";
	if (lower.includes("rug") || lower.includes("alfombra")) return "rug";
	return "table";
}

