import * as THREE from "three";
import {
  CM_TO_M,
  FRAME_FINISHES,
  getEffectiveFrameDimensions,
  normalizeSearchText,
} from "../data/standards";
import type {
  ArchitecturalElement,
  FurnitureItem,
  RoomConfig,
  WallFrameItem,
} from "../types/studio";
import {
  getWallMountAnchor,
  getWallOpeningMetrics,
  resolveWallSegmentIndex,
  WALL_THICKNESS_M,
} from "../utils/roomGeometry";
import { createArtworkTexture, createWoolRugTexture } from "./proceduralTextures";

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
  const normName = normalizeSearchText(`${item.name} ${item.series ?? ""}`);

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
    const isChaise =
      d >= 1.35 ||
      normName.includes("chaise") ||
      normName.includes("rinconer") ||
      normName.includes("esquiner");
    const legH = 0.14;
    const baseH = 0.16;
    const seatH = 0.16;
    const cushionMat = primaryMat.clone();
    cushionMat.color.offsetHSL(0, 0, 0.03);
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0x9b775d,
      roughness: 0.92,
    });

    if (isChaise) {
      const mainD = Math.min(0.94, d * 0.62);
      const chaiseW = Math.min(0.96, w * 0.36);
      const mainZ = -d / 2 + mainD / 2;
      const legGeo = new THREE.CylinderGeometry(0.022, 0.014, legH, 12);
      const chaiseLegOffsets: Array<[number, number]> = [
        [-w / 2 + 0.12, -d / 2 + 0.12],
        [w / 2 - 0.12, -d / 2 + 0.12],
        [-w / 2 + 0.12, -d / 2 + mainD - 0.12],
        [w / 2 - chaiseW + 0.08, -d / 2 + mainD - 0.12],
        [w / 2 - chaiseW + 0.12, d / 2 - 0.12],
        [w / 2 - 0.12, d / 2 - 0.12],
      ];
      for (const [lx, lz] of chaiseLegOffsets) {
        const leg = new THREE.Mesh(legGeo, oakLegMat);
        leg.position.set(lx, legH / 2, lz);
        leg.castShadow = true;
        group.add(leg);
      }

      // Main horizontal sofa deck + right-side chaise extension deck
      const mainDeck = new THREE.Mesh(
        new THREE.BoxGeometry(w, baseH, mainD),
        primaryMat,
      );
      mainDeck.position.set(0, legH + baseH / 2, mainZ);
      mainDeck.castShadow = true;
      mainDeck.receiveShadow = true;
      group.add(mainDeck);

      const extD = Math.max(0.24, d - mainD);
      const chaiseDeck = new THREE.Mesh(
        new THREE.BoxGeometry(chaiseW, baseH, extD),
        primaryMat,
      );
      chaiseDeck.position.set(
        w / 2 - chaiseW / 2,
        legH + baseH / 2,
        -d / 2 + mainD + extD / 2,
      );
      chaiseDeck.castShadow = true;
      chaiseDeck.receiveShadow = true;
      group.add(chaiseDeck);

      // Left regular cushions + right deep chaise seat cushion
      const regularSpanW = w - chaiseW - 0.12;
      const regularCount = regularSpanW > 1.25 ? 2 : 1;
      const cw = regularSpanW / regularCount - 0.02;
      for (let i = 0; i < regularCount; i++) {
        const cx = -w / 2 + 0.12 + cw / 2 + i * (cw + 0.02);
        const seat = new THREE.Mesh(
          new THREE.BoxGeometry(cw, seatH, mainD * 0.8),
          cushionMat,
        );
        seat.position.set(cx, legH + baseH + seatH / 2, mainZ + 0.05);
        seat.castShadow = true;
        seat.receiveShadow = true;
        group.add(seat);

        const backCushion = new THREE.Mesh(
          new THREE.BoxGeometry(cw * 0.96, h * 0.42, 0.17),
          cushionMat,
        );
        backCushion.position.set(
          cx,
          legH + baseH + seatH + h * 0.16,
          -d / 2 + 0.21,
        );
        backCushion.rotation.x = -0.14;
        backCushion.castShadow = true;
        group.add(backCushion);
      }

      const chaiseSeat = new THREE.Mesh(
        new THREE.BoxGeometry(chaiseW - 0.13, seatH, d - 0.18),
        cushionMat,
      );
      chaiseSeat.position.set(
        w / 2 - chaiseW / 2 - 0.04,
        legH + baseH + seatH / 2,
        0.07,
      );
      chaiseSeat.castShadow = true;
      chaiseSeat.receiveShadow = true;
      group.add(chaiseSeat);

      const chaiseBackCushion = new THREE.Mesh(
        new THREE.BoxGeometry(chaiseW - 0.16, h * 0.42, 0.17),
        cushionMat,
      );
      chaiseBackCushion.position.set(
        w / 2 - chaiseW / 2 - 0.04,
        legH + baseH + seatH + h * 0.16,
        -d / 2 + 0.21,
      );
      chaiseBackCushion.rotation.x = -0.14;
      chaiseBackCushion.castShadow = true;
      group.add(chaiseBackCushion);

      // Full-width backrest + left/right slim armrests
      const backrest = new THREE.Mesh(
        new THREE.BoxGeometry(w, h - legH - baseH, 0.14),
        primaryMat,
      );
      backrest.position.set(0, legH + baseH + (h - legH - baseH) / 2, -d / 2 + 0.07);
      backrest.castShadow = true;
      group.add(backrest);

      const armL = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, h * 0.5, mainD * 0.96),
        primaryMat,
      );
      armL.position.set(-w / 2 + 0.055, legH + baseH + h * 0.13, mainZ);
      armL.castShadow = true;
      const armR = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, h * 0.5, mainD * 0.96),
        primaryMat,
      );
      armR.position.set(w / 2 - 0.055, legH + baseH + h * 0.13, mainZ);
      armR.castShadow = true;
      group.add(armL, armR);

      // Two throw pillows (left corner + chaise corner)
      for (const [px, ry] of [
        [-w / 2 + 0.34, 0.26],
        [w / 2 - 0.34, -0.24],
      ] as Array<[number, number]>) {
        const pillow = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.34, 0.11),
          pillowMat,
        );
        pillow.position.set(px, legH + baseH + seatH + 0.17, -d / 2 + 0.34);
        pillow.rotation.set(-0.18, ry, 0.05);
        pillow.castShadow = true;
        group.add(pillow);
      }
    } else {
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

      // Individual seat cushions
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
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.11), pillowMat);
      pillow.position.set(-w / 2 + 0.34, legH + baseH + seatH + 0.17, -d / 2 + 0.34);
      pillow.rotation.set(-0.18, 0.26, 0.06);
      pillow.castShadow = true;
      group.add(pillow);
    }
  } else if (item.category === "table") {
    addContactShadow(group, w, d, 0.18);
    const isRound =
      normName.includes("redond") ||
      normName.includes("circular") ||
      normName.includes("gladom") ||
      normName.includes("docksta") ||
      (Math.abs(w - d) <= 0.08 && w <= 1.25);
    const isVanity = normName.includes("tocador");
    const isDeskOrConsole =
      isVanity ||
      normName.includes("escritorio") ||
      normName.includes("consola") ||
      (h >= 0.7 && d <= 0.68);
    const topThick = 0.038;

    if (isRound) {
      const radius = Math.min(w, d) / 2;
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, topThick, 32),
        primaryMat,
      );
      top.position.y = h - topThick / 2;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      if (w >= 0.85) {
        // Sculptural tulip pedestal for round dining tables (e.g. DOCKSTA)
        const basePlate = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 0.44, radius * 0.5, 0.035, 28),
          primaryMat,
        );
        basePlate.position.y = 0.0175;
        basePlate.castShadow = true;
        group.add(basePlate);

        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.055, h - topThick - 0.035, 24),
          primaryMat,
        );
        stem.position.y = 0.035 + (h - topThick - 0.035) / 2;
        stem.castShadow = true;
        group.add(stem);
      } else {
        // Subtle raised tray rim + 3 splayed slim legs for round side tables (e.g. GLADOM)
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(radius - 0.008, 0.009, 10, 32),
          primaryMat,
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.y = h + 0.006;
        group.add(rim);

        const legH = h - topThick;
        const legGeo = new THREE.CylinderGeometry(0.012, 0.01, legH, 10);
        const legMat = normName.includes("negr")
          ? new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.4, metalness: 0.55 })
          : oakLegMat;
        for (let i = 0; i < 3; i++) {
          const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
          const leg = new THREE.Mesh(legGeo, legMat);
          leg.position.set(
            Math.cos(angle) * radius * 0.72,
            legH / 2,
            Math.sin(angle) * radius * 0.72,
          );
          leg.castShadow = true;
          group.add(leg);
        }
      }
    } else {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, topThick, d), primaryMat);
      top.position.y = h - topThick / 2;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      // Recessed under-apron or slim desk/vanity drawer box
      const apronH = isDeskOrConsole ? 0.095 : 0.045;
      const apronMat = isDeskOrConsole ? primaryMat : oakLegMat;
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(w * (isDeskOrConsole ? 0.94 : 0.86), apronH, d * (isDeskOrConsole ? 0.9 : 0.82)),
        apronMat,
      );
      apron.position.y = h - topThick - apronH / 2;
      apron.castShadow = true;
      group.add(apron);

      if (isDeskOrConsole) {
        const pull = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(0.16, w * 0.18), 0.012, 0.016),
          brassMat,
        );
        pull.position.set(0, h - topThick - apronH * 0.5, d * 0.45 + 0.01);
        group.add(pull);
      }

      // 4 tapered legs
      const legH = h - topThick;
      const legGeo = new THREE.CylinderGeometry(0.022, 0.014, legH, 12);
      const legMat = normName.includes("negro")
        ? new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.45, metalness: 0.5 })
        : oakLegMat;
      const splay = isDeskOrConsole ? 0.02 : 0.06;
      const offsets: Array<[number, number, number, number]> = [
        [-w * 0.43, -d * 0.39, splay, -splay],
        [w * 0.43, -d * 0.39, splay, splay],
        [-w * 0.43, d * 0.39, -splay, -splay],
        [w * 0.43, d * 0.39, -splay, splay],
      ];
      for (const [lx, lz, rx, rz] of offsets) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, legH / 2, lz);
        leg.rotation.set(rx, 0, rz);
        leg.castShadow = true;
        group.add(leg);
      }

      if (isVanity) {
        // Minimalist round vanity mirror on brass stand
        const mirrorRadius = Math.min(0.22, w * 0.22);
        const standBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.09, 0.016, 20),
          brassMat,
        );
        standBase.position.set(0, h + 0.008, -d * 0.22);
        const mirrorRing = new THREE.Mesh(
          new THREE.TorusGeometry(mirrorRadius, 0.012, 12, 32),
          brassMat,
        );
        mirrorRing.position.set(0, h + mirrorRadius + 0.05, -d * 0.22);
        const mirrorGlass = new THREE.Mesh(
          new THREE.CircleGeometry(mirrorRadius - 0.008, 32),
          new THREE.MeshStandardMaterial({
            color: 0xdce4ea,
            roughness: 0.08,
            metalness: 0.78,
            side: THREE.DoubleSide,
          }),
        );
        mirrorGlass.position.set(0, h + mirrorRadius + 0.05, -d * 0.22 + 0.004);
        group.add(standBase, mirrorRing, mirrorGlass);
      } else if (!isDeskOrConsole && h <= 0.56) {
        // Minimalist ceramic coffee bowl accent only on coffee/side tables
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
      }
    }
  } else if (item.category === "sideboard") {
    addContactShadow(group, w, d, 0.22);
    const isWardrobe = h >= 1.55 || normName.includes("armario ropero") || normName.includes("correder");
    const isShoeCabinet =
      !isWardrobe && (normName.includes("zapatero") || (d <= 0.32 && h >= 0.9));
    const isDrawerUnit =
      !isWardrobe &&
      !isShoeCabinet &&
      (normName.includes("cajoner") || (w <= 0.5 && h >= 0.62 && h <= 0.85));
    const isNightstand =
      !isWardrobe && !isShoeCabinet && !isDrawerUnit && w <= 0.65 && h <= 0.76;
    const isLowTvUnit =
      !isWardrobe &&
      !isShoeCabinet &&
      !isNightstand &&
      (normName.includes("tv") || (h <= 0.58 && w >= 1.1));

    const frontMat = primaryMat.clone();
    frontMat.color.offsetHSL(0, 0, -0.025);

    if (isWardrobe) {
      // Tall grounded wardrobe with solid plinth, 2-3 full-height doors & tall vertical brass pulls
      const plinthH = 0.08;
      const bodyH = Math.max(0.6, h - plinthH);
      const plinthMat = primaryMat.clone();
      plinthMat.color.offsetHSL(0, 0, -0.05);
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.03, plinthH, d - 0.04),
        plinthMat,
      );
      plinth.position.set(0, plinthH / 2, -0.01);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
      body.position.y = plinthH + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const isSliding = normName.includes("correder");
      const doors = isSliding ? 2 : w >= 1.35 ? 3 : 2;
      const doorGap = 0.012;
      const doorW = (w - 0.03 - doorGap * (doors - 1)) / doors;
      for (let i = 0; i < doors; i++) {
        const dx = -w / 2 + 0.015 + doorW / 2 + i * (doorW + doorGap);
        const zOffset = isSliding && i === 1 ? 0.018 : 0.008;
        const door = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, bodyH - 0.03, 0.02),
          frontMat,
        );
        door.position.set(dx, plinthH + bodyH / 2, d / 2 + zOffset);
        group.add(door);

        const handleX =
          isSliding
            ? i === 0
              ? dx - doorW * 0.4
              : dx + doorW * 0.4
            : i % 2 === 0
              ? dx + doorW * 0.38
              : dx - doorW * 0.38;
        const handle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.008, 0.24, 10),
          brassMat,
        );
        handle.position.set(handleX, plinthH + bodyH * 0.5, d / 2 + zOffset + 0.02);
        group.add(handle);
      }
    } else if (isShoeCabinet) {
      // Slim wall-hugged shoe cabinet with tilt-front compartments
      const plinthH = 0.07;
      const bodyH = Math.max(0.4, h - plinthH);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
      body.position.y = plinthH + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Front slim legs so it clears wall baseboard
      const legGeo = new THREE.BoxGeometry(0.028, plinthH, 0.028);
      for (const lx of [-w / 2 + 0.04, w / 2 - 0.04]) {
        const leg = new THREE.Mesh(legGeo, primaryMat);
        leg.position.set(lx, plinthH / 2, d / 2 - 0.025);
        group.add(leg);
      }

      const cols = w >= 0.85 ? 2 : 1;
      const rows = h >= 1.2 ? 3 : 2;
      const gap = 0.016;
      const cellW = (w - 0.04 - gap * (cols - 1)) / cols;
      const cellH = (bodyH - 0.05 - gap * (rows - 1)) / rows;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const cx = -w / 2 + 0.02 + cellW / 2 + c * (cellW + gap);
          const cy = plinthH + 0.025 + cellH / 2 + r * (cellH + gap);
          const panel = new THREE.Mesh(
            new THREE.BoxGeometry(cellW, cellH, 0.018),
            frontMat,
          );
          panel.position.set(cx, cy, d / 2 + 0.008);
          group.add(panel);

          const pull = new THREE.Mesh(
            new THREE.BoxGeometry(Math.min(0.11, cellW * 0.3), 0.012, 0.016),
            brassMat,
          );
          pull.position.set(cx, cy + cellH * 0.3, d / 2 + 0.02);
          group.add(pull);
        }
      }
    } else if (isDrawerUnit) {
      // 5-drawer office/desk drawer unit (e.g. ALEX)
      const plinthH = 0.04;
      const bodyH = Math.max(0.3, h - plinthH);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
      body.position.y = plinthH + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const drawers = 5;
      const gap = 0.01;
      const drawerH = (bodyH - 0.03 - gap * (drawers - 1)) / drawers;
      const drawerW = w - 0.03;
      const grooveMat = new THREE.MeshStandardMaterial({ color: 0x3b3d3f, roughness: 0.7 });
      for (let i = 0; i < drawers; i++) {
        const dy = plinthH + 0.015 + drawerH / 2 + i * (drawerH + gap);
        const drawer = new THREE.Mesh(
          new THREE.BoxGeometry(drawerW, drawerH, 0.016),
          frontMat,
        );
        drawer.position.set(0, dy, d / 2 + 0.007);
        group.add(drawer);

        const cutout = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(0.09, drawerW * 0.34), 0.014, 0.008),
          grooveMat,
        );
        cutout.position.set(0, dy + drawerH * 0.32, d / 2 + 0.016);
        group.add(cutout);
      }
    } else if (isNightstand) {
      const legH = Math.min(0.14, h * 0.24);
      const bodyH = Math.max(0.18, h - legH);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
      body.position.y = legH + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // 2 stacked horizontal drawers + slim horizontal brushed brass pulls
      const drawers = 2;
      const drawerGap = 0.014;
      const drawerH = (bodyH - 0.05 - drawerGap) / drawers;
      const drawerW = w - 0.04;
      for (let i = 0; i < drawers; i++) {
        const dy = legH + 0.025 + drawerH / 2 + i * (drawerH + drawerGap);
        const drawer = new THREE.Mesh(
          new THREE.BoxGeometry(drawerW, drawerH, 0.02),
          frontMat,
        );
        drawer.position.set(0, dy, d / 2 + 0.008);
        group.add(drawer);

        const pull = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(0.11, drawerW * 0.34), 0.012, 0.018),
          brassMat,
        );
        pull.position.set(0, dy + drawerH * 0.14, d / 2 + 0.022);
        group.add(pull);
      }

      // 4 slim inset legs proportional to compact nightstand footprint
      const insetX = Math.min(0.055, w * 0.18);
      const insetZ = Math.min(0.055, d * 0.18);
      const legGeo = new THREE.CylinderGeometry(0.016, 0.011, legH, 10);
      for (const lx of [-w / 2 + insetX, w / 2 - insetX]) {
        for (const lz of [-d / 2 + insetZ, d / 2 - insetZ]) {
          const leg = new THREE.Mesh(legGeo, oakLegMat);
          leg.position.set(lx, legH / 2, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }
    } else if (isLowTvUnit) {
      // Low media console with side cabinet doors + open central media shelf niche
      const legH = Math.min(0.16, h * 0.32);
      const bodyH = Math.max(0.22, h - legH);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
      body.position.y = legH + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const sideW = w * 0.31;
      for (const side of [-1, 1]) {
        const door = new THREE.Mesh(
          new THREE.BoxGeometry(sideW - 0.02, bodyH - 0.04, 0.02),
          frontMat,
        );
        door.position.set(side * (w / 2 - sideW / 2 - 0.01), legH + bodyH / 2, d / 2 + 0.008);
        group.add(door);

        const pull = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.012, 0.016),
          brassMat,
        );
        pull.position.set(side * (w / 2 - sideW + 0.08), legH + bodyH * 0.72, d / 2 + 0.022);
        group.add(pull);
      }

      // Dark recessed center media niche + horizontal shelf divider
      const nicheW = w - sideW * 2 - 0.06;
      const nicheBack = new THREE.Mesh(
        new THREE.BoxGeometry(nicheW, bodyH - 0.05, 0.018),
        new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.75 }),
      );
      nicheBack.position.set(0, legH + bodyH / 2, d / 2 + 0.004);
      const midShelf = new THREE.Mesh(
        new THREE.BoxGeometry(nicheW, 0.018, 0.03),
        primaryMat,
      );
      midShelf.position.set(0, legH + bodyH / 2, d / 2 + 0.009);
      group.add(nicheBack, midShelf);

      const legGeo = new THREE.CylinderGeometry(0.018, 0.012, legH, 10);
      for (const lx of [-w / 2 + 0.1, w / 2 - 0.1]) {
        for (const lz of [-d / 2 + 0.07, d / 2 - 0.07]) {
          const leg = new THREE.Mesh(legGeo, oakLegMat);
          leg.position.set(lx, legH / 2, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }
    } else {
      const legH = 0.18;
      const bodyH = Math.max(0.18, h - legH);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), primaryMat);
      body.position.y = legH + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // 3 door panels + brushed brass handles
      const doors = 3;
      const doorW = (w - 0.06) / doors - 0.015;
      for (let i = 0; i < doors; i++) {
        const dx = -w / 2 + 0.03 + doorW / 2 + i * (doorW + 0.015);
        const door = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, bodyH - 0.06, 0.022),
          frontMat,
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
    }
  } else if (item.category === "bookshelf") {
    addContactShadow(group, w, d, 0.22);
    const isMirror = normName.includes("espejo");
    const isVitrine = normName.includes("vitrina");

    if (isMirror) {
      // Full-length leaning standing mirror with hardwood frame + rear easel leg
      const frameT = 0.034;
      const mirrorFrameGroup = new THREE.Group();
      const sideGeo = new THREE.BoxGeometry(frameT, h, 0.032);
      const frameL = new THREE.Mesh(sideGeo, primaryMat);
      frameL.position.set(-w / 2 + frameT / 2, h / 2, 0);
      frameL.castShadow = true;
      const frameR = frameL.clone();
      frameR.position.x = w / 2 - frameT / 2;

      const capGeo = new THREE.BoxGeometry(w, frameT, 0.032);
      const frameTop = new THREE.Mesh(capGeo, primaryMat);
      frameTop.position.set(0, h - frameT / 2, 0);
      frameTop.castShadow = true;
      const frameBot = frameTop.clone();
      frameBot.position.y = frameT / 2;

      const mirrorMat = new THREE.MeshStandardMaterial({
        color: 0xd9e3eb,
        roughness: 0.07,
        metalness: 0.82,
      });
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(w - frameT * 2, h - frameT * 2, 0.012),
        mirrorMat,
      );
      glassPane.position.set(0, h / 2, 0.004);
      mirrorFrameGroup.add(frameL, frameR, frameTop, frameBot, glassPane);
      mirrorFrameGroup.position.set(0, 0, d * 0.2);
      mirrorFrameGroup.rotation.x = -0.09;
      group.add(mirrorFrameGroup);

      // Rear easel support frame
      const easelLeg = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.68, h * 0.72, 0.024),
        oakLegMat,
      );
      easelLeg.position.set(0, h * 0.36, -d * 0.16);
      easelLeg.rotation.x = 0.22;
      easelLeg.castShadow = true;
      group.add(easelLeg);
    } else if (isVitrine) {
      // Glass display vitrine with slim metal/wood frame & glass shelves
      const legH = 0.14;
      const bodyH = h - legH;
      const postT = 0.026;
      const frameMat = primaryMat.clone();
      frameMat.metalness = 0.45;
      frameMat.roughness = 0.38;

      // 4 full-height corner posts
      const postGeo = new THREE.BoxGeometry(postT, h, postT);
      for (const px of [-w / 2 + postT / 2, w / 2 - postT / 2]) {
        for (const pz of [-d / 2 + postT / 2, d / 2 - postT / 2]) {
          const post = new THREE.Mesh(postGeo, frameMat);
          post.position.set(px, h / 2, pz);
          post.castShadow = true;
          group.add(post);
        }
      }

      // Top cap + lower cabinet deck
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.032, d), frameMat);
      topCap.position.y = h - 0.016;
      topCap.castShadow = true;
      const botCap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.038, d), frameMat);
      botCap.position.y = legH + 0.019;
      botCap.castShadow = true;
      group.add(topCap, botCap);

      // Transparent glass shelves & front enclosure
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xdbe6ec,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      const shelves = 4;
      for (let s = 1; s < shelves; s++) {
        const sy = legH + (s * bodyH) / shelves;
        const shelf = new THREE.Mesh(
          new THREE.BoxGeometry(w - postT * 2, 0.01, d - postT * 2),
          glassMat,
        );
        shelf.position.y = sy;
        group.add(shelf);
      }

      const glassShell = new THREE.Mesh(
        new THREE.BoxGeometry(w - postT * 1.4, bodyH - 0.06, d - postT * 1.4),
        glassMat,
      );
      glassShell.position.y = legH + bodyH / 2;
      group.add(glassShell);

      // Center vertical door mullion + twin brass knobs
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, bodyH - 0.04, 0.018),
        frameMat,
      );
      mullion.position.set(0, legH + bodyH / 2, d / 2 - 0.008);
      group.add(mullion);

      for (const hx of [-0.035, 0.035]) {
        const knob = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.008, 0.09, 10),
          brassMat,
        );
        knob.position.set(hx, legH + bodyH * 0.52, d / 2 + 0.016);
        group.add(knob);
      }
    } else {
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

    // Folded linen duvet over lower 64% of bed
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

    // 1 centered pillow for single beds (w <= 1.15m), 2 pillows for double/king beds
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xfaf8f4,
      roughness: 0.9,
    });
    const isSingleBed = w <= 1.15;
    const pillowW = isSingleBed
      ? Math.min(0.68, w - 0.22)
      : Math.min(0.66, (w - 0.26) / 2);
    const pillowOffsets = isSingleBed ? [0] : [-w * 0.24, w * 0.24];
    for (const px of pillowOffsets) {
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
    const isBarStool =
      normName.includes("taburete") ||
      (w <= 0.48 && d <= 0.48 && h >= 0.66 && h <= 0.84);
    const isLowSeating =
      !isBarStool &&
      (h <= 0.54 ||
        normName.includes("puf") ||
        normName.includes("banco") ||
        normName.includes("descalzadora") ||
        normName.includes("reposapies"));
    const isDiningChair =
      !isBarStool &&
      !isLowSeating &&
      (normName.includes("silla") || (w <= 0.58 && h >= 0.78));

    if (isLowSeating) {
      const isRoundPouf =
        normName.includes("puf") ||
        (Math.abs(w - d) <= 0.08 && w <= 0.65);
      if (isRoundPouf) {
        const radius = Math.min(w, d) / 2;
        const poufBody = new THREE.Mesh(
          new THREE.CylinderGeometry(radius, radius * 0.96, h * 0.86, 28),
          primaryMat,
        );
        poufBody.position.y = h * 0.43;
        poufBody.castShadow = true;
        poufBody.receiveShadow = true;
        group.add(poufBody);

        const capMat = primaryMat.clone();
        capMat.color.offsetHSL(0, 0, 0.03);
        const topCap = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 0.94, radius, h * 0.14, 28),
          capMat,
        );
        topCap.position.y = h * 0.93;
        topCap.castShadow = true;
        group.add(topCap);
      } else {
        // Bench / descalzadora / upholstered ottoman (no backrest or armrests)
        const isWoodBench = normName.includes("acacia") || normName.includes("madera");
        const legH = isWoodBench ? h - 0.05 : Math.min(0.18, h * 0.38);
        const seatThick = Math.max(0.05, h - legH);
        const seat = new THREE.Mesh(
          new THREE.BoxGeometry(w, seatThick, d),
          primaryMat,
        );
        seat.position.y = legH + seatThick / 2;
        seat.castShadow = true;
        seat.receiveShadow = true;
        group.add(seat);

        const legGeo = new THREE.CylinderGeometry(0.022, 0.015, legH, 10);
        const insetX = Math.min(0.1, w * 0.12);
        const insetZ = Math.min(0.07, d * 0.22);
        for (const lx of [-w / 2 + insetX, w / 2 - insetX]) {
          for (const lz of [-d / 2 + insetZ, d / 2 - insetZ]) {
            const leg = new THREE.Mesh(legGeo, isWoodBench ? primaryMat : oakLegMat);
            leg.position.set(lx, legH / 2, lz);
            leg.castShadow = true;
            group.add(leg);
          }
        }
      }
    } else if (isBarStool) {
      // Tall kitchen/bar stool with footrest ring
      const seatThick = 0.045;
      const legH = h - seatThick;
      const radius = Math.min(w, d) / 2;
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.88, radius * 0.84, seatThick, 24),
        primaryMat,
      );
      seat.position.y = h - seatThick / 2;
      seat.castShadow = true;
      seat.receiveShadow = true;
      group.add(seat);

      const legGeo = new THREE.CylinderGeometry(0.016, 0.012, legH, 10);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const leg = new THREE.Mesh(legGeo, oakLegMat);
        leg.position.set(
          Math.cos(a) * radius * 0.66,
          legH / 2,
          Math.sin(a) * radius * 0.66,
        );
        leg.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08);
        leg.castShadow = true;
        group.add(leg);
      }

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.72, 0.01, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.38, metalness: 0.65 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h * 0.32;
      group.add(ring);
    } else if (isDiningChair) {
      // Slim dining/desk chair with 4 tall legs and clean backrest (no heavy lounge arms)
      const legH = 0.44;
      const seatThick = 0.05;
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.9, seatThick, d * 0.86),
        primaryMat,
      );
      seat.position.y = legH + seatThick / 2;
      seat.castShadow = true;
      seat.receiveShadow = true;
      group.add(seat);

      const backH = Math.max(0.28, h - legH - seatThick);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, backH * 0.72, 0.042),
        primaryMat,
      );
      back.position.set(0, legH + seatThick + backH * 0.62, -d * 0.4);
      back.rotation.x = -0.1;
      back.castShadow = true;
      group.add(back);

      // Rear backrest stiles
      const stileGeo = new THREE.CylinderGeometry(0.014, 0.014, backH, 10);
      for (const sx of [-w * 0.36, w * 0.36]) {
        const stile = new THREE.Mesh(stileGeo, oakLegMat);
        stile.position.set(sx, legH + seatThick + backH / 2, -d * 0.38);
        stile.rotation.x = -0.09;
        stile.castShadow = true;
        group.add(stile);
      }

      const legGeo = new THREE.CylinderGeometry(0.017, 0.012, legH, 10);
      for (const lx of [-w * 0.36, w * 0.36]) {
        for (const lz of [-d * 0.35, d * 0.35]) {
          const leg = new THREE.Mesh(legGeo, oakLegMat);
          leg.position.set(lx, legH / 2, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }
    } else {
      // Lounge armchair with arms & deep cushion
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
    }
  } else if (item.category === "lamp") {
    addContactShadow(group, w, d, 0.16);
    const isTableLamp =
      h <= 0.68 ||
      normName.includes("mesa") ||
      normName.includes("mesita") ||
      normName.includes("escritorio") ||
      normName.includes("fado") ||
      normName.includes("forsa");
    const shadeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.colorHex),
      roughness: 0.85,
      emissive: new THREE.Color(0xfff1d6),
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    });

    if (isTableLamp && (normName.includes("esfera") || normName.includes("fado"))) {
      // Frosted glass orb table lamp (e.g. FADO)
      const r = Math.min(w, d, h) * 0.48;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.55, r * 0.62, 0.024, 24),
        oakLegMat,
      );
      base.position.y = 0.012;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(r, 24, 20),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(item.colorHex),
          roughness: 0.25,
          emissive: new THREE.Color(0xfff1d4),
          emissiveIntensity: 0.42,
        }),
      );
      orb.position.y = Math.max(r, h - r);
      orb.castShadow = true;
      group.add(base, orb);
    } else if (isTableLamp && (normName.includes("escritorio") || normName.includes("forsa"))) {
      // Articulated metal desk task lamp
      const metalMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(item.colorHex),
        roughness: 0.28,
        metalness: 0.78,
      });
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.08, 0.024, 24),
        metalMat,
      );
      base.position.set(0, 0.012, -0.03);
      const lowerArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.009, h * 0.56, 10),
        metalMat,
      );
      lowerArm.position.set(0, h * 0.28, -0.05);
      lowerArm.rotation.x = -0.22;
      const upperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.008, h * 0.46, 10),
        metalMat,
      );
      upperArm.position.set(0, h * 0.66, -0.01);
      upperArm.rotation.x = 0.58;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.068, 0.11, 20, 1, true),
        metalMat,
      );
      cone.position.set(0, h * 0.78, 0.075);
      cone.rotation.x = 0.35;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff7e2 }),
      );
      bulb.position.set(0, h * 0.74, 0.085);
      group.add(base, lowerArm, upperArm, cone, bulb);
    } else if (isTableLamp) {
      // Proportional bedside / ceramic table lamp
      const r = Math.min(w, d) * 0.46;
      const baseH = h * 0.44;
      const ceramicMat = new THREE.MeshStandardMaterial({
        color: normName.includes("laton") ? 0xc5a86b : 0xd9cfc0,
        roughness: normName.includes("laton") ? 0.25 : 0.48,
        metalness: normName.includes("laton") ? 0.85 : 0.05,
      });
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.42, r * 0.62, baseH, 24),
        ceramicMat,
      );
      base.position.y = baseH / 2;
      base.castShadow = true;
      group.add(base);

      const stemH = h * 0.2;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.012, stemH, 12),
        brassMat,
      );
      stem.position.y = baseH + stemH / 2;
      group.add(stem);

      const shadeH = h * 0.44;
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.72, r, shadeH, 24, 1, true),
        shadeMat,
      );
      shade.position.y = h - shadeH / 2;
      shade.castShadow = true;
      group.add(shade);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff7e2 }),
      );
      bulb.position.y = h - shadeH * 0.55;
      group.add(bulb);
    } else {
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
    }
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

  // Mark physical furniture meshes for raycasting BEFORE adding non-interactive overlays
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData = { entityType: "furniture", entityId: item.id };
    }
  });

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

  // Toggleable red warning highlight when placed inside a door's opening swing range
  if (item.category !== "rug") {
    const conflictOverlay = new THREE.Group();
    conflictOverlay.name = "__doorConflictOverlay";
    conflictOverlay.visible = false;

    const tintH = Math.max(0.14, h);
    const tintBox = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.018, tintH + 0.014, d + 0.018),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    tintBox.position.y = tintH * 0.5 + 0.005;
    tintBox.renderOrder = 6;
    tintBox.raycast = () => {};
    conflictOverlay.add(tintBox);

    const cage = new THREE.LineSegments(
      new THREE.EdgesGeometry(
        new THREE.BoxGeometry(w + 0.032, tintH + 0.024, d + 0.032),
      ),
      new THREE.LineBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.95,
      }),
    );
    cage.position.y = tintH * 0.5 + 0.005;
    cage.renderOrder = 7;
    cage.raycast = () => {};
    conflictOverlay.add(cage);

    const floorAlert = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.06, 0.012, d + 0.06)),
      new THREE.LineBasicMaterial({
        color: 0xb91c1c,
        transparent: true,
        opacity: 0.95,
      }),
    );
    floorAlert.position.y = 0.018;
    floorAlert.renderOrder = 7;
    floorAlert.raycast = () => {};
    conflictOverlay.add(floorAlert);

    group.add(conflictOverlay);
  }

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

  const openingMetrics =
    el.placement === "wall"
      ? getWallOpeningMetrics(el, room, WALL_THICKNESS_M)
      : null;

  const w = openingMetrics
    ? openingMetrics.widthM
    : Math.max(0.05, el.widthCm * CM_TO_M);
  const d = Math.max(0.02, el.depthCm * CM_TO_M);
  const h = openingMetrics
    ? openingMetrics.heightM
    : el.kind === "column" || el.kind === "round-column"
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
    const wallT = WALL_THICKNESS_M;
    const wallMidZ = -wallT * 0.5;
    const frameT = 0.052;
    const frameD = wallT + 0.012; // Spans cleanly from exterior face to interior face inside the cutout
    const innerW = Math.max(0.14, w - frameT * 2);
    const innerH = Math.max(0.14, h - frameT * 2);

    // True translucent architectural glazing seated inside the wall cavity (see-through from inside & outside)
    const glassTint =
      room.lightingPreset === "evening"
        ? 0x7f9bb8
        : room.lightingPreset === "warm"
          ? 0xf4eadb
          : 0xd8eaf5;
    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(innerW, innerH),
      new THREE.MeshPhysicalMaterial({
        color: glassTint,
        roughness: 0.06,
        metalness: 0.08,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    glassPane.position.z = wallMidZ - 0.004;
    group.add(glassPane);

    // Full-depth architectural jamb frame embedded inside the wall opening
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(w, frameT, frameD),
      primaryMat,
    );
    topBar.position.set(0, h / 2 - frameT / 2, wallMidZ);
    topBar.castShadow = true;
    topBar.receiveShadow = true;

    const bottomBar = topBar.clone();
    bottomBar.position.y = -h / 2 + frameT / 2;

    const leftBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameT, innerH, frameD),
      primaryMat,
    );
    leftBar.position.set(-w / 2 + frameT / 2, 0, wallMidZ);
    leftBar.castShadow = true;
    leftBar.receiveShadow = true;

    const rightBar = leftBar.clone();
    rightBar.position.x = w / 2 - frameT / 2;

    group.add(topBar, bottomBar, leftBar, rightBar);

    // Slim interior & exterior casing overlap (10 mm proud) so wall seams stay crisp
    const trimMat = primaryMat.clone();
    const trimT = 0.022;
    const trimD = 0.01;
    const trimOverlap = 0.014;
    for (const tz of [trimD * 0.5, -wallT - trimD * 0.5]) {
      const tTop = new THREE.Mesh(
        new THREE.BoxGeometry(w + trimOverlap * 2, trimT, trimD),
        trimMat,
      );
      tTop.position.set(0, h / 2 + trimOverlap - trimT / 2, tz);
      const tBot = tTop.clone();
      tBot.position.y = -h / 2 - trimOverlap + trimT / 2;
      const tL = new THREE.Mesh(
        new THREE.BoxGeometry(trimT, h + trimOverlap * 2 - trimT * 2, trimD),
        trimMat,
      );
      tL.position.set(-w / 2 - trimOverlap + trimT / 2, 0, tz);
      const tR = tL.clone();
      tR.position.x = w / 2 + trimOverlap - trimT / 2;
      group.add(tTop, tBot, tL, tR);
    }

    // Recessed inner sash mullions seated in the middle of the wall reveal
    const sashD = 0.036;
    if (w >= 0.85) {
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, innerH, sashD),
        primaryMat,
      );
      mullion.position.set(0, 0, wallMidZ);
      mullion.castShadow = true;
      group.add(mullion);
    }
    if (el.kind === "french-window" || h >= 1.5) {
      const transom = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, 0.032, sashD * 0.9),
        primaryMat,
      );
      transom.position.set(0, -h * 0.14, wallMidZ);
      group.add(transom);
    }

    // Minimalist handle recessed inside the interior reveal (does not protrude into the room)
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0x9b9a96,
      roughness: 0.28,
      metalness: 0.82,
    });
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.11, 0.022),
      handleMat,
    );
    handle.position.set(
      w >= 0.85 ? 0.024 : w / 2 - frameT * 0.6,
      -0.04,
      wallMidZ + sashD * 0.5 + 0.01,
    );
    group.add(handle);

    // Architectural window sill spanning the wall cavity with a subtle 3.2 cm interior lip
    if (el.kind === "window") {
      const sillLipIn = 0.032;
      const sillLipOut = 0.018;
      const sillDepth = wallT + sillLipIn + sillLipOut;
      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.055, 0.028, sillDepth),
        primaryMat,
      );
      sill.position.set(
        0,
        -h / 2 - 0.014,
        -wallT - sillLipOut + sillDepth * 0.5,
      );
      sill.castShadow = true;
      sill.receiveShadow = true;
      group.add(sill);
    }

    selW = w + 0.04;
    selH = h + 0.04;
    selD = wallT + 0.04;
    selCenterZ = wallMidZ;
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
    const wallT = WALL_THICKNESS_M;
    const wallMidZ = -wallT * 0.5;
    const jambT = 0.034;
    const trimW = 0.058;
    const trimD = 0.014;
    const trimOverlap = trimW - jambT;
    const leafW = Math.max(0.36, w - jambT * 2);
    const leafH = Math.max(1.2, h - jambT);

    // Full-depth door jamb lining (galce) seated strictly inside the carved wall opening
    const leftJamb = new THREE.Mesh(
      new THREE.BoxGeometry(jambT, h, wallT + 0.004),
      primaryMat,
    );
    leftJamb.position.set(-w / 2 + jambT / 2, 0, wallMidZ);
    const rightJamb = leftJamb.clone();
    rightJamb.position.x = w / 2 - jambT / 2;
    const topJamb = new THREE.Mesh(
      new THREE.BoxGeometry(w, jambT, wallT + 0.004),
      primaryMat,
    );
    topJamb.position.set(0, h / 2 - jambT / 2, wallMidZ);
    group.add(leftJamb, rightJamb, topJamb);

    // Slim architectural architrave trim (tapajuntas) on BOTH interior and exterior wall faces
    for (const tz of [trimD * 0.5, -wallT - trimD * 0.5]) {
      const leftTrim = new THREE.Mesh(
        new THREE.BoxGeometry(trimW, h + trimOverlap, trimD),
        primaryMat,
      );
      leftTrim.position.set(-w / 2 - trimOverlap + trimW / 2, trimOverlap * 0.5, tz);
      const rightTrim = leftTrim.clone();
      rightTrim.position.x = w / 2 + trimOverlap - trimW / 2;
      const topTrim = new THREE.Mesh(
        new THREE.BoxGeometry(w + trimOverlap * 2, trimW, trimD),
        primaryMat,
      );
      topTrim.position.set(0, h / 2 + trimOverlap - trimW / 2, tz);
      group.add(leftTrim, rightTrim, topTrim);
    }

    // Recessed door leaf seated inside the wall thickness (visible from both inside & outside)
    const leafMat = primaryMat.clone();
    leafMat.color.offsetHSL(0, 0, -0.025);
    const leafThickness = 0.042;
    const leafZ = -wallT * 0.45;
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(leafW, leafH, leafThickness),
      leafMat,
    );
    leaf.position.set(0, -jambT / 2, leafZ);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    group.add(leaf);

    // Subtle inset architectural molding rectangle on BOTH faces of the door leaf
    const insetMat = leafMat.clone();
    insetMat.color.offsetHSL(0, 0, -0.035);
    for (const side of [-1, 1]) {
      const inset = new THREE.Mesh(
        new THREE.BoxGeometry(leafW * 0.72, leafH * 0.78, 0.006),
        insetMat,
      );
      inset.position.set(0, -jambT / 2, leafZ + side * (leafThickness * 0.5 + 0.002));
      group.add(inset);
    }

    // Brass lever door handles on BOTH interior and exterior faces at ~102 cm from floor
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0xc2a66c,
      roughness: 0.24,
      metalness: 0.85,
    });
    const handleY = Math.min(h / 2 - 0.3, 1.02 - h / 2);
    for (const side of [-1, 1]) {
      const faceZ = leafZ + side * (leafThickness * 0.5);
      const rosette = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.01, 16),
        handleMat,
      );
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(leafW / 2 - 0.085, handleY, faceZ + side * 0.005);
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, 0.024, 10),
        handleMat,
      );
      neck.rotation.x = Math.PI / 2;
      neck.position.set(leafW / 2 - 0.085, handleY, faceZ + side * 0.018);
      const lever = new THREE.Mesh(
        new THREE.BoxGeometry(0.105, 0.015, 0.014),
        handleMat,
      );
      lever.position.set(leafW / 2 - 0.128, handleY, faceZ + side * 0.03);
      group.add(rosette, lever, neck);
    }

    selW = w + trimOverlap * 2 + 0.02;
    selH = h + trimOverlap + 0.02;
    selD = wallT + trimD * 2 + 0.02;
    selCenterZ = wallMidZ;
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
    const offsetM = openingMetrics
      ? openingMetrics.offsetXCm * CM_TO_M
      : el.offsetXCm * CM_TO_M;
    const floorAnchored = el.kind === "door" || el.kind === "french-window";
    const yM = openingMetrics
      ? openingMetrics.centerYM
      : floorAnchored
        ? h / 2
        : el.centerYCm * CM_TO_M;
    const inwardOffsetM = openingMetrics ? 0 : 0.002;

    group.position.set(
      anchor.anchorXCm * CM_TO_M +
        anchor.rightX * offsetM +
        anchor.inwardX * inwardOffsetM,
      yM,
      anchor.anchorZCm * CM_TO_M +
        anchor.rightZ * offsetM +
        anchor.inwardZ * inwardOffsetM,
    );
    group.rotation.y = anchor.rotY;
  } else {
    group.position.set(el.xCm * CM_TO_M, 0, el.zCm * CM_TO_M);
    group.rotation.y = THREE.MathUtils.degToRad(el.rotationDeg);
  }

  return group;
}
