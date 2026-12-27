import * as THREE from "three";
import { FRAME_FINISHES, getEffectiveFrameDimensions } from "../data/standards";
import type {
  ArchitecturalElement,
  FurnitureItem,
  RoomConfig,
  WallFrameItem,
} from "../types/studio";
import {
  getWallMountAnchor,
  resolveWallSegmentIndex,
} from "../utils/roomGeometry";
import { createArtworkTexture, createWoolRugTexture } from "./proceduralTextures";

const CM_TO_M = 0.01;

function addContactShadow(
  group: THREE.Group,
  widthM: number,
  depthM: number,
  opacity = 0.22,
) {
  const geo = new THREE.PlaneGeometry(widthM * 1.08, depthM * 1.08);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x1a1815,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  group.add(shadow);
}

export function buildFurnitureGroup(
  item: FurnitureItem,
  isSelected: boolean,
  maxAnisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { entityType: "furniture", entityId: item.id };

  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(item.colorHex),
    roughness: item.category === "sofa" || item.category === "chair" ? 0.88 : 0.62,
    metalness: 0.04,
  });
  const oakLegMat = new THREE.MeshStandardMaterial({
    color: 0xb99467,
    roughness: 0.6,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc5a86b,
    roughness: 0.24,
    metalness: 0.88,
  });

  if (item.category === "rug") {
    const tex = createWoolRugTexture(item.colorHex, maxAnisotropy);
    const rugMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.96,
      metalness: 0.0,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.016, d), rugMat);
    base.position.y = 0.008;
    base.receiveShadow = true;
    group.add(base);

    // Subtle woven end trim strips
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xc8beab,
      roughness: 0.95,
    });
    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, d * 0.98), trimMat);
    trimL.position.set(-w / 2 - 0.015, 0.006, 0);
    const trimR = trimL.clone();
    trimR.position.x = w / 2 + 0.015;
    group.add(trimL, trimR);
  } else if (item.category === "sofa") {
    addContactShadow(group, w, d, 0.24);
    const legH = 0.14;
    const baseH = 0.16;
    const seatH = 0.16;

    // 4 tapered oak legs
    const legGeo = new THREE.CylinderGeometry(0.022, 0.014, legH, 12);
    const legOffsets: Array<[number, number]> = [
      [-w / 2 + 0.12, -d / 2 + 0.12],
      [w / 2 - 0.12, -d / 2 + 0.12],
      [-w / 2 + 0.12, d / 2 - 0.12],
      [w / 2 - 0.12, d / 2 - 0.12],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, oakLegMat);
      leg.position.set(lx, legH / 2, lz);
      leg.castShadow = true;
      group.add(leg);
    }

    // Upholstered base deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, baseH, d), primaryMat);
    deck.position.y = legH + baseH / 2;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // 3 individual seat cushions
    const cushionMat = primaryMat.clone();
    cushionMat.color.offsetHSL(0, 0, 0.03);
    const numCushions = w > 1.5 ? 3 : 2;
    const cw = (w - 0.24) / numCushions - 0.02;
    for (let i = 0; i < numCushions; i++) {
      const cx = -w / 2 + 0.12 + cw / 2 + i * (cw + 0.02);
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(cw, seatH, d * 0.78),
        cushionMat,
      );
      seat.position.set(cx, legH + baseH + seatH / 2, 0.06);
      seat.castShadow = true;
      seat.receiveShadow = true;
      group.add(seat);

      const backCushion = new THREE.Mesh(
        new THREE.BoxGeometry(cw * 0.96, h * 0.42, 0.17),
        cushionMat,
      );
      backCushion.position.set(cx, legH + baseH + seatH + h * 0.16, -d / 2 + 0.21);
      backCushion.rotation.x = -0.14;
      backCushion.castShadow = true;
      group.add(backCushion);
    }

    // Backrest frame + left/right slim Scandinavian armrests
    const backrest = new THREE.Mesh(
      new THREE.BoxGeometry(w, h - legH - baseH, 0.14),
      primaryMat,
    );
    backrest.position.set(0, legH + baseH + (h - legH - baseH) / 2, -d / 2 + 0.07);
    backrest.castShadow = true;
    group.add(backrest);

    const armGeo = new THREE.BoxGeometry(0.11, h * 0.52, d * 0.96);
    const armL = new THREE.Mesh(armGeo, primaryMat);
    armL.position.set(-w / 2 + 0.055, legH + baseH + h * 0.14, 0);
    armL.castShadow = true;
    const armR = armL.clone();
    armR.position.x = w / 2 - 0.055;
    group.add(armL, armR);

    // Accent throw pillow
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0x9b775d,
      roughness: 0.92,
    });
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.11), pillowMat);
    pillow.position.set(-w / 2 + 0.34, legH + baseH + seatH + 0.17, -d / 2 + 0.34);
    pillow.rotation.set(-0.18, 0.26, 0.06);
    pillow.castShadow = true;
    group.add(pillow);
  } else if (item.category === "table") {
    addContactShadow(group, w, d, 0.18);
    const topThick = 0.042;
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, topThick, d), primaryMat);
    top.position.y = h - topThick / 2;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    // Recessed under-apron
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.86, 0.045, d * 0.82),
      oakLegMat,
    );
    apron.position.y = h - topThick - 0.022;
    group.add(apron);

    // 4 splayed tapered legs
    const legH = h - topThick;
    const legGeo = new THREE.CylinderGeometry(0.024, 0.014, legH, 12);
    const offsets: Array<[number, number, number, number]> = [
      [-w * 0.4, -d * 0.38, 0.06, -0.06],
      [w * 0.4, -d * 0.38, 0.06, 0.06],
      [-w * 0.4, d * 0.38, -0.06, -0.06],
      [w * 0.4, d * 0.38, -0.06, 0.06],
    ];
    for (const [lx, lz, rx, rz] of offsets) {
      const leg = new THREE.Mesh(legGeo, oakLegMat);
      leg.position.set(lx, legH / 2, lz);
      leg.rotation.set(rx, 0, rz);
      leg.castShadow = true;
      group.add(leg);
    }

    // Minimalist ceramic coffee bowl accent
    const bowlMat = new THREE.MeshStandardMaterial({
      color: 0xeae5db,
      roughness: 0.35,
    });
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.075, 0.06, 20),
      bowlMat,
    );
    bowl.position.set(w * 0.14, h + 0.03, -d * 0.06);
    bowl.castShadow = true;
    group.add(bowl);
  } else if (item.category === "sideboard") {
    addContactShadow(group, w, d, 0.22);
    const legH = 0.18;
    const bodyH = h - legH;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
    body.position.y = legH + bodyH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 3 door panels + brushed brass handles
    const doors = 3;
    const doorW = (w - 0.06) / doors - 0.015;
    const doorMat = primaryMat.clone();
    doorMat.color.offsetHSL(0, 0, -0.025);
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + 0.03 + doorW / 2 + i * (doorW + 0.015);
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(doorW, bodyH - 0.06, 0.022),
        doorMat,
      );
      door.position.set(dx, legH + bodyH / 2, d / 2 + 0.008);
      group.add(door);

      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, 0.08, 10),
        brassMat,
      );
      handle.position.set(dx + doorW * 0.34, legH + bodyH * 0.65, d / 2 + 0.028);
      group.add(handle);
    }

    // 4 oak legs
    const legGeo = new THREE.CylinderGeometry(0.02, 0.013, legH, 10);
    for (const lx of [-w / 2 + 0.1, w / 2 - 0.1]) {
      for (const lz of [-d / 2 + 0.08, d / 2 - 0.08]) {
        const leg = new THREE.Mesh(legGeo, oakLegMat);
        leg.position.set(lx, legH / 2, lz);
        leg.castShadow = true;
        group.add(leg);
      }
    }
  } else if (item.category === "bookshelf") {
    addContactShadow(group, w, d, 0.22);
    const boardT = 0.024;
    const shelfCount = Math.max(3, Math.min(6, Math.round(h / 0.36)));

    // Left & right side panels + slim back panel
    const sideGeo = new THREE.BoxGeometry(boardT, h, d);
    const leftSide = new THREE.Mesh(sideGeo, primaryMat);
    leftSide.position.set(-w / 2 + boardT / 2, h / 2, 0);
    leftSide.castShadow = true;
    leftSide.receiveShadow = true;
    const rightSide = leftSide.clone();
    rightSide.position.x = w / 2 - boardT / 2;

    const backMat = primaryMat.clone();
    backMat.color.offsetHSL(0, 0, -0.04);
    const backPanel = new THREE.Mesh(
      new THREE.BoxGeometry(w - boardT * 2, h - boardT * 2, 0.012),
      backMat,
    );
    backPanel.position.set(0, h / 2, -d / 2 + 0.008);
    group.add(leftSide, rightSide, backPanel);

    // Top, bottom, and interior shelves
    const innerW = w - boardT * 2;
    const shelfGeo = new THREE.BoxGeometry(innerW, boardT, d);
    for (let i = 0; i <= shelfCount; i++) {
      const sy =
        i === 0
          ? boardT / 2 + 0.04
          : i === shelfCount
            ? h - boardT / 2
            : 0.04 + (i * (h - 0.04 - boardT)) / shelfCount;
      const shelf = new THREE.Mesh(shelfGeo, primaryMat);
      shelf.position.set(0, sy, 0);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      group.add(shelf);
    }

    // Center vertical divider for wide cubby-style bookcases (e.g. KALLAX)
    if (w >= 1.15) {
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(boardT, h - 0.06, d - 0.015),
        primaryMat,
      );
      divider.position.set(0, h / 2 + 0.02, 0.005);
      group.add(divider);
    }

    // Subtle Nordic book stacks & ceramic accent on middle shelves
    const bookColors = [0xd4c9b8, 0x8f8a80, 0xb88b6b, 0x5c6960];
    const midShelfIdx = Math.min(2, shelfCount - 1);
    const midY = 0.04 + (midShelfIdx * (h - 0.04 - boardT)) / shelfCount + boardT / 2;
    for (let b = 0; b < 4; b++) {
      const bh = 0.19 + (b % 2) * 0.04;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, bh, Math.min(0.2, d * 0.65)),
        new THREE.MeshStandardMaterial({
          color: bookColors[b % bookColors.length],
          roughness: 0.85,
        }),
      );
      book.position.set(-w / 2 + 0.11 + b * 0.038, midY + bh / 2, 0.02);
      book.castShadow = true;
      group.add(book);
    }
  } else if (item.category === "bed") {
    addContactShadow(group, w, d, 0.24);
    const frameH = 0.28;
    const legH = 0.08;
    const headboardH = Math.max(0.85, h);

    // Bed frame base box
    const frameBase = new THREE.Mesh(
      new THREE.BoxGeometry(w, frameH, d),
      primaryMat,
    );
    frameBase.position.y = legH + frameH / 2;
    frameBase.castShadow = true;
    frameBase.receiveShadow = true;
    group.add(frameBase);

    // Tall Scandinavian headboard at back (-Z)
    const headboard = new THREE.Mesh(
      new THREE.BoxGeometry(w, headboardH, 0.07),
      primaryMat,
    );
    headboard.position.set(0, headboardH / 2, -d / 2 + 0.035);
    headboard.castShadow = true;
    headboard.receiveShadow = true;
    group.add(headboard);

    // Crisp off-white mattress
    const mattressMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      roughness: 0.92,
    });
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.08, 0.2, d - 0.14),
      mattressMat,
    );
    mattress.position.set(0, legH + frameH + 0.07, 0.02);
    mattress.castShadow = true;
    mattress.receiveShadow = true;
    group.add(mattress);

    // Folded linen duvet over lower 68% of bed
    const duvetMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c5,
      roughness: 0.94,
    });
    const duvet = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.04, 0.09, d * 0.64),
      duvetMat,
    );
    duvet.position.set(0, legH + frameH + 0.18, d * 0.14);
    duvet.castShadow = true;
    group.add(duvet);

    // 2 pillows against the headboard
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xfaf8f4,
      roughness: 0.9,
    });
    const pillowW = Math.min(0.64, (w - 0.24) / 2);
    for (const px of [-w * 0.24, w * 0.24]) {
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(pillowW, 0.13, 0.36),
        pillowMat,
      );
      pillow.position.set(px, legH + frameH + 0.22, -d / 2 + 0.32);
      pillow.rotation.x = 0.16;
      pillow.castShadow = true;
      group.add(pillow);
    }
  } else if (item.category === "chair") {
    addContactShadow(group, w, d, 0.2);
    const legH = 0.24;
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.18, d * 0.82),
      primaryMat,
    );
    seat.position.y = legH + 0.09;
    seat.castShadow = true;
    group.add(seat);

    const back = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.84, h - legH - 0.14, 0.15),
      primaryMat,
    );
    back.position.set(0, legH + 0.16 + (h - legH - 0.14) / 2, -d * 0.34);
    back.rotation.x = -0.15;
    back.castShadow = true;
    group.add(back);

    const armGeo = new THREE.BoxGeometry(0.1, 0.26, d * 0.72);
    const armL = new THREE.Mesh(armGeo, primaryMat);
    armL.position.set(-w * 0.43, legH + 0.25, -0.02);
    const armR = armL.clone();
    armR.position.x = w * 0.43;
    group.add(armL, armR);

    const legGeo = new THREE.CylinderGeometry(0.02, 0.014, legH, 10);
    for (const lx of [-w * 0.35, w * 0.35]) {
      for (const lz of [-d * 0.32, d * 0.32]) {
        const leg = new THREE.Mesh(legGeo, oakLegMat);
        leg.position.set(lx, legH / 2, lz);
        leg.castShadow = true;
        group.add(leg);
      }
    }
  } else if (item.category === "lamp") {
    addContactShadow(group, w, d, 0.16);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 0.03, 24),
      oakLegMat,
    );
    base.position.y = 0.015;
    base.castShadow = true;
    group.add(base);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, h - 0.28, 14),
      brassMat,
    );
    stem.position.y = (h - 0.28) / 2 + 0.03;
    stem.castShadow = true;
    group.add(stem);

    const shadeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.colorHex),
      roughness: 0.85,
      emissive: new THREE.Color(0xfff1d6),
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.22, 0.28, 24, 1, true),
      shadeMat,
    );
    shade.position.y = h - 0.14;
    shade.castShadow = true;
    group.add(shade);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff7e2 }),
    );
    bulb.position.y = h - 0.16;
    group.add(bulb);
  } else if (item.category === "plant") {
    addContactShadow(group, w * 0.85, d * 0.85, 0.18);
    const potMat = new THREE.MeshStandardMaterial({
      color: 0xdcd6cb,
      roughness: 0.72,
    });
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.13, 0.348, 24),
      potMat,
    );
    pot.position.y = 0.174;
    pot.castShadow = true;
    group.add(pot);

    const potRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.162, 0.01, 10, 24),
      potMat,
    );
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.354;
    potRim.castShadow = true;
    group.add(potRim);

    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(0.154, 24),
      new THREE.MeshBasicMaterial({ color: 0x4b3f33 }),
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.354;
    group.add(soil);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x6c5947,
      roughness: 0.9,
    });
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.026, h * 0.62, 10),
      trunkMat,
    );
    trunk.position.y = 0.354 + h * 0.31;
    trunk.rotation.z = 0.05;
    trunk.castShadow = true;
    group.add(trunk);

    const foliageMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.colorHex),
      roughness: 0.82,
    });
    const clusterOffsets: Array<[number, number, number, number]> = [
      [0, h * 0.82, 0, 0.19],
      [-0.12, h * 0.72, 0.09, 0.15],
      [0.13, h * 0.74, -0.07, 0.16],
      [0.04, h * 0.65, 0.12, 0.13],
      [-0.08, h * 0.88, -0.06, 0.14],
    ];
    for (const [fx, fy, fz, fr] of clusterOffsets) {
      const leafCluster = new THREE.Mesh(
        new THREE.DodecahedronGeometry(fr, 1),
        foliageMat,
      );
      leafCluster.position.set(fx, fy, fz);
      leafCluster.scale.set(1.1, 0.85, 1.0);
      leafCluster.castShadow = true;
      group.add(leafCluster);
    }
  }

  // Subtle floor selection frame
  if (isSelected) {
    const ringGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.08, 0.02, d + 0.08));
    const ring = new THREE.LineSegments(
      ringGeo,
      new THREE.LineBasicMaterial({ color: 0x1c1b18 }),
    );
    ring.position.y = 0.02;
    group.add(ring);
  }

  // Mark all meshes for raycasting
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData = { entityType: "furniture", entityId: item.id };
    }
  });

  group.position.set(item.xCm * CM_TO_M, 0, item.zCm * CM_TO_M);
  group.rotation.y = THREE.MathUtils.degToRad(item.rotationDeg);
  return group;
}

export function buildWallFrameGroup(
  frame: WallFrameItem,
  room: RoomConfig,
  isSelected: boolean,
  maxAnisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  group.userData = {
    entityType: "frame",
    entityId: frame.id,
    mountedWall: frame.wall,
  };

  const { displayWidthCm, displayHeightCm } = getEffectiveFrameDimensions(frame);
  const w = displayWidthCm * CM_TO_M;
  const h = displayHeightCm * CM_TO_M;
  const frameDepth = 0.028;
  const moldingWidth = Math.min(0.032, Math.max(0.018, Math.min(w, h) * 0.045));

  const finishSpec =
    FRAME_FINISHES.find((f) => f.id === frame.finish) ?? FRAME_FINISHES[0];

  const moldingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(finishSpec.hex),
    roughness: finishSpec.roughness,
    metalness: finishSpec.metalness,
  });

  // Wall contact shadow behind frame
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 0.03, h + 0.03),
    new THREE.MeshBasicMaterial({
      color: 0x141210,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  shadowPlane.position.set(0.008, -0.01, 0.002);
  group.add(shadowPlane);

  // Backboard
  const backBoard = new THREE.Mesh(
    new THREE.BoxGeometry(w - moldingWidth * 0.6, h - moldingWidth * 0.6, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x3b3732, roughness: 0.9 }),
  );
  backBoard.position.z = 0.006;
  group.add(backBoard);

  // 4-bar architectural frame molding (top, bottom, left, right)
  const topBar = new THREE.Mesh(
    new THREE.BoxGeometry(w, moldingWidth, frameDepth),
    moldingMat,
  );
  topBar.position.set(0, h / 2 - moldingWidth / 2, frameDepth / 2);
  topBar.castShadow = true;

  const bottomBar = topBar.clone();
  bottomBar.position.y = -h / 2 + moldingWidth / 2;

  const sideH = h - moldingWidth * 2;
  const leftBar = new THREE.Mesh(
    new THREE.BoxGeometry(moldingWidth, sideH, frameDepth),
    moldingMat,
  );
  leftBar.position.set(-w / 2 + moldingWidth / 2, 0, frameDepth / 2);
  leftBar.castShadow = true;

  const rightBar = leftBar.clone();
  rightBar.position.x = w / 2 - moldingWidth / 2;

  group.add(topBar, bottomBar, leftBar, rightBar);

  // Procedural artwork + optional passe-partout texture
  const innerW = Math.max(0.08, w - moldingWidth * 2);
  const innerH = Math.max(0.08, h - moldingWidth * 2);
  const artTexture = createArtworkTexture(
    frame.motif,
    frame.hasMat,
    innerW / innerH,
    maxAnisotropy,
  );

  const artMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW, innerH),
    new THREE.MeshStandardMaterial({
      map: artTexture,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  artMesh.position.z = 0.015;
  group.add(artMesh);

  // Protective gallery glass reflection plane
  const glassMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW, innerH),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    }),
  );
  glassMesh.position.z = 0.022;
  group.add(glassMesh);

  // Crisp selection highlight border
  if (isSelected) {
    const selGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(w + 0.045, h + 0.045, frameDepth + 0.01),
    );
    const selLines = new THREE.LineSegments(
      selGeo,
      new THREE.LineBasicMaterial({ color: 0xb45309 }),
    );
    selLines.position.z = frameDepth / 2;
    group.add(selLines);
  }

  // Mark all children for raycasting
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData = { entityType: "frame", entityId: frame.id };
    }
  });

  // Mount flush onto chosen room wall (works on all 4 walls & custom shapes)
  const anchor = getWallMountAnchor(room, frame.wall);
  const offsetM = frame.offsetXCm * CM_TO_M;
  const yM = frame.centerYCm * CM_TO_M;

  group.position.set(
    anchor.anchorXCm * CM_TO_M +
      anchor.rightX * offsetM +
      anchor.inwardX * 0.002,
    yM,
    anchor.anchorZCm * CM_TO_M +
      anchor.rightZ * offsetM +
      anchor.inwardZ * 0.002,
  );
  group.rotation.y = anchor.rotY;

  return group;
}

export function buildArchitectureGroup(
  el: ArchitecturalElement,
  room: RoomConfig,
  isSelected: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const wallForData = el.placement === "wall" ? (el.wall ?? "north") : undefined;
  const resolvedWallIndex =
    el.placement === "wall" && wallForData
      ? resolveWallSegmentIndex(room, wallForData, el.wallIndex)
      : undefined;
  group.userData = {
    entityType: "architecture",
    entityId: el.id,
    ...(wallForData ? { mountedWall: wallForData } : {}),
    ...(typeof resolvedWallIndex === "number"
      ? { mountedWallIndex: resolvedWallIndex }
      : {}),
  };

  const rh = room.heightCm * CM_TO_M;

  const w = Math.max(0.05, el.widthCm * CM_TO_M);
  const d = Math.max(0.02, el.depthCm * CM_TO_M);
  const h =
    el.kind === "column" || el.kind === "round-column"
      ? rh
      : Math.min(rh, Math.max(0.05, el.heightCm * CM_TO_M));

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(el.colorHex),
    roughness: el.kind === "radiator" ? 0.34 : 0.68,
    metalness: el.kind === "radiator" ? 0.22 : 0.04,
  });

  const baseboardMat =
    room.baseboardStyle === "oak"
      ? new THREE.MeshStandardMaterial({ color: 0xb99467, roughness: 0.65 })
      : new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.55 });

  let selW = w;
  let selH = h;
  let selD = d;
  let selCenterY = 0;
  let selCenterZ = 0;

  if (el.kind === "window" || el.kind === "french-window") {
    const frameT = 0.055;
    const frameD = 0.058;
    const innerW = Math.max(0.14, w - frameT * 2);
    const innerH = Math.max(0.14, h - frameT * 2);

    // Exterior daylight sky backing (slight warm/cool tint depending on lighting)
    const skyColor =
      room.lightingPreset === "evening"
        ? 0x45566c
        : room.lightingPreset === "warm"
          ? 0xf3e8d8
          : 0xdce9f2;
    const skyBacking = new THREE.Mesh(
      new THREE.PlaneGeometry(innerW, innerH),
      new THREE.MeshBasicMaterial({ color: skyColor }),
    );
    skyBacking.position.z = 0.01;
    group.add(skyBacking);

    // Subtle glass sheen pane
    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(innerW, innerH),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.08,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    glassPane.position.z = 0.022;
    group.add(glassPane);

    // 4-bar architectural window frame
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(w, frameT, frameD),
      primaryMat,
    );
    topBar.position.set(0, h / 2 - frameT / 2, frameD / 2);
    topBar.castShadow = true;

    const bottomBar = topBar.clone();
    bottomBar.position.y = -h / 2 + frameT / 2;

    const leftBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameT, innerH, frameD),
      primaryMat,
    );
    leftBar.position.set(-w / 2 + frameT / 2, 0, frameD / 2);
    leftBar.castShadow = true;

    const rightBar = leftBar.clone();
    rightBar.position.x = w / 2 - frameT / 2;

    group.add(topBar, bottomBar, leftBar, rightBar);

    // Central mullion + horizontal bar for double-leaf look
    if (w >= 0.85) {
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, innerH, 0.042),
        primaryMat,
      );
      mullion.position.set(0, 0, 0.032);
      group.add(mullion);
    }
    if (el.kind === "french-window" || h >= 1.5) {
      const transom = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, 0.032, 0.036),
        primaryMat,
      );
      transom.position.set(0, -h * 0.14, 0.032);
      group.add(transom);
    }

    // Minimalist handle on mullion/side
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0x9b9a96,
      roughness: 0.28,
      metalness: 0.82,
    });
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.11, 0.024),
      handleMat,
    );
    handle.position.set(w >= 0.85 ? 0.024 : w / 2 - frameT * 0.6, -0.04, 0.062);
    group.add(handle);

    // Interior sill for standard window
    if (el.kind === "window") {
      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.06, 0.032, 0.095),
        primaryMat,
      );
      sill.position.set(0, -h / 2 - 0.016, 0.048);
      sill.castShadow = true;
      sill.receiveShadow = true;
      group.add(sill);
    }

    selW = w + 0.06;
    selH = h + 0.06;
    selD = 0.095;
    selCenterZ = 0.045;
  } else if (el.kind === "radiator") {
    const radDepth = Math.max(0.075, Math.min(0.16, d));
    const finCount = Math.max(4, Math.min(26, Math.round(w / 0.068)));
    const finSpacing = w / finCount;
    const finWidth = Math.min(0.044, finSpacing * 0.68);
    const finGeo = new THREE.BoxGeometry(finWidth, h, radDepth * 0.68);

    // Wall brackets
    const bracketMat = new THREE.MeshStandardMaterial({
      color: 0x999792,
      roughness: 0.45,
      metalness: 0.65,
    });
    const bracketGeo = new THREE.BoxGeometry(0.022, 0.045, 0.04);
    for (const bx of [-w * 0.36, w * 0.36]) {
      for (const by of [-h * 0.34, h * 0.34]) {
        const b = new THREE.Mesh(bracketGeo, bracketMat);
        b.position.set(bx, by, 0.02);
        group.add(b);
      }
    }

    // Horizontal top & bottom manifold pipes
    const pipeGeo = new THREE.CylinderGeometry(0.016, 0.016, w * 0.96, 12);
    const topPipe = new THREE.Mesh(pipeGeo, primaryMat);
    topPipe.rotation.z = Math.PI / 2;
    topPipe.position.set(0, h * 0.42, radDepth * 0.62);
    const bottomPipe = topPipe.clone();
    bottomPipe.position.y = -h * 0.42;
    group.add(topPipe, bottomPipe);

    // Ribbed vertical radiator fins
    for (let i = 0; i < finCount; i++) {
      const fx = -w / 2 + finSpacing / 2 + i * finSpacing;
      const fin = new THREE.Mesh(finGeo, primaryMat);
      fin.position.set(fx, 0, radDepth * 0.64);
      fin.castShadow = true;
      fin.receiveShadow = true;
      group.add(fin);
    }

    // Thermostatic valve knob on right side
    const valve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.018, 0.055, 14),
      new THREE.MeshStandardMaterial({
        color: 0xe6e3dc,
        roughness: 0.35,
        metalness: 0.15,
      }),
    );
    valve.rotation.z = Math.PI / 2;
    valve.position.set(w / 2 + 0.028, h * 0.42, radDepth * 0.62);
    group.add(valve);

    selW = w + 0.08;
    selH = h + 0.05;
    selD = radDepth + 0.03;
    selCenterZ = radDepth / 2;
  } else if (el.kind === "door") {
    const casingW = 0.072;
    const casingD = 0.044;
    const leafW = Math.max(0.4, w - casingW * 2);
    const leafH = Math.max(1.2, h - casingW);

    // Architrave casing (left, right, top)
    const leftCasing = new THREE.Mesh(
      new THREE.BoxGeometry(casingW, h, casingD),
      primaryMat,
    );
    leftCasing.position.set(-w / 2 + casingW / 2, 0, casingD / 2);
    const rightCasing = leftCasing.clone();
    rightCasing.position.x = w / 2 - casingW / 2;
    const topCasing = new THREE.Mesh(
      new THREE.BoxGeometry(w, casingW, casingD),
      primaryMat,
    );
    topCasing.position.set(0, h / 2 - casingW / 2, casingD / 2);
    group.add(leftCasing, rightCasing, topCasing);

    // Door leaf panel (slightly warmer/recessed)
    const leafMat = primaryMat.clone();
    leafMat.color.offsetHSL(0, 0, -0.025);
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(leafW, leafH, 0.028),
      leafMat,
    );
    leaf.position.set(0, -casingW / 2, 0.016);
    leaf.receiveShadow = true;
    group.add(leaf);

    // Subtle inset architectural molding rectangle
    const insetMat = leafMat.clone();
    insetMat.color.offsetHSL(0, 0, -0.035);
    const inset = new THREE.Mesh(
      new THREE.BoxGeometry(leafW * 0.72, leafH * 0.78, 0.008),
      insetMat,
    );
    inset.position.set(0, -casingW / 2, 0.032);
    group.add(inset);

    // Lever door handle at ~102 cm from floor
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0xc2a66c,
      roughness: 0.24,
      metalness: 0.85,
    });
    const handleY = Math.min(h / 2 - 0.3, 1.02 - h / 2);
    const rosette = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.012, 16),
      handleMat,
    );
    rosette.rotation.x = Math.PI / 2;
    rosette.position.set(leafW / 2 - 0.085, handleY, 0.034);
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.016, 0.016),
      handleMat,
    );
    lever.position.set(leafW / 2 - 0.13, handleY, 0.056);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.028, 10),
      handleMat,
    );
    neck.rotation.x = Math.PI / 2;
    neck.position.set(leafW / 2 - 0.085, handleY, 0.044);
    group.add(rosette, lever, neck);

    selW = w + 0.05;
    selH = h + 0.04;
    selD = 0.07;
    selCenterZ = 0.035;
  } else if (el.kind === "outlet") {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.014),
      primaryMat,
    );
    plate.position.z = 0.007;
    group.add(plate);

    const socketWellMat = new THREE.MeshStandardMaterial({
      color: 0xd9d5cc,
      roughness: 0.7,
    });
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x2d2b28 });
    const count = w >= 0.13 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const sx = count === 2 ? (i === 0 ? -w * 0.22 : w * 0.22) : 0;
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.006, 16),
        socketWellMat,
      );
      well.rotation.x = Math.PI / 2;
      well.position.set(sx, 0, 0.015);
      group.add(well);

      for (const px of [-0.008, 0.008]) {
        const pin = new THREE.Mesh(
          new THREE.CircleGeometry(0.0028, 10),
          holeMat,
        );
        pin.position.set(sx + px, 0, 0.019);
        group.add(pin);
      }
    }

    selW = w + 0.05;
    selH = h + 0.05;
    selD = 0.035;
    selCenterZ = 0.016;
  } else if (el.kind === "column" || el.kind === "partition") {
    addContactShadow(group, w, d, 0.22);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), primaryMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    if (room.baseboardStyle !== "none") {
      const bbH = 0.095;
      const bb = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.016, bbH, d + 0.016),
        baseboardMat,
      );
      bb.position.y = bbH / 2;
      group.add(bb);
    }

    selW = w + 0.06;
    selH = h + 0.02;
    selD = d + 0.06;
    selCenterY = h / 2;
  } else if (el.kind === "round-column") {
    const radius = w / 2;
    addContactShadow(group, w, w, 0.22);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, h, 32),
      primaryMat,
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    if (room.baseboardStyle !== "none") {
      const bbH = 0.095;
      const bb = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.01, radius + 0.01, bbH, 32),
        baseboardMat,
      );
      bb.position.y = bbH / 2;
      group.add(bb);
    }

    selW = w + 0.06;
    selH = h + 0.02;
    selD = w + 0.06;
    selCenterY = h / 2;
  }

  // Crisp selection highlight border
  if (isSelected) {
    const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(selW, selH, selD));
    const selLines = new THREE.LineSegments(
      selGeo,
      new THREE.LineBasicMaterial({ color: 0xb45309 }),
    );
    selLines.position.set(0, selCenterY, selCenterZ);
    group.add(selLines);
  }

  // Mark all children for raycasting
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData = { entityType: "architecture", entityId: el.id };
    }
  });

  if (el.placement === "wall") {
    const wall = el.wall ?? "north";
    const anchor = getWallMountAnchor(room, wall, resolvedWallIndex);
    const offsetM = el.offsetXCm * CM_TO_M;
    const floorAnchored = el.kind === "door" || el.kind === "french-window";
    const yM = floorAnchored ? h / 2 : el.centerYCm * CM_TO_M;

    group.position.set(
      anchor.anchorXCm * CM_TO_M +
        anchor.rightX * offsetM +
        anchor.inwardX * 0.002,
      yM,
      anchor.anchorZCm * CM_TO_M +
        anchor.rightZ * offsetM +
        anchor.inwardZ * 0.002,
    );
    group.rotation.y = anchor.rotY;
  } else {
    group.position.set(el.xCm * CM_TO_M, 0, el.zCm * CM_TO_M);
    group.rotation.y = THREE.MathUtils.degToRad(el.rotationDeg);
  }

  return group;
}
