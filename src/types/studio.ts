export type WallId = "north" | "south" | "west" | "east";

export type CameraPreset =
  | "perspective"
  | "wall-north"
  | "wall-south"
  | "wall-west"
  | "wall-east"
  | "top";

export type StudioTab = "room" | "walls" | "catalog" | "assistant" | "ar";

export type FurnitureCategory =
  | "sofa"
  | "table"
  | "sideboard"
  | "bookshelf"
  | "bed"
  | "chair"
  | "lamp"
  | "plant"
  | "rug";

export type FrameFinish = "oak" | "black" | "white" | "walnut" | "gold";

export type ArtworkMotif =
  | "bauhaus"
  | "horizon"
  | "botanical"
  | "arches"
  | "monochrome"
  | "nordic-grid";

export type FrameOrientation = "portrait" | "landscape";

export type RetailerName = "Leroy Merlin" | "IKEA" | "Estudio";

export type BaseboardStyle = "white" | "oak" | "none";

export type LightingPreset = "day" | "warm" | "evening";

export type ArchitecturalKind =
  | "window"
  | "french-window"
  | "radiator"
  | "door"
  | "column"
  | "round-column"
  | "partition"
  | "outlet";

export interface ArchitecturalElement {
  id: string;
  name: string;
  kind: ArchitecturalKind;
  placement: "wall" | "floor";
  /** Cardinal wall for wall-mounted elements (window, french-window, radiator, door, outlet) */
  wall?: WallId;
  /** Exact wall segment index (0..N-1) so elements can mount on any wall of L-shaped or custom rooms */
  wallIndex?: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  /** Wall horizontal offset in cm (0 = wall center) for wall elements */
  offsetXCm: number;
  /** Height of element center from floor in cm for wall elements */
  centerYCm: number;
  /** Floor X/Z relative to room center for floor structural elements */
  xCm: number;
  zCm: number;
  rotationDeg: number;
  colorHex: string;
}

export type RoomShapeType =
  | "rectangle"
  | "l-ne"
  | "l-nw"
  | "l-se"
  | "l-sw"
  | "chamfer-ne"
  | "chamfer-nw"
  | "alcove"
  | "custom";

export interface FloorPointCm {
  xCm: number;
  zCm: number;
}

export interface RoomConfig {
  widthCm: number; // X axis bounding width (e.g. 460 cm)
  depthCm: number; // Z axis bounding depth (e.g. 380 cm)
  heightCm: number; // Y axis (e.g. 265 cm)
  shapeType?: RoomShapeType;
  /** Cutout width in cm for L-shape, chamfer, or alcove presets */
  cutoutWidthCm?: number;
  /** Cutout depth in cm for L-shape, chamfer, or alcove presets */
  cutoutDepthCm?: number;
  /** Custom polygon floor vertices in cm (clockwise in XZ plane) when shapeType === "custom" */
  customPolygonCm?: FloorPointCm[];
  wallColors: Record<WallId, string>;
  wallVisibilityMode?: "auto" | "solid";
  floorTone: "oak-natural" | "oak-light" | "ash-grey";
  baseboardStyle: BaseboardStyle;
  lightingPreset: LightingPreset;
  showEyeLevelGuide: boolean;
}

export interface FurnitureItem {
  id: string;
  name: string;
  series: string;
  retailer: RetailerName;
  category: FurnitureCategory;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  xCm: number; // Center X relative to room center
  zCm: number; // Center Z relative to room center
  rotationDeg: number;
  colorHex: string;
  priceEur: number;
  productUrl?: string | null;
}

export interface WallFrameItem {
  id: string;
  name: string;
  standardCode: string; // e.g. "50x70"
  series: string;
  retailer: RetailerName;
  wall: WallId;
  widthCm: number; // Base width before orientation
  heightCm: number; // Base height before orientation
  orientation: FrameOrientation;
  /** Horizontal offset along the wall in cm (0 = wall center) */
  offsetXCm: number;
  /** Center height from floor in cm (standard gallery eye level = 145 cm) */
  centerYCm: number;
  finish: FrameFinish;
  hasMat: boolean;
  motif: ArtworkMotif;
  priceEur: number;
  priceSource: "referencia" | "en-vivo";
  productUrl?: string | null;
}

export interface StandardFrameSpec {
  code: string;
  label: string;
  categoryNote: string;
  widthCm: number;
  heightCm: number;
  defaultOrientation: FrameOrientation;
  leroySeries: string;
  leroyRefPriceEur: number;
  ikeaSeries: string;
  ikeaRefPriceEur: number;
}

export interface GroundedSource {
  url: string;
  title: string;
}

export interface LeroySearchItem {
  name: string;
  series: string;
  itemType: "marco" | "cuadro" | "lienzo";
  finish: FrameFinish;
  widthCm: number;
  heightCm: number;
  priceEur: number;
  hasMat: boolean;
  description: string;
  productUrl: string | null;
  retailer: "Leroy Merlin";
}

export interface IkeaSearchItem {
  name: string;
  series: string;
  category: string;
  description: string;
  priceEur: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  colorHex: string;
  productUrl: string | null;
  retailer: "IKEA";
}

export interface StudioState {
  room: RoomConfig;
  furniture: FurnitureItem[];
  frames: WallFrameItem[];
  architecture: ArchitecturalElement[];
}

export type RoomTemplateId = "living" | "bedroom" | "office" | "empty";

export interface RoomProject extends StudioState {
  id: string;
  name: string;
}

export interface WorkspaceState {
  activeRoomId: string;
  rooms: RoomProject[];
}

export type AiActionType =
  | "add_furniture"
  | "add_frame"
  | "add_architecture"
  | "paint_wall"
  | "set_floor_tone"
  | "remove_item"
  | "clear_furniture"
  | "clear_frames";

export interface AiRoomAction {
  type: AiActionType;
  label: string;
  catalogId?: string;
  name?: string;
  series?: string;
  retailer?: RetailerName;
  category?: FurnitureCategory;
  widthCm?: number;
  depthCm?: number;
  heightCm?: number;
  xCm?: number;
  zCm?: number;
  rotationDeg?: number;
  colorHex?: string;
  priceEur?: number;
  wall?: WallId;
  wallIndex?: number;
  wallTarget?: WallId | "all";
  offsetXCm?: number;
  centerYCm?: number;
  finish?: FrameFinish;
  motif?: ArtworkMotif;
  hasMat?: boolean;
  archKind?: ArchitecturalKind;
  floorTone?: RoomConfig["floorTone"];
  targetType?: "furniture" | "frame" | "architecture";
  targetId?: string;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  actions?: AiRoomAction[];
  autoApplied?: boolean;
  applied?: boolean;
  appliedActionIndices?: number[];
  summary?: string;
  canUndo?: boolean;
  designIdeas?: string[];
  sources?: GroundedSource[];
  searchQueries?: string[];
  usedWebSearch?: boolean;
}

export interface AiChatResponse {
  reply: string;
  autoApply: boolean;
  summary: string;
  actions: AiRoomAction[];
  designIdeas?: string[];
  sources?: GroundedSource[];
  searchQueries?: string[];
  usedWebSearch?: boolean;
}

export interface ExtractedRoomResult {
  name: string;
  confidence: "high" | "medium" | "low";
  sourceType: "floorplan" | "photos" | "mixed";
  notes: string;
  room: RoomConfig;
  architecture: ArchitecturalElement[];
  furniture: FurnitureItem[];
}


