import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { validateWallPlacement } from '../gameEngine';
import {
  QUORIDOR_COLOR_META,
  type QuoridorCoord,
  type QuoridorState,
  type WallOrientation,
} from '../types';
import { BOARD_SIZE, WALL_GRID_SIZE } from '../wallLogic';

export type ActionMode = 'move' | 'H' | 'V';
export type CameraPreset = '2.5d' | 'top';

export interface PendingWall {
  r: number;
  c: number;
  orientation: WallOrientation;
  valid: boolean;
}

interface Board3DProps {
  state: QuoridorState;
  myPlayerId: string;
  isMyTurn: boolean;
  actionMode: ActionMode;
  legalMoves: QuoridorCoord[];
  cameraPreset: CameraPreset;
  pendingWall: PendingWall | null;
  onMovePawn: (target: QuoridorCoord) => void;
  onSelectWallSlot: (slot: PendingWall, confirmDirect: boolean) => void;
}

const PITCH = 1.0;
const TILE_SIZE = 0.84;
const TILE_HEIGHT = 0.14;
const WALL_LEN = 1.84;
const WALL_THICK = 0.12;
const WALL_HEIGHT = 0.72;
const WALL_BASE_Y = 0.02;
const BOARD_HALF_WIDTH = 4.85;
const BOARD_TARGET_Y = 0.1;
const CAMERA_FOV = 40;
const CAMERA_FRAME = 0.92;
const TABLE_PITCH = THREE.MathUtils.degToRad(40);
const TOP_PITCH = THREE.MathUtils.degToRad(82);

function frameBoard(camera: THREE.PerspectiveCamera, yaw: number, pitch: number) {
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) * CAMERA_FRAME;
  const halfWidth = halfHeight * camera.aspect;
  let distance = 0;

  // Fit the projected corners including the board rim and pieces.
  for (const x of [-BOARD_HALF_WIDTH, BOARD_HALF_WIDTH]) {
    for (const z of [-BOARD_HALF_WIDTH, BOARD_HALF_WIDTH]) {
      const right = x * cosYaw - z * sinYaw;
      const forward = x * sinYaw + z * cosYaw;
      for (const y of [-0.4 - BOARD_TARGET_Y, WALL_BASE_Y + WALL_HEIGHT - BOARD_TARGET_Y]) {
        const up = y * cosPitch - forward * sinPitch;
        const depth = forward * cosPitch + y * sinPitch;
        distance = Math.max(distance, depth + Math.max(Math.abs(right) / halfWidth, Math.abs(up) / halfHeight));
      }
    }
  }

  camera.position.set(
    distance * cosPitch * sinYaw,
    BOARD_TARGET_Y + distance * sinPitch,
    distance * cosPitch * cosYaw,
  );
  camera.lookAt(0, BOARD_TARGET_Y, 0);
}

function cellToWorld(r: number, c: number): { x: number; z: number } {
  return { x: (c - 4) * PITCH, z: (r - 4) * PITCH };
}

function wallToWorld(r: number, c: number): { x: number; z: number } {
  return { x: (c - 3.5) * PITCH, z: (r - 3.5) * PITCH };
}

function getBaseAzimuthForSeat(
  maxPlayers: 2 | 4,
  seatIndex: number,
): number {
  if (maxPlayers === 2) {
    return seatIndex === 1 ? Math.PI : 0;
  }
  switch (seatIndex) {
    case 1:
      return -Math.PI / 2;
    case 2:
      return Math.PI;
    case 3:
      return Math.PI / 2;
    default:
      return 0;
  }
}

export function Board3D({
  state,
  myPlayerId,
  isMyTurn,
  actionMode,
  legalMoves,
  cameraPreset,
  pendingWall,
  onMovePawn,
  onSelectWallSlot,
}: Board3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    state,
    myPlayerId,
    isMyTurn,
    actionMode,
    legalMoves,
    cameraPreset,
    pendingWall,
    onMovePawn,
    onSelectWallSlot,
  });
  propsRef.current = {
    state,
    myPlayerId,
    isMyTurn,
    actionMode,
    legalMoves,
    cameraPreset,
    pendingWall,
    onMovePawn,
    onSelectWallSlot,
  };

  const syncVisualsRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E7EDF0');

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, initW / initH, 1, 110);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    // Pencahayaan lembut + bayangan directional untuk kedalaman 2.5D
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.35);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
    dirLight.position.set(7.5, 13.5, 8.0);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 35;
    dirLight.shadow.camera.left = -7.5;
    dirLight.shadow.camera.right = 7.5;
    dirLight.shadow.camera.top = 7.5;
    dirLight.shadow.camera.bottom = -7.5;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.025;
    scene.add(dirLight);

    // Alas papan biru gelap #183B56 + dasar parit
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const baseGeo = new THREE.BoxGeometry(BOARD_HALF_WIDTH * 2, 0.36, BOARD_HALF_WIDTH * 2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#183B56',
      roughness: 0.72,
      metalness: 0.08,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.22;
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    boardGroup.add(baseMesh);

    const tableShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.ShadowMaterial({ opacity: 0.14 }),
    );
    tableShadow.rotation.x = -Math.PI / 2;
    tableShadow.position.y = -0.41;
    tableShadow.receiveShadow = true;
    scene.add(tableShadow);

    const grooveFloorGeo = new THREE.BoxGeometry(9.05, 0.06, 9.05);
    const grooveFloorMat = new THREE.MeshStandardMaterial({
      color: '#0F2940',
      roughness: 0.85,
    });
    const grooveFloor = new THREE.Mesh(grooveFloorGeo, grooveFloorMat);
    grooveFloor.position.y = -0.02;
    grooveFloor.receiveShadow = true;
    boardGroup.add(grooveFloor);

    // 9x9 Petak menonjol dengan parit nyata di antaranya + target raycast petak
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE, TILE_HEIGHT, TILE_SIZE);
    const tileLightMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.55,
      metalness: 0.02,
    });
    const tileAltMat = new THREE.MeshStandardMaterial({
      color: '#EEF2F6',
      roughness: 0.55,
      metalness: 0.02,
    });
    const tileHitGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    const invisibleMat = new THREE.MeshBasicMaterial({ visible: false });

    const tileHitMeshes: THREE.Mesh[] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const { x, z } = cellToWorld(r, c);
        const tile = new THREE.Mesh(
          tileGeo,
          (r + c) % 2 === 0 ? tileLightMat : tileAltMat,
        );
        tile.position.set(x, TILE_HEIGHT / 2 - 0.04, z);
        tile.receiveShadow = true;
        boardGroup.add(tile);

        const hit = new THREE.Mesh(tileHitGeo, invisibleMat);
        hit.rotation.x = -Math.PI / 2;
        hit.position.set(x, TILE_HEIGHT - 0.03, z);
        hit.userData = { kind: 'tile', r, c };
        boardGroup.add(hit);
        tileHitMeshes.push(hit);
      }
    }

    // 8x8 Target raycasting persimpangan tembok
    const wallHitGeo = new THREE.PlaneGeometry(0.95, 0.95);
    const wallHitMeshes: THREE.Mesh[] = [];
    for (let r = 0; r < WALL_GRID_SIZE; r++) {
      for (let c = 0; c < WALL_GRID_SIZE; c++) {
        const { x, z } = wallToWorld(r, c);
        const hit = new THREE.Mesh(wallHitGeo, invisibleMat);
        hit.rotation.x = -Math.PI / 2;
        hit.position.set(x, 0.14, z);
        hit.userData = { kind: 'wall', r, c };
        boardGroup.add(hit);
        wallHitMeshes.push(hit);
      }
    }

    // Strip aksen garis finish tiap pemain
    const finishGroup = new THREE.Group();
    scene.add(finishGroup);

    // Indikator cincin petak legal
    const legalRingGeo = new THREE.RingGeometry(0.18, 0.3, 28);
    const legalRingMat = new THREE.MeshBasicMaterial({
      color: '#1D74F5',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const legalRingGroup = new THREE.Group();
    scene.add(legalRingGroup);
    const legalRingPool: THREE.Mesh[] = [];

    // Ghost pawn hover saat mode gerak
    const ghostPawnGroup = new THREE.Group();
    const ghostPawnMat = new THREE.MeshStandardMaterial({
      color: '#1D74F5',
      transparent: true,
      opacity: 0.45,
      roughness: 0.4,
      depthWrite: false,
    });
    const pawnBodyGeo = new THREE.CylinderGeometry(0.15, 0.27, 0.42, 24);
    const pawnCollarGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24);
    const pawnHeadGeo = new THREE.SphereGeometry(0.165, 24, 16);

    const gBody = new THREE.Mesh(pawnBodyGeo, ghostPawnMat);
    gBody.position.y = 0.21;
    const gHead = new THREE.Mesh(pawnHeadGeo, ghostPawnMat);
    gHead.position.y = 0.54;
    ghostPawnGroup.add(gBody, gHead);
    ghostPawnGroup.visible = false;
    scene.add(ghostPawnGroup);

    // Ghost wall preview saat mode pasang tembok
    const wallHGeo = new THREE.BoxGeometry(WALL_LEN, WALL_HEIGHT, WALL_THICK);
    const wallVGeo = new THREE.BoxGeometry(WALL_THICK, WALL_HEIGHT, WALL_LEN);
    const ghostValidMat = new THREE.MeshStandardMaterial({
      color: '#16A34A',
      transparent: true,
      opacity: 0.65,
      roughness: 0.4,
      depthWrite: false,
    });
    const ghostInvalidMat = new THREE.MeshStandardMaterial({
      color: '#DC2626',
      transparent: true,
      opacity: 0.6,
      roughness: 0.4,
      depthWrite: false,
    });
    const ghostWallMesh = new THREE.Mesh(wallHGeo, ghostValidMat);
    ghostWallMesh.scale.set(1.005, 1.005, 1.005);
    ghostWallMesh.visible = false;
    scene.add(ghostWallMesh);

    // Kumpulan bidak pemain & tembok terpasang dengan data animasi
    const pawnMap = new Map<
      string,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        targetX: number;
        targetZ: number;
        fromX: number;
        fromZ: number;
        animStart: number;
        animating: boolean;
      }
    >();

    const placedWallMat = new THREE.MeshStandardMaterial({
      color: '#B45309',
      roughness: 0.48,
      metalness: 0.06,
    });
    const wallMap = new Map<
      string,
      { mesh: THREE.Mesh; dropStart: number; dropping: boolean }
    >();
    const wallGroup = new THREE.Group();
    scene.add(wallGroup);

    let lastHoveredTile: QuoridorCoord | null = null;
    let lastHoveredWall: { r: number; c: number } | null = null;
    let isInitialSync = true;
    let prevTurnKey = '';
    let needsRender = true;

    const rebuildFinishStrips = (currentState: QuoridorState) => {
      while (finishGroup.children.length > 0) {
        const child = finishGroup.children[0] as THREE.Mesh;
        finishGroup.remove(child);
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }

      for (const p of currentState.players) {
        const isRowGoal = p.goal.axis === 'r';
        const stripGeo = isRowGoal
          ? new THREE.BoxGeometry(8.95, 0.07, 0.14)
          : new THREE.BoxGeometry(0.14, 0.07, 8.95);
        const stripMat = new THREE.MeshStandardMaterial({
          color: QUORIDOR_COLOR_META[p.color].hex,
          roughness: 0.45,
        });
        const strip = new THREE.Mesh(stripGeo, stripMat);
        const coord = p.goal.value === 0 ? -4.58 : 4.58;
        if (isRowGoal) {
          strip.position.set(0, 0.02, coord);
        } else {
          strip.position.set(coord, 0.02, 0);
        }
        finishGroup.add(strip);
      }
    };

    const syncVisuals = () => {
      needsRender = true;
      const {
        state: curState,
        isMyTurn: curTurn,
        actionMode: curMode,
        legalMoves: curMoves,
        pendingWall: curPending,
        myPlayerId: curMyId,
      } = propsRef.current;

      const now = performance.now();
      const turnKey = `${curState.turnNumber}:${curState.currentTurnIndex}:${curMode}`;
      if (turnKey !== prevTurnKey) {
        prevTurnKey = turnKey;
        lastHoveredTile = null;
        lastHoveredWall = null;
      }

      // Sinkronisasi finish strips jika jumlah pemain berubah
      if (finishGroup.children.length !== curState.players.length) {
        rebuildFinishStrips(curState);
      }

      // Sinkronisasi bidak 3D
      const activePlayerIds = new Set(curState.players.map((p) => p.id));
      for (const [pid, entry] of pawnMap.entries()) {
        if (!activePlayerIds.has(pid)) {
          scene.remove(entry.group);
          entry.mat.dispose();
          pawnMap.delete(pid);
        }
      }

      for (const p of curState.players) {
        const { x, z } = cellToWorld(p.pos.r, p.pos.c);
        let entry = pawnMap.get(p.id);
        if (!entry) {
          const group = new THREE.Group();
          const mat = new THREE.MeshStandardMaterial({
            color: QUORIDOR_COLOR_META[p.color].hex,
            roughness: 0.42,
            metalness: 0.05,
          });
          const body = new THREE.Mesh(pawnBodyGeo, mat);
          body.position.y = 0.21;
          body.castShadow = true;
          body.receiveShadow = true;

          const collar = new THREE.Mesh(pawnCollarGeo, mat);
          collar.position.y = 0.42;
          collar.castShadow = true;

          const head = new THREE.Mesh(pawnHeadGeo, mat);
          head.position.y = 0.56;
          head.castShadow = true;

          group.add(body, collar, head);
          group.position.set(x, 0.1, z);
          scene.add(group);
          entry = {
            group,
            mat,
            targetX: x,
            targetZ: z,
            fromX: x,
            fromZ: z,
            animStart: now,
            animating: false,
          };
          pawnMap.set(p.id, entry);
        } else {
          entry.mat.color.set(QUORIDOR_COLOR_META[p.color].hex);
          if (
            Math.abs(entry.targetX - x) > 0.01 ||
            Math.abs(entry.targetZ - z) > 0.01
          ) {
            entry.fromX = entry.group.position.x;
            entry.fromZ = entry.group.position.z;
            entry.targetX = x;
            entry.targetZ = z;
            entry.animStart = now;
            entry.animating = true;
          }
        }
      }

      // Sinkronisasi tembok 3D
      const activeWallIds = new Set(curState.walls.map((w) => w.id));
      for (const [wid, entry] of wallMap.entries()) {
        if (!activeWallIds.has(wid)) {
          wallGroup.remove(entry.mesh);
          wallMap.delete(wid);
        }
      }

      const restWallY = WALL_BASE_Y + WALL_HEIGHT / 2;
      for (const w of curState.walls) {
        if (!wallMap.has(w.id)) {
          const { x, z } = wallToWorld(w.r, w.c);
          const mesh = new THREE.Mesh(
            w.orientation === 'H' ? wallHGeo : wallVGeo,
            placedWallMat,
          );
          mesh.position.set(x, isInitialSync ? restWallY : restWallY + 1.15, z);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          wallGroup.add(mesh);
          wallMap.set(w.id, {
            mesh,
            dropStart: now,
            dropping: !isInitialSync,
          });
        }
      }

      // Cincin petak legal (menggunakan pool tetap tanpa pop children)
      if (curTurn && curState.phase === 'playing' && curMode === 'move') {
        const myP = curState.players.find((p) => p.id === curMyId);
        legalRingMat.color.set(
          myP ? QUORIDOR_COLOR_META[myP.color].hex : '#1D74F5',
        );
          while (legalRingPool.length < curMoves.length) {
            const ring = new THREE.Mesh(legalRingGeo, legalRingMat);
            ring.rotation.x = -Math.PI / 2;
            ring.visible = false;
            legalRingGroup.add(ring);
            legalRingPool.push(ring);
          }
          for (let i = 0; i < legalRingPool.length; i++) {
            const ring = legalRingPool[i];
            if (i < curMoves.length) {
              const { x, z } = cellToWorld(curMoves[i].r, curMoves[i].c);
              ring.position.set(x, 0.116, z);
              ring.visible = true;
            } else {
              ring.visible = false;
            }
          }
        } else {
          for (const ring of legalRingPool) {
            ring.visible = false;
          }
        }

        // Preview ghost pawn
        if (
          curTurn &&
          curState.phase === 'playing' &&
          curMode === 'move' &&
          lastHoveredTile &&
          curMoves.some((m) => m.r === lastHoveredTile?.r && m.c === lastHoveredTile?.c)
        ) {
          const { x, z } = cellToWorld(lastHoveredTile.r, lastHoveredTile.c);
          ghostPawnGroup.position.set(x, 0.1, z);
          ghostPawnGroup.visible = true;
        } else {
          ghostPawnGroup.visible = false;
        }

        // Preview ghost wall (prioritaskan pendingWall, lalu hover)
        const previewWall =
          curTurn && curState.phase === 'playing' && curMode !== 'move'
            ? curPending ??
            (lastHoveredWall
              ? {
                r: lastHoveredWall.r,
                c: lastHoveredWall.c,
                orientation: curMode,
                valid: validateWallPlacement(
                  curState,
                  curMyId,
                  lastHoveredWall.r,
                  lastHoveredWall.c,
                  curMode,
                ).ok,
              }
              : null)
            : null;

        if (previewWall) {
          const { x, z } = wallToWorld(previewWall.r, previewWall.c);
          ghostWallMesh.geometry =
            previewWall.orientation === 'H' ? wallHGeo : wallVGeo;
          ghostWallMesh.material = previewWall.valid ? ghostValidMat : ghostInvalidMat;
          ghostWallMesh.position.set(x, WALL_BASE_Y + WALL_HEIGHT / 2, z);
          ghostWallMesh.visible = true;
        } else {
          ghostWallMesh.visible = false;
        }

        isInitialSync = false;
      };

      syncVisualsRef.current = syncVisuals;
      syncVisuals();

      // State kamera 2.5D low-angle + lerp halus ke Tampak Atas + drag orbit ringan
      const initMySeat =
        propsRef.current.state.players.find(
          (p) => p.id === propsRef.current.myPlayerId,
        )?.seatIndex ?? 0;
      let currentPitch = propsRef.current.cameraPreset === 'top' ? TOP_PITCH : TABLE_PITCH;
      let currentYaw = getBaseAzimuthForSeat(
        propsRef.current.state.maxPlayers,
        initMySeat,
      );
      let dragYaw = 0;
      let dragPitch = 0;
      let pointerDownPos: { x: number; y: number } | null = null;
      let lastDragPos: { x: number; y: number } | null = null;
      let didDrag = false;

      frameBoard(camera, currentYaw, currentPitch);
      renderer.render(scene, camera);

      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();

      const updateNdcFromClient = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const pickTarget = (clientX: number, clientY: number) => {
        updateNdcFromClient(clientX, clientY);
        raycaster.setFromCamera(pointerNdc, camera);

        const { actionMode: mode } = propsRef.current;
        if (mode === 'move') {
          const hits = raycaster.intersectObjects(tileHitMeshes, false);
          if (hits.length > 0) {
            const { r, c } = hits[0].object.userData as { r: number; c: number };
            return { kind: 'tile' as const, r, c };
          }
        } else {
          const hits = raycaster.intersectObjects(wallHitMeshes, false);
          if (hits.length > 0) {
            const { r, c } = hits[0].object.userData as { r: number; c: number };
            return { kind: 'wall' as const, r, c };
          }
        }
        return null;
      };

      const handlePointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
        lastDragPos = { x: e.clientX, y: e.clientY };
        didDrag = false;
      };

      const handlePointerMove = (e: PointerEvent) => {
        if (pointerDownPos && lastDragPos) {
          const totalDx = e.clientX - pointerDownPos.x;
          const totalDy = e.clientY - pointerDownPos.y;
          if (Math.hypot(totalDx, totalDy) > 6) {
            didDrag = true;
            const dx = e.clientX - lastDragPos.x;
            const dy = e.clientY - lastDragPos.y;
            dragYaw = THREE.MathUtils.clamp(dragYaw - dx * 0.0055, -0.95, 0.95);
            dragPitch = THREE.MathUtils.clamp(dragPitch + dy * 0.0045, -0.22, 0.85);
            lastDragPos = { x: e.clientX, y: e.clientY };
            return;
          }
        }

        if (e.pointerType === 'touch') return;

        const picked = pickTarget(e.clientX, e.clientY);
        if (!picked) {
          if (lastHoveredTile || lastHoveredWall) {
            lastHoveredTile = null;
            lastHoveredWall = null;
            syncVisuals();
          }
          return;
        }

        if (picked.kind === 'tile') {
          lastHoveredWall = null;
          if (!lastHoveredTile || lastHoveredTile.r !== picked.r || lastHoveredTile.c !== picked.c) {
            lastHoveredTile = { r: picked.r, c: picked.c };
            syncVisuals();
          }
        } else {
          lastHoveredTile = null;
          if (!lastHoveredWall || lastHoveredWall.r !== picked.r || lastHoveredWall.c !== picked.c) {
            lastHoveredWall = { r: picked.r, c: picked.c };
            syncVisuals();
          }
        }
      };

      const handlePointerUp = (e: PointerEvent) => {
        const wasDrag = didDrag;
        pointerDownPos = null;
        lastDragPos = null;
        didDrag = false;
        if (wasDrag) return;

        const {
          state: curState,
          myPlayerId: curMyId,
          isMyTurn: curTurn,
          actionMode: curMode,
          legalMoves: curMoves,
          pendingWall: curPending,
          onMovePawn: moveCb,
          onSelectWallSlot: wallCb,
        } = propsRef.current;

        if (!curTurn || curState.phase !== 'playing') return;

        const picked = pickTarget(e.clientX, e.clientY);
        if (!picked) return;

        if (picked.kind === 'tile' && curMode === 'move') {
          if (curMoves.some((m) => m.r === picked.r && m.c === picked.c)) {
            lastHoveredTile = null;
            lastHoveredWall = null;
            ghostPawnGroup.visible = false;
            ghostWallMesh.visible = false;
            needsRender = true;
            moveCb({ r: picked.r, c: picked.c });
          }
        } else if (picked.kind === 'wall' && curMode !== 'move') {
          const valid = validateWallPlacement(
            curState,
            curMyId,
            picked.r,
            picked.c,
            curMode,
          ).ok;
          const isTouchOrRepeat =
            e.pointerType === 'touch'
              ? Boolean(
                curPending &&
                curPending.r === picked.r &&
                curPending.c === picked.c &&
                curPending.orientation === curMode,
              )
              : true;

          if (isTouchOrRepeat) {
            lastHoveredTile = null;
            lastHoveredWall = null;
            ghostPawnGroup.visible = false;
            ghostWallMesh.visible = false;
            needsRender = true;
          }

          wallCb(
            { r: picked.r, c: picked.c, orientation: curMode, valid },
            isTouchOrRepeat,
          );
        }
      };

      const handlePointerCancelOrLeave = () => {
        pointerDownPos = null;
        lastDragPos = null;
        didDrag = false;
        if (lastHoveredTile || lastHoveredWall) {
          lastHoveredTile = null;
          lastHoveredWall = null;
          syncVisuals();
        }
      };

      const handleContextMenu = (e: MouseEvent) => e.preventDefault();
      const handleContextRestored = () => {
        needsRender = true;
      };

      const domEl = renderer.domElement;
      domEl.addEventListener('pointerdown', handlePointerDown);
      domEl.addEventListener('pointermove', handlePointerMove);
      domEl.addEventListener('pointerup', handlePointerUp);
      domEl.addEventListener('pointercancel', handlePointerCancelOrLeave);
      domEl.addEventListener('pointerleave', handlePointerCancelOrLeave);
      domEl.addEventListener('contextmenu', handleContextMenu);
      domEl.addEventListener('webglcontextrestored', handleContextRestored);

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
        frameBoard(camera, currentYaw, currentPitch);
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
          state: curState,
          myPlayerId: curMyId,
          cameraPreset: preset,
        } = propsRef.current;

        const mySeat = curState.players.find((p) => p.id === curMyId)?.seatIndex ?? 0;
        const baseYaw = getBaseAzimuthForSeat(curState.maxPlayers, mySeat);
        const basePitch = preset === 'top' ? TOP_PITCH : TABLE_PITCH;

        const targetYaw = baseYaw + dragYaw;
        const targetPitch = THREE.MathUtils.clamp(
          basePitch + (preset === 'top' ? 0 : dragPitch),
          (22 * Math.PI) / 180,
          (85 * Math.PI) / 180,
        );

        const camAlpha = 1 - Math.exp(-8 * dt);
        // Shortest angular interpolation untuk yaw
        let yawDelta = targetYaw - currentYaw;
        while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
        while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
        const pitchDelta = targetPitch - currentPitch;
        if (Math.abs(yawDelta) > 0.0001 || Math.abs(pitchDelta) > 0.0001) {
          currentYaw += yawDelta * camAlpha;
          currentPitch += pitchDelta * camAlpha;
          frameBoard(camera, currentYaw, currentPitch);
          needsRender = true;
        }

        // Animasi lompatan bidak (arc lerp)
        for (const entry of pawnMap.values()) {
          if (!entry.animating) continue;
          needsRender = true;
          if (now < entry.animStart) entry.animStart = now;
          const t = Math.max(0, Math.min(1, (now - entry.animStart) / 280));
          const eased = 1 - Math.pow(1 - t, 3);
          const nx = THREE.MathUtils.lerp(entry.fromX, entry.targetX, eased);
          const nz = THREE.MathUtils.lerp(entry.fromZ, entry.targetZ, eased);
          const hopY = Math.sin(t * Math.PI) * 0.55;
          entry.group.position.set(nx, 0.1 + hopY, nz);
          if (t >= 1) {
            entry.animating = false;
            entry.group.position.set(entry.targetX, 0.1, entry.targetZ);
          }
        }

        // Animasi drop-in tembok
        for (const entry of wallMap.values()) {
          if (!entry.dropping) continue;
          needsRender = true;
          if (now < entry.dropStart) entry.dropStart = now;
          const t = Math.max(0, Math.min(1, (now - entry.dropStart) / 260));
          const eased = 1 - Math.pow(1 - t, 3);
          const restY = WALL_BASE_Y + WALL_HEIGHT / 2;
          entry.mesh.position.y = THREE.MathUtils.lerp(restY + 1.15, restY, eased);
          if (t >= 1) {
            entry.dropping = false;
            entry.mesh.position.y = restY;
          }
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
        domEl.removeEventListener('contextmenu', handleContextMenu);
        domEl.removeEventListener('webglcontextrestored', handleContextRestored);

        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              for (const m of obj.material) m.dispose();
            } else {
              obj.material.dispose();
            }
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
  }, [state, myPlayerId, isMyTurn, actionMode, legalMoves, pendingWall]);

  return (
    <div
      ref={containerRef}
      aria-label="Papan Quoridor 2.5D Interaktif"
      className="absolute inset-0 overflow-hidden"
    />
  );
}
