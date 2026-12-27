/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Box,
  Building2,
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Frame,
  Plus,
  RotateCw,
  Ruler,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { ArCameraOverlay } from "./components/ArCameraOverlay";
import { ArchitecturePanel } from "./components/ArchitecturePanel";
import { BudgetModal } from "./components/BudgetModal";
import { CatalogSearchPanel } from "./components/CatalogSearchPanel";
import { RoomDimensionsPanel } from "./components/RoomDimensionsPanel";
import {
  StudioViewport,
  type SelectableEntity,
} from "./components/StudioViewport";
import { WallDesignerPanel } from "./components/WallDesignerPanel";
import { getShapeDisplayLabel } from "./utils/roomGeometry";
import type {
  CatalogFrameProduct,
  CatalogFurnitureProduct,
} from "./data/catalog";
import {
  ARTWORK_MOTIFS,
  FURNITURE_TEMPLATES,
  GALLERY_PRESETS,
  INITIAL_STUDIO_STATE,
  ROOM_TEMPLATES,
  STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
  createRoomFromTemplate,
  getEffectiveFrameDimensions,
  normalizeCategory,
  type ArchitecturalTemplate,
} from "./data/standards";
import type {
  ArchitecturalElement,
  CameraPreset,
  FrameFinish,
  FurnitureItem,
  IkeaSearchItem,
  LeroySearchItem,
  RoomConfig,
  RoomProject,
  RoomTemplateId,
  StandardFrameSpec,
  StudioState,
  StudioTab,
  WallFrameItem,
  WallId,
  WorkspaceState,
} from "./types/studio";

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createDefaultWorkspace(): WorkspaceState {
  const living = createRoomFromTemplate(
    "living",
    "room-salon",
    "Salón principal",
  );
  return {
    activeRoomId: living.id,
    rooms: [living],
  };
}

function normalizeRoomProject(raw: Partial<RoomProject>, index: number): RoomProject {
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId(`room-${index}`),
    name:
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim()
        : `Habitación ${index + 1}`,
    room: {
      ...INITIAL_STUDIO_STATE.room,
      ...(raw.room ?? {}),
      wallColors: {
        ...INITIAL_STUDIO_STATE.room.wallColors,
        ...(raw.room?.wallColors ?? {}),
      },
    },
    furniture: Array.isArray(raw.furniture) ? raw.furniture : [],
    frames: Array.isArray(raw.frames) ? raw.frames : [],
    architecture: Array.isArray(raw.architecture) ? raw.architecture : [],
  };
}

function loadInitialWorkspace(): WorkspaceState {
  try {
    const rawV3 = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<WorkspaceState>;
      if (Array.isArray(parsed.rooms) && parsed.rooms.length > 0) {
        const rooms = parsed.rooms.map((r, i) => normalizeRoomProject(r, i));
        const activeRoomId = rooms.some((r) => r.id === parsed.activeRoomId)
          ? (parsed.activeRoomId as string)
          : rooms[0].id;
        return { activeRoomId, rooms };
      }
    }

    // Seamless migration from single-room v2 storage
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as Partial<StudioState>;
      if (parsedV2 && parsedV2.room) {
        const migrated = normalizeRoomProject(
          {
            id: "room-salon",
            name: "Salón principal",
            room: parsedV2.room,
            furniture: parsedV2.furniture,
            frames: parsedV2.frames,
          },
          0,
        );
        return { activeRoomId: migrated.id, rooms: [migrated] };
      }
    }
  } catch {
    // Fallback cleanly if localStorage is unavailable
  }
  return createDefaultWorkspace();
}

const WALL_TO_CAMERA: Record<WallId, CameraPreset> = {
  north: "wall-north",
  south: "wall-south",
  west: "wall-west",
  east: "wall-east",
};

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    loadInitialWorkspace(),
  );
  const [activeTab, setActiveTab] = useState<StudioTab>("walls");
  const [activeWall, setActiveWall] = useState<WallId>("north");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("perspective");
  const [selectedEntity, setSelectedEntity] =
    useState<SelectableEntity | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [arCameraStreaming, setArCameraStreaming] = useState(false);
  const [roomPanelMode, setRoomPanelMode] = useState<
    "none" | "create" | "settings" | "architecture"
  >("none");
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomTemplate, setNewRoomTemplate] =
    useState<RoomTemplateId>("bedroom");
  const [catalogJump, setCatalogJump] = useState<{
    retailer: "leroy" | "ikea";
    query: string;
    sizeLabel?: string;
    finish?: string;
  } | null>(null);

  const activeRoom = useMemo(
    () =>
      workspace.rooms.find((r) => r.id === workspace.activeRoomId) ??
      workspace.rooms[0],
    [workspace.rooms, workspace.activeRoomId],
  );

  // Persist entire multi-room workspace to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify(workspace),
      );
    } catch {
      // Ignore quota errors
    }
  }, [workspace]);

  // Keyboard shortcut "H" to collapse/expand bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "h" || e.key === "H") {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const updateActiveRoomProject = useCallback(
    (updater: (roomProj: RoomProject) => RoomProject) => {
      setWorkspace((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.id === prev.activeRoomId ? updater(r) : r,
        ),
      }));
    },
    [],
  );

  const totalWorkspaceBudgetEur = useMemo(
    () =>
      workspace.rooms.reduce(
        (roomAcc, r) =>
          roomAcc +
          r.furniture.reduce((s, item) => s + item.priceEur, 0) +
          r.frames.reduce((s, frame) => s + frame.priceEur, 0),
        0,
      ),
    [workspace.rooms],
  );

  const selectedFurniture = useMemo(
    () =>
      selectedEntity?.type === "furniture"
        ? activeRoom.furniture.find((f) => f.id === selectedEntity.id) ?? null
        : null,
    [selectedEntity, activeRoom.furniture],
  );

  const selectedFrame = useMemo(
    () =>
      selectedEntity?.type === "frame"
        ? activeRoom.frames.find((f) => f.id === selectedEntity.id) ?? null
        : null,
    [selectedEntity, activeRoom.frames],
  );

  const selectedArchitecture = useMemo(
    () =>
      selectedEntity?.type === "architecture"
        ? activeRoom.architecture.find((a) => a.id === selectedEntity.id) ??
          null
        : null,
    [selectedEntity, activeRoom.architecture],
  );

  const handleSwitchRoom = (roomId: string) => {
    setWorkspace((prev) => ({ ...prev, activeRoomId: roomId }));
    setSelectedEntity(null);
    setRoomPanelMode("none");
    setCameraPreset(
      activeTab === "walls" ? WALL_TO_CAMERA[activeWall] : "perspective",
    );
  };

  const handleCreateRoom = () => {
    const tpl =
      ROOM_TEMPLATES.find((t) => t.id === newRoomTemplate) ?? ROOM_TEMPLATES[0];
    const trimmedName = newRoomName.trim();
    const countSame = workspace.rooms.filter((r) =>
      r.name.toLowerCase().startsWith(tpl.defaultName.toLowerCase()),
    ).length;
    const finalName =
      trimmedName ||
      (countSame > 0 ? `${tpl.defaultName} ${countSame + 1}` : tpl.defaultName);

    const created = createRoomFromTemplate(
      newRoomTemplate,
      makeId("room"),
      finalName,
    );

    setWorkspace((prev) => ({
      activeRoomId: created.id,
      rooms: [...prev.rooms, created],
    }));
    setSelectedEntity(null);
    setNewRoomName("");
    setRoomPanelMode("none");
    setCameraPreset("perspective");
  };

  const handleDuplicateActiveRoom = () => {
    const newId = makeId("room");
    const copy: RoomProject = {
      ...activeRoom,
      id: newId,
      name: `${activeRoom.name} (copia)`,
      room: {
        ...activeRoom.room,
        wallColors: { ...activeRoom.room.wallColors },
        customPolygonCm: activeRoom.room.customPolygonCm
          ? activeRoom.room.customPolygonCm.map((p) => ({ ...p }))
          : undefined,
      },
      furniture: activeRoom.furniture.map((f, idx) => ({
        ...f,
        id: `${newId}-f-${idx}`,
      })),
      frames: activeRoom.frames.map((f, idx) => ({
        ...f,
        id: `${newId}-w-${idx}`,
      })),
      architecture: activeRoom.architecture.map((a, idx) => ({
        ...a,
        id: `${newId}-a-${idx}`,
      })),
    };
    setWorkspace((prev) => ({
      activeRoomId: copy.id,
      rooms: [...prev.rooms, copy],
    }));
    setSelectedEntity(null);
    setRoomPanelMode("none");
  };

  const handleDeleteActiveRoom = () => {
    if (workspace.rooms.length <= 1) return;
    setWorkspace((prev) => {
      const remaining = prev.rooms.filter((r) => r.id !== prev.activeRoomId);
      return {
        activeRoomId: remaining[0].id,
        rooms: remaining,
      };
    });
    setSelectedEntity(null);
    setRoomPanelMode("none");
  };

  const handleSelectTab = (tab: StudioTab) => {
    setActiveTab(tab);
    setDockCollapsed(false);
    setRoomPanelMode("none");
    if (tab === "walls") {
      setCameraPreset(WALL_TO_CAMERA[activeWall]);
    } else if (tab === "room") {
      setCameraPreset("perspective");
    }
  };

  const handleMobileTabTap = (tab: StudioTab) => {
    if (activeTab === tab && roomPanelMode === "none") {
      setDockCollapsed((v) => !v);
      return;
    }
    handleSelectTab(tab);
  };

  const handleChangeActiveWall = (wall: WallId) => {
    setActiveWall(wall);
    setCameraPreset(WALL_TO_CAMERA[wall]);
  };

  const handleSelectEntityFromViewport = useCallback(
    (entity: SelectableEntity | null) => {
      setSelectedEntity(entity);
      if (entity?.type === "frame") {
        setRoomPanelMode("none");
        const found = activeRoom.frames.find((f) => f.id === entity.id);
        if (found) {
          setActiveWall(found.wall);
          setActiveTab("walls");
          setDockCollapsed(false);
        }
      } else if (entity?.type === "furniture") {
        setRoomPanelMode("none");
        setActiveTab("room");
        setDockCollapsed(false);
      } else if (entity?.type === "architecture") {
        const found = activeRoom.architecture.find((a) => a.id === entity.id);
        if (found?.wall) {
          setActiveWall(found.wall);
        }
        setRoomPanelMode("architecture");
        setDockCollapsed(false);
      } else {
        setRoomPanelMode((prev) => (prev === "architecture" ? "none" : prev));
      }
    },
    [activeRoom.frames, activeRoom.architecture],
  );

  const handleAddArchitecture = (template: ArchitecturalTemplate) => {
    const newEl: ArchitecturalElement = {
      id: makeId("arch"),
      name: template.name,
      kind: template.kind,
      placement: template.placement,
      wall: template.placement === "wall" ? activeWall : undefined,
      widthCm: template.widthCm,
      depthCm: template.depthCm,
      heightCm:
        template.kind === "column" || template.kind === "round-column"
          ? activeRoom.room.heightCm
          : template.heightCm,
      offsetXCm: 0,
      centerYCm: template.defaultCenterYCm,
      xCm: 0,
      zCm: 0,
      rotationDeg: 0,
      colorHex: template.colorHex,
    };

    updateActiveRoomProject((r) => ({
      ...r,
      architecture: [...r.architecture, newEl],
    }));
    setSelectedEntity({ type: "architecture", id: newEl.id });
    setRoomPanelMode("architecture");
    if (template.placement === "wall") {
      setCameraPreset(WALL_TO_CAMERA[activeWall]);
    } else {
      setCameraPreset("perspective");
    }
  };

  const handleUpdateArchitecture = (
    id: string,
    patch: Partial<ArchitecturalElement>,
  ) => {
    updateActiveRoomProject((r) => ({
      ...r,
      architecture: r.architecture.map((a) =>
        a.id === id ? { ...a, ...patch } : a,
      ),
    }));
  };

  const handleDuplicateArchitecture = (id: string) => {
    const src = activeRoom.architecture.find((a) => a.id === id);
    if (!src) return;
    const copy: ArchitecturalElement = {
      ...src,
      id: makeId("arch"),
      offsetXCm: src.placement === "wall" ? src.offsetXCm + 40 : src.offsetXCm,
      xCm: src.placement === "floor" ? src.xCm + 45 : src.xCm,
    };
    updateActiveRoomProject((r) => ({
      ...r,
      architecture: [...r.architecture, copy],
    }));
    setSelectedEntity({ type: "architecture", id: copy.id });
  };

  const handleDeleteArchitecture = (id: string) => {
    updateActiveRoomProject((r) => ({
      ...r,
      architecture: r.architecture.filter((a) => a.id !== id),
    }));
    if (selectedEntity?.id === id) setSelectedEntity(null);
  };

  const handleAddStandardFrame = (
    spec: StandardFrameSpec,
    finish: FrameFinish,
  ) => {
    const existingOnWall = activeRoom.frames.filter(
      (f) => f.wall === activeWall,
    );
    const stagger = ((existingOnWall.length % 5) - 2) * 32;
    const motif =
      ARTWORK_MOTIFS[existingOnWall.length % ARTWORK_MOTIFS.length].id;

    const newFrame: WallFrameItem = {
      id: makeId("frame"),
      name: `Marco ${spec.leroySeries}`,
      standardCode: spec.code,
      series: spec.leroySeries,
      retailer: "Leroy Merlin",
      wall: activeWall,
      widthCm: spec.widthCm,
      heightCm: spec.heightCm,
      orientation: spec.defaultOrientation,
      offsetXCm: stagger,
      centerYCm: 145,
      finish,
      hasMat: spec.code !== "100x40",
      motif,
      priceEur: spec.leroyRefPriceEur,
      priceSource: "referencia",
    };

    updateActiveRoomProject((r) => ({ ...r, frames: [...r.frames, newFrame] }));
    setSelectedEntity({ type: "frame", id: newFrame.id });
    setCameraPreset(WALL_TO_CAMERA[activeWall]);
  };

  const handleApplyGalleryPreset = (presetId: string, finish: FrameFinish) => {
    const preset = GALLERY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const built = preset.buildFrames(activeWall, finish).map((f) => ({
      ...f,
      id: makeId("frame"),
    }));
    updateActiveRoomProject((r) => ({
      ...r,
      frames: [...r.frames.filter((f) => f.wall !== activeWall), ...built],
    }));
    setSelectedEntity(built[0] ? { type: "frame", id: built[0].id } : null);
    setCameraPreset(WALL_TO_CAMERA[activeWall]);
  };

  const handleUpdateFrame = (id: string, patch: Partial<WallFrameItem>) => {
    updateActiveRoomProject((r) => ({
      ...r,
      frames: r.frames.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const handleDuplicateFrame = (id: string) => {
    const src = activeRoom.frames.find((f) => f.id === id);
    if (!src) return;
    const copy: WallFrameItem = {
      ...src,
      id: makeId("frame"),
      offsetXCm: Math.min(180, src.offsetXCm + 30),
    };
    updateActiveRoomProject((r) => ({ ...r, frames: [...r.frames, copy] }));
    setSelectedEntity({ type: "frame", id: copy.id });
  };

  const handleDeleteFrame = (id: string) => {
    updateActiveRoomProject((r) => ({
      ...r,
      frames: r.frames.filter((f) => f.id !== id),
    }));
    if (selectedEntity?.id === id) setSelectedEntity(null);
  };

  const handleClearWall = (wall: WallId) => {
    updateActiveRoomProject((r) => ({
      ...r,
      frames: r.frames.filter((f) => f.wall !== wall),
    }));
    setSelectedEntity(null);
  };

  const handleCenterWallGroup = (
    wall: WallId,
    axis: "horizontal" | "vertical" | "both",
  ) => {
    updateActiveRoomProject((r) => {
      const targetFrames = r.frames.filter((f) => f.wall === wall);
      if (targetFrames.length === 0) return r;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const f of targetFrames) {
        const { displayWidthCm, displayHeightCm } =
          getEffectiveFrameDimensions(f);
        minX = Math.min(minX, f.offsetXCm - displayWidthCm / 2);
        maxX = Math.max(maxX, f.offsetXCm + displayWidthCm / 2);
        minY = Math.min(minY, f.centerYCm - displayHeightCm / 2);
        maxY = Math.max(maxY, f.centerYCm + displayHeightCm / 2);
      }

      const deltaX =
        axis === "horizontal" || axis === "both"
          ? -Math.round((minX + maxX) / 2)
          : 0;
      const wallMidY = Math.round(r.room.heightCm / 2);
      const deltaY =
        axis === "vertical" || axis === "both"
          ? wallMidY - Math.round((minY + maxY) / 2)
          : 0;

      return {
        ...r,
        frames: r.frames.map((f) =>
          f.wall === wall
            ? {
                ...f,
                offsetXCm: f.offsetXCm + deltaX,
                centerYCm: Math.max(
                  60,
                  Math.min(r.room.heightCm - 25, f.centerYCm + deltaY),
                ),
              }
            : f,
        ),
      };
    });
  };

  const handleAddLeroyFrameFromCatalog = (item: LeroySearchItem) => {
    const existingOnWall = activeRoom.frames.filter(
      (f) => f.wall === activeWall,
    );
    const stagger = ((existingOnWall.length % 5) - 2) * 35;
    const motif =
      ARTWORK_MOTIFS[existingOnWall.length % ARTWORK_MOTIFS.length].id;

    const newFrame: WallFrameItem = {
      id: makeId("frame"),
      name: item.name,
      standardCode: `${Math.round(item.widthCm)}x${Math.round(item.heightCm)}`,
      series: item.series,
      retailer: "Leroy Merlin",
      wall: activeWall,
      widthCm: Math.max(15, Math.min(180, Math.round(item.widthCm))),
      heightCm: Math.max(15, Math.min(180, Math.round(item.heightCm))),
      orientation: item.widthCm > item.heightCm ? "landscape" : "portrait",
      offsetXCm: stagger,
      centerYCm: 145,
      finish: item.finish,
      hasMat: item.hasMat,
      motif,
      priceEur: item.priceEur,
      priceSource: "en-vivo",
      productUrl: item.productUrl,
    };

    updateActiveRoomProject((r) => ({ ...r, frames: [...r.frames, newFrame] }));
    setSelectedEntity({ type: "frame", id: newFrame.id });
    setActiveTab("walls");
    setCameraPreset(WALL_TO_CAMERA[activeWall]);
  };

  const handleAddIkeaFurnitureFromCatalog = (item: IkeaSearchItem) => {
    if (item.category.toLowerCase() === "frame") {
      const existingOnWall = activeRoom.frames.filter(
        (f) => f.wall === activeWall,
      );
      const stagger = ((existingOnWall.length % 5) - 2) * 35;
      const motif =
        ARTWORK_MOTIFS[existingOnWall.length % ARTWORK_MOTIFS.length].id;

      const ikeaFrame: WallFrameItem = {
        id: makeId("frame"),
        name: item.name,
        standardCode: `${Math.round(item.widthCm)}x${Math.round(item.heightCm)}`,
        series: item.series,
        retailer: "IKEA",
        wall: activeWall,
        widthCm: Math.max(15, Math.min(180, Math.round(item.widthCm))),
        heightCm: Math.max(15, Math.min(180, Math.round(item.heightCm))),
        orientation: item.widthCm > item.heightCm ? "landscape" : "portrait",
        offsetXCm: stagger,
        centerYCm: 145,
        finish: "oak",
        hasMat: true,
        motif,
        priceEur: item.priceEur,
        priceSource: "en-vivo",
        productUrl: item.productUrl,
      };
      updateActiveRoomProject((r) => ({
        ...r,
        frames: [...r.frames, ikeaFrame],
      }));
      setSelectedEntity({ type: "frame", id: ikeaFrame.id });
      setActiveTab("walls");
      setCameraPreset(WALL_TO_CAMERA[activeWall]);
      return;
    }

    const newFurn: FurnitureItem = {
      id: makeId("furn"),
      name: item.name,
      series: item.series,
      retailer: "IKEA",
      category: normalizeCategory(item.category),
      widthCm: Math.max(30, Math.min(280, Math.round(item.widthCm))),
      depthCm: Math.max(30, Math.min(220, Math.round(item.depthCm))),
      heightCm: Math.max(2, Math.min(220, Math.round(item.heightCm))),
      xCm: 0,
      zCm: 30,
      rotationDeg: 0,
      colorHex: item.colorHex,
      priceEur: item.priceEur,
      productUrl: item.productUrl,
    };

    updateActiveRoomProject((r) => ({
      ...r,
      furniture: [...r.furniture, newFurn],
    }));
    setSelectedEntity({ type: "furniture", id: newFurn.id });
    setCameraPreset("perspective");
  };

  const handleAddCatalogFurniture = (item: CatalogFurnitureProduct) => {
    const count = activeRoom.furniture.length;
    const maxOffsetX = Math.max(20, Math.round(activeRoom.room.widthCm / 2 - item.widthCm / 2 - 20));
    const maxOffsetZ = Math.max(20, Math.round(activeRoom.room.depthCm / 2 - item.depthCm / 2 - 20));
    const rawX = ((count % 5) - 2) * 35;
    const rawZ = (Math.floor(count / 5) % 3 - 1) * 35;
    const xCm = Math.max(-maxOffsetX, Math.min(maxOffsetX, rawX));
    const zCm = Math.max(-maxOffsetZ, Math.min(maxOffsetZ, rawZ));

    const newFurn: FurnitureItem = {
      id: makeId("furn"),
      name: item.name,
      series: item.series,
      retailer: item.retailer,
      category: item.category,
      widthCm: item.widthCm,
      depthCm: item.depthCm,
      heightCm: item.heightCm,
      xCm,
      zCm,
      rotationDeg: 0,
      colorHex: item.colorHex,
      priceEur: item.priceEur,
      productUrl: item.productUrl,
    };

    updateActiveRoomProject((r) => ({
      ...r,
      furniture: [...r.furniture, newFurn],
    }));
    setSelectedEntity({ type: "furniture", id: newFurn.id });
    setCameraPreset("perspective");
  };

  const handleAddCatalogFrame = (item: CatalogFrameProduct) => {
    const existingOnWall = activeRoom.frames.filter(
      (f) => f.wall === activeWall,
    );
    const stagger = ((existingOnWall.length % 5) - 2) * 35;

    const newFrame: WallFrameItem = {
      id: makeId("frame"),
      name: item.name,
      standardCode: item.standardCode,
      series: item.series,
      retailer: item.retailer,
      wall: activeWall,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      orientation: item.widthCm > item.heightCm ? "landscape" : "portrait",
      offsetXCm: stagger,
      centerYCm: 145,
      finish: item.finish,
      hasMat: item.hasMat,
      motif: item.motif,
      priceEur: item.priceEur,
      priceSource: "referencia",
      productUrl: item.productUrl,
    };

    updateActiveRoomProject((r) => ({
      ...r,
      frames: [...r.frames, newFrame],
    }));
    setSelectedEntity({ type: "frame", id: newFrame.id });
    setCameraPreset(WALL_TO_CAMERA[activeWall]);
  };

  const handleAddTemplateFurniture = (
    tpl: (typeof FURNITURE_TEMPLATES)[number],
  ) => {
    const newItem: FurnitureItem = {
      ...tpl,
      id: makeId("furn"),
      xCm: Math.round((Math.random() - 0.5) * 100),
      zCm: Math.round((Math.random() - 0.5) * 80),
      rotationDeg: 0,
    };
    updateActiveRoomProject((r) => ({
      ...r,
      furniture: [...r.furniture, newItem],
    }));
    setSelectedEntity({ type: "furniture", id: newItem.id });
  };

  const handleUpdateFurniture = (id: string, patch: Partial<FurnitureItem>) => {
    updateActiveRoomProject((r) => ({
      ...r,
      furniture: r.furniture.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const handleDeleteFurniture = (id: string) => {
    updateActiveRoomProject((r) => ({
      ...r,
      furniture: r.furniture.filter((f) => f.id !== id),
    }));
    if (selectedEntity?.id === id) setSelectedEntity(null);
  };

  const handleDeleteBudgetFurniture = (roomId: string, id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        r.id === roomId
          ? { ...r, furniture: r.furniture.filter((f) => f.id !== id) }
          : r,
      ),
    }));
    if (selectedEntity?.id === id) setSelectedEntity(null);
  };

  const handleDeleteBudgetFrame = (roomId: string, id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        r.id === roomId
          ? { ...r, frames: r.frames.filter((f) => f.id !== id) }
          : r,
      ),
    }));
    if (selectedEntity?.id === id) setSelectedEntity(null);
  };

  const handleLookupLeroyPrice = (sizeLabel: string, finishLabel: string) => {
    setActiveTab("catalog");
    setDockCollapsed(false);
    setCatalogJump({
      retailer: "leroy",
      query: `marco cuadro ${sizeLabel} ${finishLabel} INSPIRE`,
      sizeLabel,
      finish: finishLabel,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nordik-studio-ar-casa.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetProject = () => {
    setWorkspace(createDefaultWorkspace());
    setSelectedEntity(null);
    setBudgetOpen(false);
  };

  const updateRoomConfig = (patch: Partial<RoomConfig>) => {
    updateActiveRoomProject((r) => ({ ...r, room: { ...r.room, ...patch } }));
  };

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#efede8] text-[#1c1b18] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract (Desktop) / Compact Brand + Budget Bar (Mobile) */}
      <header className="relative z-30 h-11 md:h-12 px-3 md:px-5 bg-[#faf9f6] border-b border-[#e4dfd5] flex items-center justify-between gap-2 md:gap-8 shrink-0">
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            handleSelectTab("room");
          }}
          className="text-sm font-semibold tracking-tight text-[#1c1b18] whitespace-nowrap shrink-0"
        >
          Nordik Studio AR
        </a>

        <nav
          aria-label="Modos de estudio"
          className="hidden md:flex items-center gap-5 overflow-x-auto no-scrollbar"
        >
          {(
            [
              { id: "room", label: "Estancia 3D" },
              { id: "walls", label: "Paredes y Cuadros" },
              { id: "catalog", label: "Catálogo" },
              { id: "ar", label: "Vista AR" },
            ] as Array<{ id: StudioTab; label: string }>
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`py-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  active
                    ? "text-[#1c1b18] border-[#1c1b18]"
                    : "text-[#6d675d] border-transparent hover:text-[#1c1b18]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setBudgetOpen(true)}
            className="px-2.5 md:px-3.5 py-1.5 text-xs font-medium bg-[#1c1b18] text-[#faf9f6] hover:bg-[#33312c] transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
          >
            Presupuesto · {totalWorkspaceBudgetEur.toFixed(0)} €
          </button>
        </div>
      </header>

      {/* Main 100% Unobstructed 3D / AR Viewport */}
      <main className="relative flex-1 w-full overflow-hidden">
        <ArCameraOverlay
          active={activeTab === "ar"}
          onCameraActiveChange={setArCameraStreaming}
        />

        <div className="relative z-10 w-full h-full">
          <StudioViewport
            room={activeRoom.room}
            furniture={activeRoom.furniture}
            frames={activeRoom.frames}
            architecture={activeRoom.architecture}
            selectedEntity={selectedEntity}
            onSelectEntity={handleSelectEntityFromViewport}
            onMoveFurniture={(id, xCm, zCm) =>
              handleUpdateFurniture(id, { xCm, zCm })
            }
            onMoveFrame={(id, offsetXCm, centerYCm) =>
              handleUpdateFrame(id, { offsetXCm, centerYCm })
            }
            onMoveArchitecture={handleUpdateArchitecture}
            cameraPreset={cameraPreset}
            activeWall={activeWall}
            arMode={activeTab === "ar" && arCameraStreaming}
          />
        </div>

        {/* Collapsible Unified Bottom Control Dock (Compact & Zero Side-Panel Occlusion) */}
        <div
          className={`fixed z-30 left-0 right-0 md:left-1/2 md:right-auto md:-translate-x-1/2 bottom-[calc(52px+env(safe-area-inset-bottom))] md:bottom-3 w-full md:w-[min(920px,94vw)] transition-transform duration-200 ease-out ${
            dockCollapsed
              ? "translate-y-[calc(100%-28px)] md:translate-y-[calc(100%-24px)]"
              : "translate-y-0"
          }`}
        >
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="inline-flex items-center gap-1 px-4 md:px-3.5 py-1 md:py-0.5 text-[11px] font-medium bg-[#fcfbf8] border border-b-0 border-[#dcd6ca] text-[#4c4841] hover:text-[#1c1b18] whitespace-nowrap cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3 h-3" />
                  Mostrar controles
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3" />
                  Ocultar
                  <span className="hidden md:inline">(H)</span>
                </>
              )}
            </button>
          </div>

          <section className="bg-[#fcfbf8] border-t md:border border-[#dcd6ca] shadow-md px-2.5 md:px-3 py-2 md:py-2.5 space-y-2 max-h-[45dvh] md:max-h-none overflow-y-auto overscroll-contain">
            {/* Compact Multi-Room Selector Bar (1 slim swipeable line on mobile) */}
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#ece7de]">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto">
                <select
                  aria-label="Seleccionar habitación"
                  value={activeRoom.id}
                  onChange={(e) => handleSwitchRoom(e.target.value)}
                  className="bg-white border border-[#d6d0c4] px-2 py-1.5 md:py-0.5 text-xs font-medium text-[#1c1b18] max-w-[165px] sm:max-w-none truncate shrink-0 cursor-pointer"
                >
                  {workspace.rooms.map((r) => {
                    const shapeTag =
                      r.room.shapeType && r.room.shapeType !== "rectangle"
                        ? ` · ${getShapeDisplayLabel(r.room)}`
                        : "";
                    return (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.room.widthCm}×{r.room.depthCm} cm{shapeTag})
                      </option>
                    );
                  })}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setRoomPanelMode((m) => (m === "create" ? "none" : "create"))
                  }
                  className={`inline-flex items-center gap-1 px-2.5 md:px-2 py-1.5 md:py-0.5 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                    roomPanelMode === "create"
                      ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                      : "bg-white text-[#4c4841] border-[#d6d0c4] hover:border-[#1c1b18]"
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  Habitación
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedEntity((prev) =>
                      prev?.type === "architecture" ? prev : null,
                    );
                    setRoomPanelMode((m) =>
                      m === "architecture" ? "none" : "architecture",
                    );
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 md:px-2 py-1.5 md:py-0.5 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                    roomPanelMode === "architecture"
                      ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                      : "bg-white text-[#4c4841] border-[#d6d0c4] hover:border-[#1c1b18]"
                  }`}
                  title="Añadir ventanas, radiadores, columnas, puertas o tabiques"
                >
                  <Building2 className="w-3 h-3" />
                  Arquitectura
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setRoomPanelMode((m) =>
                      m === "settings" ? "none" : "settings",
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 md:px-2 py-1.5 md:py-0.5 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                    roomPanelMode === "settings"
                      ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                      : "bg-white text-[#4c4841] border-[#d6d0c4] hover:border-[#1c1b18]"
                  }`}
                  title="Editar forma de planta (en L, chaflán, polígono libre), medidas exactas, rodapié e iluminación"
                >
                  <Ruler className="w-3 h-3" />
                  Planta y Medidas
                </button>
              </div>

              <span className="text-[11px] text-[#756e62] hidden md:inline shrink-0">
                Arrastra muebles, cuadros o elementos con el ratón
              </span>
            </div>

            {/* Inline Compact Create Room Form */}
            {roomPanelMode === "create" && (
              <div className="flex flex-wrap items-center gap-2 bg-[#f6f3ec] border border-[#dfd9cd] px-2.5 py-2 text-xs">
                <input
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="Nombre (ej. Dormitorio principal)"
                  className="bg-white border border-[#cfc8ba] px-2 py-1.5 sm:py-1 text-sm sm:text-xs text-[#1c1b18] w-full sm:w-48"
                />
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
                  {ROOM_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setNewRoomTemplate(tpl.id)}
                      className={`px-2.5 sm:px-2 py-1.5 sm:py-1 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                        newRoomTemplate === tpl.id
                          ? "bg-[#1c1b18] text-white border-[#1c1b18]"
                          : "bg-white text-[#5d574e] border-[#cfc8ba]"
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCreateRoom}
                    className="px-3 py-1.5 sm:py-1 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] whitespace-nowrap cursor-pointer"
                  >
                    Crear
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomPanelMode("none")}
                    className="px-2 py-1.5 sm:py-1 text-xs text-[#6d675d] hover:text-[#1c1b18] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {/* Inline Compact Room Architecture Panel (Windows, Radiators, Columns, Doors...) */}
            {roomPanelMode === "architecture" && (
              <ArchitecturePanel
                room={activeRoom.room}
                activeWall={activeWall}
                onChangeActiveWall={handleChangeActiveWall}
                elements={activeRoom.architecture}
                selectedElement={selectedArchitecture}
                onSelectElement={(id) =>
                  setSelectedEntity(id ? { type: "architecture", id } : null)
                }
                onAddElement={handleAddArchitecture}
                onUpdateElement={handleUpdateArchitecture}
                onDuplicateElement={handleDuplicateArchitecture}
                onDeleteElement={handleDeleteArchitecture}
                onClosePanel={() => {
                  setSelectedEntity(null);
                  setRoomPanelMode("none");
                }}
              />
            )}

            {/* Inline Room Dimensions & Non-Standard Floorplan Shape Editor */}
            {roomPanelMode === "settings" && (
              <RoomDimensionsPanel
                roomName={activeRoom.name}
                room={activeRoom.room}
                canDeleteRoom={workspace.rooms.length > 1}
                onRenameRoom={(name) =>
                  updateActiveRoomProject((r) => ({ ...r, name }))
                }
                onUpdateRoom={updateRoomConfig}
                onDuplicateRoom={handleDuplicateActiveRoom}
                onDeleteRoom={handleDeleteActiveRoom}
                onClose={() => setRoomPanelMode("none")}
              />
            )}

            {roomPanelMode === "none" && activeTab === "walls" && (
              <WallDesignerPanel
                room={activeRoom.room}
                activeWall={activeWall}
                onChangeActiveWall={handleChangeActiveWall}
                onChangeWallColor={(wall, hex) =>
                  updateRoomConfig({
                    wallColors: { ...activeRoom.room.wallColors, [wall]: hex },
                  })
                }
                onToggleEyeLevelGuide={() =>
                  updateRoomConfig({
                    showEyeLevelGuide: !activeRoom.room.showEyeLevelGuide,
                  })
                }
                frames={activeRoom.frames}
                selectedFrame={selectedFrame}
                onSelectFrame={(id) =>
                  setSelectedEntity(id ? { type: "frame", id } : null)
                }
                onAddStandardFrame={handleAddStandardFrame}
                onApplyPreset={handleApplyGalleryPreset}
                onUpdateFrame={handleUpdateFrame}
                onDuplicateFrame={handleDuplicateFrame}
                onDeleteFrame={handleDeleteFrame}
                onClearWall={handleClearWall}
                onCenterWallGroup={handleCenterWallGroup}
                onLookupLeroyPrice={handleLookupLeroyPrice}
              />
            )}

            {roomPanelMode === "none" && activeTab === "room" && (
              <div className="space-y-2">
                {/* Camera presets + wall visibility + floor finish */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 border-b border-[#e7e2d8] pb-2">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: "perspective", label: "Perspectiva" },
                        { id: "wall-north", label: "Norte" },
                        { id: "wall-south", label: "Sur" },
                        { id: "wall-west", label: "Oeste" },
                        { id: "wall-east", label: "Este" },
                        { id: "top", label: "Planta" },
                      ] as Array<{ id: CameraPreset; label: string }>
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                          cameraPreset === cam.id
                            ? "bg-[#1c1b18] text-white"
                            : "bg-[#efece5] text-[#4c4841] hover:bg-[#e5e0d6]"
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        updateRoomConfig({
                          wallVisibilityMode:
                            activeRoom.room.wallVisibilityMode === "solid"
                              ? "auto"
                              : "solid",
                        })
                      }
                      title={
                        activeRoom.room.wallVisibilityMode === "solid"
                          ? "Mostrando las 4 paredes completas. Pulsa para activar corte automático según la cámara."
                          : "Corte automático: la pared que tapa la cámara baja a zócalo de 22 cm. Pulsa para ver las 4 paredes completas."
                      }
                      className={`px-2 py-1.5 sm:py-1 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                        activeRoom.room.wallVisibilityMode === "solid"
                          ? "border-[#1c1b18] bg-[#f4f1ea] text-[#1c1b18] font-medium"
                          : "border-[#dfd9cd] bg-white text-[#5d574e] hover:border-[#1c1b18]"
                      }`}
                    >
                      {activeRoom.room.wallVisibilityMode === "solid"
                        ? "4 paredes"
                        : "Paredes: Auto"}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-[#5d574e] overflow-x-auto no-scrollbar shrink-0">
                    <span className="shrink-0">Suelo:</span>
                    {(
                      [
                        { id: "oak-natural", label: "Roble" },
                        { id: "oak-light", label: "Claro" },
                        { id: "ash-grey", label: "Fresno" },
                      ] as Array<{ id: RoomConfig["floorTone"]; label: string }>
                    ).map((tone) => (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => updateRoomConfig({ floorTone: tone.id })}
                        className={`px-2.5 sm:px-2 py-1 sm:py-0.5 text-xs border whitespace-nowrap shrink-0 cursor-pointer ${
                          activeRoom.room.floorTone === tone.id
                            ? "border-[#1c1b18] bg-[#f4f1ea] text-[#1c1b18] font-medium"
                            : "border-[#dfd9cd] bg-white text-[#5d574e]"
                        }`}
                      >
                        {tone.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Either Selected Furniture Inspector (no costs shown) OR Quick-Add Strip */}
                {selectedFurniture ? (
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-[#1c1b18] truncate">
                          {selectedFurniture.name}
                        </span>
                        <span className="text-[#8a8377]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#5d574e] tabular-nums whitespace-nowrap">
                          {selectedFurniture.widthCm}×{selectedFurniture.depthCm}
                          ×{selectedFurniture.heightCm} cm
                        </span>
                      </div>
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:pb-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              xCm: 0,
                            })
                          }
                          title="Centrar horizontalmente en la estancia (eje X = 0 cm)"
                          className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <AlignCenterVertical className="w-3 h-3" />
                          Centrar H
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              zCm: 0,
                            })
                          }
                          title="Centrar verticalmente / en profundidad en la estancia (eje Z = 0 cm)"
                          className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <AlignCenterHorizontal className="w-3 h-3" />
                          Centrar V
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              xCm: 0,
                              zCm: 0,
                            })
                          }
                          title="Centrar en el punto medio de la estancia (X = 0, Z = 0)"
                          className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Crosshair className="w-3 h-3" />
                          Ambos
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              rotationDeg:
                                (selectedFurniture.rotationDeg + 45) % 360,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1.5 sm:py-1 text-xs border border-[#cfc8ba] bg-white text-[#1c1b18] hover:bg-[#efece5] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCw className="w-3 h-3" />
                          45°
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteFurniture(selectedFurniture.id)
                          }
                          className="inline-flex items-center px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs border border-[#d8b8b3] bg-white text-[#943225] hover:bg-[#fbefed] shrink-0 cursor-pointer"
                          title="Eliminar mueble"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedEntity(null)}
                          className="px-2 py-1.5 sm:py-1 text-xs text-[#6d675d] hover:text-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Listo
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
                      <label className="text-[11px] text-[#5d574e]">
                        <div className="flex justify-between mb-0.5">
                          <span>Horizontal (X)</span>
                          <span className="font-mono tabular-nums text-[#1c1b18]">
                            {selectedFurniture.xCm} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-Math.round(activeRoom.room.widthCm / 2 - 30)}
                          max={Math.round(activeRoom.room.widthCm / 2 - 30)}
                          step={5}
                          value={selectedFurniture.xCm}
                          onChange={(e) =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              xCm: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="text-[11px] text-[#5d574e]">
                        <div className="flex justify-between mb-0.5">
                          <span>Profundidad (Z)</span>
                          <span className="font-mono tabular-nums text-[#1c1b18]">
                            {selectedFurniture.zCm} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-Math.round(activeRoom.room.depthCm / 2 - 30)}
                          max={Math.round(activeRoom.room.depthCm / 2 - 30)}
                          step={5}
                          value={selectedFurniture.zCm}
                          onChange={(e) =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              zCm: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {FURNITURE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.name}
                        type="button"
                        onClick={() => handleAddTemplateFurniture(tpl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#e2dcd0] bg-white hover:border-[#1c1b18] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-[#5d574e]" />
                        <span className="font-medium text-[#1c1b18]">
                          {tpl.series}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleSelectTab("catalog")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#1c1b18] bg-[#1c1b18] text-white hover:bg-[#33312c] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ver catálogo completo
                    </button>
                  </div>
                )}
              </div>
            )}

            {roomPanelMode === "none" && activeTab === "catalog" && (
              <CatalogSearchPanel
                activeRoomName={activeRoom.name}
                activeWall={activeWall}
                initialQuery={catalogJump}
                onConsumeInitialQuery={() => setCatalogJump(null)}
                onAddCatalogFurniture={handleAddCatalogFurniture}
                onAddCatalogFrame={handleAddCatalogFrame}
                onAddLeroyFrame={handleAddLeroyFrameFromCatalog}
                onAddIkeaFurniture={handleAddIkeaFurnitureFromCatalog}
              />
            )}

            {roomPanelMode === "none" && activeTab === "ar" && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <p className="text-[#5d574e]">
                  Arrastra para encuadrar tus cuadros o muebles sobre tu pared
                  real.
                </p>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: "perspective", label: "Perspectiva" },
                      { id: "wall-north", label: "Pared Norte" },
                      { id: "wall-south", label: "Pared Sur" },
                      { id: "wall-west", label: "Pared Oeste" },
                      { id: "wall-east", label: "Pared Este" },
                    ] as Array<{ id: CameraPreset; label: string }>
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => setCameraPreset(cam.id)}
                      className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                        cameraPreset === cam.id
                          ? "bg-[#1c1b18] text-white"
                          : "bg-[#efece5] text-[#4c4841]"
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (< md) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#faf9f6] border-t border-[#dcd6ca] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-[52px]">
          {(
            [
              { id: "room", label: "3D", Icon: Box },
              { id: "walls", label: "Cuadros", Icon: Frame },
              { id: "catalog", label: "Catálogo", Icon: ShoppingBag },
              { id: "ar", label: "Vista AR", Icon: Camera },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleMobileTabTap(id)}
                className={`flex flex-col items-center justify-center gap-0.5 border-t-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#1c1b18] text-[#1c1b18]"
                    : "border-transparent text-[#6d675d]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium leading-none">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <BudgetModal
        open={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        activeRoom={activeRoom}
        allRooms={workspace.rooms}
        onDeleteFurniture={handleDeleteBudgetFurniture}
        onDeleteFrame={handleDeleteBudgetFrame}
        onExportJson={handleExportJson}
        onResetProject={handleResetProject}
      />
    </div>
  );
}
