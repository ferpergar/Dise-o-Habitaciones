/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Box,
  Building2,
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  FileImage,
  Frame,
  Plus,
  RotateCw,
  Ruler,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AiAssistantPanel } from "./components/AiAssistantPanel";
import { ArCameraOverlay } from "./components/ArCameraOverlay";
import { ArchitecturePanel } from "./components/ArchitecturePanel";
import { BudgetModal } from "./components/BudgetModal";
import { CatalogSearchPanel } from "./components/CatalogSearchPanel";
import {
  DecimalCmInput,
  formatCmValue,
  roundCmValue,
} from "./components/DecimalCmInput";
import { RoomDimensionsPanel } from "./components/RoomDimensionsPanel";
import { RoomFromMediaModal } from "./components/RoomFromMediaModal";
import {
  StudioViewport,
  type SelectableEntity,
} from "./components/StudioViewport";
import { WallDesignerPanel } from "./components/WallDesignerPanel";
import {
  clampOrientedBoxToRoomCm,
  findOptimalFloorArchPlacement,
  findOptimalFurniturePlacement,
  findOptimalFurniturePlacementWithRelocations,
  findOptimalWallMountPlacement,
  getFloorArchObstacles,
  getFurniturePlacementPriority,
} from "./utils/aiLayoutSolver";
import {
  computePolygonAreaSqM,
  computePolygonBoundsCm,
  getRoomFloorPolygonCm,
  getRoomWallOptions,
  getShapeDisplayLabel,
  getWallMountAnchor,
  getWallOpeningMetrics,
  isRecessedWallOpening,
  resolveWallSegmentIndex,
} from "./utils/roomGeometry";
import {
  CURATED_CATALOG,
  type CatalogFrameProduct,
  type CatalogFurnitureProduct,
} from "./data/catalog";
import {
  ARCHITECTURAL_TEMPLATES,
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
  normalizeSearchText,
  type ArchitecturalTemplate,
} from "./data/standards";
import type {
  AiChatMessage,
  AiChatResponse,
  AiRoomAction,
  ArchitecturalElement,
  CameraPreset,
  ExtractedRoomResult,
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

function normalizeWorkspaceState(
  raw: Partial<WorkspaceState> | null | undefined,
): WorkspaceState | null {
  if (!raw || !Array.isArray(raw.rooms) || raw.rooms.length === 0) {
    return null;
  }
  const rooms = raw.rooms.map((r, i) => normalizeRoomProject(r, i));
  const activeRoomId = rooms.some((r) => r.id === raw.activeRoomId)
    ? (raw.activeRoomId as string)
    : rooms[0].id;
  return { activeRoomId, rooms };
}

function loadInitialWorkspace(): WorkspaceState {
  try {
    const rawV3 = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<WorkspaceState>;
      const normalized = normalizeWorkspaceState(parsed);
      if (normalized) {
        return normalized;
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
  const [activeWallIndex, setActiveWallIndex] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("perspective");
  const [selectedEntity, setSelectedEntity] =
    useState<SelectableEntity | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [mediaImportOpen, setMediaImportOpen] = useState(false);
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
  const [aiMessagesByRoom, setAiMessagesByRoom] = useState<
    Record<string, AiChatMessage[]>
  >({});
  const [aiLoadingRoomId, setAiLoadingRoomId] = useState<string | null>(null);
  const [aiErrorByRoom, setAiErrorByRoom] = useState<
    Record<string, string | null>
  >({});
  const [aiUndoSnapshots, setAiUndoSnapshots] = useState<
    Record<string, { roomId: string; snapshot: RoomProject }>
  >({});

  const activeRoom = useMemo(
    () =>
      workspace.rooms.find((r) => r.id === workspace.activeRoomId) ??
      workspace.rooms[0],
    [workspace.rooms, workspace.activeRoomId],
  );

  const workspaceRef = useRef<WorkspaceState>(workspace);
  workspaceRef.current = workspace;
  const serverHydratedRef = useRef(false);
  const lastSyncedJsonRef = useRef<string | null>(null);
  const serverUpdatedAtRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  const pushWorkspaceToServer = useCallback(async (snapshot: WorkspaceState) => {
    const serialized = JSON.stringify(snapshot);
    try {
      const res = await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: snapshot }),
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { updatedAt?: string | null };
      lastSyncedJsonRef.current = serialized;
      if (typeof data.updatedAt === "string") {
        serverUpdatedAtRef.current = data.updatedAt;
      }
      if (JSON.stringify(workspaceRef.current) === serialized) {
        dirtyRef.current = false;
      }
    } catch {
      // Keep localStorage intact if server is temporarily unreachable
    }
  }, []);

  // Load shared workspace from NAS / server on startup and seed server if empty
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/workspace", { cache: "no-store" });
        if (!res.ok) {
          serverHydratedRef.current = true;
          return;
        }
        const data = (await res.json()) as {
          workspace?: Partial<WorkspaceState> | null;
          updatedAt?: string | null;
        };
        if (cancelled) return;

        const remote = normalizeWorkspaceState(data.workspace);
        if (remote) {
          const remoteJson = JSON.stringify(remote);
          lastSyncedJsonRef.current = remoteJson;
          serverUpdatedAtRef.current =
            typeof data.updatedAt === "string" ? data.updatedAt : null;
          dirtyRef.current = false;
          serverHydratedRef.current = true;
          if (remoteJson !== JSON.stringify(workspaceRef.current)) {
            setWorkspace(remote);
          }
        } else {
          // First run on a fresh NAS volume: upload existing local rooms immediately
          serverHydratedRef.current = true;
          await pushWorkspaceToServer(workspaceRef.current);
        }
      } catch {
        serverHydratedRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pushWorkspaceToServer]);

  // Persist entire multi-room workspace locally and sync debounced changes to NAS / server
  useEffect(() => {
    const serialized = JSON.stringify(workspace);
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, serialized);
    } catch {
      // Ignore quota errors
    }

    if (!serverHydratedRef.current) return;
    if (serialized === lastSyncedJsonRef.current) return;

    dirtyRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void pushWorkspaceToServer(workspaceRef.current);
    }, 450);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [workspace, pushWorkspaceToServer]);

  // Flush pending edits on tab hide/close and pull newer edits from NAS when returning to the app
  useEffect(() => {
    const flushPendingSave = () => {
      if (!serverHydratedRef.current || !dirtyRef.current) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const payload = JSON.stringify({ workspace: workspaceRef.current });
      if (typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/workspace", blob);
      } else {
        void fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        });
      }
      lastSyncedJsonRef.current = JSON.stringify(workspaceRef.current);
      dirtyRef.current = false;
    };

    const pullLatestFromServer = async () => {
      if (!serverHydratedRef.current || dirtyRef.current) return;
      try {
        const res = await fetch("/api/workspace", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          workspace?: Partial<WorkspaceState> | null;
          updatedAt?: string | null;
        };
        if (
          typeof data.updatedAt === "string" &&
          data.updatedAt !== serverUpdatedAtRef.current
        ) {
          const remote = normalizeWorkspaceState(data.workspace);
          if (remote && !dirtyRef.current) {
            const remoteJson = JSON.stringify(remote);
            lastSyncedJsonRef.current = remoteJson;
            serverUpdatedAtRef.current = data.updatedAt;
            if (remoteJson !== JSON.stringify(workspaceRef.current)) {
              setWorkspace(remote);
            }
          }
        }
      } catch {
        // Ignore transient offline focus events
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingSave();
      } else if (document.visibilityState === "visible") {
        void pullLatestFromServer();
      }
    };

    const onFocus = () => {
      void pullLatestFromServer();
    };

    window.addEventListener("pagehide", flushPendingSave);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushPendingSave);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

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

  const handleApplyExtractedRoom = (
    extracted: ExtractedRoomResult,
    mode: "create" | "replace",
  ) => {
    const targetRoomId = mode === "create" ? makeId("room") : activeRoom.id;
    const roomConfig: RoomConfig = {
      ...extracted.room,
      wallColors: { ...extracted.room.wallColors },
      customPolygonCm: extracted.room.customPolygonCm
        ? extracted.room.customPolygonCm.map((p) => ({ ...p }))
        : undefined,
    };

    // Clamp all extracted architectural elements strictly inside wall/floor bounds
    const safeArchitecture: ArchitecturalElement[] = [];
    for (let i = 0; i < extracted.architecture.length; i++) {
      const raw = extracted.architecture[i];
      const normalized: ArchitecturalElement = {
        ...raw,
        id: `${targetRoomId}-a-${i + 1}`,
      };
      safeArchitecture.push(
        clampArchitectureItemToRoom(normalized, roomConfig, safeArchitecture),
      );
    }

    // Place extracted furniture cleanly without overlapping walls, columns, or each other
    const sortedFurniture = [...extracted.furniture].sort(
      (a, b) =>
        getFurniturePlacementPriority(a.category) -
        getFurniturePlacementPriority(b.category),
    );
    const safeFurniture: FurnitureItem[] = [];
    for (let i = 0; i < sortedFurniture.length; i++) {
      const raw = sortedFurniture[i];
      const solved = findOptimalFurniturePlacement(
        roomConfig,
        {
          name: raw.name,
          category: raw.category,
          widthCm: raw.widthCm,
          depthCm: raw.depthCm,
          heightCm: raw.heightCm,
          preferredXCm: raw.xCm,
          preferredZCm: raw.zCm,
          preferredRotationDeg: raw.rotationDeg,
        },
        safeFurniture,
        safeArchitecture,
      );
      if (solved) {
        safeFurniture.push({
          ...raw,
          id: `${targetRoomId}-f-${i + 1}`,
          xCm: roundCmValue(solved.xCm),
          zCm: roundCmValue(solved.zCm),
          widthCm: roundCmValue(solved.widthCm),
          depthCm: roundCmValue(solved.depthCm),
          rotationDeg: solved.rotationDeg,
        });
      } else {
        safeFurniture.push(
          clampFurnitureItemToRoom(
            { ...raw, id: `${targetRoomId}-f-${i + 1}` },
            roomConfig,
            safeArchitecture,
          ),
        );
      }
    }

    const finalName = extracted.name.trim() || "Habitación importada";

    if (mode === "create") {
      const created: RoomProject = {
        id: targetRoomId,
        name: finalName,
        room: roomConfig,
        furniture: safeFurniture,
        frames: [],
        architecture: safeArchitecture,
      };
      setWorkspace((prev) => ({
        activeRoomId: created.id,
        rooms: [...prev.rooms, created],
      }));
    } else {
      updateActiveRoomProject((r) => ({
        ...r,
        name: finalName,
        room: roomConfig,
        furniture: safeFurniture,
        frames: [],
        architecture: safeArchitecture,
      }));
    }

    setSelectedEntity(null);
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
    setActiveWallIndex(resolveWallSegmentIndex(activeRoom.room, wall));
    setCameraPreset(WALL_TO_CAMERA[wall]);
  };

  const handleChangeActiveWallIndex = (wallIndex: number) => {
    const wallOptions = getRoomWallOptions(activeRoom.room);
    const opt =
      wallOptions.find((w) => w.index === wallIndex) ?? wallOptions[0];
    if (!opt) return;
    setActiveWallIndex(opt.index);
    setActiveWall(opt.wallId);
    if (wallOptions.length <= 4 && !opt.isInnerRecess && !opt.isDiagonal) {
      setCameraPreset(WALL_TO_CAMERA[opt.wallId]);
    } else {
      setCameraPreset("perspective");
    }
  };

  const handleSelectEntityFromViewport = useCallback(
    (entity: SelectableEntity | null) => {
      setSelectedEntity(entity);
      if (entity?.type === "frame") {
        setRoomPanelMode("none");
        const found = activeRoom.frames.find((f) => f.id === entity.id);
        if (found) {
          setActiveWall(found.wall);
          setActiveWallIndex(resolveWallSegmentIndex(activeRoom.room, found.wall));
          setActiveTab("walls");
          setDockCollapsed(false);
        }
      } else if (entity?.type === "furniture") {
        setRoomPanelMode("none");
        setActiveTab("room");
        setDockCollapsed(false);
      } else if (entity?.type === "architecture") {
        const found = activeRoom.architecture.find((a) => a.id === entity.id);
        if (found?.placement === "wall") {
          const wallId = found.wall ?? "north";
          setActiveWall(wallId);
          setActiveWallIndex(
            resolveWallSegmentIndex(activeRoom.room, wallId, found.wallIndex),
          );
        }
        setRoomPanelMode("architecture");
        setDockCollapsed(false);
      } else {
        setRoomPanelMode((prev) => (prev === "architecture" ? "none" : prev));
      }
    },
    [activeRoom.frames, activeRoom.architecture, activeRoom.room],
  );

  const clampFurnitureItemToRoom = (
    item: FurnitureItem,
    room: RoomConfig,
    architecture: ArchitecturalElement[],
    previousValid?: { xCm: number; zCm: number },
  ): FurnitureItem => {
    const clamped = clampOrientedBoxToRoomCm(
      {
        xCm: item.xCm,
        zCm: item.zCm,
        widthCm: item.widthCm,
        depthCm: item.depthCm,
        rotationDeg: item.rotationDeg,
      },
      room,
      2,
      previousValid,
      getFloorArchObstacles(architecture),
      2,
    );
    return {
      ...item,
      xCm: roundCmValue(clamped.xCm),
      zCm: roundCmValue(clamped.zCm),
    };
  };

  const clampArchitectureItemToRoom = (
    item: ArchitecturalElement,
    room: RoomConfig,
    architecture: ArchitecturalElement[],
    previousValid?: { xCm: number; zCm: number },
  ): ArchitecturalElement => {
    if (item.placement === "floor") {
      const isRound = item.kind === "round-column";
      const clamped = clampOrientedBoxToRoomCm(
        {
          xCm: item.xCm,
          zCm: item.zCm,
          widthCm: item.widthCm,
          depthCm: isRound ? item.widthCm : item.depthCm,
          rotationDeg: isRound ? 0 : item.rotationDeg,
          isCircle: isRound,
        },
        room,
        1,
        previousValid,
        getFloorArchObstacles(architecture, item.id),
        2,
      );
      return {
        ...item,
        xCm: roundCmValue(clamped.xCm),
        zCm: roundCmValue(clamped.zCm),
      };
    }

    if (isRecessedWallOpening(item)) {
      const metrics = getWallOpeningMetrics(item, room);
      if (metrics) {
        return {
          ...item,
          wallIndex: metrics.segmentIndex,
          widthCm: roundCmValue(Math.min(item.widthCm, metrics.widthM * 100)),
          heightCm: roundCmValue(Math.min(item.heightCm, metrics.heightM * 100)),
          offsetXCm: roundCmValue(metrics.offsetXCm),
          centerYCm: roundCmValue(metrics.centerYM * 100),
        };
      }
    }

    const anchor = getWallMountAnchor(
      room,
      item.wall ?? "north",
      item.wallIndex,
    );
    const maxOffset = Math.max(0, anchor.spanCm * 0.5 - item.widthCm * 0.5 - 4);
    const minY = Math.min(room.heightCm - 5, item.heightCm * 0.5 + 2);
    const maxY = Math.max(minY, room.heightCm - item.heightCm * 0.5 - 2);
    return {
      ...item,
      offsetXCm: roundCmValue(
        Math.max(-maxOffset, Math.min(maxOffset, item.offsetXCm)),
      ),
      centerYCm: roundCmValue(Math.max(minY, Math.min(maxY, item.centerYCm))),
    };
  };

  const handleAddArchitecture = (template: ArchitecturalTemplate) => {
    const wallOptions = getRoomWallOptions(activeRoom.room);
    const targetWallOpt =
      wallOptions.find((w) => w.index === activeWallIndex) ?? wallOptions[0];
    const fittedWidthCm =
      template.placement === "wall" && targetWallOpt
        ? Math.min(
            template.widthCm,
            Math.max(15, roundCmValue(targetWallOpt.lengthCm - 12)),
          )
        : template.widthCm;

    const rawEl: ArchitecturalElement = {
      id: makeId("arch"),
      name: template.name,
      kind: template.kind,
      placement: template.placement,
      wall:
        template.placement === "wall"
          ? (targetWallOpt?.wallId ?? activeWall)
          : undefined,
      wallIndex:
        template.placement === "wall" ? targetWallOpt?.index : undefined,
      widthCm: fittedWidthCm,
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
    const newEl = clampArchitectureItemToRoom(
      rawEl,
      activeRoom.room,
      activeRoom.architecture,
    );

    updateActiveRoomProject((r) => {
      const nextArchitecture = [...r.architecture, newEl];
      return {
        ...r,
        architecture: nextArchitecture,
        furniture:
          newEl.placement === "floor"
            ? r.furniture.map((f) =>
                clampFurnitureItemToRoom(f, r.room, nextArchitecture),
              )
            : r.furniture,
      };
    });
    setSelectedEntity({ type: "architecture", id: newEl.id });
    setRoomPanelMode("architecture");
    if (
      template.placement === "wall" &&
      targetWallOpt &&
      wallOptions.length <= 4 &&
      !targetWallOpt.isInnerRecess &&
      !targetWallOpt.isDiagonal
    ) {
      setCameraPreset(WALL_TO_CAMERA[targetWallOpt.wallId]);
    } else {
      setCameraPreset("perspective");
    }
  };

  const handleUpdateArchitecture = (
    id: string,
    patch: Partial<ArchitecturalElement>,
  ) => {
    const affectsSpatial =
      patch.xCm !== undefined ||
      patch.zCm !== undefined ||
      patch.rotationDeg !== undefined ||
      patch.widthCm !== undefined ||
      patch.depthCm !== undefined ||
      patch.heightCm !== undefined ||
      patch.offsetXCm !== undefined ||
      patch.centerYCm !== undefined ||
      patch.wall !== undefined ||
      patch.wallIndex !== undefined;

    const isPureFloorMove =
      (patch.xCm !== undefined || patch.zCm !== undefined) &&
      patch.rotationDeg === undefined &&
      patch.widthCm === undefined &&
      patch.depthCm === undefined;

    updateActiveRoomProject((r) => {
      let updatedFloorArch = false;
      const nextArchitecture = r.architecture.map((a) => {
        if (a.id !== id) return a;
        const merged = { ...a, ...patch };
        if (!affectsSpatial) return merged;
        if (merged.placement === "floor") updatedFloorArch = true;
        return clampArchitectureItemToRoom(
          merged,
          r.room,
          r.architecture,
          isPureFloorMove ? { xCm: a.xCm, zCm: a.zCm } : undefined,
        );
      });
      return {
        ...r,
        architecture: nextArchitecture,
        furniture: updatedFloorArch
          ? r.furniture.map((f) =>
              clampFurnitureItemToRoom(f, r.room, nextArchitecture),
            )
          : r.furniture,
      };
    });
  };

  const handleDuplicateArchitecture = (id: string) => {
    const src = activeRoom.architecture.find((a) => a.id === id);
    if (!src) return;
    const rawCopy: ArchitecturalElement = {
      ...src,
      id: makeId("arch"),
      offsetXCm: src.placement === "wall" ? src.offsetXCm + 40 : src.offsetXCm,
      xCm: src.placement === "floor" ? src.xCm + 45 : src.xCm,
    };
    const copy = clampArchitectureItemToRoom(
      rawCopy,
      activeRoom.room,
      activeRoom.architecture,
    );
    updateActiveRoomProject((r) => {
      const nextArchitecture = [...r.architecture, copy];
      return {
        ...r,
        architecture: nextArchitecture,
        furniture:
          copy.placement === "floor"
            ? r.furniture.map((f) =>
                clampFurnitureItemToRoom(f, r.room, nextArchitecture),
              )
            : r.furniture,
      };
    });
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

    const newFurn = clampFurnitureItemToRoom(
      {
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
      },
      activeRoom.room,
      activeRoom.architecture,
    );

    updateActiveRoomProject((r) => ({
      ...r,
      furniture: [...r.furniture, newFurn],
    }));
    setSelectedEntity({ type: "furniture", id: newFurn.id });
    setCameraPreset("perspective");
  };

  const handleAddCatalogFurniture = (item: CatalogFurnitureProduct) => {
    const count = activeRoom.furniture.length;
    const rawX = ((count % 5) - 2) * 35;
    const rawZ = ((Math.floor(count / 5) % 3) - 1) * 35;

    const newFurn = clampFurnitureItemToRoom(
      {
        id: makeId("furn"),
        name: item.name,
        series: item.series,
        retailer: item.retailer,
        category: item.category,
        widthCm: item.widthCm,
        depthCm: item.depthCm,
        heightCm: item.heightCm,
        xCm: rawX,
        zCm: rawZ,
        rotationDeg: 0,
        colorHex: item.colorHex,
        priceEur: item.priceEur,
        productUrl: item.productUrl,
      },
      activeRoom.room,
      activeRoom.architecture,
    );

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
    const newItem = clampFurnitureItemToRoom(
      {
        ...tpl,
        id: makeId("furn"),
        xCm: Math.round((Math.random() - 0.5) * 100),
        zCm: Math.round((Math.random() - 0.5) * 80),
        rotationDeg: 0,
      },
      activeRoom.room,
      activeRoom.architecture,
    );
    updateActiveRoomProject((r) => ({
      ...r,
      furniture: [...r.furniture, newItem],
    }));
    setSelectedEntity({ type: "furniture", id: newItem.id });
  };

  const handleUpdateFurniture = (id: string, patch: Partial<FurnitureItem>) => {
    const affectsSpatial =
      patch.xCm !== undefined ||
      patch.zCm !== undefined ||
      patch.rotationDeg !== undefined ||
      patch.widthCm !== undefined ||
      patch.depthCm !== undefined;

    const isPureMove =
      (patch.xCm !== undefined || patch.zCm !== undefined) &&
      patch.rotationDeg === undefined &&
      patch.widthCm === undefined &&
      patch.depthCm === undefined;

    updateActiveRoomProject((r) => ({
      ...r,
      furniture: r.furniture.map((f) => {
        if (f.id !== id) return f;
        const merged = { ...f, ...patch };
        if (!affectsSpatial) return merged;
        return clampFurnitureItemToRoom(
          merged,
          r.room,
          r.architecture,
          isPureMove ? { xCm: f.xCm, zCm: f.zCm } : undefined,
        );
      }),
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
    const affectsGeometry =
      patch.widthCm !== undefined ||
      patch.depthCm !== undefined ||
      patch.heightCm !== undefined ||
      patch.shapeType !== undefined ||
      patch.cutoutWidthCm !== undefined ||
      patch.cutoutDepthCm !== undefined ||
      patch.customPolygonCm !== undefined;

    updateActiveRoomProject((r) => {
      const nextRoom: RoomConfig = { ...r.room, ...patch };
      if (!affectsGeometry) {
        return { ...r, room: nextRoom };
      }
      const nextArchitecture: ArchitecturalElement[] = [];
      for (const a of r.architecture) {
        nextArchitecture.push(
          clampArchitectureItemToRoom(a, nextRoom, nextArchitecture),
        );
      }
      return {
        ...r,
        room: nextRoom,
        architecture: nextArchitecture,
        furniture: r.furniture.map((f) =>
          clampFurnitureItemToRoom(f, nextRoom, nextArchitecture),
        ),
      };
    });
  };

  const compactCatalogSummary = useMemo(
    () =>
      CURATED_CATALOG.map((item) =>
        item.kind === "furniture"
          ? {
              id: item.id,
              kind: "furniture",
              name: item.name,
              series: item.series,
              retailer: item.retailer,
              category: item.category,
              w: item.widthCm,
              d: item.depthCm,
              h: item.heightCm,
              color: item.colorHex,
              price: item.priceEur,
            }
          : {
              id: item.id,
              kind: "frame",
              name: item.name,
              series: item.series,
              retailer: item.retailer,
              w: item.widthCm,
              h: item.heightCm,
              finish: item.finish,
              motif: item.motif,
              price: item.priceEur,
            },
      ),
    [],
  );

  const cloneRoomSnapshot = useCallback(
    (proj: RoomProject): RoomProject => ({
      ...proj,
      room: {
        ...proj.room,
        wallColors: { ...proj.room.wallColors },
        customPolygonCm: proj.room.customPolygonCm
          ? proj.room.customPolygonCm.map((p) => ({ ...p }))
          : undefined,
      },
      furniture: proj.furniture.map((f) => ({ ...f })),
      frames: proj.frames.map((f) => ({ ...f })),
      architecture: proj.architecture.map((a) => ({ ...a })),
    }),
    [],
  );

  const applyAiActionsToRoomProject = useCallback(
    (proj: RoomProject, actions: AiRoomAction[]): RoomProject => {
      let nextRoom: RoomConfig = {
        ...proj.room,
        wallColors: { ...proj.room.wallColors },
      };
      let nextFurniture = [...proj.furniture];
      let nextFrames = [...proj.frames];
      let nextArchitecture = [...proj.architecture];

      // 1. Apply removals, clears, wall colors, and floor tone first
      const archActions: AiRoomAction[] = [];
      const furnitureActions: AiRoomAction[] = [];
      const frameActions: AiRoomAction[] = [];

      for (const action of actions) {
        if (action.type === "clear_furniture") {
          nextFurniture = [];
        } else if (action.type === "clear_frames") {
          nextFrames = action.wall
            ? nextFrames.filter((f) => f.wall !== action.wall)
            : [];
        } else if (action.type === "remove_item" && action.targetId) {
          if (action.targetType === "furniture") {
            nextFurniture = nextFurniture.filter((f) => f.id !== action.targetId);
          } else if (action.targetType === "frame") {
            nextFrames = nextFrames.filter((f) => f.id !== action.targetId);
          } else if (action.targetType === "architecture") {
            nextArchitecture = nextArchitecture.filter(
              (a) => a.id !== action.targetId,
            );
          }
        } else if (action.type === "paint_wall" && action.colorHex) {
          if (!action.wallTarget || action.wallTarget === "all") {
            nextRoom = {
              ...nextRoom,
              wallColors: {
                north: action.colorHex,
                south: action.colorHex,
                west: action.colorHex,
                east: action.colorHex,
              },
            };
          } else {
            nextRoom = {
              ...nextRoom,
              wallColors: {
                ...nextRoom.wallColors,
                [action.wallTarget]: action.colorHex,
              },
            };
          }
        } else if (action.type === "set_floor_tone" && action.floorTone) {
          nextRoom = { ...nextRoom, floorTone: action.floorTone };
        } else if (action.type === "add_architecture") {
          archActions.push(action);
        } else if (action.type === "add_furniture") {
          furnitureActions.push(action);
        } else if (action.type === "add_frame") {
          frameActions.push(action);
        }
      }

      // 2. Place architectural elements first so furniture and frames route around doors/windows/columns
      for (const action of archActions) {
        const kind = action.archKind ?? "window";
        const tpl =
          ARCHITECTURAL_TEMPLATES.find((t) => t.kind === kind) ??
          ARCHITECTURAL_TEMPLATES[0];
        const placement = tpl.placement;
        const preferredWall: WallId = action.wall ?? "north";

        let widthCm = Math.max(
          5,
          Math.min(350, roundCmValue(action.widthCm ?? tpl.widthCm)),
        );
        let depthCm = Math.max(
          4,
          Math.min(250, roundCmValue(action.depthCm ?? tpl.depthCm)),
        );
        const heightCm =
          kind === "column" || kind === "round-column"
            ? nextRoom.heightCm
            : Math.max(
                5,
                Math.min(
                  nextRoom.heightCm,
                  roundCmValue(action.heightCm ?? tpl.heightCm),
                ),
              );

        if (placement === "wall") {
          const lockY = kind === "door" || kind === "french-window";
          const preferredY = lockY
            ? heightCm * 0.5
            : (action.centerYCm ?? tpl.defaultCenterYCm);
          const wallOpts = getRoomWallOptions(nextRoom);
          const resolvedIdx = resolveWallSegmentIndex(
            nextRoom,
            preferredWall,
            action.wallIndex,
          );
          const targetOpt = wallOpts.find((w) => w.index === resolvedIdx);
          if (targetOpt) {
            widthCm = Math.min(
              widthCm,
              Math.max(15, roundCmValue(targetOpt.lengthCm - 16)),
            );
          }

          const solved = findOptimalWallMountPlacement(
            nextRoom,
            preferredWall,
            action.wallIndex,
            widthCm,
            heightCm,
            action.offsetXCm ?? 0,
            preferredY,
            lockY,
            nextFrames,
            nextArchitecture,
            false,
          );
          if (!solved) continue;

          nextArchitecture.push({
            id: makeId("arch"),
            name: action.name ?? tpl.name,
            kind,
            placement,
            wall: solved.wall,
            wallIndex: solved.wallIndex,
            widthCm,
            depthCm,
            heightCm,
            offsetXCm: solved.offsetXCm,
            centerYCm: solved.centerYCm,
            xCm: 0,
            zCm: 0,
            rotationDeg: 0,
            colorHex: action.colorHex ?? tpl.colorHex,
          });
        } else {
          const solved = findOptimalFloorArchPlacement(
            nextRoom,
            widthCm,
            depthCm,
            action.xCm ?? 0,
            action.zCm ?? 0,
            action.rotationDeg ?? 0,
            nextFurniture,
            nextArchitecture,
          );
          if (!solved) continue;
          widthCm = solved.widthCm;
          depthCm = solved.depthCm;

          nextArchitecture.push({
            id: makeId("arch"),
            name: action.name ?? tpl.name,
            kind,
            placement,
            widthCm,
            depthCm,
            heightCm,
            offsetXCm: 0,
            centerYCm: tpl.defaultCenterYCm,
            xCm: solved.xCm,
            zCm: solved.zCm,
            rotationDeg: solved.rotationDeg,
            colorHex: action.colorHex ?? tpl.colorHex,
          });
        }
      }

      // 3. Place furniture in optimal ergonomic priority order (rugs -> beds/sofas -> storage -> tables -> chairs -> accents)
      //    guaranteeing zero wall clipping (including concave L-rooms) and zero solid collisions
      const resolvedFurnitureSpecs = furnitureActions.map((action, idx) => {
        const catalogMatch = action.catalogId
          ? CURATED_CATALOG.find(
              (c): c is CatalogFurnitureProduct =>
                c.kind === "furniture" && c.id === action.catalogId,
            )
          : undefined;
        const resolvedName = action.name ?? catalogMatch?.name ?? action.label;
        const looksLikeNightstand = /\b(mesita|noche|nightstand|bedside|velador)\b/.test(
          normalizeSearchText(`${action.label} ${resolvedName}`),
        );
        const category = action.category ?? catalogMatch?.category ?? "table";
        const rawWidthCm = roundCmValue(
          action.widthCm ?? catalogMatch?.widthCm ?? (looksLikeNightstand ? 42 : 120),
        );
        const rawDepthCm = roundCmValue(
          action.depthCm ?? catalogMatch?.depthCm ?? (looksLikeNightstand ? 42 : 70),
        );
        const rawHeightCm = roundCmValue(
          action.heightCm ??
            catalogMatch?.heightCm ??
            (category === "rug" ? 2 : looksLikeNightstand ? 55 : 75),
        );
        const widthCm = Math.max(
          25,
          Math.min(looksLikeNightstand ? 55 : 320, rawWidthCm),
        );
        const depthCm = Math.max(
          20,
          Math.min(looksLikeNightstand ? 50 : 260, rawDepthCm),
        );
        const heightCm = Math.max(
          2,
          Math.min(
            nextRoom.heightCm - 5,
            looksLikeNightstand ? Math.min(72, rawHeightCm) : rawHeightCm,
          ),
        );
        return {
          action,
          catalogMatch,
          resolvedName,
          category,
          widthCm,
          depthCm,
          heightCm,
          idx,
        };
      });

      resolvedFurnitureSpecs.sort(
        (a, b) =>
          getFurniturePlacementPriority(a.category) -
            getFurniturePlacementPriority(b.category) || a.idx - b.idx,
      );

      for (const spec of resolvedFurnitureSpecs) {
        const {
          action,
          catalogMatch,
          resolvedName,
          category,
          widthCm,
          depthCm,
          heightCm,
        } = spec;
        const result = findOptimalFurniturePlacementWithRelocations(
          nextRoom,
          {
            name: resolvedName,
            category,
            widthCm,
            depthCm,
            heightCm,
            preferredXCm: action.xCm ?? 0,
            preferredZCm: action.zCm ?? 0,
            preferredRotationDeg: action.rotationDeg ?? 0,
          },
          nextFurniture,
          nextArchitecture,
        );

        // Never force a colliding or wall-clipping item into the room
        if (!result) continue;
        nextFurniture = result.updatedFurniture;
        const solved = result.placement;

        nextFurniture.push({
          id: makeId("furn"),
          name: resolvedName,
          series: action.series ?? catalogMatch?.series ?? "Estudio",
          retailer: action.retailer ?? catalogMatch?.retailer ?? "Estudio",
          category,
          widthCm: solved.widthCm,
          depthCm: solved.depthCm,
          heightCm,
          xCm: solved.xCm,
          zCm: solved.zCm,
          rotationDeg: solved.rotationDeg,
          colorHex: action.colorHex ?? catalogMatch?.colorHex ?? "#d6cab8",
          priceEur: action.priceEur ?? catalogMatch?.priceEur ?? 149,
          productUrl: catalogMatch?.productUrl ?? null,
        });
      }

      // 4. Place wall frames without overlapping windows, doors, radiators, or other frames
      for (const action of frameActions) {
        const catalogMatch = action.catalogId
          ? CURATED_CATALOG.find(
              (c): c is CatalogFrameProduct =>
                c.kind === "frame" && c.id === action.catalogId,
            )
          : undefined;
        const preferredWall: WallId = action.wall ?? "north";
        const widthCm = Math.max(
          18,
          Math.min(160, Math.round(action.widthCm ?? catalogMatch?.widthCm ?? 50)),
        );
        const heightCm = Math.max(
          18,
          Math.min(160, Math.round(action.heightCm ?? catalogMatch?.heightCm ?? 70)),
        );
        const orientation = widthCm > heightCm ? "landscape" : "portrait";
        const displayW =
          orientation === "landscape"
            ? Math.max(widthCm, heightCm)
            : Math.min(widthCm, heightCm);
        const displayH =
          orientation === "landscape"
            ? Math.min(widthCm, heightCm)
            : Math.max(widthCm, heightCm);

        const solved = findOptimalWallMountPlacement(
          nextRoom,
          preferredWall,
          undefined,
          displayW,
          displayH,
          action.offsetXCm ?? 0,
          action.centerYCm ?? 145,
          false,
          nextFrames,
          nextArchitecture,
          true,
        );
        if (!solved) continue;

        nextFrames.push({
          id: makeId("frame"),
          name: action.name ?? catalogMatch?.name ?? action.label,
          standardCode:
            catalogMatch?.standardCode ?? `${widthCm}x${heightCm}`,
          series: catalogMatch?.series ?? "INSPIRE",
          retailer: catalogMatch?.retailer ?? "Leroy Merlin",
          wall: solved.wall,
          widthCm,
          heightCm,
          orientation,
          offsetXCm: solved.offsetXCm,
          centerYCm: solved.centerYCm,
          finish: action.finish ?? catalogMatch?.finish ?? "oak",
          hasMat: action.hasMat ?? catalogMatch?.hasMat ?? true,
          motif: action.motif ?? catalogMatch?.motif ?? "bauhaus",
          priceEur: action.priceEur ?? catalogMatch?.priceEur ?? 24.99,
          priceSource: "referencia",
          productUrl: catalogMatch?.productUrl ?? null,
        });
      }

      return {
        ...proj,
        room: nextRoom,
        furniture: nextFurniture,
        frames: nextFrames,
        architecture: nextArchitecture,
      };
    },
    [],
  );

  const focusCameraForAiActions = useCallback((actions: AiRoomAction[]) => {
    if (actions.length === 0) return;
    const onlyWallFrames = actions.every(
      (a) =>
        a.type === "add_frame" ||
        (a.type === "add_architecture" &&
          a.archKind !== "column" &&
          a.archKind !== "round-column" &&
          a.archKind !== "partition"),
    );
    if (onlyWallFrames) {
      const walls = new Set(
        actions.map((a) => a.wall).filter((w): w is WallId => Boolean(w)),
      );
      if (walls.size === 1) {
        const onlyWall = Array.from(walls)[0];
        setActiveWall(onlyWall);
        setCameraPreset(WALL_TO_CAMERA[onlyWall]);
        return;
      }
    }
    setCameraPreset("perspective");
  }, []);

  const handleSendAiMessage = async (text: string, useWebSearch = true) => {
    const targetRoomId = activeRoom.id;
    const targetRoom = activeRoom;
    const existingMessages = aiMessagesByRoom[targetRoomId] ?? [];

    const userMsg: AiChatMessage = {
      id: makeId("ai-u"),
      role: "user",
      content: text,
      timestamp: Date.now(),
    };

    setAiMessagesByRoom((prev) => ({
      ...prev,
      [targetRoomId]: [...(prev[targetRoomId] ?? []), userMsg],
    }));
    setAiErrorByRoom((prev) => ({ ...prev, [targetRoomId]: null }));
    setAiLoadingRoomId(targetRoomId);

    const floorPolygonCm = getRoomFloorPolygonCm(targetRoom.room);
    const bounds = computePolygonBoundsCm(floorPolygonCm);
    const roomContext = {
      roomName: targetRoom.name,
      shapeType: targetRoom.room.shapeType ?? "rectangle",
      widthCm: targetRoom.room.widthCm,
      depthCm: targetRoom.room.depthCm,
      heightCm: targetRoom.room.heightCm,
      areaSqM: Number(computePolygonAreaSqM(floorPolygonCm).toFixed(1)),
      floorPolygonCm,
      bounds,
      wallSpansCm: {
        north: Math.round(getWallMountAnchor(targetRoom.room, "north").spanCm),
        south: Math.round(getWallMountAnchor(targetRoom.room, "south").spanCm),
        west: Math.round(getWallMountAnchor(targetRoom.room, "west").spanCm),
        east: Math.round(getWallMountAnchor(targetRoom.room, "east").spanCm),
      },
      walls: getRoomWallOptions(targetRoom.room).map((w) => ({
        index: w.index,
        label: w.label,
        wall: w.wallId,
        lengthCm: w.lengthCm,
        isInner: w.isInnerRecess,
      })),
      wallColors: targetRoom.room.wallColors,
      floorTone: targetRoom.room.floorTone,
      existingFurniture: targetRoom.furniture.map((f) => ({
        id: f.id,
        name: f.name,
        category: f.category,
        w: f.widthCm,
        d: f.depthCm,
        h: f.heightCm,
        xCm: f.xCm,
        zCm: f.zCm,
        rotationDeg: f.rotationDeg,
      })),
      existingFrames: targetRoom.frames.map((f) => ({
        id: f.id,
        name: f.name,
        wall: f.wall,
        w: f.widthCm,
        h: f.heightCm,
        offsetXCm: f.offsetXCm,
        centerYCm: f.centerYCm,
      })),
      existingArchitecture: targetRoom.architecture.map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        placement: a.placement,
        wall: a.wall,
        wallIndex: a.wallIndex,
        w: a.widthCm,
        d: a.depthCm,
        h: a.heightCm,
        offsetXCm: a.offsetXCm,
        xCm: a.xCm,
        zCm: a.zCm,
      })),
    };

    const normText = normalizeSearchText(`${targetRoom.name} ${text}`);
    const tokens = normText.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
    const scoredCatalog = compactCatalogSummary.map((item) => {
      const hay = normalizeSearchText(
        `${item.name} ${item.series} ${item.retailer} ${"category" in item ? item.category : "frame"}`,
      );
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 4;
      }
      const boostIf = (queryTerms: string[], hayTerms: string[], pts: number) => {
        if (
          queryTerms.some((q) => normText.includes(q)) &&
          hayTerms.some((t) => hay.includes(t))
        ) {
          score += pts;
        }
      };

      boostIf(["mesita", "noche"], ["mesita"], 14);
      boostIf(["armario", "ropero", "vestidor", "correder"], ["armario", "ropero", "pax", "brimnes"], 14);
      boostIf(["chaise", "rinconer", "esquiner", "en l"], ["chaise"], 14);
      boostIf(["puf", "puff", "reposapies", "ottoman"], ["puf", "reposapies"], 14);
      boostIf(["banco", "descalzadora", "pie de cama"], ["banco", "descalzadora"], 14);
      boostIf(["taburete", "barra", "isla"], ["taburete"], 14);
      boostIf(["zapatero", "recibidor", "entrada"], ["zapatero", "consola"], 13);
      boostIf(["tocador", "maquillaje"], ["tocador"], 14);
      boostIf(["espejo"], ["espejo"], 14);
      boostIf(["vitrina", "cristal"], ["vitrina"], 14);
      boostIf(["cajonera"], ["cajonera"], 14);
      boostIf(["auxiliar", "redond", "circular"], ["auxiliar", "redond", "gladom", "docksta"], 12);
      boostIf(["sobremesa", "lampara de mesa", "lampara mesita", "flexo"], ["lampara de mesa", "lampara de mesita", "lampara de escritorio", "fado", "forsa"], 14);
      boostIf(["king", "180"], ["king", "180"], 10);
      boostIf(["individual", "juvenil", "90"], ["individual", "juvenil", "90"], 10);

      if (
        (normText.includes("dormitorio") || normText.includes("cama")) &&
        "category" in item &&
        (item.category === "bed" || item.category === "sideboard" || item.category === "lamp")
      ) {
        score += hay.includes("mesita") || hay.includes("armario") ? 6 : 3;
      } else if (
        (normText.includes("despacho") || normText.includes("oficina") || normText.includes("estudio")) &&
        "category" in item &&
        (item.category === "table" || item.category === "chair" || item.category === "bookshelf")
      ) {
        score += 3;
      }
      return { item, score };
    });

    // Always include a balanced sample across categories + top keyword matches (max 34 items)
    const selectedIds = new Set<string>();
    const relevantCatalog: typeof compactCatalogSummary = [];
    for (const entry of [...scoredCatalog].sort((a, b) => b.score - a.score)) {
      if (entry.score > 0 && relevantCatalog.length < 18) {
        selectedIds.add(entry.item.id);
        relevantCatalog.push(entry.item);
      }
    }
    const perCatCount: Record<string, number> = {};
    for (const item of compactCatalogSummary) {
      if (relevantCatalog.length >= 34) break;
      if (selectedIds.has(item.id)) continue;
      const catKey = item.kind === "furniture" && item.category ? item.category : "frame";
      if ((perCatCount[catKey] ?? 0) >= 2) continue;
      perCatCount[catKey] = (perCatCount[catKey] ?? 0) + 1;
      selectedIds.add(item.id);
      relevantCatalog.push(item);
    }

    try {
      const resp = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          useWebSearch,
          history: existingMessages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          roomContext,
          catalogSummary: relevantCatalog,
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as Partial<AiChatResponse> & {
        error?: string;
      };

      if (!resp.ok) {
        setAiErrorByRoom((prev) => ({
          ...prev,
          [targetRoomId]:
            payload.error ||
            "No se pudo obtener respuesta del asistente de IA.",
        }));
        return;
      }

      const actions = Array.isArray(payload.actions) ? payload.actions : [];
      const autoApplied = Boolean(payload.autoApply) && actions.length > 0;
      const assistantMsgId = makeId("ai-a");

      if (autoApplied) {
        const snapshot = cloneRoomSnapshot(targetRoom);
        setAiUndoSnapshots((prev) => ({
          ...prev,
          [assistantMsgId]: { roomId: targetRoomId, snapshot },
        }));
        setWorkspace((prev) => ({
          ...prev,
          rooms: prev.rooms.map((r) =>
            r.id === targetRoomId ? applyAiActionsToRoomProject(r, actions) : r,
          ),
        }));
        setSelectedEntity(null);
        focusCameraForAiActions(actions);
      }

      const assistantMsg: AiChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content:
          payload.reply?.trim() || "Aquí tienes mi propuesta para esta estancia.",
        timestamp: Date.now(),
        actions,
        autoApplied,
        applied: autoApplied,
        appliedActionIndices: autoApplied ? actions.map((_, idx) => idx) : [],
        summary: payload.summary ?? "",
        canUndo: autoApplied,
        designIdeas: Array.isArray(payload.designIdeas) ? payload.designIdeas : [],
        sources: Array.isArray(payload.sources) ? payload.sources : [],
        searchQueries: Array.isArray(payload.searchQueries)
          ? payload.searchQueries
          : [],
        usedWebSearch: Boolean(payload.usedWebSearch),
      };

      setAiMessagesByRoom((prev) => ({
        ...prev,
        [targetRoomId]: [...(prev[targetRoomId] ?? []), assistantMsg],
      }));
    } catch {
      setAiErrorByRoom((prev) => ({
        ...prev,
        [targetRoomId]:
          "Error de conexión con el servidor al consultar al asistente IA.",
      }));
    } finally {
      setAiLoadingRoomId((prev) => (prev === targetRoomId ? null : prev));
    }
  };

  const handleApplyAllAiActions = (
    messageId: string,
    actions: AiRoomAction[],
  ) => {
    if (actions.length === 0) return;
    const targetRoomId = activeRoom.id;
    const msg = (aiMessagesByRoom[targetRoomId] ?? []).find(
      (m) => m.id === messageId,
    );
    const alreadyApplied = new Set(msg?.appliedActionIndices ?? []);
    const remaining = actions.filter((_, idx) => !alreadyApplied.has(idx));
    if (remaining.length === 0) return;

    if (!aiUndoSnapshots[messageId]) {
      const snapshot = cloneRoomSnapshot(activeRoom);
      setAiUndoSnapshots((prev) => ({
        ...prev,
        [messageId]: { roomId: targetRoomId, snapshot },
      }));
    }

    updateActiveRoomProject((r) => applyAiActionsToRoomProject(r, remaining));
    setSelectedEntity(null);
    focusCameraForAiActions(remaining);

    setAiMessagesByRoom((prev) => ({
      ...prev,
      [targetRoomId]: (prev[targetRoomId] ?? []).map((m) =>
        m.id === messageId
          ? {
              ...m,
              applied: true,
              appliedActionIndices: actions.map((_, idx) => idx),
              canUndo: true,
            }
          : m,
      ),
    }));
  };

  const handleApplySingleAiAction = (
    messageId: string,
    actionIndex: number,
    action: AiRoomAction,
  ) => {
    const targetRoomId = activeRoom.id;
    if (!aiUndoSnapshots[messageId]) {
      const snapshot = cloneRoomSnapshot(activeRoom);
      setAiUndoSnapshots((prev) => ({
        ...prev,
        [messageId]: { roomId: targetRoomId, snapshot },
      }));
    }

    updateActiveRoomProject((r) => applyAiActionsToRoomProject(r, [action]));
    setSelectedEntity(null);
    focusCameraForAiActions([action]);

    setAiMessagesByRoom((prev) => ({
      ...prev,
      [targetRoomId]: (prev[targetRoomId] ?? []).map((m) => {
        if (m.id !== messageId) return m;
        const nextSet = Array.from(
          new Set([...(m.appliedActionIndices ?? []), actionIndex]),
        );
        const total = m.actions?.length ?? 0;
        return {
          ...m,
          appliedActionIndices: nextSet,
          applied: total > 0 && nextSet.length >= total,
          canUndo: true,
        };
      }),
    }));
  };

  const handleUndoAiMessage = (messageId: string) => {
    const saved = aiUndoSnapshots[messageId];
    if (!saved) return;

    setWorkspace((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        r.id === saved.roomId ? cloneRoomSnapshot(saved.snapshot) : r,
      ),
    }));
    setSelectedEntity(null);
    setAiUndoSnapshots((prev) => {
      const copy = { ...prev };
      delete copy[messageId];
      return copy;
    });
    setAiMessagesByRoom((prev) => ({
      ...prev,
      [saved.roomId]: (prev[saved.roomId] ?? []).map((m) =>
        m.id === messageId
          ? {
              ...m,
              applied: false,
              autoApplied: false,
              appliedActionIndices: [],
              canUndo: false,
            }
          : m,
      ),
    }));
  };

  const handleClearAiChat = () => {
    const roomId = activeRoom.id;
    setAiMessagesByRoom((prev) => ({ ...prev, [roomId]: [] }));
    setAiErrorByRoom((prev) => ({ ...prev, [roomId]: null }));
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
              { id: "assistant", label: "Asistente IA" },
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
            highlightedWallIndex={
              roomPanelMode === "architecture"
                ? selectedArchitecture?.placement === "wall"
                  ? resolveWallSegmentIndex(
                      activeRoom.room,
                      selectedArchitecture.wall ?? "north",
                      selectedArchitecture.wallIndex,
                    )
                  : resolveWallSegmentIndex(
                      activeRoom.room,
                      activeWall,
                      activeWallIndex,
                    )
                : null
            }
            arMode={activeTab === "ar" && arCameraStreaming}
          />
        </div>

        {/* Collapsible Unified Bottom Control Dock (Compact & Zero Side-Panel Occlusion) */}
        <div
          className={`fixed z-30 left-0 right-0 md:left-1/2 md:right-auto md:-translate-x-1/2 bottom-[calc(52px+env(safe-area-inset-bottom))] md:bottom-3 w-full ${
            roomPanelMode === "settings"
              ? "md:w-[min(1080px,96vw)]"
              : "md:w-[min(920px,94vw)]"
          } transition-all duration-200 ease-out ${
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

          <section
            className={`bg-[#fcfbf8] border-t md:border border-[#dcd6ca] shadow-md px-2.5 md:px-3.5 py-2 md:py-2.5 space-y-2 ${
              roomPanelMode === "settings"
                ? "max-h-[64dvh] md:max-h-[66dvh]"
                : "max-h-[45dvh] md:max-h-none"
            } overflow-y-auto overscroll-contain`}
          >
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
                        {r.name} ({formatCmValue(r.room.widthCm)}×
                        {formatCmValue(r.room.depthCm)} cm{shapeTag})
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
                    setRoomPanelMode("none");
                    setMediaImportOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 md:px-2 py-1.5 md:py-0.5 text-xs border whitespace-nowrap shrink-0 cursor-pointer bg-white text-[#8d5211] border-[#d6c2a5] hover:border-[#b45309] hover:bg-[#fdf8f0]"
                  title="Crear una habitación automáticamente a partir de fotos o planos PDF/JPG"
                >
                  <FileImage className="w-3 h-3" />
                  Desde foto / plano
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
                activeWallIndex={resolveWallSegmentIndex(
                  activeRoom.room,
                  activeWall,
                  activeWallIndex,
                )}
                onChangeActiveWallIndex={handleChangeActiveWallIndex}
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
                          {formatCmValue(selectedFurniture.widthCm)}×
                          {formatCmValue(selectedFurniture.depthCm)}×
                          {formatCmValue(selectedFurniture.heightCm)} cm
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

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5d574e]">
                      <label className="inline-flex items-center gap-1">
                        Ancho
                        <DecimalCmInput
                          min={5}
                          max={400}
                          step={0.5}
                          ariaLabel="Ancho del mueble en cm"
                          value={selectedFurniture.widthCm}
                          onCommit={(nextW) =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              widthCm: nextW,
                            })
                          }
                          className="w-16 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-1.5 py-0.5 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
                        />
                        <span className="text-[10px] text-[#756e62]">cm</span>
                      </label>
                      <label className="inline-flex items-center gap-1">
                        Fondo
                        <DecimalCmInput
                          min={5}
                          max={350}
                          step={0.5}
                          ariaLabel="Fondo del mueble en cm"
                          value={selectedFurniture.depthCm}
                          onCommit={(nextD) =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              depthCm: nextD,
                            })
                          }
                          className="w-16 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-1.5 py-0.5 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
                        />
                        <span className="text-[10px] text-[#756e62]">cm</span>
                      </label>
                      <label className="inline-flex items-center gap-1">
                        Alto
                        <DecimalCmInput
                          min={1}
                          max={activeRoom.room.heightCm}
                          step={0.5}
                          ariaLabel="Alto del mueble en cm"
                          value={selectedFurniture.heightCm}
                          onCommit={(nextH) =>
                            handleUpdateFurniture(selectedFurniture.id, {
                              heightCm: nextH,
                            })
                          }
                          className="w-16 bg-white border border-[#cfc8ba] focus:border-[#1c1b18] focus:outline-none px-1.5 py-0.5 text-xs font-mono tabular-nums text-right text-[#1c1b18]"
                        />
                        <span className="text-[10px] text-[#756e62]">cm</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
                      <label className="text-[11px] text-[#5d574e]">
                        <div className="flex justify-between mb-0.5">
                          <span>Horizontal (X)</span>
                          <span className="font-mono tabular-nums text-[#1c1b18]">
                            {formatCmValue(selectedFurniture.xCm)} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-Math.round(activeRoom.room.widthCm / 2 - 30)}
                          max={Math.round(activeRoom.room.widthCm / 2 - 30)}
                          step={0.5}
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
                            {formatCmValue(selectedFurniture.zCm)} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-Math.round(activeRoom.room.depthCm / 2 - 30)}
                          max={Math.round(activeRoom.room.depthCm / 2 - 30)}
                          step={0.5}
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

            {roomPanelMode === "none" && activeTab === "assistant" && (
              <AiAssistantPanel
                activeRoom={activeRoom}
                messages={aiMessagesByRoom[activeRoom.id] ?? []}
                loading={aiLoadingRoomId === activeRoom.id}
                error={aiErrorByRoom[activeRoom.id] ?? null}
                onSendMessage={handleSendAiMessage}
                onApplyAllActions={handleApplyAllAiActions}
                onApplySingleAction={handleApplySingleAiAction}
                onUndoMessage={handleUndoAiMessage}
                onClearChat={handleClearAiChat}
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
        <div className="grid grid-cols-5 h-[52px]">
          {(
            [
              { id: "room", label: "3D", Icon: Box },
              { id: "walls", label: "Cuadros", Icon: Frame },
              { id: "catalog", label: "Catálogo", Icon: ShoppingBag },
              { id: "assistant", label: "IA", Icon: Sparkles },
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

      <RoomFromMediaModal
        open={mediaImportOpen}
        onClose={() => setMediaImportOpen(false)}
        activeRoomName={activeRoom.name}
        onApplyExtractedRoom={handleApplyExtractedRoom}
      />
    </div>
  );
}
