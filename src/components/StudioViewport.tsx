import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type {
  ArchitecturalElement,
  CameraPreset,
  FurnitureItem,
  RoomConfig,
  WallFrameItem,
  WallId,
} from "../types/studio";
import {
  buildArchitectureGroup,
  buildFurnitureGroup,
  buildWallFrameGroup,
} from "../three/proceduralModels";
import { createOakFloorTexture } from "../three/proceduralTextures";
import { CM_TO_M, getEffectiveFrameDimensions } from "../data/standards";
import {
  computePolygonBoundsCm,
  getRoomFloorPolygonCm,
  getRoomWallSegments,
  getWallMountAnchor,
  getWallOpeningMetrics,
  isRecessedWallOpening,
  WALL_THICKNESS_M,
  type WallMountAnchor,
  type WallOpeningMetrics,
} from "../utils/roomGeometry";
import {
  clampOrientedBoxToRoomCm,
  getDoorSwingZone,
  getFloorArchObstacles,
  obbIntersectsDoorSwing,
  type DoorSwingZone,
  type OrientedBox2D,
} from "../utils/aiLayoutSolver";

export type SelectableEntity = {
  type: "furniture" | "frame" | "architecture";
  id: string;
};

interface StudioViewportProps {
  room: RoomConfig;
  furniture: FurnitureItem[];
  frames: WallFrameItem[];
  architecture: ArchitecturalElement[];
  selectedEntity: SelectableEntity | null;
  onSelectEntity: (entity: SelectableEntity | null) => void;
  onMoveFurniture: (id: string, xCm: number, zCm: number) => void;
  onMoveFrame: (id: string, offsetXCm: number, centerYCm: number) => void;
  onMoveArchitecture: (
    id: string,
    patch: { xCm?: number; zCm?: number; offsetXCm?: number; centerYCm?: number },
  ) => void;
  cameraPreset: CameraPreset;
  activeWall: WallId;
  highlightedWallIndex?: number | null;
  arMode: boolean;
}

type WallCutawayEntry = {
  fullGroup: THREE.Group;
  cutawayGroup: THREE.Group;
  centerX: number;
  centerZ: number;
  outwardX: number;
  outwardZ: number;
  wallId: WallId;
  wallIndex: number;
};

type DoorSwingVisualEntry = {
  doorId: string;
  element: ArchitecturalElement;
  group: THREE.Group;
  fillMat: THREE.MeshBasicMaterial;
  arcMat: THREE.LineBasicMaterial;
  leafMat: THREE.LineBasicMaterial;
  zone: DoorSwingZone;
};

function buildDoorSwingVisual(
  el: ArchitecturalElement,
  room: RoomConfig,
): DoorSwingVisualEntry | null {
  const zone = getDoorSwingZone(el, room);
  if (!zone) return null;

  const group = new THREE.Group();
  const radiusM = zone.radiusCm * CM_TO_M;
  const hingeLocalX = -radiusM * 0.5;
  const yFill = 0.008;
  const yLine = 0.011;
  const segments = 28;

  // Quarter-circle swing shadow fan on the floor (upward +Y normal)
  const positions = new Float32Array((segments + 2) * 3);
  const normals = new Float32Array((segments + 2) * 3);
  positions[0] = hingeLocalX;
  positions[1] = yFill;
  positions[2] = 0;
  normals[1] = 1;

  const arcPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * (Math.PI * 0.5);
    const lx = hingeLocalX + Math.cos(t) * radiusM;
    const lz = Math.sin(t) * radiusM;
    const idx = (i + 1) * 3;
    positions[idx] = lx;
    positions[idx + 1] = yFill;
    positions[idx + 2] = lz;
    normals[idx + 1] = 1;
    arcPoints.push(new THREE.Vector3(lx, yLine, lz));
  }

  const indices: number[] = [];
  for (let i = 0; i < segments; i++) {
    indices.push(0, i + 2, i + 1);
  }

  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  fanGeo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  fanGeo.setIndex(indices);

  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x3b3832,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const fanMesh = new THREE.Mesh(fanGeo, fillMat);
  fanMesh.renderOrder = 2;
  fanMesh.raycast = () => {};
  group.add(fanMesh);

  // Outer quarter-circle swing arc
  const arcMat = new THREE.LineBasicMaterial({
    color: 0x5d574e,
    transparent: true,
    opacity: 0.58,
  });
  const arcLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPoints),
    arcMat,
  );
  arcLine.renderOrder = 3;
  arcLine.raycast = () => {};
  group.add(arcLine);

  // 90-degree open leaf edge + threshold reference line from hinge
  const leafMat = new THREE.LineBasicMaterial({
    color: 0x5d574e,
    transparent: true,
    opacity: 0.48,
  });
  const radialLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(hingeLocalX, yLine, 0),
      new THREE.Vector3(hingeLocalX, yLine, radiusM),
      new THREE.Vector3(hingeLocalX, yLine, 0),
      new THREE.Vector3(hingeLocalX + radiusM, yLine, 0),
    ]),
    leafMat,
  );
  radialLines.renderOrder = 3;
  radialLines.raycast = () => {};
  group.add(radialLines);

  // Subtle hinge pivot marker on the floor
  const pivotMesh = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), fillMat);
  pivotMesh.rotation.x = -Math.PI * 0.5;
  pivotMesh.position.set(hingeLocalX, yLine + 0.001, 0);
  pivotMesh.renderOrder = 3;
  pivotMesh.raycast = () => {};
  group.add(pivotMesh);

  group.position.set(zone.centerXCm * CM_TO_M, 0, zone.centerZCm * CM_TO_M);
  group.rotation.y = zone.rotY;

  return {
    doorId: el.id,
    element: el,
    group,
    fillMat,
    arcMat,
    leafMat,
    zone,
  };
}

function isObjectTreeVisible(obj: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (!curr.visible) return false;
    curr = curr.parent;
  }
  return true;
}

function disposeObjectTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        materials.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
      }
    }
  });

  textures.forEach((tex) => tex.dispose());
  materials.forEach((mat) => mat.dispose());
  geometries.forEach((geo) => geo.dispose());
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function StudioViewport({
  room,
  furniture,
  frames,
  architecture,
  selectedEntity,
  onSelectEntity,
  onMoveFurniture,
  onMoveFrame,
  onMoveArchitecture,
  cameraPreset,
  activeWall,
  highlightedWallIndex = null,
  arMode,
}: StudioViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;
  const onMoveFurnitureRef = useRef(onMoveFurniture);
  onMoveFurnitureRef.current = onMoveFurniture;
  const onMoveFrameRef = useRef(onMoveFrame);
  onMoveFrameRef.current = onMoveFrame;
  const onMoveArchitectureRef = useRef(onMoveArchitecture);
  onMoveArchitectureRef.current = onMoveArchitecture;
  const roomRef = useRef(room);
  roomRef.current = room;
  const furnitureRef = useRef(furniture);
  furnitureRef.current = furniture;
  const framesRef = useRef(frames);
  framesRef.current = frames;
  const architectureRef = useRef(architecture);
  architectureRef.current = architecture;
  const arModeRef = useRef(arMode);
  arModeRef.current = arMode;
  const wallCutawayRef = useRef<{
    entries: WallCutawayEntry[];
    roomHeightM: number;
    centerX: number;
    centerZ: number;
    maxSpanM: number;
  }>({
    entries: [],
    roomHeightM: 2.65,
    centerX: 0,
    centerZ: 0,
    maxSpanM: 4.6,
  });

  const doorSwingsRef = useRef<DoorSwingVisualEntry[]>([]);

  const [webglError, setWebglError] = useState<string | null>(null);

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    roomGroup: THREE.Group;
    doorSwingGroup: THREE.Group;
    entitiesGroup: THREE.Group;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    fillLight: THREE.DirectionalLight;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    requestRender: () => void;
    setCameraGoal: (pos: THREE.Vector3, target: THREE.Vector3) => void;
    syncDoorSwingConflicts: (
      liveFurnitureMove?: { id: string; xCm: number; zCm: number },
      liveDoorMove?: { id: string; offsetXCm: number },
    ) => void;
  } | null>(null);

  // Initialize WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError("WebGL no está disponible en este navegador.");
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xefede8);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 1280) / (container.clientHeight || 720),
      0.1,
      40,
    );
    camera.position.set(1.65, 2.25, 3.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.1;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 1.1, -0.4);
    controls.update();

    // Warm/cool studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xeaf0f6, 0xd8cbb8, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 1.55);
    keyLight.position.set(3.8, 5.2, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdfe8f2, 0.48);
    fillLight.position.set(-4.0, 2.6, 2.2);
    scene.add(fillLight);

    const roomGroup = new THREE.Group();
    const doorSwingGroup = new THREE.Group();
    const entitiesGroup = new THREE.Group();
    scene.add(roomGroup);
    scene.add(doorSwingGroup);
    scene.add(entitiesGroup);

    const syncDoorSwingConflicts = (
      liveFurnitureMove?: { id: string; xCm: number; zCm: number },
      liveDoorMove?: { id: string; offsetXCm: number },
    ) => {
      const swings = doorSwingsRef.current;
      const furnList = furnitureRef.current;
      const archList = architectureRef.current;
      const currentRoom = roomRef.current;

      if (liveDoorMove) {
        for (let i = 0; i < swings.length; i++) {
          const entry = swings[i];
          if (entry.doorId !== liveDoorMove.id) continue;
          const nextZone = getDoorSwingZone(
            entry.element,
            currentRoom,
            liveDoorMove.offsetXCm,
          );
          if (nextZone) {
            entry.zone = nextZone;
            entry.group.position.set(
              nextZone.centerXCm * CM_TO_M,
              0,
              nextZone.centerZCm * CM_TO_M,
            );
            entry.group.rotation.y = nextZone.rotY;
          }
        }
      }

      const conflictingFurnitureIds = new Set<string>();
      const floorArchObstacles = getFloorArchObstacles(archList);

      for (let i = 0; i < swings.length; i++) {
        const entry = swings[i];
        let blocked = false;

        for (let j = 0; j < furnList.length; j++) {
          const f = furnList[j];
          if (f.category === "rug") continue;
          const xCm =
            liveFurnitureMove && liveFurnitureMove.id === f.id
              ? liveFurnitureMove.xCm
              : f.xCm;
          const zCm =
            liveFurnitureMove && liveFurnitureMove.id === f.id
              ? liveFurnitureMove.zCm
              : f.zCm;
          const box: OrientedBox2D = {
            xCm,
            zCm,
            widthCm: f.widthCm,
            depthCm: f.depthCm,
            rotationDeg: f.rotationDeg,
          };
          if (obbIntersectsDoorSwing(box, entry.zone, 1.0)) {
            blocked = true;
            conflictingFurnitureIds.add(f.id);
          }
        }

        if (!blocked) {
          for (let k = 0; k < floorArchObstacles.length; k++) {
            if (obbIntersectsDoorSwing(floorArchObstacles[k], entry.zone, 1.0)) {
              blocked = true;
              break;
            }
          }
        }

        if (blocked) {
          entry.fillMat.color.setHex(0xdc2626);
          entry.fillMat.opacity = 0.28;
          entry.arcMat.color.setHex(0xb91c1c);
          entry.arcMat.opacity = 0.94;
          entry.leafMat.color.setHex(0xb91c1c);
          entry.leafMat.opacity = 0.85;
        } else {
          entry.fillMat.color.setHex(0x3b3832);
          entry.fillMat.opacity = 0.14;
          entry.arcMat.color.setHex(0x5d574e);
          entry.arcMat.opacity = 0.58;
          entry.leafMat.color.setHex(0x5d574e);
          entry.leafMat.opacity = 0.48;
        }
      }

      for (let i = 0; i < entitiesGroup.children.length; i++) {
        const child = entitiesGroup.children[i];
        if (child.userData?.entityType !== "furniture") continue;
        const overlay = child.getObjectByName("__doorConflictOverlay");
        if (overlay) {
          overlay.visible = conflictingFurnitureIds.has(
            child.userData.entityId as string,
          );
        }
      }
    };

    // Smooth camera preset transition state
    let goalPos: THREE.Vector3 | null = null;
    let goalTarget: THREE.Vector3 | null = null;
    let lastTime = performance.now();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const visibleWalls = new Set<WallId>();
    const visibleWallIndices = new Set<number>();

    const updateWallVisibility = () => {
      const { entries, roomHeightM, centerX, centerZ, maxSpanM } =
        wallCutawayRef.current;

      if (arModeRef.current || entries.length === 0) {
        for (let i = 0; i < entitiesGroup.children.length; i++) {
          entitiesGroup.children[i].visible = true;
        }
        return;
      }

      const isSolidMode = roomRef.current.wallVisibilityMode === "solid";
      const camHorizDist = Math.hypot(
        camera.position.x - centerX,
        camera.position.z - centerZ,
      );
      const isTopView =
        camera.position.y > roomHeightM * 1.45 &&
        camHorizDist < maxSpanM * 0.65;

      if (isSolidMode || isTopView) {
        for (let i = 0; i < entries.length; i++) {
          entries[i].fullGroup.visible = true;
          entries[i].cutawayGroup.visible = false;
        }
        for (let i = 0; i < entitiesGroup.children.length; i++) {
          entitiesGroup.children[i].visible = true;
        }
        return;
      }

      const toCamX = camera.position.x - controls.target.x;
      const toCamZ = camera.position.z - controls.target.z;
      const toCamLen = Math.hypot(toCamX, toCamZ);
      const camDirX = toCamLen > 1e-4 ? toCamX / toCamLen : 0;
      const camDirZ = toCamLen > 1e-4 ? toCamZ / toCamLen : 1;

      visibleWalls.clear();
      visibleWallIndices.clear();
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const dot =
          (camera.position.x - entry.centerX) * entry.outwardX +
          (camera.position.z - entry.centerZ) * entry.outwardZ;
        // In concave rooms (L-shaped, alcoves), keep inner far-side walls full height
        // and only cutaway walls situated on the camera side of the orbit target.
        const segAlongCam =
          (entry.centerX - controls.target.x) * camDirX +
          (entry.centerZ - controls.target.z) * camDirZ;
        const hideWall = dot > 0.12 && segAlongCam > -0.05;
        entry.fullGroup.visible = !hideWall;
        entry.cutawayGroup.visible = hideWall;
        if (!hideWall) {
          visibleWalls.add(entry.wallId);
          visibleWallIndices.add(entry.wallIndex);
        }
      }

      for (let i = 0; i < entitiesGroup.children.length; i++) {
        const child = entitiesGroup.children[i];
        const mountedWallIndex = child.userData?.mountedWallIndex as
          | number
          | undefined;
        const mountedWall = child.userData?.mountedWall as WallId | undefined;
        if (typeof mountedWallIndex === "number") {
          child.visible = visibleWallIndices.has(mountedWallIndex);
        } else {
          child.visible = mountedWall ? visibleWalls.has(mountedWall) : true;
        }
      }
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        let needsMoreFrames = false;

        if (goalPos && goalTarget) {
          if (isSoftwareGl) {
            camera.position.copy(goalPos);
            controls.target.copy(goalTarget);
            goalPos = null;
            goalTarget = null;
          } else {
            const lambda = 7.5;
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              goalPos.x,
              lambda,
              dt,
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              goalPos.y,
              lambda,
              dt,
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              goalPos.z,
              lambda,
              dt,
            );
            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              goalTarget.x,
              lambda,
              dt,
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              goalTarget.y,
              lambda,
              dt,
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              goalTarget.z,
              lambda,
              dt,
            );
            if (
              camera.position.distanceTo(goalPos) < 0.015 &&
              controls.target.distanceTo(goalTarget) < 0.015
            ) {
              camera.position.copy(goalPos);
              controls.target.copy(goalTarget);
              goalPos = null;
              goalTarget = null;
            } else {
              needsMoreFrames = true;
            }
          }
        }

        controls.update();
        updateWallVisibility();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const setCameraGoal = (pos: THREE.Vector3, target: THREE.Vector3) => {
      goalPos = pos.clone();
      goalTarget = target.clone();
      lastTime = performance.now();
      requestRender();
    };

    const onControlsStart = () => {
      goalPos = null;
      goalTarget = null;
    };
    const onControlsChange = () => requestRender();
    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("change", onControlsChange);

    // Direct 3D pointer selection + drag-and-drop (furniture on floor, frames on walls)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const hitPoint = new THREE.Vector3();
    const floorNormal = new THREE.Vector3(0, 1, 0);
    const wallNormalVec = new THREE.Vector3();
    const wallPointVec = new THREE.Vector3();

    type ActiveDrag =
      | {
          type: "furniture";
          id: string;
          group: THREE.Object3D;
          widthCm: number;
          depthCm: number;
          rotationDeg: number;
          lastValidXCm: number;
          lastValidZCm: number;
          offsetX: number;
          offsetZ: number;
          pointerId: number;
          startClientX: number;
          startClientY: number;
          moved: boolean;
        }
      | {
          type: "frame";
          id: string;
          wall: WallId;
          anchor: WallMountAnchor;
          group: THREE.Object3D;
          minAxisM: number;
          maxAxisM: number;
          minYM: number;
          maxYM: number;
          inwardOffsetM: number;
          offsetAxis: number;
          offsetY: number;
          pointerId: number;
          startClientX: number;
          startClientY: number;
          moved: boolean;
        }
      | {
          type: "architecture";
          placement: "floor";
          id: string;
          group: THREE.Object3D;
          widthCm: number;
          depthCm: number;
          rotationDeg: number;
          isCircle: boolean;
          lastValidXCm: number;
          lastValidZCm: number;
          offsetX: number;
          offsetZ: number;
          pointerId: number;
          startClientX: number;
          startClientY: number;
          moved: boolean;
        }
      | {
          type: "architecture";
          placement: "wall";
          lockY: boolean;
          id: string;
          wall: WallId;
          anchor: WallMountAnchor;
          group: THREE.Object3D;
          minAxisM: number;
          maxAxisM: number;
          minYM: number;
          maxYM: number;
          inwardOffsetM: number;
          offsetAxis: number;
          offsetY: number;
          pointerId: number;
          startClientX: number;
          startClientY: number;
          moved: boolean;
        };

    let activeDrag: ActiveDrag | null = null;
    let emptyDownPos: { x: number; y: number } | null = null;
    let lastHoverCheck = 0;
    const activePointers = new Set<number>();

    const setPointerFromEvent = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const findEntityGroup = (
      entityType: "furniture" | "frame" | "architecture",
      entityId: string,
    ): THREE.Object3D | undefined =>
      entitiesGroup.children.find(
        (child) =>
          child.userData?.entityType === entityType &&
          child.userData?.entityId === entityId,
      );

    // Capture phase runs BEFORE OrbitControls so grabbing an object pauses orbiting immediately
    const onPointerDown = (e: PointerEvent) => {
      activePointers.add(e.pointerId);

      // If a second finger touches down (pinch zoom / 2-finger pan), immediately release any single-finger drag
      if (activePointers.size > 1) {
        if (activeDrag) {
          try {
            if (renderer.domElement.hasPointerCapture(activeDrag.pointerId)) {
              renderer.domElement.releasePointerCapture(activeDrag.pointerId);
            }
          } catch {
            // Ignore
          }
          activeDrag = null;
          controls.enabled = true;
          renderer.domElement.style.cursor = "grab";
        }
        emptyDownPos = null;
        return;
      }

      if (e.pointerType === "mouse" && e.button !== 0) return;

      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster
        .intersectObjects(entitiesGroup.children, true)
        .filter((h) => isObjectTreeVisible(h.object));

      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (
          (ud?.entityType === "furniture" ||
            ud?.entityType === "frame" ||
            ud?.entityType === "architecture") &&
          typeof ud.entityId === "string"
        ) {
          const targetGroup = findEntityGroup(ud.entityType, ud.entityId);
          if (!targetGroup || !targetGroup.visible) return;

          const currentRoom = roomRef.current;

          if (ud.entityType === "furniture") {
            const furnData = furnitureRef.current.find((f) => f.id === ud.entityId);
            if (!furnData) return;

            dragPlane.set(floorNormal, 0);
            if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

            activeDrag = {
              type: "furniture",
              id: ud.entityId,
              group: targetGroup,
              widthCm: furnData.widthCm,
              depthCm: furnData.depthCm,
              rotationDeg: furnData.rotationDeg,
              lastValidXCm: furnData.xCm,
              lastValidZCm: furnData.zCm,
              offsetX: targetGroup.position.x - hitPoint.x,
              offsetZ: targetGroup.position.z - hitPoint.z,
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              moved: false,
            };
          } else if (ud.entityType === "frame") {
            const frameData = framesRef.current.find((f) => f.id === ud.entityId);
            if (!frameData) return;

            const anchor = getWallMountAnchor(currentRoom, frameData.wall);
            const anchorXM = anchor.anchorXCm * CM_TO_M;
            const anchorZM = anchor.anchorZCm * CM_TO_M;
            wallNormalVec.set(anchor.inwardX, 0, anchor.inwardZ);
            wallPointVec.set(
              anchorXM + anchor.inwardX * 0.002,
              0,
              anchorZM + anchor.inwardZ * 0.002,
            );
            dragPlane.setFromNormalAndCoplanarPoint(wallNormalVec, wallPointVec);

            if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

            const currentAxis =
              (targetGroup.position.x - anchorXM) * anchor.rightX +
              (targetGroup.position.z - anchorZM) * anchor.rightZ;
            const hitAxis =
              (hitPoint.x - anchorXM) * anchor.rightX +
              (hitPoint.z - anchorZM) * anchor.rightZ;
            const { displayWidthCm, displayHeightCm } =
              getEffectiveFrameDimensions(frameData);
            const halfW = displayWidthCm * CM_TO_M * 0.5;
            const halfH = displayHeightCm * CM_TO_M * 0.5;
            const maxAxis = Math.max(0, anchor.spanCm * CM_TO_M * 0.5 - halfW - 0.04);
            const roomH = currentRoom.heightCm * CM_TO_M;

            activeDrag = {
              type: "frame",
              id: ud.entityId,
              wall: frameData.wall,
              anchor,
              group: targetGroup,
              minAxisM: -maxAxis,
              maxAxisM: maxAxis,
              minYM: Math.max(0.45, halfH + 0.14),
              maxYM: Math.max(0.55, roomH - halfH - 0.1),
              inwardOffsetM: 0.002,
              offsetAxis: currentAxis - hitAxis,
              offsetY: targetGroup.position.y - hitPoint.y,
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              moved: false,
            };
          } else {
            const archData = architectureRef.current.find(
              (a) => a.id === ud.entityId,
            );
            if (!archData) return;

            if (archData.placement === "floor") {
              dragPlane.set(floorNormal, 0);
              if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

              activeDrag = {
                type: "architecture",
                placement: "floor",
                id: ud.entityId,
                group: targetGroup,
                widthCm: archData.widthCm,
                depthCm:
                  archData.kind === "round-column"
                    ? archData.widthCm
                    : archData.depthCm,
                rotationDeg:
                  archData.kind === "round-column" ? 0 : archData.rotationDeg,
                isCircle: archData.kind === "round-column",
                lastValidXCm: archData.xCm,
                lastValidZCm: archData.zCm,
                offsetX: targetGroup.position.x - hitPoint.x,
                offsetZ: targetGroup.position.z - hitPoint.z,
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                moved: false,
              };
            } else {
              const wall = archData.wall ?? "north";
              const anchor = getWallMountAnchor(
                currentRoom,
                wall,
                archData.wallIndex,
              );
              const opening = getWallOpeningMetrics(
                archData,
                currentRoom,
                WALL_THICKNESS_M,
              );
              const inwardOffsetM = opening ? 0 : 0.002;
              const anchorXM = anchor.anchorXCm * CM_TO_M;
              const anchorZM = anchor.anchorZCm * CM_TO_M;
              wallNormalVec.set(anchor.inwardX, 0, anchor.inwardZ);
              wallPointVec.set(
                anchorXM + anchor.inwardX * inwardOffsetM,
                0,
                anchorZM + anchor.inwardZ * inwardOffsetM,
              );
              dragPlane.setFromNormalAndCoplanarPoint(wallNormalVec, wallPointVec);

              if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

              const currentAxis =
                (targetGroup.position.x - anchorXM) * anchor.rightX +
                (targetGroup.position.z - anchorZM) * anchor.rightZ;
              const hitAxis =
                (hitPoint.x - anchorXM) * anchor.rightX +
                (hitPoint.z - anchorZM) * anchor.rightZ;
              const spanM = anchor.spanCm * CM_TO_M;
              const halfW = (opening ? opening.widthM : archData.widthCm * CM_TO_M) * 0.5;
              const halfH = (opening ? opening.heightM : archData.heightCm * CM_TO_M) * 0.5;
              const roomH = currentRoom.heightCm * CM_TO_M;
              const minAxisM = opening
                ? opening.minCenterS - spanM * 0.5
                : -Math.max(0, spanM * 0.5 - halfW - 0.04);
              const maxAxisM = opening
                ? opening.maxCenterS - spanM * 0.5
                : Math.max(0, spanM * 0.5 - halfW - 0.04);

              activeDrag = {
                type: "architecture",
                placement: "wall",
                lockY:
                  archData.kind === "door" || archData.kind === "french-window",
                id: ud.entityId,
                wall,
                anchor,
                group: targetGroup,
                minAxisM,
                maxAxisM,
                minYM: opening ? halfH + 0.05 : Math.max(0.16, halfH + 0.06),
                maxYM: Math.max(0.25, roomH - halfH - 0.04),
                inwardOffsetM,
                offsetAxis: currentAxis - hitAxis,
                offsetY: targetGroup.position.y - hitPoint.y,
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                moved: false,
              };
            }
          }

          emptyDownPos = null;
          goalPos = null;
          goalTarget = null;
          controls.enabled = false;
          e.stopImmediatePropagation();
          try {
            renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            // Ignore pointer capture errors on synthetic events
          }
          renderer.domElement.style.cursor = "grabbing";
          return;
        }
      }

      emptyDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activeDrag && activeDrag.pointerId === e.pointerId) {
        const threshold = e.pointerType === "touch" ? 7 : 3;
        if (
          !activeDrag.moved &&
          Math.hypot(
            e.clientX - activeDrag.startClientX,
            e.clientY - activeDrag.startClientY,
          ) > threshold
        ) {
          activeDrag.moved = true;
        }

        if (!activeDrag.moved) return;

        setPointerFromEvent(e);
        raycaster.setFromCamera(pointer, camera);
        if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

        const currentRoom = roomRef.current;

        if (
          activeDrag.type === "furniture" ||
          (activeDrag.type === "architecture" &&
            activeDrag.placement === "floor")
        ) {
          const isFloorArch = activeDrag.type === "architecture";
          const wallClearanceCm = isFloorArch ? 1 : 2;
          const blockingObstacles: OrientedBox2D[] = isFloorArch
            ? [
                ...getFloorArchObstacles(architectureRef.current, activeDrag.id),
                ...furnitureRef.current.map<OrientedBox2D>((f) => ({
                  xCm: f.xCm,
                  zCm: f.zCm,
                  widthCm: f.widthCm,
                  depthCm: f.depthCm,
                  rotationDeg: f.rotationDeg,
                })),
              ]
            : getFloorArchObstacles(architectureRef.current);
          const rawXCm = (hitPoint.x + activeDrag.offsetX) / CM_TO_M;
          const rawZCm = (hitPoint.z + activeDrag.offsetZ) / CM_TO_M;
          const clamped = clampOrientedBoxToRoomCm(
            {
              xCm: rawXCm,
              zCm: rawZCm,
              widthCm: activeDrag.widthCm,
              depthCm: activeDrag.depthCm,
              rotationDeg: activeDrag.rotationDeg,
              isCircle:
                activeDrag.type === "architecture"
                  ? activeDrag.isCircle
                  : false,
            },
            currentRoom,
            wallClearanceCm,
            { xCm: activeDrag.lastValidXCm, zCm: activeDrag.lastValidZCm },
            blockingObstacles,
            2,
          );
          activeDrag.lastValidXCm = clamped.xCm;
          activeDrag.lastValidZCm = clamped.zCm;
          activeDrag.group.position.x = clamped.xCm * CM_TO_M;
          activeDrag.group.position.z = clamped.zCm * CM_TO_M;
          if (activeDrag.type === "furniture") {
            syncDoorSwingConflicts({
              id: activeDrag.id,
              xCm: clamped.xCm,
              zCm: clamped.zCm,
            });
          } else {
            syncDoorSwingConflicts();
          }
        } else {
          const { anchor } = activeDrag;
          const anchorXM = anchor.anchorXCm * CM_TO_M;
          const anchorZM = anchor.anchorZCm * CM_TO_M;
          const hitAxis =
            (hitPoint.x - anchorXM) * anchor.rightX +
            (hitPoint.z - anchorZM) * anchor.rightZ;
          const nextAxis = THREE.MathUtils.clamp(
            hitAxis + activeDrag.offsetAxis,
            activeDrag.minAxisM,
            activeDrag.maxAxisM,
          );

          activeDrag.group.position.x =
            anchorXM +
            anchor.rightX * nextAxis +
            anchor.inwardX * activeDrag.inwardOffsetM;
          activeDrag.group.position.z =
            anchorZM +
            anchor.rightZ * nextAxis +
            anchor.inwardZ * activeDrag.inwardOffsetM;

          const lockY =
            activeDrag.type === "architecture" ? activeDrag.lockY : false;
          if (!lockY) {
            const nextY = THREE.MathUtils.clamp(
              hitPoint.y + activeDrag.offsetY,
              activeDrag.minYM,
              activeDrag.maxYM,
            );
            activeDrag.group.position.y = nextY;
          }
          if (activeDrag.type === "architecture") {
            syncDoorSwingConflicts(undefined, {
              id: activeDrag.id,
              offsetXCm: nextAxis / CM_TO_M,
            });
          }
        }

        requestRender();
        return;
      }

      // Throttled hover cursor feedback over visible draggable items
      const now = performance.now();
      if (now - lastHoverCheck < 60) return;
      lastHoverCheck = now;

      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster
        .intersectObjects(entitiesGroup.children, true)
        .filter((h) => isObjectTreeVisible(h.object));
      renderer.domElement.style.cursor = hits.length > 0 ? "grab" : "default";
    };

    const finishDrag = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);

      if (activeDrag && activeDrag.pointerId === e.pointerId) {
        const finished = activeDrag;
        activeDrag = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = "grab";
        try {
          if (renderer.domElement.hasPointerCapture(finished.pointerId)) {
            renderer.domElement.releasePointerCapture(finished.pointerId);
          }
        } catch {
          // Ignore
        }

        onSelectRef.current({ type: finished.type, id: finished.id });

        if (finished.moved) {
          if (finished.type === "furniture") {
            const xCm = Math.round(finished.group.position.x / CM_TO_M);
            const zCm = Math.round(finished.group.position.z / CM_TO_M);
            onMoveFurnitureRef.current(finished.id, xCm, zCm);
          } else if (finished.type === "architecture" && finished.placement === "floor") {
            const xCm = Math.round(finished.group.position.x / CM_TO_M);
            const zCm = Math.round(finished.group.position.z / CM_TO_M);
            onMoveArchitectureRef.current(finished.id, { xCm, zCm });
          } else {
            const { anchor } = finished;
            const rawAxis =
              (finished.group.position.x - anchor.anchorXCm * CM_TO_M) *
                anchor.rightX +
              (finished.group.position.z - anchor.anchorZCm * CM_TO_M) *
                anchor.rightZ;
            const offsetXCm = Math.round(rawAxis / CM_TO_M);
            const centerYCm = Math.round(finished.group.position.y / CM_TO_M);
            if (finished.type === "frame") {
              onMoveFrameRef.current(finished.id, offsetXCm, centerYCm);
            } else {
              onMoveArchitectureRef.current(
                finished.id,
                finished.lockY ? { offsetXCm } : { offsetXCm, centerYCm },
              );
            }
          }
        }
        return;
      }

      if (emptyDownPos) {
        const dx = e.clientX - emptyDownPos.x;
        const dy = e.clientY - emptyDownPos.y;
        emptyDownPos = null;
        if (Math.hypot(dx, dy) <= 6) {
          onSelectRef.current(null);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown, true);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", finishDrag);
    renderer.domElement.addEventListener("pointercancel", finishDrag);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError("El contexto WebGL se ha interrumpido.");
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const handleResize = () => {
      if (!container) return;
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      roomGroup,
      doorSwingGroup,
      entitiesGroup,
      hemiLight,
      keyLight,
      fillLight,
      isSoftwareGl,
      maxAnisotropy,
      requestRender,
      setCameraGoal,
      syncDoorSwingConflicts,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("change", onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener(
        "pointerdown",
        onPointerDown,
        true,
      );
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", finishDrag);
      renderer.domElement.removeEventListener("pointercancel", finishDrag);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener(
        "webglcontextrestored",
        onContextRestored,
      );
      disposeObjectTree(roomGroup);
      disposeObjectTree(doorSwingGroup);
      disposeObjectTree(entitiesGroup);
      doorSwingsRef.current = [];
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild room architecture whenever room dimensions, wall paint, eye-level guide, or AR mode changes
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx) return;

    const {
      scene,
      renderer,
      roomGroup,
      hemiLight,
      keyLight,
      fillLight,
      maxAnisotropy,
      requestRender,
    } = ctx;

    disposeObjectTree(roomGroup);
    roomGroup.clear();

    // Apply room lighting preset
    if (room.lightingPreset === "warm") {
      hemiLight.color.setHex(0xfff2df);
      hemiLight.groundColor.setHex(0xd6c2a8);
      hemiLight.intensity = 0.88;
      keyLight.color.setHex(0xffdfba);
      keyLight.intensity = 1.65;
      fillLight.color.setHex(0xf3dec4);
      fillLight.intensity = 0.46;
      renderer.toneMappingExposure = 1.06;
    } else if (room.lightingPreset === "evening") {
      hemiLight.color.setHex(0xbcc9db);
      hemiLight.groundColor.setHex(0x918372);
      hemiLight.intensity = 0.62;
      keyLight.color.setHex(0xffd2a1);
      keyLight.intensity = 1.15;
      fillLight.color.setHex(0x9fb5d1);
      fillLight.intensity = 0.36;
      renderer.toneMappingExposure = 0.96;
    } else {
      hemiLight.color.setHex(0xeaf0f6);
      hemiLight.groundColor.setHex(0xd8cbb8);
      hemiLight.intensity = 0.92;
      keyLight.color.setHex(0xfff4e4);
      keyLight.intensity = 1.55;
      fillLight.color.setHex(0xdfe8f2);
      fillLight.intensity = 0.48;
      renderer.toneMappingExposure = 1.08;
    }

    if (arMode) {
      wallCutawayRef.current.entries = [];
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      requestRender();
      return;
    }

    const bgHex =
      room.lightingPreset === "evening"
        ? 0xd6d5d2
        : room.lightingPreset === "warm"
          ? 0xf1ece3
          : 0xefede8;
    scene.background = new THREE.Color(bgHex);
    renderer.setClearColor(bgHex, 1);

    const rh = room.heightCm * CM_TO_M;
    const wallT = WALL_THICKNESS_M;
    const floorPolygon = getRoomFloorPolygonCm(room);
    const wallSegments = getRoomWallSegments(room);

    // Precompute carved openings per wall segment for doors, windows, and french windows
    const openingsByWallIndex = new Map<number, WallOpeningMetrics[]>();
    for (const el of architecture) {
      if (!isRecessedWallOpening(el)) continue;
      const metrics = getWallOpeningMetrics(el, room, wallT);
      if (!metrics) continue;
      const list = openingsByWallIndex.get(metrics.segmentIndex) ?? [];
      list.push(metrics);
      openingsByWallIndex.set(metrics.segmentIndex, list);
    }

    // Helper: compute solid vertical sub-intervals of [0, maxH] after subtracting overlapping openings
    const subtractVerticalHoles = (
      maxH: number,
      holes: Array<[number, number]>,
    ): Array<[number, number]> => {
      if (holes.length === 0) return [[0, maxH]];
      const sorted = holes
        .map(([a, b]): [number, number] => [Math.max(0, a), Math.min(maxH, b)])
        .filter(([a, b]) => b - a > 0.005)
        .sort((x, y) => x[0] - y[0]);
      if (sorted.length === 0) return [[0, maxH]];
      const merged: Array<[number, number]> = [sorted[0]];
      for (let k = 1; k < sorted.length; k++) {
        const prev = merged[merged.length - 1];
        const curr = sorted[k];
        if (curr[0] <= prev[1] + 0.002) {
          prev[1] = Math.max(prev[1], curr[1]);
        } else {
          merged.push(curr);
        }
      }
      const solids: Array<[number, number]> = [];
      let cursor = 0;
      for (const [h0, h1] of merged) {
        if (h0 - cursor > 0.005) solids.push([cursor, h0]);
        cursor = Math.max(cursor, h1);
      }
      if (maxH - cursor > 0.005) solids.push([cursor, maxH]);
      return solids;
    };

    // Extruded oak plank floor matching any rectangular, L-shaped, chamfered, or custom polygon
    const floorTex = createOakFloorTexture(room.floorTone, maxAnisotropy);
    floorTex.repeat.set(0.75, 0.75);
    const floorTopMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.68,
      metalness: 0.02,
    });
    const floorEdgeMat = new THREE.MeshStandardMaterial({
      color:
        room.floorTone === "ash-grey"
          ? 0x9f9b93
          : room.floorTone === "oak-light"
            ? 0xc6b497
            : 0xab8c64,
      roughness: 0.75,
      metalness: 0.02,
    });

    const floorShape = new THREE.Shape();
    floorPolygon.forEach((pt, idx) => {
      const sx = pt.xCm * CM_TO_M;
      const sy = -pt.zCm * CM_TO_M;
      if (idx === 0) floorShape.moveTo(sx, sy);
      else floorShape.lineTo(sx, sy);
    });
    floorShape.closePath();

    const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
      depth: 0.06,
      bevelEnabled: false,
    });
    floorGeo.rotateX(-Math.PI / 2);
    floorGeo.translate(0, -0.06, 0);

    const floorMesh = new THREE.Mesh(floorGeo, [floorTopMat, floorEdgeMat]);
    floorMesh.receiveShadow = true;
    roomGroup.add(floorMesh);

    // Complete 4-wall architectural enclosure with smart 360° camera-aware cutaway
    const wallMaterials: Record<WallId, THREE.MeshStandardMaterial> = {
      north: new THREE.MeshStandardMaterial({
        color: new THREE.Color(room.wallColors.north ?? "#f3f1eb"),
        roughness: 0.9,
        metalness: 0.0,
      }),
      south: new THREE.MeshStandardMaterial({
        color: new THREE.Color(room.wallColors.south ?? "#f3f1eb"),
        roughness: 0.9,
        metalness: 0.0,
      }),
      west: new THREE.MeshStandardMaterial({
        color: new THREE.Color(room.wallColors.west ?? "#f3f1eb"),
        roughness: 0.9,
        metalness: 0.0,
      }),
      east: new THREE.MeshStandardMaterial({
        color: new THREE.Color(room.wallColors.east ?? "#f3f1eb"),
        roughness: 0.9,
        metalness: 0.0,
      }),
    };

    const cutCapMat = new THREE.MeshStandardMaterial({
      color: 0xd4cec2,
      roughness: 0.85,
      metalness: 0.0,
    });

    const baseboardMat =
      room.baseboardStyle === "none"
        ? null
        : room.baseboardStyle === "oak"
          ? new THREE.MeshStandardMaterial({ color: 0xb99467, roughness: 0.65 })
          : new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.55 });
    const bbH = 0.095;
    const bbD = 0.016;
    const cutH = 0.22;

    const matchingGuideSeg = room.showEyeLevelGuide
      ? wallSegments
          .filter((s) => s.colorWallId === activeWall && s.lengthCm > 24)
          .sort((a, b) => b.lengthCm - a.lengthCm)[0]
      : undefined;

    const createMiteredPrismGeometry = (
      ptsXZ: Array<{ x: number; z: number }>,
      heightM: number,
      yOffsetM = 0,
    ): THREE.ExtrudeGeometry => {
      // Ensure counter-clockwise winding in (x, -z) shape coordinates so normals always point outward
      let area2 = 0;
      for (let i = 0; i < ptsXZ.length; i++) {
        const a = ptsXZ[i];
        const b = ptsXZ[(i + 1) % ptsXZ.length];
        area2 += a.x * -b.z - b.x * -a.z;
      }
      const ordered = area2 < 0 ? [...ptsXZ].reverse() : ptsXZ;

      const shape = new THREE.Shape();
      ordered.forEach((pt, idx) => {
        if (idx === 0) shape.moveTo(pt.x, -pt.z);
        else shape.lineTo(pt.x, -pt.z);
      });
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: heightM,
        bevelEnabled: false,
      });
      geo.rotateX(-Math.PI / 2);
      if (yOffsetM !== 0) {
        geo.translate(0, yOffsetM, 0);
      }
      return geo;
    };

    // Precompute exact mitered corner vertices so convex (90°) and concave (270° L-room)
    // walls and baseboards meet cleanly on a 45° seam with zero overlap or inward protrusion.
    const segCount = wallSegments.length;
    const innerCornersM = wallSegments.map((seg) => ({
      x: seg.a.xCm * CM_TO_M,
      z: seg.a.zCm * CM_TO_M,
    }));
    const outerCornersM: Array<{ x: number; z: number }> = [];
    const baseboardCornersM: Array<{ x: number; z: number }> = [];

    for (let i = 0; i < segCount; i++) {
      const prev = wallSegments[(i - 1 + segCount) % segCount];
      const curr = wallSegments[i];
      const p = innerCornersM[i];
      const bx = prev.outwardX + curr.outwardX;
      const bz = prev.outwardZ + curr.outwardZ;
      const denom = Math.max(
        0.25,
        1 + prev.outwardX * curr.outwardX + prev.outwardZ * curr.outwardZ,
      );
      const wallMiterScale = Math.min(wallT / denom, wallT * 3);
      const bbMiterScale = Math.min(bbD / denom, bbD * 3);

      outerCornersM.push({
        x: p.x + bx * wallMiterScale,
        z: p.z + bz * wallMiterScale,
      });
      baseboardCornersM.push({
        x: p.x - bx * bbMiterScale,
        z: p.z - bz * bbMiterScale,
      });
    }

    const nextCutawayEntries: WallCutawayEntry[] = [];

    for (let i = 0; i < segCount; i++) {
      const seg = wallSegments[i];
      const nextIdx = (i + 1) % segCount;
      const pA = innerCornersM[i];
      const pB = innerCornersM[nextIdx];
      const qA = outerCornersM[i];
      const qB = outerCornersM[nextIdx];
      const iA = baseboardCornersM[i];
      const iB = baseboardCornersM[nextIdx];
      const mx = (pA.x + pB.x) * 0.5;
      const mz = (pA.z + pB.z) * 0.5;
      const wallMat = wallMaterials[seg.colorWallId];
      const segLenM = seg.lengthCm * CM_TO_M;
      const segOpenings = openingsByWallIndex.get(seg.index) ?? [];

      // Elementary horizontal strips along s ∈ [0, segLenM] so corner miters stay intact
      // while doors & windows carve clean, watertight architectural openings through the wall.
      const rawBreaks = [0, segLenM];
      for (const op of segOpenings) {
        rawBreaks.push(op.s0, op.s1);
      }
      rawBreaks.sort((a, b) => a - b);
      const breaks: number[] = [];
      for (const s of rawBreaks) {
        if (breaks.length === 0 || s - breaks[breaks.length - 1] > 0.005) {
          breaks.push(s);
        }
      }
      if (breaks.length >= 2) {
        breaks[0] = 0;
        breaks[breaks.length - 1] = segLenM;
      }

      const innerPtAt = (s: number) =>
        s <= 0.001
          ? pA
          : s >= segLenM - 0.001
            ? pB
            : { x: pA.x + seg.tx * s, z: pA.z + seg.tz * s };

      const outerPtAt = (s: number) =>
        s <= 0.001
          ? qA
          : s >= segLenM - 0.001
            ? qB
            : {
                x: pA.x + seg.tx * s + seg.outwardX * wallT,
                z: pA.z + seg.tz * s + seg.outwardZ * wallT,
              };

      const bbPtAt = (s: number) =>
        s <= 0.001
          ? iA
          : s >= segLenM - 0.001
            ? iB
            : {
                x: pA.x + seg.tx * s + seg.inwardX * bbD,
                z: pA.z + seg.tz * s + seg.inwardZ * bbD,
              };

      // Full-height mitered wall group (perforated around doors/windows)
      const fullGroup = new THREE.Group();
      // Crisp 22 cm mitered architectural cutaway stub (also broken cleanly at doorways)
      const cutawayGroup = new THREE.Group();
      cutawayGroup.visible = false;

      for (let bIdx = 0; bIdx < breaks.length - 1; bIdx++) {
        const sa = breaks[bIdx];
        const sb = breaks[bIdx + 1];
        if (sb - sa <= 0.005) continue;
        const sMid = (sa + sb) * 0.5;

        const stripWallQuad = [
          innerPtAt(sa),
          innerPtAt(sb),
          outerPtAt(sb),
          outerPtAt(sa),
        ];
        const stripBbQuad = [
          innerPtAt(sa),
          bbPtAt(sa),
          bbPtAt(sb),
          innerPtAt(sb),
        ];

        const activeHoles: Array<[number, number]> = [];
        for (const op of segOpenings) {
          if (sMid > op.s0 && sMid < op.s1) {
            activeHoles.push([op.y0, op.y1]);
          }
        }

        // Solid wall intervals for full wall height [0, rh]
        const fullSolids = subtractVerticalHoles(rh, activeHoles);
        for (const [y0, y1] of fullSolids) {
          const wallPiece = new THREE.Mesh(
            createMiteredPrismGeometry(stripWallQuad, y1 - y0, y0),
            wallMat,
          );
          wallPiece.receiveShadow = true;
          fullGroup.add(wallPiece);
        }

        // Baseboard only where no opening cuts through floor level [0, bbH]
        if (baseboardMat) {
          const bbSolids = subtractVerticalHoles(bbH, activeHoles);
          for (const [y0, y1] of bbSolids) {
            const bbPiece = new THREE.Mesh(
              createMiteredPrismGeometry(stripBbQuad, y1 - y0, y0),
              baseboardMat,
            );
            fullGroup.add(bbPiece);

            const bbStubPiece = new THREE.Mesh(
              createMiteredPrismGeometry(stripBbQuad, y1 - y0, y0),
              baseboardMat,
            );
            cutawayGroup.add(bbStubPiece);
          }
        }

        // Cutaway stub intervals for [0, cutH]
        const cutSolids = subtractVerticalHoles(cutH, activeHoles);
        for (const [y0, y1] of cutSolids) {
          const stubPiece = new THREE.Mesh(
            createMiteredPrismGeometry(stripWallQuad, y1 - y0, y0),
            wallMat,
          );
          stubPiece.receiveShadow = true;
          cutawayGroup.add(stubPiece);

          if (Math.abs(y1 - cutH) < 0.005) {
            const capPiece = new THREE.Mesh(
              createMiteredPrismGeometry(stripWallQuad, 0.012, cutH),
              cutCapMat,
            );
            cutawayGroup.add(capPiece);
          }
        }
      }

      // Architectural 145 cm eye-level museum guide line attached to active full wall
      if (matchingGuideSeg === seg) {
        const guideY = 1.45;
        const lineMat = new THREE.LineDashedMaterial({
          color: 0x9c8b75,
          dashSize: 0.09,
          gapSize: 0.06,
          transparent: true,
          opacity: 0.72,
        });
        const inset = 0.08;
        const gA = new THREE.Vector3(
          pA.x + seg.tx * inset + seg.inwardX * 0.008,
          guideY,
          pA.z + seg.tz * inset + seg.inwardZ * 0.008,
        );
        const gB = new THREE.Vector3(
          pB.x - seg.tx * inset + seg.inwardX * 0.008,
          guideY,
          pB.z - seg.tz * inset + seg.inwardZ * 0.008,
        );

        const geo = new THREE.BufferGeometry().setFromPoints([gA, gB]);
        const line = new THREE.Line(geo, lineMat);
        line.computeLineDistances();
        fullGroup.add(line);
      }

      // Visual 3D indicator on the active target wall when choosing where to place architecture
      if (
        typeof highlightedWallIndex === "number" &&
        highlightedWallIndex === seg.index
      ) {
        const railMat = new THREE.MeshBasicMaterial({
          color: 0xb45309,
          transparent: true,
          opacity: 0.85,
        });
        const railGeo = new THREE.BoxGeometry(Math.max(0.05, segLenM), 0.028, 0.014);
        const rotY = Math.atan2(seg.inwardX, seg.inwardZ);

        const fullRail = new THREE.Mesh(railGeo, railMat);
        fullRail.position.set(
          mx + seg.inwardX * 0.012,
          0.016,
          mz + seg.inwardZ * 0.012,
        );
        fullRail.rotation.y = rotY;
        fullGroup.add(fullRail);

        const topRail = new THREE.Mesh(railGeo.clone(), railMat);
        topRail.position.set(
          mx + seg.inwardX * 0.012,
          rh - 0.02,
          mz + seg.inwardZ * 0.012,
        );
        topRail.rotation.y = rotY;
        fullGroup.add(topRail);

        const stubRail = new THREE.Mesh(railGeo.clone(), railMat);
        stubRail.position.set(
          mx + seg.inwardX * 0.012,
          cutH + 0.018,
          mz + seg.inwardZ * 0.012,
        );
        stubRail.rotation.y = rotY;
        cutawayGroup.add(stubRail);
      }

      roomGroup.add(fullGroup, cutawayGroup);
      nextCutawayEntries.push({
        fullGroup,
        cutawayGroup,
        centerX: mx,
        centerZ: mz,
        outwardX: seg.outwardX,
        outwardZ: seg.outwardZ,
        wallId: seg.colorWallId,
        wallIndex: seg.index,
      });
    }

    const polyBounds = computePolygonBoundsCm(floorPolygon);
    wallCutawayRef.current = {
      entries: nextCutawayEntries,
      roomHeightM: rh,
      centerX: ((polyBounds.minX + polyBounds.maxX) * 0.5) * CM_TO_M,
      centerZ: ((polyBounds.minZ + polyBounds.maxZ) * 0.5) * CM_TO_M,
      maxSpanM: Math.max(polyBounds.widthCm, polyBounds.depthCm) * CM_TO_M,
    };

    requestRender();
  }, [room, architecture, activeWall, highlightedWallIndex, arMode]);

  // Rebuild furniture, wall frames & architectural elements whenever scene items or selection change
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx) return;

    const {
      doorSwingGroup,
      entitiesGroup,
      maxAnisotropy,
      requestRender,
      syncDoorSwingConflicts,
    } = ctx;
    disposeObjectTree(entitiesGroup);
    entitiesGroup.clear();
    disposeObjectTree(doorSwingGroup);
    doorSwingGroup.clear();
    const nextDoorSwings: DoorSwingVisualEntry[] = [];

    for (const item of furniture) {
      const isSel =
        selectedEntity?.type === "furniture" && selectedEntity.id === item.id;
      entitiesGroup.add(buildFurnitureGroup(item, isSel, maxAnisotropy));
    }

    for (const frame of frames) {
      const isSel =
        selectedEntity?.type === "frame" && selectedEntity.id === frame.id;
      entitiesGroup.add(
        buildWallFrameGroup(frame, room, isSel, maxAnisotropy),
      );
    }

    for (const el of architecture) {
      const isSel =
        selectedEntity?.type === "architecture" && selectedEntity.id === el.id;
      entitiesGroup.add(buildArchitectureGroup(el, room, isSel));
      if (el.placement === "wall" && el.kind === "door") {
        const swingVisual = buildDoorSwingVisual(el, room);
        if (swingVisual) {
          doorSwingGroup.add(swingVisual.group);
          nextDoorSwings.push(swingVisual);
        }
      }
    }

    doorSwingsRef.current = nextDoorSwings;
    syncDoorSwingConflicts();
    requestRender();
  }, [furniture, frames, architecture, room, selectedEntity]);

  // Smooth camera choreography when camera preset changes
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx) return;

    const currentRoom = roomRef.current;
    const bounds = computePolygonBoundsCm(getRoomFloorPolygonCm(currentRoom));
    const rw = bounds.widthCm * CM_TO_M;
    const rd = bounds.depthCm * CM_TO_M;
    const cx = ((bounds.minX + bounds.maxX) * 0.5) * CM_TO_M;
    const cz = ((bounds.minZ + bounds.maxZ) * 0.5) * CM_TO_M;

    // Pull camera back proportionally on narrow portrait mobile screens so the entire room fits nicely
    const aspect = ctx.camera.aspect || 1;
    const portraitZoomOut =
      aspect < 0.85 ? Math.min(1.65, 0.92 / Math.max(0.42, aspect)) : 1;

    if (cameraPreset === "perspective") {
      ctx.setCameraGoal(
        new THREE.Vector3(
          cx + rw * 0.36 * portraitZoomOut,
          2.25 * Math.sqrt(portraitZoomOut),
          cz + rd * 0.96 * portraitZoomOut,
        ),
        new THREE.Vector3(cx, 1.05, cz - rd * 0.14),
      );
    } else if (cameraPreset === "wall-north") {
      ctx.setCameraGoal(
        new THREE.Vector3(cx, 1.48, cz + rd * 0.62 * portraitZoomOut),
        new THREE.Vector3(cx, 1.42, bounds.minZ * CM_TO_M),
      );
    } else if (cameraPreset === "wall-south") {
      ctx.setCameraGoal(
        new THREE.Vector3(cx, 1.48, cz - rd * 0.62 * portraitZoomOut),
        new THREE.Vector3(cx, 1.42, bounds.maxZ * CM_TO_M),
      );
    } else if (cameraPreset === "wall-west") {
      ctx.setCameraGoal(
        new THREE.Vector3(cx + rw * 0.56 * portraitZoomOut, 1.48, cz),
        new THREE.Vector3(bounds.minX * CM_TO_M, 1.42, cz),
      );
    } else if (cameraPreset === "wall-east") {
      ctx.setCameraGoal(
        new THREE.Vector3(cx - rw * 0.56 * portraitZoomOut, 1.48, cz),
        new THREE.Vector3(bounds.maxX * CM_TO_M, 1.42, cz),
      );
    } else if (cameraPreset === "top") {
      const topHeight =
        Math.max(5.5, Math.max(rw, rd) * 1.45) * portraitZoomOut;
      ctx.setCameraGoal(
        new THREE.Vector3(cx, topHeight, cz + 0.25),
        new THREE.Vector3(cx, 0, cz - 0.1),
      );
    }
  }, [cameraPreset, room.widthCm, room.depthCm, room.shapeType]);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#efede8] text-[#2a2824] p-8">
        <div className="max-w-md border border-[#d6d0c4] bg-white p-6">
          <h2 className="text-base font-semibold mb-2">Visor 3D no disponible</h2>
          <p className="text-sm text-[#5f5a51]">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative select-none touch-none cursor-grab active:cursor-grabbing"
      aria-label="Visor 3D de Nordik Studio AR"
    />
  );
}
