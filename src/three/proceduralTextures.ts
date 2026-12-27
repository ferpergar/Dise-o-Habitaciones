import * as THREE from "three";
import type { ArtworkMotif, RoomConfig } from "../types/studio";

export function createOakFloorTexture(
  tone: RoomConfig["floorTone"],
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const palettes: Record<
    RoomConfig["floorTone"],
    { base: string; planks: string[]; seam: string }
  > = {
    "oak-natural": {
      base: "#c8ad88",
      planks: ["#cbb08c", "#c3a67f", "#d0b692", "#bfa179", "#c9ae89"],
      seam: "rgba(92, 68, 42, 0.28)",
    },
    "oak-light": {
      base: "#dfd2be",
      planks: ["#e3d7c4", "#dcd0bb", "#e7dccb", "#d7cab4", "#e0d4c0"],
      seam: "rgba(128, 114, 94, 0.22)",
    },
    "ash-grey": {
      base: "#b9b6ae",
      planks: ["#bfbcb4", "#b4b1a9", "#c4c1b9", "#aeaba3", "#bab7af"],
      seam: "rgba(74, 72, 68, 0.25)",
    },
  };

  const palette = palettes[tone];
  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, 512, 512);

  const plankRows = 8;
  const rowH = 512 / plankRows;

  for (let row = 0; row < plankRows; row++) {
    const y = row * rowH;
    const offset = (row % 2) * 160 + (row % 3) * 48;
    const splits = [0, (offset % 320) + 96, 512];

    for (let s = 0; s < splits.length - 1; s++) {
      const x0 = splits[s];
      const x1 = splits[s + 1];
      ctx.fillStyle = palette.planks[(row * 3 + s) % palette.planks.length];
      ctx.fillRect(x0, y, x1 - x0, rowH);

      // Subtle wood grain lines
      ctx.strokeStyle = "rgba(90, 68, 44, 0.08)";
      ctx.lineWidth = 1;
      for (let g = 0; g < 10; g++) {
        const gy = y + (g + 0.5) * (rowH / 10);
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        ctx.bezierCurveTo(
          x0 + (x1 - x0) * 0.33,
          gy + Math.sin(row + g) * 2.2,
          x0 + (x1 - x0) * 0.66,
          gy - Math.cos(row + g) * 2.2,
          x1,
          gy,
        );
        ctx.stroke();
      }

      // Vertical plank joint
      ctx.strokeStyle = palette.seam;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x1, y + rowH);
      ctx.stroke();
    }

    // Horizontal plank seam
    ctx.strokeStyle = palette.seam;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3.5, 3.5);
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  return texture;
}

export function createArtworkTexture(
  motif: ArtworkMotif,
  hasMat: boolean,
  aspectRatio: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const baseSize = 512;
  const width = aspectRatio >= 1 ? baseSize : Math.round(baseSize * aspectRatio);
  const height = aspectRatio >= 1 ? Math.round(baseSize / aspectRatio) : baseSize;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(256, width);
  canvas.height = Math.max(256, height);
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;

  // Paper / passe-partout backing
  ctx.fillStyle = "#f7f5f0";
  ctx.fillRect(0, 0, w, h);

  const pad = hasMat ? Math.round(Math.min(w, h) * 0.13) : Math.round(Math.min(w, h) * 0.03);
  const ax = pad;
  const ay = pad;
  const aw = w - pad * 2;
  const ah = h - pad * 2;

  // Inner subtle mat bevel when passe-partout is enabled
  if (hasMat) {
    ctx.strokeStyle = "rgba(30, 28, 24, 0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(ax - 1, ay - 1, aw + 2, ah + 2);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(ax, ay, aw, ah);
  ctx.clip();

  if (motif === "bauhaus") {
    ctx.fillStyle = "#efeae0";
    ctx.fillRect(ax, ay, aw, ah);

    ctx.fillStyle = "#222426";
    ctx.beginPath();
    ctx.arc(ax + aw * 0.36, ay + ah * 0.38, Math.min(aw, ah) * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#c87d55";
    ctx.fillRect(ax + aw * 0.44, ay + ah * 0.35, aw * 0.34, ah * 0.42);

    ctx.fillStyle = "#d9c39b";
    ctx.beginPath();
    ctx.arc(ax + aw * 0.62, ay + ah * 0.65, Math.min(aw, ah) * 0.16, 0, Math.PI, true);
    ctx.fill();

    ctx.strokeStyle = "#1c1c1c";
    ctx.lineWidth = Math.max(2, aw * 0.012);
    ctx.beginPath();
    ctx.moveTo(ax + aw * 0.16, ay + ah * 0.78);
    ctx.lineTo(ax + aw * 0.84, ay + ah * 0.78);
    ctx.stroke();
  } else if (motif === "horizon") {
    const grad = ctx.createLinearGradient(ax, ay, ax, ay + ah);
    grad.addColorStop(0, "#dbe2e6");
    grad.addColorStop(0.54, "#ede8de");
    grad.addColorStop(0.56, "#c2b49d");
    grad.addColorStop(1, "#8d8274");
    ctx.fillStyle = grad;
    ctx.fillRect(ax, ay, aw, ah);

    // Distant Nordic mountain ridge
    ctx.fillStyle = "rgba(88, 96, 102, 0.55)";
    ctx.beginPath();
    ctx.moveTo(ax, ay + ah * 0.58);
    ctx.quadraticCurveTo(ax + aw * 0.28, ay + ah * 0.41, ax + aw * 0.56, ay + ah * 0.54);
    ctx.quadraticCurveTo(ax + aw * 0.78, ay + ah * 0.45, ax + aw, ay + ah * 0.56);
    ctx.lineTo(ax + aw, ay + ah * 0.62);
    ctx.lineTo(ax, ay + ah * 0.62);
    ctx.closePath();
    ctx.fill();

    // Soft pale sun
    ctx.fillStyle = "rgba(250, 246, 236, 0.88)";
    ctx.beginPath();
    ctx.arc(ax + aw * 0.72, ay + ah * 0.28, Math.min(aw, ah) * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === "botanical") {
    ctx.fillStyle = "#f2efe7";
    ctx.fillRect(ax, ay, aw, ah);

    ctx.strokeStyle = "#3c4b3d";
    ctx.lineWidth = Math.max(2.5, Math.min(aw, ah) * 0.012);
    ctx.lineCap = "round";

    // Main curved stem
    ctx.beginPath();
    ctx.moveTo(ax + aw * 0.42, ay + ah * 0.88);
    ctx.bezierCurveTo(
      ax + aw * 0.38,
      ay + ah * 0.58,
      ax + aw * 0.58,
      ay + ah * 0.36,
      ax + aw * 0.52,
      ay + ah * 0.14,
    );
    ctx.stroke();

    // Organic olive leaves
    const leaves = [
      { x: 0.43, y: 0.72, a: -0.7, r: 0.11 },
      { x: 0.47, y: 0.62, a: 0.65, r: 0.12 },
      { x: 0.48, y: 0.48, a: -0.8, r: 0.13 },
      { x: 0.53, y: 0.38, a: 0.6, r: 0.12 },
      { x: 0.51, y: 0.25, a: -0.55, r: 0.1 },
    ];
    ctx.fillStyle = "#6c7d68";
    for (const leaf of leaves) {
      ctx.save();
      ctx.translate(ax + aw * leaf.x, ay + ah * leaf.y);
      ctx.rotate(leaf.a);
      ctx.beginPath();
      ctx.ellipse(
        Math.min(aw, ah) * leaf.r * 0.6,
        0,
        Math.min(aw, ah) * leaf.r,
        Math.min(aw, ah) * leaf.r * 0.38,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }
  } else if (motif === "arches") {
    ctx.fillStyle = "#f1ece3";
    ctx.fillRect(ax, ay, aw, ah);

    // Tall terracotta arch
    ctx.fillStyle = "#b97352";
    const archW = aw * 0.46;
    const archX = ax + aw * 0.18;
    const archTop = ay + ah * 0.22;
    ctx.beginPath();
    ctx.arc(archX + archW / 2, archTop + archW / 2, archW / 2, Math.PI, 0);
    ctx.lineTo(archX + archW, ay + ah * 0.86);
    ctx.lineTo(archX, ay + ah * 0.86);
    ctx.closePath();
    ctx.fill();

    // Overlapping sand arch
    ctx.fillStyle = "#d9c7ad";
    const arch2W = aw * 0.38;
    const arch2X = ax + aw * 0.46;
    const arch2Top = ay + ah * 0.42;
    ctx.beginPath();
    ctx.arc(arch2X + arch2W / 2, arch2Top + arch2W / 2, arch2W / 2, Math.PI, 0);
    ctx.lineTo(arch2X + arch2W, ay + ah * 0.86);
    ctx.lineTo(arch2X, ay + ah * 0.86);
    ctx.closePath();
    ctx.fill();

    // Crisp black outline echo
    ctx.strokeStyle = "#242220";
    ctx.lineWidth = Math.max(2, aw * 0.008);
    ctx.beginPath();
    ctx.arc(ax + aw * 0.65, ay + ah * 0.26, Math.min(aw, ah) * 0.1, 0, Math.PI * 2);
    ctx.stroke();
  } else if (motif === "monochrome") {
    ctx.fillStyle = "#f4f3ef";
    ctx.fillRect(ax, ay, aw, ah);

    ctx.fillStyle = "#1f1f1e";
    ctx.beginPath();
    ctx.moveTo(ax + aw * 0.18, ay + ah * 0.24);
    ctx.bezierCurveTo(
      ax + aw * 0.72,
      ay + ah * 0.12,
      ax + aw * 0.86,
      ay + ah * 0.68,
      ax + aw * 0.56,
      ay + ah * 0.82,
    );
    ctx.bezierCurveTo(
      ax + aw * 0.24,
      ay + ah * 0.92,
      ax + aw * 0.08,
      ay + ah * 0.5,
      ax + aw * 0.18,
      ay + ah * 0.24,
    );
    ctx.fill();

    ctx.strokeStyle = "#f4f3ef";
    ctx.lineWidth = Math.max(3, aw * 0.014);
    ctx.beginPath();
    ctx.moveTo(ax + aw * 0.22, ay + ah * 0.56);
    ctx.quadraticCurveTo(ax + aw * 0.54, ay + ah * 0.42, ax + aw * 0.78, ay + ah * 0.62);
    ctx.stroke();
  } else {
    // nordic-grid
    ctx.fillStyle = "#ebe5d9";
    ctx.fillRect(ax, ay, aw, ah);

    const cols = 4;
    const rows = 5;
    const cellW = (aw * 0.76) / cols;
    const cellH = (ah * 0.76) / rows;
    const startX = ax + aw * 0.12;
    const startY = ay + ah * 0.12;
    const tones = ["#d4c5ae", "#c7b299", "#8c7a66", "#dfd6c7", "#3b3936"];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = tones[(r * 2 + c * 3) % tones.length];
        ctx.fillRect(
          startX + c * cellW + 4,
          startY + r * cellH + 4,
          cellW - 8,
          cellH - 8,
        );
      }
    }
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  return texture;
}

export function createWoolRugTexture(
  hexColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 256, 256);

  // Woven boucle cross-hatch pattern
  ctx.strokeStyle = "rgba(60, 52, 42, 0.11)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  for (let i = 4; i < 256; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 3);
  texture.anisotropy = Math.min(maxAnisotropy, 4);
  return texture;
}
