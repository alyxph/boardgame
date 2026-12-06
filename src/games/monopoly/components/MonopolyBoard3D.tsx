import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  BOARD_TILES,
  COLOR_GROUP_META,
  MONOPOLY_TOKENS,
  getBoardGridPosition,
} from '../boardData';
import { calculateRent } from '../rules';
import type { BoardTile, MonopolySanitizedState, PropertyOwnership } from '../types';

export type MonopolyCameraPreset = 'iso' | 'top';

interface MonopolyBoard3DProps {
  gameState: MonopolySanitizedState;
  isMyTurn: boolean;
  displayPositions: Record<string, number>;
  movingPlayerId: string | null;
  visualDice: [number, number] | null;
  dicePhase: 'idle' | 'rolling' | 'reveal' | 'moving';
  isAnimatingMove: boolean;
  cameraPreset: MonopolyCameraPreset;
  cameraResetSeq: number;
  zoomRequest: { seq: number; delta: number };
  onSelectTile: (tileIndex: number) => void;
  onDrawCard: () => void;
}

const CORNER_SIZE = 1.48;
const SIDE_SIZE = 1.0;
const HALF_RING = 4.5 * SIDE_SIZE + CORNER_SIZE; // 5.98
const FRAME_HALF = 6.32;
const BOARD_TARGET_Y = 0.25;
const CAMERA_FOV = 39;
const CAMERA_FRAME = 0.91;
const DEFAULT_YAW = Math.PI / 4; // Diamond 2.5D: Festival Top, Pulau Left, START Bottom, Ke Pulau Right
const ISO_PITCH = THREE.MathUtils.degToRad(42);
const TOP_PITCH = THREE.MathUtils.degToRad(84);

function trackWorldCoord(trackIndex: number): { center: number; size: number } {
  if (trackIndex === 1) {
    return { center: -HALF_RING + CORNER_SIZE / 2, size: CORNER_SIZE };
  }
  if (trackIndex === 11) {
    return { center: HALF_RING - CORNER_SIZE / 2, size: CORNER_SIZE };
  }
  return { center: (trackIndex - 6) * SIDE_SIZE, size: SIDE_SIZE };
}

function tileIndexToWorld(tileIndex: number): {
  x: number;
  z: number;
  w: number;
  d: number;
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner';
} {
  const pos = getBoardGridPosition(tileIndex);
  const col = trackWorldCoord(pos.col);
  const row = trackWorldCoord(pos.row);
  return { x: col.center, z: row.center, w: col.size, d: row.size, side: pos.side };
}

function getSideRimOffset(
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner',
  amount: number,
): { dx: number; dz: number } {
  switch (side) {
    case 'bottom':
      return { dx: 0, dz: amount };
    case 'left':
      return { dx: -amount, dz: 0 };
    case 'top':
      return { dx: 0, dz: -amount };
    case 'right':
      return { dx: amount, dz: 0 };
    default:
      return { dx: 0, dz: 0 };
  }
}

function frameBoard(
  camera: THREE.PerspectiveCamera,
  yaw: number,
  pitch: number,
  zoom: number,
) {
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) * CAMERA_FRAME;
  const halfWidth = halfHeight * Math.max(0.6, camera.aspect);
  let distance = 0;

  for (const x of [-FRAME_HALF, FRAME_HALF]) {
    for (const z of [-FRAME_HALF, FRAME_HALF]) {
      const right = x * cosYaw - z * sinYaw;
      const forward = x * sinYaw + z * cosYaw;
      for (const y of [-0.3 - BOARD_TARGET_Y, 1.5 - BOARD_TARGET_Y]) {
        const up = y * cosPitch - forward * sinPitch;
        const depth = forward * cosPitch + y * sinPitch;
        distance = Math.max(
          distance,
          depth + Math.max(Math.abs(right) / halfWidth, Math.abs(up) / halfHeight),
        );
      }
    }
  }

  const finalDist = distance / zoom;
  camera.position.set(
    finalDist * cosPitch * sinYaw,
    BOARD_TARGET_Y + finalDist * sinPitch,
    finalDist * cosPitch * cosYaw,
  );
  camera.lookAt(0, BOARD_TARGET_Y, 0);
}

function tileEmojiLabel(tile: BoardTile): string {
  switch (tile.kind) {
    case 'go':
      return 'START →';
    case 'railroad':
      return '🏝️';
    case 'utility':
      return tile.index === 12 ? '⚡' : '💧';
    case 'chance':
      return '?';
    case 'community':
      return '★';
    case 'tax':
      return '💸';
    case 'jail':
      return '🌴';
    case 'free_parking':
      return '🏆';
    case 'go_to_jail':
      return '⛵';
    default:
      return '';
  }
}

function drawTileCanvas(
  canvas: HTMLCanvasElement,
  tile: BoardTile,
  own: PropertyOwnership | undefined,
  ownerColor: string | null,
  liveRent: number | null,
  isFestival: boolean,
  festivalMultiplier: number,
  isHighlighted: boolean,
  canPickFestival: boolean,
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner',
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  let bg = '#F8FCFF';
  if (own?.houses === 5 && !own.mortgaged) bg = '#FEF3C7';
  else if (tile.kind === 'free_parking') bg = '#FEF9C3';
  else if (tile.kind === 'jail' || tile.kind === 'go_to_jail') bg = '#E0F2FE';
  else if (tile.kind === 'go') bg = '#DCFCE7';
  else if (tile.kind === 'railroad') bg = '#ECFEFF';
  else if (tile.kind === 'chance') bg = '#FFEDD5';
  else if (tile.kind === 'community') bg = '#FEF9C3';
  else if (tile.kind === 'tax') bg = '#FEE2E2';
  if (own?.mortgaged) bg = '#CBD5E1';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(W / 2, H / 2);
  if (side === 'left' || side === 'right') {
    ctx.rotate(-Math.PI / 2);
  } else if (side === 'corner') {
    ctx.rotate(-Math.PI / 4);
  }
  ctx.translate(-W / 2, -H / 2);

  const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
  if (groupMeta) {
    const stripH = Math.round(H * 0.24);
    const stripOnBottom = side === 'top' || side === 'left';
    ctx.fillStyle = groupMeta.color;
    ctx.fillRect(0, stripOnBottom ? H - stripH : 0, W, stripH);
  }

  const emoji = tileEmojiLabel(tile);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (side === 'corner') {
    if (emoji) {
      ctx.font = '900 54px Arial, sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(emoji, W / 2, H * 0.36);
    }
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(tile.shortName.toUpperCase(), W / 2, H * 0.68, W - 26);
  } else {
    const textCenterY = groupMeta
      ? side === 'top' || side === 'left'
        ? H * 0.34
        : H * 0.56
      : H * 0.44;
    if (emoji && !groupMeta) {
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(emoji, W / 2, H * 0.28);
    }
    ctx.font = '900 34px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(
      tile.shortName.toUpperCase(),
      W / 2,
      emoji && !groupMeta ? H * 0.56 : textCenterY,
      W - 18,
    );

    const priceY = groupMeta
      ? side === 'top' || side === 'left'
        ? H * 0.58
        : H * 0.8
      : H * 0.8;
    if (liveRent !== null && tile.kind !== 'utility') {
      ctx.font = '900 34px Arial, sans-serif';
      ctx.fillStyle = isFestival ? '#B45309' : '#047857';
      ctx.fillText(`$${liveRent}`, W / 2, priceY, W - 20);
    } else if (tile.price) {
      ctx.font = '800 30px Arial, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(`$${tile.price}`, W / 2, priceY, W - 20);
    }
  }

  if (isFestival) {
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(W - 82, 12, 70, 38);
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 4;
    ctx.strokeRect(W - 82, 12, 70, 38);
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillStyle = '#78350F';
    ctx.fillText(`×${festivalMultiplier}`, W - 47, 32);
  }

  if (ownerColor) {
    ctx.beginPath();
    ctx.arc(28, H - 28, 14, 0, Math.PI * 2);
    ctx.fillStyle = ownerColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }

  ctx.restore();

  if (canPickFestival) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, W - 18, H - 18);
  } else if (isHighlighted) {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, W - 18, H - 18);
  } else if (own?.houses === 5 && !own.mortgaged) {
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  }
}

function createCenterOceanTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 768, 768);
  grad.addColorStop(0, '#BCE6FA');
  grad.addColorStop(0.5, '#E2F5FE');
  grad.addColorStop(1, '#94CEE9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 768);

  ctx.fillStyle = 'rgba(72, 160, 206, 0.28)';
  ctx.beginPath();
  ctx.ellipse(180, 220, 110, 70, -0.3, 0, Math.PI * 2);
  ctx.ellipse(210, 480, 65, 115, 0.2, 0, Math.PI * 2);
  ctx.ellipse(520, 200, 140, 82, 0.15, 0, Math.PI * 2);
  ctx.ellipse(490, 470, 85, 110, -0.1, 0, Math.PI * 2);
  ctx.ellipse(610, 560, 70, 48, 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 14]);
  ctx.beginPath();
  ctx.arc(384, 384, 280, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(384, 384);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#0369A1';
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(-200, -48, 400, 96, 48);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 40px Arial, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('GET RICH MONOPOLI', 0, 2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDeckTexture(
  kind: 'chance' | 'community',
  remaining: number,
  active: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 176);
  if (kind === 'chance') {
    grad.addColorStop(0, '#FB923C');
    grad.addColorStop(1, '#EA580C');
  } else {
    grad.addColorStop(0, '#FDE047');
    grad.addColorStop(1, '#F59E0B');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 176);

  ctx.strokeStyle = active ? '#10B981' : kind === 'chance' ? '#7C2D12' : '#78350F';
  ctx.lineWidth = active ? 16 : 10;
  ctx.strokeRect(6, 6, 244, 164);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = kind === 'chance' ? '#FFFFFF' : '#78350F';
  ctx.font = '900 28px Arial, sans-serif';
  ctx.fillText(kind === 'chance' ? 'KESEMPATAN' : 'DANA UMUM', 128, 46);
  ctx.font = '900 54px Arial, sans-serif';
  ctx.fillText(kind === 'chance' ? '?' : '🏦', 128, 102);
  ctx.font = '800 22px Arial, sans-serif';
  ctx.fillText(active ? 'KETUK AMBIL!' : `${remaining} kartu`, 128, 148);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDieFaceTexture(val: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);

  const coords: Record<number, Array<[number, number]>> = {
    1: [[64, 64]],
    2: [
      [34, 34],
      [94, 94],
    ],
    3: [
      [34, 34],
      [64, 64],
      [94, 94],
    ],
    4: [
      [34, 34],
      [94, 34],
      [34, 94],
      [94, 94],
    ],
    5: [
      [34, 34],
      [94, 34],
      [64, 64],
      [34, 94],
      [94, 94],
    ],
    6: [
      [34, 30],
      [94, 30],
      [34, 64],
      [94, 64],
      [34, 98],
      [94, 98],
    ],
  };

  ctx.fillStyle = val === 1 ? '#DC2626' : '#0F172A';
  for (const [cx, cy] of coords[val] ?? coords[1]) {
    ctx.beginPath();
    ctx.arc(cx, cy, val === 1 ? 15 : 11, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rotationForTopFace(value: number): [number, number, number] {
  switch (value) {
    case 1:
      return [0, 0, 0];
    case 2:
      return [-Math.PI / 2, 0, 0];
    case 3:
      return [0, 0, Math.PI / 2];
    case 4:
      return [0, 0, -Math.PI / 2];
    case 5:
      return [Math.PI / 2, 0, 0];
    default:
      return [Math.PI, 0, 0];
  }
}

function createNameSprite(text: string, bgColor: string, isMe: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 68;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 220, 68);

  ctx.fillStyle = isMe ? '#FDE047' : bgColor;
  ctx.strokeStyle = isMe ? '#78350F' : '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(14, 10, 192, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 28px Arial, sans-serif';
  ctx.fillStyle = isMe ? '#451A03' : '#FFFFFF';
  ctx.fillText(text, 110, 35, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.95, 0.3, 1);
  return sprite;
}

function disposeGroupResources(group: THREE.Object3D) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
          m.map?.dispose();
        }
        m.dispose();
      }
    }
  });
}

function createBuildingMesh(
  tile: BoardTile,
  houses: number,
  ownerColor: string,
): THREE.Group {
  const group = new THREE.Group();

  if (tile.kind === 'railroad') {
    const sand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: '#FDE047', roughness: 0.75 }),
    );
    sand.position.y = 0.03;
    sand.receiveShadow = true;

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8),
      new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.7 }),
    );
    pole.position.y = 0.31;
    pole.castShadow = true;

    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.45 }),
    );
    canopy.position.y = 0.58;
    canopy.castShadow = true;

    group.add(sand, pole, canopy);
    return group;
  }

  if (houses <= 0 || tile.kind !== 'property') {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.028, 0.54, 8),
      new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.35, roughness: 0.35 }),
    );
    pole.position.y = 0.27;
    pole.castShadow = true;

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.17, 0.04),
      new THREE.MeshStandardMaterial({ color: ownerColor, roughness: 0.4 }),
    );
    flag.position.set(0.14, 0.44, 0);
    flag.castShadow = true;

    group.add(pole, flag);
    return group;
  }

  if (houses >= 5) {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      metalness: 0.48,
      roughness: 0.28,
    });
    const darkGoldMat = new THREE.MeshStandardMaterial({
      color: '#B45309',
      metalness: 0.35,
      roughness: 0.4,
    });
    const brightGoldMat = new THREE.MeshStandardMaterial({
      color: '#FEF08A',
      emissive: '#F59E0B',
      emissiveIntensity: 0.22,
      roughness: 0.25,
    });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.68), darkGoldMat);
    plinth.position.y = 0.05;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    if (tile.index === 26) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.35, 0.38, 16, 1, false),
        goldMat,
      );
      ring.position.y = 0.29;
      ring.castShadow = true;
      const topRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.29, 0.045, 8, 18),
        darkGoldMat,
      );
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.48;
      group.add(ring, topRim);
    } else if (tile.index === 11) {
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 4), goldMat);
      pyr.rotation.y = Math.PI / 4;
      pyr.position.y = 0.46;
      pyr.castShadow = true;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.19, 4), brightGoldMat);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 0.75;
      group.add(pyr, tip);
    } else if ([6, 9, 13, 29, 31, 39].includes(tile.index)) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.24, 0.92, 6),
        goldMat,
      );
      spire.position.y = 0.54;
      spire.castShadow = true;
      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.08, 8),
        darkGoldMat,
      );
      deck.position.y = 0.74;
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), brightGoldMat);
      flame.position.y = 1.04;
      group.add(spire, deck, flame);
    } else {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.54), goldMat);
      hall.position.y = 0.28;
      hall.castShadow = true;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        brightGoldMat,
      );
      dome.position.y = 0.46;
      dome.castShadow = true;
      const turretGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.52, 8);
      for (const [tx, tz] of [
        [-0.22, -0.22],
        [0.22, 0.22],
      ]) {
        const t = new THREE.Mesh(turretGeo, darkGoldMat);
        t.position.set(tx, 0.36, tz);
        t.castShadow = true;
        group.add(t);
      }
      group.add(hall, dome);
    }
    return group;
  }

  if (houses >= 3) {
    const hotelMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.42 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.48), hotelMat);
    body.position.y = 0.31;
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.22, 4), trimMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.73;
    roof.castShadow = true;
    group.add(body, roof);
    return group;
  }

  if (houses === 2) {
    const towerMat = new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.4 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.35 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.66, 0.44), towerMat);
    tower.position.y = 0.33;
    tower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.32), capMat);
    cap.position.y = 0.7;
    group.add(tower, cap);
    return group;
  }

  const wallMat = new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.45 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.3, 0.44), wallMat);
  wall.position.y = 0.15;
  wall.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.42;
  roof.castShadow = true;
  group.add(wall, roof);
  return group;
}

export function MonopolyBoard3D({
  gameState,
  isMyTurn,
  displayPositions,
  movingPlayerId,
  visualDice,
  dicePhase,
  isAnimatingMove,
  cameraPreset,
  cameraResetSeq,
  zoomRequest,
  onSelectTile,
  onDrawCard,
}: MonopolyBoard3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    gameState,
    isMyTurn,
    displayPositions,
    movingPlayerId,
    visualDice,
    dicePhase,
    isAnimatingMove,
    cameraPreset,
    onSelectTile,
    onDrawCard,
  });
  propsRef.current = {
    gameState,
    isMyTurn,
    displayPositions,
    movingPlayerId,
    visualDice,
    dicePhase,
    isAnimatingMove,
    cameraPreset,
    onSelectTile,
    onDrawCard,
  };

  const syncVisualsRef = useRef<(() => void) | null>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);
  const zoomDeltaRef = useRef<((delta: number) => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#66BCE8');

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, initW / initH, 0.5, 140);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.78));
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x3b82a6, 0.36));

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
    dirLight.position.set(10, 18, 9);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 48;
    dirLight.shadow.camera.left = -9;
    dirLight.shadow.camera.right = 9;
    dirLight.shadow.camera.top = 9;
    dirLight.shadow.camera.bottom = -9;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.025;
    scene.add(dirLight);

    const oceanPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({ color: '#58B0DC', roughness: 0.9 }),
    );
    oceanPlane.rotation.x = -Math.PI / 2;
    oceanPlane.position.y = -0.45;
    oceanPlane.receiveShadow = true;
    scene.add(oceanPlane);

    const frameBase = new THREE.Mesh(
      new THREE.BoxGeometry(FRAME_HALF * 2, 0.44, FRAME_HALF * 2),
      new THREE.MeshStandardMaterial({
        color: '#D99B26',
        roughness: 0.42,
        metalness: 0.18,
      }),
    );
    frameBase.position.y = -0.22;
    frameBase.receiveShadow = true;
    frameBase.castShadow = true;
    scene.add(frameBase);

    const centerOceanTex = createCenterOceanTexture();
    const centerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(9.0, 9.0),
      new THREE.MeshStandardMaterial({ map: centerOceanTex, roughness: 0.6 }),
    );
    centerFloor.rotation.x = -Math.PI / 2;
    centerFloor.position.y = 0.015;
    centerFloor.receiveShadow = true;
    scene.add(centerFloor);

    const sideMat = new THREE.MeshStandardMaterial({ color: '#E2ECF3', roughness: 0.55 });
    const invisibleHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const tileEntries: Array<{
      index: number;
      side: 'bottom' | 'left' | 'top' | 'right' | 'corner';
      canvas: HTMLCanvasElement;
      tex: THREE.CanvasTexture;
      topMat: THREE.MeshStandardMaterial;
      sig: string;
    }> = [];
    const tileHitMeshes: THREE.Mesh[] = [];

    for (const tile of BOARD_TILES) {
      const world = tileIndexToWorld(tile.index);
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(world.w - 0.05, 0.2, world.d - 0.05),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
      );
      mesh.position.set(world.x, 0.1, world.z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      scene.add(mesh);

      const hit = new THREE.Mesh(
        new THREE.PlaneGeometry(world.w - 0.02, world.d - 0.02),
        invisibleHitMat,
      );
      hit.rotation.x = -Math.PI / 2;
      hit.position.set(world.x, 0.22, world.z);
      hit.userData = { kind: 'tile', tileIndex: tile.index };
      scene.add(hit);
      tileHitMeshes.push(hit);

      tileEntries.push({
        index: tile.index,
        side: world.side,
        canvas,
        tex,
        topMat,
        sig: '',
      });
    }

    const deckGroup = new THREE.Group();
    scene.add(deckGroup);

    const communityTopMat = new THREE.MeshStandardMaterial({
      map: createDeckTexture('community', 12, false),
      roughness: 0.45,
    });
    const communitySideMat = new THREE.MeshStandardMaterial({
      color: '#D97706',
      roughness: 0.5,
    });
    const communityMesh = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 1.05), [
      communitySideMat,
      communitySideMat,
      communityTopMat,
      communitySideMat,
      communitySideMat,
      communitySideMat,
    ]);
    communityMesh.position.set(-1.95, 0.14, 1.55);
    communityMesh.rotation.y = -Math.PI / 4 - 0.12;
    communityMesh.castShadow = true;
    communityMesh.receiveShadow = true;
    communityMesh.userData = { kind: 'deck', deck: 'community' };

    const chanceTopMat = new THREE.MeshStandardMaterial({
      map: createDeckTexture('chance', 12, false),
      roughness: 0.45,
    });
    const chanceSideMat = new THREE.MeshStandardMaterial({
      color: '#C2410C',
      roughness: 0.5,
    });
    const chanceMesh = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 1.05), [
      chanceSideMat,
      chanceSideMat,
      chanceTopMat,
      chanceSideMat,
      chanceSideMat,
      chanceSideMat,
    ]);
    chanceMesh.position.set(1.95, 0.14, -1.55);
    chanceMesh.rotation.y = -Math.PI / 4 + 0.12;
    chanceMesh.castShadow = true;
    chanceMesh.receiveShadow = true;
    chanceMesh.userData = { kind: 'deck', deck: 'chance' };

    deckGroup.add(communityMesh, chanceMesh);
    const deckHitMeshes: THREE.Mesh[] = [communityMesh, chanceMesh];

    const diceMats = [3, 4, 1, 6, 2, 5].map(
      (v) =>
        new THREE.MeshStandardMaterial({
          map: createDieFaceTexture(v),
          roughness: 0.35,
        }),
    );
    const diceGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const diceA = new THREE.Mesh(diceGeo, diceMats);
    const diceB = new THREE.Mesh(diceGeo, diceMats);
    diceA.castShadow = true;
    diceB.castShadow = true;
    diceA.visible = false;
    diceB.visible = false;
    scene.add(diceA, diceB);

    const buildingMap = new Map<
      number,
      { group: THREE.Group; sig: string; dropStart: number; dropping: boolean }
    >();
    const buildingLayer = new THREE.Group();
    scene.add(buildingLayer);

    const pawnBodyGeo = new THREE.CylinderGeometry(0.14, 0.27, 0.44, 20);
    const pawnCollarGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20);
    const pawnHeadGeo = new THREE.SphereGeometry(0.17, 20, 14);
    const pawnRingGeo = new THREE.RingGeometry(0.28, 0.38, 28);

    const pawnMap = new Map<
      string,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ring: THREE.Mesh;
        sprite: THREE.Sprite;
        fromX: number;
        fromZ: number;
        targetX: number;
        targetZ: number;
        animStart: number;
        animating: boolean;
      }
    >();

    let lastDeckSig = '';
    let lastDicePhase: 'idle' | 'rolling' | 'reveal' | 'moving' = 'idle';
    let diceDropStart = 0;
    let diceSpinA = 0;
    let diceSpinB = 0;
    let needsRender = true;
    let isInitialSync = true;

    const syncVisuals = () => {
      needsRender = true;
      const {
        gameState: curState,
        isMyTurn: curTurn,
        displayPositions: curDisp,
        movingPlayerId: curMoving,
        visualDice: curDice,
        dicePhase: curDicePhase,
        isAnimatingMove: curAnim,
      } = propsRef.current;

      const now = performance.now();
      const activePlayer = curState.players[curState.currentTurnIndex] ?? null;
      const activeVisualPos = activePlayer
        ? (curDisp[activePlayer.id] ?? activePlayer.position)
        : null;

      for (const entry of tileEntries) {
        const tile = BOARD_TILES[entry.index];
        const own = curState.properties[entry.index];
        const owner = own ? curState.players.find((p) => p.id === own.ownerId) ?? null : null;
        const ownerColor = owner
          ? MONOPOLY_TOKENS[owner.tokenIndex % MONOPOLY_TOKENS.length].bg
          : null;
        const isHighlighted = !curAnim && activeVisualPos === entry.index;
        const isFestival = curState.festivalTileIndex === entry.index;
        const canPickFestival = Boolean(
          curTurn &&
          !curAnim &&
          curState.turnStage === 'select_festival' &&
          own?.ownerId === curState.myPlayerId &&
          !own.mortgaged &&
          tile.kind === 'property',
        );
        const liveRent =
          own && !own.mortgaged
            ? calculateRent(
              {
                properties: curState.properties,
                festivalTileIndex: curState.festivalTileIndex,
                festivalMultiplier: curState.festivalMultiplier,
              },
              entry.index,
              7,
            )
            : null;
        const sig = `${own?.ownerId ?? ''}|${own?.houses ?? -1}|${own?.mortgaged ? 1 : 0}|${liveRent ?? ''}|${isFestival ? curState.festivalMultiplier : 0}|${isHighlighted ? 1 : 0}|${canPickFestival ? 1 : 0}`;
        if (sig !== entry.sig) {
          entry.sig = sig;
          drawTileCanvas(
            entry.canvas,
            tile,
            own,
            ownerColor,
            liveRent,
            isFestival,
            curState.festivalMultiplier,
            isHighlighted,
            canPickFestival,
            entry.side,
          );
          entry.tex.needsUpdate = true;
        }
      }

      for (const [tileIdx, bEntry] of buildingMap.entries()) {
        const own = curState.properties[tileIdx];
        if (!own || own.mortgaged) {
          buildingLayer.remove(bEntry.group);
          disposeGroupResources(bEntry.group);
          buildingMap.delete(tileIdx);
        }
      }
      for (const [idxStr, own] of Object.entries(curState.properties)) {
        if (own.mortgaged) continue;
        const tileIdx = Number(idxStr);
        const tile = BOARD_TILES[tileIdx];
        if (!tile) continue;
        const owner = curState.players.find((p) => p.id === own.ownerId);
        const ownerColor = owner
          ? MONOPOLY_TOKENS[owner.tokenIndex % MONOPOLY_TOKENS.length].bg
          : '#3B82F6';
        const sig = `${own.ownerId}|${own.houses}`;
        const existing = buildingMap.get(tileIdx);
        if (!existing || existing.sig !== sig) {
          if (existing) {
            buildingLayer.remove(existing.group);
            disposeGroupResources(existing.group);
          }
          const world = tileIndexToWorld(tileIdx);
          const rim = getSideRimOffset(world.side, 0.28);
          const meshGroup = createBuildingMesh(tile, own.houses, ownerColor);
          meshGroup.position.set(world.x + rim.dx, isInitialSync ? 0.2 : 0.9, world.z + rim.dz);
          meshGroup.rotation.y = -Math.PI / 4;
          buildingLayer.add(meshGroup);
          buildingMap.set(tileIdx, {
            group: meshGroup,
            sig,
            dropStart: now,
            dropping: !isInitialSync,
          });
        }
      }

      const activeIds = new Set(curState.players.filter((p) => !p.bankrupt).map((p) => p.id));
      for (const [pid, pEntry] of pawnMap.entries()) {
        if (!activeIds.has(pid)) {
          scene.remove(pEntry.group);
          pEntry.mat.dispose();
          (pEntry.ring.material as THREE.Material).dispose();
          pEntry.sprite.material.map?.dispose();
          pEntry.sprite.material.dispose();
          pawnMap.delete(pid);
        }
      }

      const grouped = new Map<number, string[]>();
      for (const p of curState.players) {
        if (p.bankrupt) continue;
        const posIdx = curDisp[p.id] ?? p.position;
        const arr = grouped.get(posIdx) ?? [];
        arr.push(p.id);
        grouped.set(posIdx, arr);
      }

      for (const p of curState.players) {
        if (p.bankrupt) continue;
        const posIdx = curDisp[p.id] ?? p.position;
        const groupList = grouped.get(posIdx) ?? [p.id];
        const slotIdx = Math.max(0, groupList.indexOf(p.id));
        const world = tileIndexToWorld(posIdx);
        const inner = getSideRimOffset(world.side, -0.2);
        const angle = (slotIdx / Math.max(1, groupList.length)) * Math.PI * 2;
        const spread = groupList.length > 1 ? 0.24 : 0;
        const tx = world.x + inner.dx + Math.cos(angle) * spread;
        const tz = world.z + inner.dz + Math.sin(angle) * spread;
        const tok = MONOPOLY_TOKENS[p.tokenIndex % MONOPOLY_TOKENS.length];
        const isActive = activePlayer?.id === p.id;
        const isMoving = curMoving === p.id;

        let entry = pawnMap.get(p.id);
        if (!entry) {
          const pGroup = new THREE.Group();
          const mat = new THREE.MeshStandardMaterial({
            color: tok.bg,
            roughness: 0.36,
            metalness: 0.08,
          });
          const body = new THREE.Mesh(pawnBodyGeo, mat);
          body.position.y = 0.22;
          body.castShadow = true;

          const collar = new THREE.Mesh(pawnCollarGeo, mat);
          collar.position.y = 0.44;
          collar.castShadow = true;

          const head = new THREE.Mesh(pawnHeadGeo, mat);
          head.position.y = 0.59;
          head.castShadow = true;

          const ringMat = new THREE.MeshBasicMaterial({
            color: '#FACC15',
            side: THREE.DoubleSide,
          });
          const ring = new THREE.Mesh(pawnRingGeo, ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.025;
          ring.visible = isActive;

          const labelText = p.id === curState.myPlayerId ? 'Anda' : p.name.split(' ')[0];
          const sprite = createNameSprite(labelText, tok.bg, p.id === curState.myPlayerId);
          sprite.position.set(0, 1.02, 0);

          pGroup.add(body, collar, head, ring, sprite);
          pGroup.position.set(tx, 0.2, tz);
          scene.add(pGroup);

          entry = {
            group: pGroup,
            mat,
            ring,
            sprite,
            fromX: tx,
            fromZ: tz,
            targetX: tx,
            targetZ: tz,
            animStart: now,
            animating: false,
          };
          pawnMap.set(p.id, entry);
        } else {
          entry.ring.visible = isActive;
          entry.sprite.visible = p.id === curState.myPlayerId || isActive || isMoving;
          if (Math.abs(entry.targetX - tx) > 0.01 || Math.abs(entry.targetZ - tz) > 0.01) {
            entry.fromX = entry.group.position.x;
            entry.fromZ = entry.group.position.z;
            entry.targetX = tx;
            entry.targetZ = tz;
            entry.animStart = now;
            entry.animating = true;
          }
        }
      }

      const canDrawComm =
        curTurn &&
        !curAnim &&
        curState.turnStage === 'draw_card' &&
        curState.pendingCardDeck === 'community';
      const canDrawCh =
        curTurn &&
        !curAnim &&
        curState.turnStage === 'draw_card' &&
        curState.pendingCardDeck === 'chance';
      const deckSig = `${curState.communityRemaining}|${curState.chanceRemaining}|${canDrawComm ? 1 : 0}|${canDrawCh ? 1 : 0}`;
      if (deckSig !== lastDeckSig) {
        lastDeckSig = deckSig;
        communityTopMat.map?.dispose();
        communityTopMat.map = createDeckTexture(
          'community',
          curState.communityRemaining,
          canDrawComm,
        );
        communityTopMat.needsUpdate = true;

        chanceTopMat.map?.dispose();
        chanceTopMat.map = createDeckTexture('chance', curState.chanceRemaining, canDrawCh);
        chanceTopMat.needsUpdate = true;
      }

      if (curDicePhase !== lastDicePhase) {
        if (curDicePhase === 'rolling') {
          diceDropStart = now;
          diceSpinA = Math.random() * 6;
          diceSpinB = Math.random() * 6;
        }
        lastDicePhase = curDicePhase;
      }

      if (curDice && curDicePhase !== 'idle') {
        diceA.visible = true;
        diceB.visible = true;
        if (curDicePhase === 'reveal' || curDicePhase === 'moving') {
          const rotA = rotationForTopFace(curDice[0]);
          const rotB = rotationForTopFace(curDice[1]);
          diceA.position.set(-0.78, 0.48, 0.48);
          diceB.position.set(0.78, 0.48, -0.48);
          diceA.rotation.set(rotA[0], rotA[1] - Math.PI / 4, rotA[2]);
          diceB.rotation.set(rotB[0], rotB[1] + Math.PI / 5, rotB[2]);
        }
      } else {
        diceA.visible = false;
        diceB.visible = false;
      }

      isInitialSync = false;
    };

    syncVisualsRef.current = syncVisuals;
    syncVisuals();

    let currentYaw = DEFAULT_YAW;
    let currentPitch =
      propsRef.current.cameraPreset === 'top' ? TOP_PITCH : ISO_PITCH;
    let currentZoom = 1.0;
    let dragYawOffset = 0;
    let dragPitchOffset = 0;
    let targetZoom = 1.0;

    resetCameraRef.current = () => {
      dragYawOffset = 0;
      dragPitchOffset = 0;
      targetZoom = 1.0;
      needsRender = true;
    };
    zoomDeltaRef.current = (delta: number) => {
      targetZoom = THREE.MathUtils.clamp(targetZoom + delta, 0.68, 1.42);
      needsRender = true;
    };

    frameBoard(camera, currentYaw, currentPitch, currentZoom);
    renderer.render(scene, camera);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;
    let lastDragPos: { x: number; y: number } | null = null;
    let didDrag = false;

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastDragPos = { x: e.clientX, y: e.clientY };
      didDrag = false;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!pointerDownPos || !lastDragPos) return;
      const totalDx = e.clientX - pointerDownPos.x;
      const totalDy = e.clientY - pointerDownPos.y;
      if (Math.hypot(totalDx, totalDy) > 6) {
        didDrag = true;
        const dx = e.clientX - lastDragPos.x;
        const dy = e.clientY - lastDragPos.y;
        dragYawOffset -= dx * 0.0065;
        dragPitchOffset = THREE.MathUtils.clamp(
          dragPitchOffset + dy * 0.0055,
          -0.36,
          0.74,
        );
        lastDragPos = { x: e.clientX, y: e.clientY };
        needsRender = true;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasDrag = didDrag;
      pointerDownPos = null;
      lastDragPos = null;
      didDrag = false;
      if (wasDrag) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const { gameState: curState, isMyTurn: curTurn, isAnimatingMove: curAnim } =
        propsRef.current;

      if (
        curTurn &&
        !curAnim &&
        curState.turnStage === 'draw_card' &&
        curState.pendingCardDeck
      ) {
        const deckHits = raycaster.intersectObjects(deckHitMeshes, false);
        if (deckHits.length > 0) {
          const hitDeck = deckHits[0].object.userData.deck as 'chance' | 'community';
          if (hitDeck === curState.pendingCardDeck) {
            propsRef.current.onDrawCard();
            return;
          }
        }
      }

      const tileHits = raycaster.intersectObjects(tileHitMeshes, false);
      if (tileHits.length > 0) {
        const tileIndex = tileHits[0].object.userData.tileIndex as number;
        propsRef.current.onSelectTile(tileIndex);
      }
    };

    const handlePointerCancelOrLeave = () => {
      pointerDownPos = null;
      lastDragPos = null;
      didDrag = false;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = e.deltaY > 0 ? -0.1 : 0.1;
      targetZoom = THREE.MathUtils.clamp(targetZoom + step, 0.68, 1.42);
      needsRender = true;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointermove', handlePointerMove);
    domEl.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointercancel', handlePointerCancelOrLeave);
    domEl.addEventListener('pointerleave', handlePointerCancelOrLeave);
    domEl.addEventListener('wheel', handleWheel, { passive: false });

    let lastW = initW;
    let lastH = initH;
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.round(entry.contentRect.width), 1);
      const h = Math.max(Math.round(entry.contentRect.height), 1);
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      frameBoard(camera, currentYaw, currentPitch, currentZoom);
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.1);
      prevTime = now;

      const {
        cameraPreset: preset,
        dicePhase: curDicePhase,
        gameState: curState,
        isMyTurn: curTurn,
        isAnimatingMove: curAnim,
      } = propsRef.current;

      const basePitch = preset === 'top' ? TOP_PITCH : ISO_PITCH;
      const targetYaw = DEFAULT_YAW + dragYawOffset;
      const targetPitch = THREE.MathUtils.clamp(
        basePitch + (preset === 'top' ? 0 : dragPitchOffset),
        THREE.MathUtils.degToRad(22),
        THREE.MathUtils.degToRad(84),
      );

      const camAlpha = 1 - Math.exp(-9 * dt);
      const yawDelta = targetYaw - currentYaw;
      const pitchDelta = targetPitch - currentPitch;
      const zoomDelta = targetZoom - currentZoom;
      if (
        Math.abs(yawDelta) > 0.0002 ||
        Math.abs(pitchDelta) > 0.0002 ||
        Math.abs(zoomDelta) > 0.0005
      ) {
        currentYaw += yawDelta * camAlpha;
        currentPitch += pitchDelta * camAlpha;
        currentZoom += zoomDelta * camAlpha;
        frameBoard(camera, currentYaw, currentPitch, currentZoom);
        needsRender = true;
      }

      for (const pEntry of pawnMap.values()) {
        if (!pEntry.animating) continue;
        needsRender = true;
        if (now < pEntry.animStart) pEntry.animStart = now;
        const t = Math.max(0, Math.min(1, (now - pEntry.animStart) / 135));
        const eased = 1 - Math.pow(1 - t, 2.5);
        const nx = THREE.MathUtils.lerp(pEntry.fromX, pEntry.targetX, eased);
        const nz = THREE.MathUtils.lerp(pEntry.fromZ, pEntry.targetZ, eased);
        const hopY = Math.sin(t * Math.PI) * 0.55;
        pEntry.group.position.set(nx, 0.2 + hopY, nz);
        if (t >= 1) {
          pEntry.animating = false;
          pEntry.group.position.set(pEntry.targetX, 0.2, pEntry.targetZ);
        }
      }

      for (const bEntry of buildingMap.values()) {
        if (!bEntry.dropping) continue;
        needsRender = true;
        if (now < bEntry.dropStart) bEntry.dropStart = now;
        const t = Math.max(0, Math.min(1, (now - bEntry.dropStart) / 260));
        const eased = 1 - Math.pow(1 - t, 3);
        bEntry.group.position.y = THREE.MathUtils.lerp(0.9, 0.2, eased);
        if (t >= 1) {
          bEntry.dropping = false;
          bEntry.group.position.y = 0.2;
        }
      }

      if (curDicePhase === 'rolling') {
        needsRender = true;
        const t = Math.max(0, Math.min(1, (now - diceDropStart) / 460));
        const y =
          t < 0.6
            ? THREE.MathUtils.lerp(5.8, 0.48, Math.pow(t / 0.6, 2))
            : 0.48 + Math.sin(((t - 0.6) / 0.4) * Math.PI) * 0.65;
        diceA.position.set(THREE.MathUtils.lerp(-1.25, -0.78, t), y, 0.48);
        diceB.position.set(THREE.MathUtils.lerp(1.25, 0.78, t), y + 0.15 * (1 - t), -0.48);
        diceA.rotation.set(diceSpinA + t * 8, diceSpinA + t * 5, t * 6);
        diceB.rotation.set(diceSpinB + t * 7, diceSpinB - t * 6, -t * 7);
      }

      if (curTurn && !curAnim && curState.turnStage === 'draw_card') {
        needsRender = true;
        const pulseY = 0.14 + (0.5 + 0.5 * Math.sin(now * 0.008)) * 0.16;
        if (curState.pendingCardDeck === 'community') {
          communityMesh.position.y = pulseY;
          chanceMesh.position.y = 0.14;
        } else {
          chanceMesh.position.y = pulseY;
          communityMesh.position.y = 0.14;
        }
      } else if (communityMesh.position.y !== 0.14 || chanceMesh.position.y !== 0.14) {
        communityMesh.position.y = 0.14;
        chanceMesh.position.y = 0.14;
        needsRender = true;
      }

      if (needsRender) {
        renderer.render(scene, camera);
        needsRender = false;
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointermove', handlePointerMove);
      domEl.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointercancel', handlePointerCancelOrLeave);
      domEl.removeEventListener('pointerleave', handlePointerCancelOrLeave);
      domEl.removeEventListener('wheel', handleWheel);

      for (const b of buildingMap.values()) disposeGroupResources(b.group);
      for (const p of pawnMap.values()) {
        p.mat.dispose();
        (p.ring.material as THREE.Material).dispose();
        p.sprite.material.map?.dispose();
        p.sprite.material.dispose();
      }
      for (const t of tileEntries) {
        t.tex.dispose();
        t.topMat.dispose();
      }
      centerOceanTex.dispose();
      communityTopMat.map?.dispose();
      chanceTopMat.map?.dispose();
      for (const dm of diceMats) {
        dm.map?.dispose();
        dm.dispose();
      }

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });

      renderer.dispose();
      if (domEl.parentElement === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  useEffect(() => {
    syncVisualsRef.current?.();
  }, [gameState, isMyTurn, displayPositions, movingPlayerId, visualDice, dicePhase, isAnimatingMove]);

  useEffect(() => {
    if (cameraResetSeq > 0) {
      resetCameraRef.current?.();
    }
  }, [cameraResetSeq]);

  useEffect(() => {
    if (zoomRequest.seq > 0) {
      zoomDeltaRef.current?.(zoomRequest.delta);
    }
  }, [zoomRequest]);

  return (
    <div
      ref={containerRef}
      aria-label="Papan Monopoli 3D Interaktif"
      className="relative w-full h-full overflow-hidden cursor-grab active:cursor-grabbing"
    />
  );
}

