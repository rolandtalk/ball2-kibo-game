import * as THREE from 'three';
import { initI18n, t } from './i18n.js?v=20261231b17';
import { sound } from './audio.js?v=20261231b17';

// ============================================================
// CONSTANTS — 500% Extended Kibo Cabin (7.2m * 5 = 36.0m)
// ============================================================
const CABIN_LENGTH = 36.0;
const WALL_TILE_SIZE = CABIN_LENGTH / 32; // 1.125m per riveted wall tile (16 repeats x 2 tiles)
const MAX_SCAN_TILES_Z = WALL_TILE_SIZE * 2.0; // Effective scan range = 2 wall tiles (2.25m along hallway)
const MAX_SCAN_DIST_3D = 2.75; // 3D Euclidean cap matching 2 wall tiles across cabin width
const CABIN_HALF_W = 1.15;   // X in [-1.15, +1.15] => 2.30m wide
const CABIN_HEIGHT = 2.30;   // Y in [0.0, 2.30]    => 2.30m high
const PLAYER_RADIUS = 0.16;
const START_Z = -1.0;
const AIRLOCK_Z = -CABIN_LENGTH;
const AIRLOCK_WIN_Z = -(CABIN_LENGTH - 1.35);

const DIFFICULTIES = {
  easy: {
    id: 'easy',
    labelKey: 'diffEasyShort',
    breachInterval: [4.2, 5.8],
    warnDuration: 2.10,
    strikeDuration: 0.42,
    holdDuration: 1.15,
    retractDuration: 0.78,
    penetration: 1.48,
    maxConcurrent: 1,
    doubleChance: 0.0,
    obstacleCount: 0,
    movingObstacles: false,
    scanDuration: 0.55,
    scanConeAngle: 0.30, // ~17 deg
    cruiseSpeed: 0.49,
    lateralSpeed: 0.55,
    reStrikeChance: 0.32,
    impaleChance: 0.0,
    maxImpaled: 0,
    impaleDepth: 0,
  },
  medium: {
    id: 'medium',
    labelKey: 'diffMediumShort',
    breachInterval: [3.0, 4.3],
    warnDuration: 1.70,
    strikeDuration: 0.34,
    holdDuration: 1.25,
    retractDuration: 0.68,
    penetration: 1.66,
    maxConcurrent: 2,
    doubleChance: 0.22,
    obstacleCount: 7,
    movingObstacles: false,
    scanDuration: 0.65,
    scanConeAngle: 0.25, // ~14.3 deg
    cruiseSpeed: 0.58,
    lateralSpeed: 0.61,
    reStrikeChance: 0.50,
    impaleChance: 0.28,
    maxImpaled: 2,
    impaleDepth: 0.90,
  },
  hard: {
    id: 'hard',
    labelKey: 'diffHardShort',
    breachInterval: [2.1, 3.1],
    warnDuration: 1.36,
    strikeDuration: 0.27,
    holdDuration: 1.35,
    retractDuration: 0.60,
    penetration: 1.82,
    maxConcurrent: 3,
    doubleChance: 0.48,
    obstacleCount: 13,
    movingObstacles: true,
    scanDuration: 0.75,
    scanConeAngle: 0.21, // ~12 deg
    cruiseSpeed: 0.67,
    lateralSpeed: 0.67,
    reStrikeChance: 0.65,
    impaleChance: 0.40,
    maxImpaled: 3,
    impaleDepth: 1.04,
  },
};

// 10 Official Kibo AR Targets spread across 36m hallway: Left Wall, Right Wall, Floor, Ceiling
const TARGET_DEFS = [
  { id: 1,  name: 'SAIBO',       tex: 'ARmarker1',  surface: 'left',    z: -3.4,  u: 1.15 },
  { id: 2,  name: 'RYUTAI',      tex: 'ARmarker2',  surface: 'right',   z: -6.6,  u: 1.30 },
  { id: 3,  name: 'MSPR_1',      tex: 'ARmarker3',  surface: 'floor',   z: -9.8,  u: -0.22 },
  { id: 4,  name: 'MSPR_2',      tex: 'ARmarker4',  surface: 'ceiling', z: -13.0, u: 0.24 },
  { id: 5,  name: 'RMS_Console', tex: 'ARmarker5',  surface: 'left',    z: -16.2, u: 0.86 },
  { id: 6,  name: 'EPS1',        tex: 'ARmarker6',  surface: 'right',   z: -19.4, u: 1.44 },
  { id: 7,  name: 'MELFI1',      tex: 'ARmarker7',  surface: 'floor',   z: -22.6, u: 0.26 },
  { id: 8,  name: 'EPS2_2',      tex: 'ARmarker8',  surface: 'left',    z: -25.8, u: 1.42 },
  { id: 9,  name: 'EPS2_1',      tex: 'ARmarker9',  surface: 'ceiling', z: -29.0, u: -0.24 },
  { id: 10, name: 'ECLSS_TCS2',  tex: 'ARmarker10', surface: 'right',   z: -32.2, u: 0.94 },
];

// Preset KOZ obstacle box slots (medium uses first 7; hard uses all 13, some drifting)
const OBSTACLE_SLOTS = [
  { z: -5.2,  cx:  0.44, cy: 1.12, sx: 0.72, sy: 0.76, sz: 0.62, drift: [0, 0] },
  { z: -8.6,  cx: -0.46, cy: 0.72, sx: 0.74, sy: 0.78, sz: 0.65, drift: [0.32, 0] },
  { z: -12.0, cx:  0.38, cy: 1.56, sx: 0.76, sy: 0.72, sz: 0.64, drift: [0, 0.35] },
  { z: -15.4, cx: -0.42, cy: 1.42, sx: 0.72, sy: 0.82, sz: 0.64, drift: [0.35, 0] },
  { z: -20.8, cx:  0.44, cy: 0.74, sx: 0.76, sy: 0.76, sz: 0.66, drift: [0, 0.32] },
  { z: -24.4, cx: -0.36, cy: 1.16, sx: 0.74, sy: 0.76, sz: 0.65, drift: [0.36, 0] },
  { z: -30.4, cx:  0.42, cy: 1.28, sx: 0.76, sy: 0.82, sz: 0.66, drift: [0, 0.34] },
  // Extra 6 boxes for Hard difficulty
  { z: -7.2,  cx: -0.48, cy: 1.62, sx: 0.64, sy: 0.66, sz: 0.56, drift: [0.32, 0] },
  { z: -10.8, cx:  0.48, cy: 0.68, sx: 0.66, sy: 0.68, sz: 0.56, drift: [0, 0.36] },
  { z: -17.8, cx:  0.02, cy: 1.66, sx: 0.82, sy: 0.62, sz: 0.56, drift: [0.42, 0] },
  { z: -22.2, cx: -0.50, cy: 1.54, sx: 0.66, sy: 0.70, sz: 0.58, drift: [0, 0.38] },
  { z: -27.2, cx:  0.46, cy: 0.66, sx: 0.70, sy: 0.72, sz: 0.58, drift: [0.38, 0] },
  { z: -33.6, cx: -0.44, cy: 1.08, sx: 0.72, sy: 0.84, sz: 0.58, drift: [0.32, 0.22] },
];

// ============================================================
// PROCEDURAL RIVETED SPACE CABIN TEXTURES
// ============================================================
function createWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');

  // Base industrial gunmetal steel
  const grad = g.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#475569');
  grad.addColorStop(0.5, '#3b485b');
  grad.addColorStop(1, '#2b3646');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle weathered smudges
  for (let i = 0; i < 65; i++) {
    g.fillStyle = `rgba(${12 + Math.random() * 25}, ${18 + Math.random() * 25}, ${28 + Math.random() * 25}, ${0.04 + Math.random() * 0.08})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 24 + Math.random() * 90, 12 + Math.random() * 60);
  }

  // Panel borders (2x2 industrial riveted plates)
  g.strokeStyle = '#18212f';
  g.lineWidth = 6;
  g.strokeRect(4, 4, 248, 248);
  g.strokeRect(260, 4, 248, 248);
  g.strokeRect(4, 260, 248, 248);
  g.strokeRect(260, 260, 248, 248);

  // Inner metallic highlight bevel
  g.strokeStyle = 'rgba(203, 213, 225, 0.18)';
  g.lineWidth = 2;
  g.strokeRect(9, 9, 238, 238);
  g.strokeRect(265, 9, 238, 238);
  g.strokeRect(9, 265, 238, 238);
  g.strokeRect(265, 265, 238, 238);

  // Rivets along seams
  const rivet = (x, y) => {
    g.fillStyle = '#0f172a';
    g.beginPath();
    g.arc(x + 1, y + 1, 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#94a3b8';
    g.beginPath();
    g.arc(x, y, 2.7, 0, Math.PI * 2);
    g.fill();
  };

  for (const ox of [0, 256]) {
    for (const oy of [0, 256]) {
      for (let k = 22; k <= 236; k += 30) {
        rivet(ox + k, oy + 18);
        rivet(ox + k, oy + 238);
        rivet(ox + 18, oy + k);
        rivet(ox + 238, oy + k);
      }
      // Subtle warning/rack stencil stripe
      g.fillStyle = 'rgba(20, 184, 166, 0.22)';
      g.fillRect(ox + 34, oy + 120, 188, 7);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');

  g.fillStyle = '#253142';
  g.fillRect(0, 0, 512, 512);

  // Grating grid
  g.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  g.lineWidth = 2;
  for (let i = 0; i <= 512; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }

  // Centerline guide stripe leading to Airlock
  g.fillStyle = 'rgba(20, 184, 166, 0.35)';
  g.fillRect(242, 0, 28, 512);
  g.fillStyle = 'rgba(56, 189, 248, 0.55)';
  g.fillRect(252, 0, 8, 512);

  // Floor panel divider
  g.strokeStyle = '#0f172a';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 504, 504);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================
// THREE.JS SCENE SETUP
// ============================================================
const container = document.getElementById('scene-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.78;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02060e);
scene.fog = new THREE.FogExp2(0x040b16, 0.042);

const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.06, 65);
camera.rotation.order = 'YXZ';
scene.add(camera);

// Lighting (reduced to ~60% for moody, realistic dim space cabin ambiance)
scene.add(new THREE.AmbientLight(0xcbd5e1, 0.51));
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.43));

const playerHeadLight = new THREE.PointLight(0xe0f2fe, 0.81, 10, 1.6);
scene.add(playerHeadLight);

const beamSpotLight = new THREE.PointLight(0xfacc15, 0.6, 4.8, 1.8);
scene.add(beamSpotLight);

// ============================================================
// GAME STATE
// ============================================================
const state = {
  phase: 'menu', // 'menu' | 'playing' | 'dead' | 'win'
  winReason: null, // 'all_targets' | 'airlock'
  difficulty: 'easy',
  elapsed: 0,
  playerPos: new THREE.Vector3(0, 1.15, START_Z),
  playerVel: new THREE.Vector3(0, 0, 0),
  lookYaw: 0,
  lookPitch: 0,
  shake: 0,
  bumpCooldown: 0,
  suctionLevel: 0,

  // Airflow turbulence / buoyant bumping spring-damper state
  airBumpX: 0,
  airBumpY: 0,
  airBumpRoll: 0,
  airBumpVelX: 0,
  airBumpVelY: 0,
  airBumpVelRoll: 0,
  airGustTimer: 0.35,

  // Controls
  joyX: 0, // [-1, 1]
  joyY: 0, // [-1, 1]
  joyPointerId: null,
  touchActive: false,
  touchPointerId: null,
  touchNormX: 0,
  touchTargetX: 0,
  touchTargetY: 1.15,
  recenterActive: false,
  reverseHeld: false,
  boostHeld: false,
  keys: new Set(),

  // Entities
  targets: [],
  scannedCount: 0,
  obstacles: [],
  obstacleGroup: new THREE.Group(),
  breaches: [],
  breachGroup: new THREE.Group(),
  nextBreachTimer: 2.0,
  airlockRing: null,

  // Scanner beam meshes
  beamGroup: null,
  beamOuter: null,
  beamInner: null,
  beamReticle: null,
};

scene.add(state.obstacleGroup);
scene.add(state.breachGroup);

// ============================================================
// BUILD 500% EXTENDED KIBO SPACE CABIN (36.0m)
// ============================================================
function buildSpaceCabin() {
  const cabin = new THREE.Group();
  const wallTex = createWallTexture();
  const floorTex = createFloorTexture();

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.62,
    metalness: 0.42,
  });

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.58,
    metalness: 0.48,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.35,
  });

  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x141d2b,
    roughness: 0.5,
    metalness: 0.6,
  });

  const railMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.15,
    roughness: 0.35,
    metalness: 0.5,
  });

  const ledStripMat = new THREE.MeshBasicMaterial({ color: 0x7c95ad });

  // Left Wall (X = -CABIN_HALF_W)
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(CABIN_LENGTH, CABIN_HEIGHT), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-CABIN_HALF_W, CABIN_HEIGHT / 2, -CABIN_LENGTH / 2);
  cabin.add(leftWall);

  // Right Wall (X = +CABIN_HALF_W)
  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(CABIN_LENGTH, CABIN_HEIGHT), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(CABIN_HALF_W, CABIN_HEIGHT / 2, -CABIN_LENGTH / 2);
  cabin.add(rightWall);

  // Floor (Y = 0)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(CABIN_HALF_W * 2, CABIN_LENGTH), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -CABIN_LENGTH / 2);
  cabin.add(floor);

  // Ceiling (Y = CABIN_HEIGHT)
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(CABIN_HALF_W * 2, CABIN_LENGTH), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, CABIN_HEIGHT, -CABIN_LENGTH / 2);
  cabin.add(ceiling);

  // Structural ISPR rack ribs & overhead LED strips every 3.0m (12 bays!)
  for (let z = -1.5; z >= -CABIN_LENGTH + 1.0; z -= 3.0) {
    // Left & right vertical structural pillars
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, CABIN_HEIGHT, 0.14), ribMat);
      pillar.position.set(sx * (CABIN_HALF_W - 0.03), CABIN_HEIGHT / 2, z);
      cabin.add(pillar);
    }
    // Ceiling crossbeam
    const beam = new THREE.Mesh(new THREE.BoxGeometry(CABIN_HALF_W * 2, 0.09, 0.14), ribMat);
    beam.position.set(0, CABIN_HEIGHT - 0.04, z);
    cabin.add(beam);

    // Overhead LED light fixture
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.03, 0.88), ledStripMat);
    strip.position.set(0, CABIN_HEIGHT - 0.02, z - 1.5);
    cabin.add(strip);
  }

  // Corridor ceiling accent lights (60% dimmed spaced point lights for depth)
  for (let z = -4; z >= -34; z -= 7.5) {
    const pt = new THREE.PointLight(0x93c5fd, 0.84, 9.5, 1.7);
    pt.position.set(0, CABIN_HEIGHT - 0.25, z);
    cabin.add(pt);
  }

  // Iconic Kibo Blue Handrails along both walls (upper & lower)
  for (const sx of [-1, 1]) {
    for (const ry of [0.34, 1.96]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, CABIN_LENGTH - 0.8, 10), railMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx * (CABIN_HALF_W - 0.06), ry, -CABIN_LENGTH / 2);
      cabin.add(rail);
    }
  }

  // Bay 0 Back Closeout Wall (Z = 0, visible when Ball2 rotates 180° to its back!)
  const bay0 = new THREE.Mesh(
    new THREE.PlaneGeometry(CABIN_HALF_W * 2, CABIN_HEIGHT),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.4 })
  );
  bay0.position.set(0, CABIN_HEIGHT / 2, 0);
  bay0.rotation.y = Math.PI;
  cabin.add(bay0);

  // Stylized Bay 0 Docking Station Ring (helps orient when looking back)
  const dockRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.032, 12, 36),
    new THREE.MeshBasicMaterial({ color: 0x0d9488 })
  );
  dockRing.position.set(0, CABIN_HEIGHT / 2, -0.04);
  dockRing.rotation.y = Math.PI;
  cabin.add(dockRing);

  // ========================================================
  // AIRLOCK END WALL (Z = -36.0m)
  // ========================================================
  const airlockWall = new THREE.Mesh(
    new THREE.PlaneGeometry(CABIN_HALF_W * 2, CABIN_HEIGHT),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.55 })
  );
  airlockWall.position.set(0, CABIN_HEIGHT / 2, AIRLOCK_Z);
  cabin.add(airlockWall);

  // Circular Airlock Hatch Door
  const hatchDoor = new THREE.Mesh(
    new THREE.CircleGeometry(0.76, 40),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.75 })
  );
  hatchDoor.position.set(0, CABIN_HEIGHT / 2, AIRLOCK_Z + 0.02);
  cabin.add(hatchDoor);

  // Heavy Hatch Rim
  const hatchFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.075, 16, 48),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.7 })
  );
  hatchFrame.position.set(0, CABIN_HEIGHT / 2, AIRLOCK_Z + 0.04);
  cabin.add(hatchFrame);

  // Glowing Animated Emerald/Cyan Airlock Beacon Ring
  const airlockRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.032, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  airlockRing.position.set(0, CABIN_HEIGHT / 2, AIRLOCK_Z + 0.06);
  cabin.add(airlockRing);
  state.airlockRing = airlockRing;

  // Airlock EXIT Sign Canvas
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sg = signCanvas.getContext('2d');
  sg.fillStyle = '#052e16';
  sg.fillRect(0, 0, 512, 128);
  sg.strokeStyle = '#4ade80';
  sg.lineWidth = 8;
  sg.strokeRect(6, 6, 500, 116);
  sg.fillStyle = '#bbf7d0';
  sg.font = 'bold 54px sans-serif';
  sg.textAlign = 'center';
  sg.textBaseline = 'middle';
  sg.fillText('AIRLOCK · EXIT', 256, 66);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.30),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signMesh.position.set(0, CABIN_HEIGHT - 0.24, AIRLOCK_Z + 0.05);
  cabin.add(signMesh);

  // Green beacon light at Airlock
  const airlockLight = new THREE.PointLight(0x22c55e, 3.2, 11, 1.4);
  airlockLight.position.set(0, CABIN_HEIGHT / 2, AIRLOCK_Z + 1.0);
  cabin.add(airlockLight);

  scene.add(cabin);
}

// ============================================================
// BUILD 10 OFFICIAL AR TARGETS (Walls, Floor, Ceiling)
// ============================================================
function createTargetBadgeTexture(id, scanned = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 144;
  const g = c.getContext('2d');

  g.fillStyle = scanned ? 'rgba(5, 46, 22, 0.94)' : 'rgba(15, 23, 42, 0.92)';
  g.fillRect(4, 4, 248, 136);

  g.strokeStyle = scanned ? '#4ade80' : '#facc15';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 240, 128);

  g.fillStyle = scanned ? '#86efac' : '#fef08a';
  g.font = '900 84px -apple-system, BlinkMacSystemFont, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(scanned ? `✓${id}` : `#${id}`, 128, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTargets() {
  const loader = new THREE.TextureLoader();
  const track = document.getElementById('corridor-track');
  const dotsHost = document.getElementById('target-dots');
  dotsHost.innerHTML = '';

  for (const def of TARGET_DEFS) {
    const group = new THREE.Group();
    const normal = new THREE.Vector3();

    if (def.surface === 'left') {
      group.position.set(-CABIN_HALF_W + 0.018, def.u, def.z);
      group.rotation.y = Math.PI / 2;
      normal.set(1, 0, 0);
    } else if (def.surface === 'right') {
      group.position.set(CABIN_HALF_W - 0.018, def.u, def.z);
      group.rotation.y = -Math.PI / 2;
      normal.set(-1, 0, 0);
    } else if (def.surface === 'floor') {
      group.position.set(def.u, 0.018, def.z);
      group.rotation.x = -Math.PI / 2;
      normal.set(0, 1, 0);
    } else {
      group.position.set(def.u, CABIN_HEIGHT - 0.018, def.z);
      group.rotation.x = Math.PI / 2;
      normal.set(0, -1, 0);
    }

    // Dark backing plate
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.5 })
    );
    frame.position.z = -0.009;
    group.add(frame);

    // Official AR Marker Texture
    const tex = loader.load(`./assets/textures/${def.tex}.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    const arPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.38),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0x1e293b, emissiveIntensity: 0.28 })
    );
    arPlane.position.z = 0.004;
    group.add(arPlane);

    // Kibo Score Band Rings
    const bandColors = [0x38bdf8, 0xf59e0b, 0x22c55e];
    const bandRadii = [0.42, 0.34, 0.26];
    const bandMeshes = [];
    bandRadii.forEach((rad, i) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rad - 0.014, rad, 36),
        new THREE.MeshBasicMaterial({
          color: bandColors[i],
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.position.z = 0.008;
      group.add(ring);
      bandMeshes.push(ring);
    });

    // Outer pulsing beacon square border (yellow -> turns bright green on scan)
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const beacon = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.49, 4), beaconMat);
    beacon.rotation.z = Math.PI / 4;
    beacon.position.z = 0.012;
    group.add(beacon);

    // Progress Ring (scales from 0 -> 1 as beam scans)
    const progMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const progRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 32), progMat);
    progRing.position.z = 0.016;
    progRing.scale.set(0.001, 0.001, 1);
    progRing.visible = false;
    group.add(progRing);

    // Large glowing 3D Target Number Sign (#1..#10) mounted directly above marker
    const badgeTexPending = createTargetBadgeTexture(def.id, false);
    const badgeTexDone = createTargetBadgeTexture(def.id, true);
    const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTexPending, side: THREE.DoubleSide });
    const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24), badgeMat);
    badgeMesh.position.set(0, 0.36, 0.018);
    group.add(badgeMesh);

    scene.add(group);

    // HUD Mini-map corridor tick
    const pct = (Math.abs(def.z) / CABIN_LENGTH) * 100;
    const mapDot = document.createElement('div');
    mapDot.className = 'corridor-marker';
    mapDot.style.left = `${pct.toFixed(1)}%`;
    track.appendChild(mapDot);

    // Top HUD Target numbered chip (1..10)
    const hudDot = document.createElement('span');
    hudDot.className = 't-dot';
    hudDot.textContent = String(def.id);
    hudDot.title = `#${def.id} ${def.name}`;
    dotsHost.appendChild(hudDot);

    state.targets.push({
      def,
      group,
      pos: group.position.clone(),
      normal,
      beacon,
      beaconMat,
      progRing,
      progMat,
      bandMeshes,
      badgeMat,
      badgeTexPending,
      badgeTexDone,
      mapDot,
      hudDot,
      scanProgress: 0,
      scanned: false,
    });
  }
}

// ============================================================
// BUILD SURFACE-CONFORMING YELLOW SCANNER BEAM & PROJECTED FOOTPRINT
// Uses strong projector parallax offset + multi-ring raycast mesh
// so the scan scope visibly bends & folds 90° across walls, floor,
// ceiling, and KOZ obstacle boxes from the player's viewpoint!
// ============================================================
const BEAM_SEG = 64;
const CONE_SLICES = 6;     // axial slices along cone for smooth per-pixel distance & radial fade
const FOOTPRINT_RINGS = 6; // radial subdivisions so projected light fades to 0 at outer edge & folds cleanly

function buildYellowScanBeam() {
  const beamGroup = new THREE.Group();

  // 1. Single volumetric yellow light cone with custom GLSL distance + outer-edge radial falloff
  const coneVertCount = (CONE_SLICES + 1) * BEAM_SEG;
  const coneIndices = [];
  for (let s = 0; s < CONE_SLICES; s++) {
    const rowA = s * BEAM_SEG;
    const rowB = (s + 1) * BEAM_SEG;
    for (let i = 0; i < BEAM_SEG; i++) {
      const next = (i + 1) % BEAM_SEG;
      coneIndices.push(rowA + i, rowB + i, rowB + next, rowA + i, rowB + next, rowA + next);
    }
  }

  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(coneVertCount * 3), 3));
  coneGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(coneVertCount * 3), 3));
  coneGeo.setAttribute('aDist', new THREE.BufferAttribute(new Float32Array(coneVertCount), 1));
  coneGeo.setIndex(coneIndices);

  const coneMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xfde047) },
      uIntensity: { value: 0.11 },
    },
    vertexShader: `
      attribute float aDist;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vDist;
      void main() {
        vNormalView = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        vDist = aDist;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vDist;
      void main() {
        // Softly fades to 0 toward outer edges of the cone (no sharp silhouette lines)
        float edgeDot = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float radialFade = pow(edgeDot, 2.3);
        // Smooth distance attenuation: strongest within ~2 wall tiles, fading out beyond
        float distFade = exp(-0.56 * vDist) / (1.0 + 0.22 * vDist * vDist);
        // Smooth emergence right at the sensor lens
        float nearFade = smoothstep(0.02, 0.30, vDist);
        float glow = uIntensity * radialFade * distFade * nearFade;
        gl_FragColor = vec4(uColor * glow, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const beamOuter = new THREE.Mesh(coneGeo, coneMat);
  beamOuter.frustumCulled = false;
  beamGroup.add(beamOuter);

  // 2. Multi-ring surface-hugging projected yellow light pool (fades smoothly to 0 at outer rim & far distance!)
  const fpVertCount = 1 + FOOTPRINT_RINGS * BEAM_SEG;
  const fpIndices = [];
  for (let i = 0; i < BEAM_SEG; i++) {
    const next = (i + 1) % BEAM_SEG;
    fpIndices.push(0, 1 + i, 1 + next);
  }
  for (let r = 0; r < FOOTPRINT_RINGS - 1; r++) {
    const baseA = 1 + r * BEAM_SEG;
    const baseB = 1 + (r + 1) * BEAM_SEG;
    for (let i = 0; i < BEAM_SEG; i++) {
      const next = (i + 1) % BEAM_SEG;
      fpIndices.push(baseA + i, baseB + i, baseB + next, baseA + i, baseB + next, baseA + next);
    }
  }
  const fpGeo = new THREE.BufferGeometry();
  fpGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fpVertCount * 3), 3));
  fpGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(fpVertCount * 3), 3));
  fpGeo.setIndex(fpIndices);

  const fpMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamFootprint = new THREE.Mesh(fpGeo, fpMat);
  beamFootprint.frustumCulled = false;
  beamGroup.add(beamFootprint);

  // 3. Compact 30% projected surface-hugging ring (attenuates softly with distance)
  const ringIndices = [];
  for (let i = 0; i < BEAM_SEG; i++) {
    const next = (i + 1) % BEAM_SEG;
    const i0 = i * 2, i1 = i * 2 + 1, n0 = next * 2, n1 = next * 2 + 1;
    ringIndices.push(i0, i1, n1, i0, n1, n0);
  }
  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BEAM_SEG * 2 * 3), 3));
  ringGeo.setIndex(ringIndices);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamRing = new THREE.Mesh(ringGeo, ringMat);
  beamRing.frustumCulled = false;
  beamGroup.add(beamRing);

  // 4. Subtle center bullseye dot flush on the hit surface
  const centerDot = new THREE.Mesh(
    new THREE.RingGeometry(0.015, 0.028, 20),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beamGroup.add(centerDot);

  scene.add(beamGroup);

  state.beamGroup = beamGroup;
  state.beamOuter = beamOuter;
  state.beamFootprint = beamFootprint;
  state.beamRing = beamRing;
  state.beamReticle = centerDot;
}

// ============================================================
// BUILD KOZ OBSTACLE BOXES (Medium & Hard Difficulties)
// ============================================================
function rebuildObstacles() {
  state.obstacleGroup.clear();
  state.obstacles = [];

  const diff = DIFFICULTIES[state.difficulty];
  const count = diff.obstacleCount;
  if (count <= 0) return;

  for (let i = 0; i < count; i++) {
    const slot = OBSTACLE_SLOTS[i];
    const geo = new THREE.BoxGeometry(slot.sx, slot.sy, slot.sz);

    const group = new THREE.Group();
    group.position.set(slot.cx, slot.cy, slot.z);

    // Translucent red KOZ volume (matching Dijkstra Kibo demo)
    const fill = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.34,
        roughness: 0.35,
      })
    );
    group.add(fill);

    // Crisp bright coral-red wireframe edges
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: 0.92 })
    );
    group.add(edges);

    // Inner diagonal hazard core bar
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(slot.sx * 0.52, slot.sy * 0.52, slot.sz * 0.52),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, wireframe: true, transparent: true, opacity: 0.45 })
    );
    group.add(inner);

    state.obstacleGroup.add(group);
    state.obstacles.push({
      group,
      baseX: slot.cx,
      baseY: slot.cy,
      z: slot.z,
      halfX: slot.sx / 2,
      halfY: slot.sy / 2,
      halfZ: slot.sz / 2,
      driftX: diff.movingObstacles ? slot.drift[0] : 0,
      driftY: diff.movingObstacles ? slot.drift[1] : 0,
      phase: i * 1.15,
    });
  }
}

// ============================================================
// ALIEN DARK-GREEN PYRAMID UFO BREACH SYSTEM
// ============================================================
const alienGreenMat = new THREE.MeshStandardMaterial({
  color: 0x15803d,
  emissive: 0x064e3b,
  emissiveIntensity: 0.72,
  roughness: 0.28,
  metalness: 0.58,
  flatShading: true,
});

const alienTipGlowMat = new THREE.MeshBasicMaterial({
  color: 0xe879f9,
  transparent: true,
  opacity: 0.92,
});

const tornMetalMat = new THREE.MeshStandardMaterial({
  color: 0x475569,
  roughness: 0.55,
  metalness: 0.72,
  side: THREE.DoubleSide,
});

const scorchRimMat = new THREE.MeshStandardMaterial({
  color: 0x111827,
  emissive: 0x431407,
  emissiveIntensity: 0.55,
  roughness: 0.85,
  metalness: 0.3,
});

function createSpaceVoidTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  // Deep cosmic space background
  const rad = g.createRadialGradient(128, 128, 16, 128, 128, 128);
  rad.addColorStop(0, '#020617');
  rad.addColorStop(0.7, '#030712');
  rad.addColorStop(1, '#1c1917');
  g.fillStyle = rad;
  g.fillRect(0, 0, 256, 256);

  // Faint alien nebula tint in deep space
  const neb = g.createRadialGradient(96, 108, 8, 96, 108, 84);
  neb.addColorStop(0, 'rgba(34, 197, 94, 0.16)');
  neb.addColorStop(0.55, 'rgba(147, 51, 234, 0.11)');
  neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = neb;
  g.fillRect(0, 0, 256, 256);

  // Crisp twinkling stars visible through the torn hull
  for (let i = 0; i < 65; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 110;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const sz = Math.random() < 0.18 ? 2.1 : 1.1;
    g.fillStyle = Math.random() < 0.25 ? '#bae6fd' : '#f8fafc';
    g.globalAlpha = 0.45 + Math.random() * 0.55;
    g.beginPath();
    g.arc(x, y, sz, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const spaceVoidMat = new THREE.MeshBasicMaterial({ map: createSpaceVoidTexture() });

const mistMat = new THREE.MeshBasicMaterial({
  color: 0xe0f2fe,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});

const wireSparkMat = new THREE.MeshBasicMaterial({
  color: 0xfde047,
  transparent: true,
  opacity: 0.95,
});

function createBreachObject(wallSide, wallPos, inwardNormal, penetration, diff) {
  const root = new THREE.Group();
  root.position.copy(wallPos);

  // Align local +Z with inwardNormal
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), inwardNormal);
  root.quaternion.copy(quat);

  // 1. Telegraph Warning Ring (pulsing green/purple energy crack on wall or inside open hole)
  const warnMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const warnRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 28), warnMat);
  warnRing.position.z = 0.032;
  root.add(warnRing);

  const warnInner = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({
      color: 0xa21caf,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  warnInner.position.z = 0.028;
  root.add(warnInner);

  // 2. Permanent Torn Cabin Wall Breach Group (NEVER heals — reveals starry deep space!)
  const tearGroup = new THREE.Group();
  tearGroup.visible = false;

  const voidHole = new THREE.Mesh(new THREE.CircleGeometry(0.63, 28), spaceVoidMat);
  voidHole.position.z = 0.018;
  tearGroup.add(voidHole);

  const scorchRim = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.045, 8, 28), scorchRimMat);
  scorchRim.position.z = 0.022;
  tearGroup.add(scorchRim);

  // 10 jagged bent metal shards peeled inward into the cabin
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 3), tornMetalMat);
    const r = 0.56;
    shard.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0.10);
    shard.rotation.z = angle - Math.PI / 2;
    shard.rotation.x = 0.72 + Math.random() * 0.35;
    tearGroup.add(shard);
  }

  // Flickering broken-wire spark node on the jagged rim
  const wireSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), wireSparkMat);
  const sparkAngle = Math.random() * Math.PI * 2;
  wireSpark.position.set(Math.cos(sparkAngle) * 0.54, Math.sin(sparkAngle) * 0.54, 0.12);
  wireSpark.visible = false;
  tearGroup.add(wireSpark);

  root.add(tearGroup);

  // 3. Decompression Air-Leak Mist Stream (visible when breach is open to space vacuum!)
  const mistGroup = new THREE.Group();
  mistGroup.visible = false;
  const mistParticles = [];
  for (let i = 0; i < 10; i++) {
    const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.028, 0.24, 6), mistMat);
    streak.rotation.x = Math.PI / 2;
    const a = Math.random() * Math.PI * 2;
    const rad = 0.15 + Math.random() * 0.42;
    const zPos = Math.random() * 1.15;
    streak.position.set(Math.cos(a) * rad, Math.sin(a) * rad, zPos);
    mistGroup.add(streak);
    mistParticles.push({ mesh: streak, angle: a, baseRad: rad, z: zPos, speed: 1.35 + Math.random() * 0.9 });
  }
  root.add(mistGroup);

  // 4. Mystery Dark-Green Octahedron/Bipyramid UFO Tip (matches concept art!)
  const pyramidGroup = new THREE.Group();
  pyramidGroup.visible = false;

  const frontLen = 1.95;
  const baseRad = 0.66;

  // Sharp stabbing front square pyramid (apex at +frontLen, base at 0)
  const frontGeo = new THREE.ConeGeometry(baseRad, frontLen, 4, 1);
  frontGeo.rotateX(Math.PI / 2); // apex now points +Z
  frontGeo.translate(0, 0, frontLen / 2);
  const frontMesh = new THREE.Mesh(frontGeo, alienGreenMat);
  pyramidGroup.add(frontMesh);

  // Purple-magenta luminous edge seams (iconic purple ridge from the artwork!)
  const frontEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(frontGeo),
    new THREE.LineBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.95 })
  );
  pyramidGroup.add(frontEdges);

  // Rear half of the bipyramid extending behind the breach hole
  const backGeo = new THREE.ConeGeometry(baseRad, 1.15, 4, 1);
  backGeo.rotateX(-Math.PI / 2);
  backGeo.translate(0, 0, -0.575);
  const backMesh = new THREE.Mesh(backGeo, alienGreenMat);
  pyramidGroup.add(backMesh);

  // Razor glowing tip accent
  const tipAccent = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), alienTipGlowMat);
  tipAccent.position.set(0, 0, frontLen);
  pyramidGroup.add(tipAccent);

  // Eerie green/purple alien glow light (disabled when hole is idle/open to keep WebGL fast)
  const ufoLight = new THREE.PointLight(0x22c55e, 3.0, 7.5, 1.6);
  ufoLight.position.set(0, 0, frontLen * 0.72);
  pyramidGroup.add(ufoLight);

  // Start hidden behind wall so tip is at z=0 when offset = -frontLen
  pyramidGroup.position.z = -frontLen;
  root.add(pyramidGroup);

  // 5. Flying Metallic Sparks / Debris Particles
  const debrisList = [];
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0x86efac });
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.09), i % 3 === 0 ? alienTipGlowMat : sparkMat);
    p.visible = false;
    root.add(p);
    debrisList.push({
      mesh: p,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, 1.8 + Math.random() * 2.8),
    });
  }

  state.breachGroup.add(root);

  return {
    root,
    wallSide,
    wallPos: wallPos.clone(),
    normal: inwardNormal.clone(),
    warnRing,
    warnInner,
    warnMat,
    tearGroup,
    wireSpark,
    mistGroup,
    mistParticles,
    pyramidGroup,
    ufoLight,
    debrisList,
    frontLen,
    baseRad,
    penetration,
    currentDepth: 0,
    phase: 'telegraph', // telegraph -> strike -> hold -> retract -> open (permanent!) OR impaled (permanent!)
    isReStrike: false,
    timer: 0,
    warnDuration: diff.warnDuration,
    strikeDuration: diff.strikeDuration,
    holdDuration: diff.holdDuration,
    retractDuration: diff.retractDuration,
    impaleTargetDepth: diff.impaleDepth,
  };
}

function canImpaleHere(candidate) {
  // Never jam an impaled tip right next to a KOZ obstacle box or another impaled tip
  for (const ob of state.obstacles) {
    if (Math.abs(ob.z - candidate.wallPos.z) < 1.65) return false;
  }
  for (const other of state.breaches) {
    if (other !== candidate && other.phase === 'impaled') {
      if (Math.abs(other.wallPos.z - candidate.wallPos.z) < 2.2) return false;
    }
  }
  return true;
}

function breachProximity(wallPos) {
  const d = wallPos.distanceTo(state.playerPos);
  return THREE.MathUtils.clamp(1 / (1 + 0.085 * d), 0.22, 1.0);
}

function reStrikeOpenBreach(b, diff) {
  b.phase = 'telegraph';
  b.isReStrike = true;
  b.timer = 0;
  b.warnDuration = diff.warnDuration * 0.85;
  b.strikeDuration = diff.strikeDuration;
  b.holdDuration = diff.holdDuration;
  b.retractDuration = diff.retractDuration;
  b.penetration = diff.penetration;
  b.warnRing.visible = true;
  b.warnInner.visible = true;
  b.mistGroup.visible = false;
  sound.playWarning(breachProximity(b.wallPos));
}

function countActiveBreaches() {
  let n = 0;
  for (const b of state.breaches) {
    if (b.phase === 'telegraph' || b.phase === 'strike' || b.phase === 'hold' || b.phase === 'retract') n++;
  }
  return n;
}

function spawnAlienBreach(forcedSide = null) {
  const diff = DIFFICULTIES[state.difficulty];
  if (countActiveBreaches() >= diff.maxConcurrent) return;

  // Option #3: Re-stab through an already-open torn breach hole anywhere in the 36m cabin!
  const openCandidates = state.breaches.filter((b) =>
    b.phase === 'open' && (!forcedSide || b.wallSide === forcedSide)
  );
  if (openCandidates.length > 0 && Math.random() < diff.reStrikeChance) {
    const chosen = openCandidates[Math.floor(Math.random() * openCandidates.length)];
    reStrikeOpenBreach(chosen, diff);
    return;
  }

  // Keep up to 22 persistent hull breaches along the 36m cabin; only prune the farthest behind if exceeded
  if (state.breaches.length >= 22) {
    let farthestIdx = -1;
    let farthestDist = 0;
    for (let i = 0; i < state.breaches.length; i++) {
      const b = state.breaches[i];
      if (b.phase !== 'open') continue;
      const d = b.wallPos.distanceTo(state.playerPos);
      if (d > farthestDist) {
        farthestDist = d;
        farthestIdx = i;
      }
    }
    if (farthestIdx !== -1) {
      state.breachGroup.remove(state.breaches[farthestIdx].root);
      state.breaches.splice(farthestIdx, 1);
    }
  }

  // Choose any cabin surface (left wall, right wall, ceiling, floor)
  const sides = ['left', 'right', 'left', 'right', 'ceiling', 'floor'];
  const side = forcedSide || sides[Math.floor(Math.random() * sides.length)];

  // Pick a truly random spot across the ENTIRE 36m cabin (not only close to Ball2!)
  let wallPos = null;
  const normal = new THREE.Vector3();

  for (let attempt = 0; attempt < 8; attempt++) {
    let z;
    if (Math.random() < 0.72) {
      // Truly random position anywhere along the full 36m space cabin!
      z = -(2.0 + Math.random() * (CABIN_LENGTH - 4.0));
    } else {
      // Occasional strike in Ball2's broader corridor zone (-9m ahead to +2m behind)
      z = THREE.MathUtils.clamp(state.playerPos.z - (Math.random() * 11.0 - 2.0), AIRLOCK_Z + 2.0, -2.0);
    }

    const cand = new THREE.Vector3();
    if (side === 'left') {
      const y = 0.46 + Math.random() * (CABIN_HEIGHT - 0.92);
      cand.set(-CABIN_HALF_W, y, z);
      normal.set(1, 0, 0);
    } else if (side === 'right') {
      const y = 0.46 + Math.random() * (CABIN_HEIGHT - 0.92);
      cand.set(CABIN_HALF_W, y, z);
      normal.set(-1, 0, 0);
    } else if (side === 'ceiling') {
      const x = -0.74 + Math.random() * 1.48;
      cand.set(x, CABIN_HEIGHT, z);
      normal.set(0, -1, 0);
    } else {
      const x = -0.74 + Math.random() * 1.48;
      cand.set(x, 0, z);
      normal.set(0, 1, 0);
    }

    const overlaps = state.breaches.some((b) => b.wallPos.distanceTo(cand) < 1.15);
    if (!overlaps) {
      wallPos = cand;
      break;
    }
  }

  if (!wallPos) return;

  const breach = createBreachObject(side, wallPos, normal, diff.penetration, diff);
  state.breaches.push(breach);
  sound.playWarning(breachProximity(wallPos));
}

function updateBreaches(dt) {
  const diff = DIFFICULTIES[state.difficulty];
  state.nextBreachTimer -= dt;

  if (state.nextBreachTimer <= 0 && state.playerPos.z > AIRLOCK_Z + 2.8) {
    spawnAlienBreach();
    if (Math.random() < diff.doubleChance && countActiveBreaches() < diff.maxConcurrent) {
      const activeList = state.breaches.filter((b) => b.phase === 'telegraph' || b.phase === 'strike');
      const lastSide = activeList[activeList.length - 1]?.wallSide;
      const opposite = lastSide === 'left' ? 'right' : lastSide === 'right' ? 'left' : lastSide === 'ceiling' ? 'floor' : 'ceiling';
      spawnAlienBreach(opposite);
    }
    const [minI, maxI] = diff.breachInterval;
    state.nextBreachTimer = minI + Math.random() * (maxI - minI);
  }

  let activeWarnSide = null;
  let activeWarnReStrike = false;
  let maxSuction = 0;

  for (let i = state.breaches.length - 1; i >= 0; i--) {
    const b = state.breaches[i];
    b.timer += dt;

    if (b.phase === 'telegraph') {
      const p = Math.min(1, b.timer / b.warnDuration);
      const pulse = 0.65 + 0.35 * Math.sin(b.timer * 24);
      b.warnRing.scale.setScalar(1.3 - p * 0.42);
      b.warnMat.color.setHex(pulse > 0.8 ? 0xe879f9 : 0x4ade80);
      b.warnMat.opacity = 0.45 + 0.55 * pulse;
      b.warnInner.material.opacity = 0.12 + p * 0.45;
      const distToBall = b.wallPos.distanceTo(state.playerPos);
      if (distToBall < 9.0) {
        activeWarnSide = b.wallSide;
        activeWarnReStrike = b.isReStrike;
      }

      if (b.timer >= b.warnDuration) {
        b.phase = 'strike';
        b.timer = 0;
        b.warnRing.visible = false;
        b.warnInner.visible = false;
        b.tearGroup.visible = true;
        b.mistGroup.visible = false;
        b.pyramidGroup.visible = true;
        b.ufoLight.visible = true;
        b.ufoLight.color.setHex(0x22c55e);
        b.ufoLight.intensity = 3.0;
        // Launch burst sparks
        for (const d of b.debrisList) {
          d.mesh.visible = true;
          d.mesh.scale.setScalar(1);
          d.mesh.position.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 0.05);
        }
        const prox = breachProximity(b.wallPos);
        sound.playBreach(prox);
        if (distToBall < 10.0) {
          triggerFlash('breach', 220);
        }
        state.shake = Math.max(state.shake, 0.16 * prox * prox);
      }
    } else if (b.phase === 'strike') {
      const p = Math.min(1, b.timer / b.strikeDuration);
      const eased = 1 - Math.pow(1 - p, 3);
      b.currentDepth = eased * b.penetration;
      b.pyramidGroup.position.z = -b.frontLen + b.currentDepth;
      b.pyramidGroup.rotation.z = p * 0.4;

      if (b.timer >= b.strikeDuration) {
        b.phase = 'hold';
        b.timer = 0;
      }
    } else if (b.phase === 'hold') {
      // Menacing slight vibration while holding inside cabin
      b.currentDepth = b.penetration + Math.sin(b.timer * 22) * 0.03;
      b.pyramidGroup.position.z = -b.frontLen + b.currentDepth;
      b.pyramidGroup.rotation.z += dt * 0.45;

      if (b.timer >= b.holdDuration) {
        // Option #3: On Medium/Hard, occasionally jam/break off partway as a permanent impaled hazard!
        const impaledCount = state.breaches.filter((x) => x.phase === 'impaled').length;
        if (
          diff.impaleChance > 0 &&
          impaledCount < diff.maxImpaled &&
          Math.random() < diff.impaleChance &&
          canImpaleHere(b)
        ) {
          b.phase = 'impaled';
          b.timer = 0;
          b.ufoLight.color.setHex(0xc026d3);
          b.ufoLight.intensity = 1.4;
          showToast(t('impaledToast'), true);
        } else {
          b.phase = 'retract';
          b.timer = 0;
        }
      }
    } else if (b.phase === 'retract') {
      const p = Math.min(1, b.timer / b.retractDuration);
      b.currentDepth = (1 - p) * b.penetration;
      b.pyramidGroup.position.z = -b.frontLen + b.currentDepth;

      if (b.timer >= b.retractDuration) {
        // Option #1: NEVER heals! Leaves permanent torn starry hull breach venting cabin air!
        b.phase = 'open';
        b.timer = 0;
        b.currentDepth = 0;
        b.pyramidGroup.visible = false;
        b.ufoLight.visible = false;
        b.mistGroup.visible = true;
      }
    } else if (b.phase === 'impaled') {
      // Settles to permanent jammed depth (~0.90-1.04m) with crackling sparks — deadly static hazard!
      b.currentDepth = THREE.MathUtils.lerp(b.currentDepth, b.impaleTargetDepth, 1 - Math.exp(-5 * dt));
      b.pyramidGroup.position.z = -b.frontLen + b.currentDepth;
      b.wireSpark.visible = Math.sin(state.elapsed * 29 + i * 3.1) > 0.72;
    } else if (b.phase === 'open') {
      // Animate continuous decompression mist rushing OUT of cabin into the starry space void
      for (const m of b.mistParticles) {
        m.z -= m.speed * dt;
        if (m.z <= 0.02) {
          m.z = 1.05 + Math.random() * 0.35;
          m.angle = Math.random() * Math.PI * 2;
        }
        const funnel = 0.25 + (m.z / 1.25) * 0.95;
        m.mesh.position.set(
          Math.cos(m.angle) * m.baseRad * funnel,
          Math.sin(m.angle) * m.baseRad * funnel,
          m.z
        );
      }

      // Occasional severed-wire electrical spark at the torn hull rim
      b.wireSpark.visible = Math.sin(state.elapsed * 23 + i * 4.7) > 0.86;

      // Realistic vacuum air-leak suction pull when Int-Ball2 flies close to an open breach!
      if (state.phase === 'playing') {
        const toHole = b.wallPos.clone().sub(state.playerPos);
        const dist = toHole.length();
        const suctionRange = 1.85;
        if (dist < suctionRange && dist > 0.05) {
          const factor = Math.pow(1 - dist / suctionRange, 1.45);
          maxSuction = Math.max(maxSuction, factor);
          // Pull gently toward the open breach (propellers can easily counter it)
          const pullStrength = 0.52 * factor;
          state.playerVel.addScaledVector(toHole.divideScalar(dist), pullStrength * dt);
        }
      }
    }

    // Update flying burst debris particles
    if (b.phase !== 'telegraph' && b.phase !== 'open') {
      for (const d of b.debrisList) {
        if (!d.mesh.visible) continue;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += dt * 6;
        d.mesh.rotation.y += dt * 5;
        d.mesh.scale.multiplyScalar(Math.max(0.01, 1 - dt * 1.4));
        if (d.mesh.scale.x < 0.08) d.mesh.visible = false;
      }
    }

    // Check lethal stabbing collision while protruding (active strike/hold/retract OR permanent impaled tip!)
    if (b.currentDepth > 0.16 && state.phase === 'playing') {
      if (checkPyramidStab(b)) {
        triggerDeath();
        return;
      }
    }
  }

  state.suctionLevel = maxSuction;
  sound.updateVacuumHiss(maxSuction);

  // Update HUD directional breach warning or decompression suction indicator
  const banner = document.getElementById('breach-banner');
  if (activeWarnSide) {
    const keyMap = activeWarnReStrike
      ? { left: 'warnReStrikeLeft', right: 'warnReStrikeRight', ceiling: 'warnReStrikeTop', floor: 'warnReStrikeBottom' }
      : { left: 'warnLeft', right: 'warnRight', ceiling: 'warnTop', floor: 'warnBottom' };
    banner.textContent = t(keyMap[activeWarnSide] || 'warnBreach');
    banner.classList.remove('suction');
    banner.classList.add('show');
  } else if (maxSuction > 0.22) {
    banner.textContent = t('warnSuction');
    banner.classList.add('suction', 'show');
  } else {
    banner.classList.remove('show', 'suction');
  }
}

function checkPyramidStab(b) {
  // Segment from wallPos (base inside wall) to tipPos = wallPos + normal * currentDepth
  const tipPos = b.wallPos.clone().addScaledVector(b.normal, b.currentDepth);
  const seg = tipPos.clone().sub(b.wallPos);
  const segLenSq = seg.lengthSq();
  if (segLenSq < 1e-5) return false;

  const toPlayer = state.playerPos.clone().sub(b.wallPos);
  const param = THREE.MathUtils.clamp(toPlayer.dot(seg) / segLenSq, 0, 1);
  const closest = b.wallPos.clone().addScaledVector(seg, param);
  const dist = state.playerPos.distanceTo(closest);

  // Distance along cone from the tip (0 at tip, frontLen at base)
  const distFromTip = (1 - param) * b.currentDepth;
  const coneFrac = THREE.MathUtils.clamp(distFromTip / b.frontLen, 0, 1);
  // Tapered radius of the dark green pyramid (razor tip ~0.06m widening toward base)
  const pyramidRadius = 0.055 + coneFrac * (b.baseRad * 0.68);

  return dist < pyramidRadius + PLAYER_RADIUS * 0.82;
}

// ============================================================
// OBSTACLE UPDATES & COLLISION RESOLUTION
// ============================================================
function updateObstacles(dt) {
  for (const ob of state.obstacles) {
    if (ob.driftX !== 0 || ob.driftY !== 0) {
      ob.phase += dt * 0.65;
      const nx = ob.baseX + Math.sin(ob.phase) * ob.driftX;
      const ny = ob.baseY + Math.cos(ob.phase * 0.85) * ob.driftY;
      ob.group.position.x = THREE.MathUtils.clamp(nx, -CABIN_HALF_W + ob.halfX + 0.06, CABIN_HALF_W - ob.halfX - 0.06);
      ob.group.position.y = THREE.MathUtils.clamp(ny, ob.halfY + 0.06, CABIN_HEIGHT - ob.halfY - 0.06);
    }

    // Sphere vs AABB push-out collision
    const cx = ob.group.position.x;
    const cy = ob.group.position.y;
    const cz = ob.group.position.z;

    const closestX = THREE.MathUtils.clamp(state.playerPos.x, cx - ob.halfX, cx + ob.halfX);
    const closestY = THREE.MathUtils.clamp(state.playerPos.y, cy - ob.halfY, cy + ob.halfY);
    const closestZ = THREE.MathUtils.clamp(state.playerPos.z, cz - ob.halfZ, cz + ob.halfZ);

    const dx = state.playerPos.x - closestX;
    const dy = state.playerPos.y - closestY;
    const dz = state.playerPos.z - closestZ;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
      const dist = Math.sqrt(distSq) || 0.001;
      const push = PLAYER_RADIUS - dist;
      state.playerPos.x += (dx / dist) * push;
      state.playerPos.y += (dy / dist) * push;
      state.playerPos.z += (dz / dist) * push;

      // Dampen velocity along collision normal
      if (state.bumpCooldown <= 0) {
        sound.playBump();
        triggerFlash('bump', 160);
        showToast(t('koBumpToast'), true);
        state.shake = Math.max(state.shake, 0.07);
        state.bumpCooldown = 0.45;
      }
    }
  }
}

// ============================================================
// YELLOW SCANNER BEAM RAYCAST & TARGET SCANNING
// ============================================================
function rayIntersectsBox(origin, dir, boxCenter, hx, hy, hz, maxT) {
  let tmin = 0.0;
  let tmax = maxT;
  const dims = [
    [origin.x, dir.x, boxCenter.x - hx, boxCenter.x + hx],
    [origin.y, dir.y, boxCenter.y - hy, boxCenter.y + hy],
    [origin.z, dir.z, boxCenter.z - hz, boxCenter.z + hz],
  ];
  for (const [o, d, bmin, bmax] of dims) {
    if (Math.abs(d) < 1e-6) {
      if (o < bmin || o > bmax) return null;
    } else {
      let t1 = (bmin - o) / d;
      let t2 = (bmax - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin > 0 ? tmin : null;
}

function updateLookOrientation(dt) {
  // Keyboard arrow fallback for aiming joystick
  let keyX = 0;
  let keyY = 0;
  if (state.keys.has('ArrowLeft'))  keyX -= 1;
  if (state.keys.has('ArrowRight')) keyX += 1;
  if (state.keys.has('ArrowUp'))    keyY -= 1;
  if (state.keys.has('ArrowDown'))  keyY += 1;
  const keyAimActive = keyX !== 0 || keyY !== 0;

  if (keyAimActive && state.joyPointerId === null) {
    state.joyX = keyX;
    state.joyY = keyY;
    updateJoystickKnobVisual();
  } else if (state.joyPointerId === null) {
    // Gently spring visual thumbstick knob back to center while Ball2 holds its rotated heading!
    const decay = Math.exp(-8.5 * dt);
    state.joyX *= decay;
    state.joyY *= decay;
    if (Math.abs(state.joyX) < 0.005) state.joyX = 0;
    if (Math.abs(state.joyY) < 0.005) state.joyY = 0;
    updateJoystickKnobVisual();
  }

  // Smooth recenter (triggered by double-tapping joystick)
  if (state.recenterActive) {
    if (Math.abs(state.joyX) > 0.08 || Math.abs(state.joyY) > 0.08) {
      state.recenterActive = false;
    } else {
      // Shortest angular path back to yaw = 0 (facing Airlock)
      const wrappedYaw = Math.atan2(Math.sin(state.lookYaw), Math.cos(state.lookYaw));
      state.lookYaw = THREE.MathUtils.lerp(wrappedYaw, 0, 1 - Math.exp(-9 * dt));
      state.lookPitch = THREE.MathUtils.lerp(state.lookPitch, 0, 1 - Math.exp(-9 * dt));
      if (Math.abs(state.lookYaw) < 0.01 && Math.abs(state.lookPitch) < 0.01) {
        state.lookYaw = 0;
        state.lookPitch = 0;
        state.recenterActive = false;
      }
      return;
    }
  }

  // Full 360° free yaw rotation (Ball2 can rotate all the way around to its back!)
  // & wide ±77° vertical pitch for ceiling & floor scanning
  const yawRate = 1.95;   // rad/s (~112 deg/s at full deflection)
  const pitchRate = 1.55; // rad/s (~89 deg/s at full deflection)
  if (Math.abs(state.joyX) > 0.04) {
    state.lookYaw -= state.joyX * yawRate * dt;
  }
  if (Math.abs(state.joyY) > 0.04) {
    state.lookPitch = THREE.MathUtils.clamp(state.lookPitch - state.joyY * pitchRate * dt, -1.35, 1.35);
  }
}

// Pre-computed sin/cos table & scratch vectors for zero-allocation surface-conforming beam raycasting
const BEAM_COS = new Float32Array(BEAM_SEG);
const BEAM_SIN = new Float32Array(BEAM_SEG);
for (let i = 0; i < BEAM_SEG; i++) {
  const th = (i / BEAM_SEG) * Math.PI * 2;
  BEAM_COS[i] = Math.cos(th);
  BEAM_SIN[i] = Math.sin(th);
}
const _beamRight = new THREE.Vector3();
const _beamUp = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _rayDir = new THREE.Vector3();
const _hitPos = new THREE.Vector3();
const _hitNorm = new THREE.Vector3();
const _centerPos = new THREE.Vector3();
const _centerNorm = new THREE.Vector3();
const _lookPt = new THREE.Vector3();

function raycastCabinSurface(origin, dir, maxT, outPos, outNorm) {
  let bestT = maxT;
  let nx = 0, ny = 0, nz = 1;

  // Left & right cabin walls
  if (dir.x < -1e-4) {
    const tW = (-CABIN_HALF_W - origin.x) / dir.x;
    if (tW > 0.04 && tW < bestT) { bestT = tW; nx = 1; ny = 0; nz = 0; }
  } else if (dir.x > 1e-4) {
    const tW = (CABIN_HALF_W - origin.x) / dir.x;
    if (tW > 0.04 && tW < bestT) { bestT = tW; nx = -1; ny = 0; nz = 0; }
  }
  // Floor & ceiling
  if (dir.y < -1e-4) {
    const tF = (0 - origin.y) / dir.y;
    if (tF > 0.04 && tF < bestT) { bestT = tF; nx = 0; ny = 1; nz = 0; }
  } else if (dir.y > 1e-4) {
    const tC = (CABIN_HEIGHT - origin.y) / dir.y;
    if (tC > 0.04 && tC < bestT) { bestT = tC; nx = 0; ny = -1; nz = 0; }
  }
  // Airlock end wall & Bay 0 back wall
  if (dir.z < -1e-4) {
    const tA = (AIRLOCK_Z - origin.z) / dir.z;
    if (tA > 0.04 && tA < bestT) { bestT = tA; nx = 0; ny = 0; nz = 1; }
  } else if (dir.z > 1e-4) {
    const tB = (0 - origin.z) / dir.z;
    if (tB > 0.04 && tB < bestT) { bestT = tB; nx = 0; ny = 0; nz = -1; }
  }

  // Nearby KOZ obstacle boxes (with exact hit face normal!)
  for (let i = 0; i < state.obstacles.length; i++) {
    const ob = state.obstacles[i];
    if (Math.abs(ob.z - origin.z) > maxT + 1.2) continue;
    const bc = ob.group.position;
    let tmin = 0.0;
    let tmax = bestT;
    let hitAxis = -1;
    let hitSign = 0;

    // X slab
    if (Math.abs(dir.x) < 1e-6) {
      if (origin.x < bc.x - ob.halfX || origin.x > bc.x + ob.halfX) continue;
    } else {
      let t1 = (bc.x - ob.halfX - origin.x) / dir.x;
      let t2 = (bc.x + ob.halfX - origin.x) / dir.x;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; hitAxis = 0; hitSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    // Y slab
    if (Math.abs(dir.y) < 1e-6) {
      if (origin.y < bc.y - ob.halfY || origin.y > bc.y + ob.halfY) continue;
    } else {
      let t1 = (bc.y - ob.halfY - origin.y) / dir.y;
      let t2 = (bc.y + ob.halfY - origin.y) / dir.y;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; hitAxis = 1; hitSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    // Z slab
    if (Math.abs(dir.z) < 1e-6) {
      if (origin.z < bc.z - ob.halfZ || origin.z > bc.z + ob.halfZ) continue;
    } else {
      let t1 = (bc.z - ob.halfZ - origin.z) / dir.z;
      let t2 = (bc.z + ob.halfZ - origin.z) / dir.z;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; hitAxis = 2; hitSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    if (tmin > 0.04 && tmin < bestT) {
      bestT = tmin;
      nx = hitAxis === 0 ? hitSign : 0;
      ny = hitAxis === 1 ? hitSign : 0;
      nz = hitAxis === 2 ? hitSign : 0;
    }
  }

  // Pull hit slightly inward along surface normal (0.02m) to avoid z-fighting
  outPos.set(
    origin.x + dir.x * bestT + nx * 0.02,
    origin.y + dir.y * bestT + ny * 0.02,
    origin.z + dir.z * bestT + nz * 0.02
  );
  outNorm.set(nx, ny, nz);
  return bestT;
}

function updateScannerBeam(dt) {
  const diff = DIFFICULTIES[state.difficulty];

  const lookEuler = new THREE.Euler(state.lookPitch, state.lookYaw, 0, 'YXZ');

  // 1. Cast center gaze ray from camera eye so aiming stays 100% centered on what Ball2 looks at
  const gazeDir = new THREE.Vector3(0, 0, -1).applyEuler(lookEuler).normalize();
  const maxRange = 7.4;
  raycastCabinSurface(state.playerPos, gazeDir, maxRange, _centerPos, _centerNorm);

  // 2. Projector origin has strong physical parallax offset (below & slightly right of eyes,
  //    like an underslung scanner pod) so the projected scan scope VISIBLY bends, stretches,
  //    and folds 90° across wall/floor/ceiling corners from the camera's perspective!
  const origin = new THREE.Vector3(0.24, -0.44, -0.04)
    .applyEuler(lookEuler)
    .add(state.playerPos);
  origin.x = THREE.MathUtils.clamp(origin.x, -CABIN_HALF_W + 0.08, CABIN_HALF_W - 0.08);
  origin.y = THREE.MathUtils.clamp(origin.y, 0.08, CABIN_HEIGHT - 0.08);
  origin.z = THREE.MathUtils.clamp(origin.z, AIRLOCK_Z + 0.2, -0.2);

  // Aim projector axis from offset projector origin directly onto _centerPos!
  const dir = _centerPos.clone().sub(origin);
  const centerDist = dir.length();
  if (centerDist > 0.05) dir.divideScalar(centerDist);
  else dir.copy(gazeDir);

  // Build orthonormal tangent frame (right, up) perpendicular to projector dir
  _beamRight.crossVectors(dir, _worldUp);
  if (_beamRight.lengthSq() < 1e-4) _beamRight.set(1, 0, 0);
  else _beamRight.normalize();
  _beamUp.crossVectors(_beamRight, dir).normalize();

  // Narrow volumetric beam + compact 30%-sized projected ring
  const outerAngle = diff.scanConeAngle * 0.46;
  const ringOutAngle = outerAngle * 0.30;
  const ringInAngle  = ringOutAngle * 0.84;

  const cosOut = Math.cos(outerAngle), sinOut = Math.sin(outerAngle);
  const cosRingOut = Math.cos(ringOutAngle), sinRingOut = Math.sin(ringOutAngle);
  const cosRingIn  = Math.cos(ringInAngle),  sinRingIn  = Math.sin(ringInAngle);

  const conePosArr  = state.beamOuter.geometry.attributes.position.array;
  const coneNormArr = state.beamOuter.geometry.attributes.normal.array;
  const coneDistArr = state.beamOuter.geometry.attributes.aDist.array;
  const ringArr     = state.beamRing.geometry.attributes.position.array;
  const fpPosArr    = state.beamFootprint.geometry.attributes.position.array;
  const fpColArr    = state.beamFootprint.geometry.attributes.color.array;

  // Helper: smooth radial falloff -> 0 at outer edge AND smooth distance attenuation!
  const setFootprintColor = (arr, idx3, norm, ray, rFrac, hitDist) => {
    const ndl = Math.max(0.15, -(norm.x * ray.x + norm.y * ray.y + norm.z * ray.z));
    const radial = Math.pow(Math.max(0, 1.0 - rFrac), 2.35); // smoothly hits 0.0 at outer rim!
    const distAtten = Math.exp(-0.34 * hitDist) / (1.0 + 0.16 * hitDist * hitDist);
    const isHoriz = Math.abs(norm.y) > 0.5;
    const shade = (0.40 + 0.60 * ndl) * radial * distAtten;
    arr[idx3]     = (isHoriz ? 1.00 : 0.98) * shade;
    arr[idx3 + 1] = (isHoriz ? 0.93 : 0.80) * shade;
    arr[idx3 + 2] = (isHoriz ? 0.36 : 0.16) * shade;
  };

  // Footprint center vertex 0
  fpPosArr[0] = _centerPos.x; fpPosArr[1] = _centerPos.y; fpPosArr[2] = _centerPos.z;
  setFootprintColor(fpColArr, 0, _centerNorm, dir, 0.0, centerDist);

  // Precompute ring angular cosines/sines for the 6 footprint radial rings
  const ringCos = [];
  const ringSin = [];
  for (let r = 0; r < FOOTPRINT_RINGS; r++) {
    const a = outerAngle * ((r + 1) / FOOTPRINT_RINGS);
    ringCos.push(Math.cos(a));
    ringSin.push(Math.sin(a));
  }

  // Raycast multi-slice volumetric cone + feathered surface footprint + compact 30% ring
  for (let i = 0; i < BEAM_SEG; i++) {
    const c = BEAM_COS[i];
    const s = BEAM_SIN[i];
    const tx = _beamRight.x * c + _beamUp.x * s;
    const ty = _beamRight.y * c + _beamUp.y * s;
    const tz = _beamRight.z * c + _beamUp.z * s;

    // Outward cone normal along ray i (smoothly perpendicular to cone surface for radial edge fading!)
    const nx = tx * cosOut - dir.x * sinOut;
    const ny = ty * cosOut - dir.y * sinOut;
    const nz = tz * cosOut - dir.z * sinOut;

    // Multi-ring surface footprint rays (last ring IS outerAngle!)
    for (let r = 0; r < FOOTPRINT_RINGS; r++) {
      const cr = ringCos[r];
      const sr = ringSin[r];
      _rayDir.set(dir.x * cr + tx * sr, dir.y * cr + ty * sr, dir.z * cr + tz * sr).normalize();
      const hitT = raycastCabinSurface(origin, _rayDir, maxRange, _hitPos, _hitNorm);

      const fpIdx = (1 + r * BEAM_SEG + i) * 3;
      fpPosArr[fpIdx] = _hitPos.x; fpPosArr[fpIdx + 1] = _hitPos.y; fpPosArr[fpIdx + 2] = _hitPos.z;
      const rFrac = (r + 1) / FOOTPRINT_RINGS;
      setFootprintColor(fpColArr, fpIdx, _hitNorm, _rayDir, rFrac, hitT);

      // Populate multi-slice volumetric cone along this exact outer perimeter ray!
      if (r === FOOTPRINT_RINGS - 1) {
        for (let sl = 0; sl <= CONE_SLICES; sl++) {
          const frac = sl === 0 ? 0.015 : sl / CONE_SLICES;
          const vIdx = sl * BEAM_SEG + i;
          const p3 = vIdx * 3;
          conePosArr[p3]     = origin.x + (_hitPos.x - origin.x) * frac;
          conePosArr[p3 + 1] = origin.y + (_hitPos.y - origin.y) * frac;
          conePosArr[p3 + 2] = origin.z + (_hitPos.z - origin.z) * frac;
          coneNormArr[p3]     = nx;
          coneNormArr[p3 + 1] = ny;
          coneNormArr[p3 + 2] = nz;
          coneDistArr[vIdx]   = hitT * frac;
        }
      }
    }

    // Compact 30% projected ring (outer & inner edges) hugging walls/floor/ceiling
    const rInIdx = (i * 2) * 3;
    const rOutIdx = (i * 2 + 1) * 3;
    _rayDir.set(dir.x * cosRingOut + tx * sinRingOut, dir.y * cosRingOut + ty * sinRingOut, dir.z * cosRingOut + tz * sinRingOut).normalize();
    raycastCabinSurface(origin, _rayDir, maxRange, _hitPos, _hitNorm);
    ringArr[rOutIdx] = _hitPos.x; ringArr[rOutIdx + 1] = _hitPos.y; ringArr[rOutIdx + 2] = _hitPos.z;

    _rayDir.set(dir.x * cosRingIn + tx * sinRingIn, dir.y * cosRingIn + ty * sinRingIn, dir.z * cosRingIn + tz * sinRingIn).normalize();
    raycastCabinSurface(origin, _rayDir, maxRange, _hitPos, _hitNorm);
    ringArr[rInIdx] = _hitPos.x; ringArr[rInIdx + 1] = _hitPos.y; ringArr[rInIdx + 2] = _hitPos.z;
  }

  state.beamOuter.geometry.attributes.position.needsUpdate = true;
  state.beamOuter.geometry.attributes.normal.needsUpdate = true;
  state.beamOuter.geometry.attributes.aDist.needsUpdate = true;
  state.beamFootprint.geometry.attributes.position.needsUpdate = true;
  state.beamFootprint.geometry.attributes.color.needsUpdate = true;
  state.beamRing.geometry.attributes.position.needsUpdate = true;

  // Position center bullseye flush on hit surface (lookAt avoids antiparallel normal edge case)
  state.beamReticle.position.copy(_centerPos);
  _lookPt.copy(_centerPos).add(_centerNorm);
  state.beamReticle.lookAt(_lookPt);

  beamSpotLight.position.copy(_centerPos).addScaledVector(_centerNorm, 0.35);

  // Check if the yellow scan scope hits any unscanned target (effective ONLY within 2 wall tiles!)
  let lockedTarget = null;
  let bestAngle = diff.scanConeAngle;

  for (const target of state.targets) {
    // Animate beacon pulse
    if (!target.scanned) {
      const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 5 + target.def.id);
      target.beaconMat.opacity = pulse;
      target.beacon.scale.setScalar(0.96 + 0.08 * pulse);
    }

    if (target.scanned || state.phase !== 'playing') continue;

    const toT = target.pos.clone().sub(state.playerPos);
    const dist = toT.length();
    const dz = Math.abs(target.pos.z - state.playerPos.z);
    if (dz > MAX_SCAN_TILES_Z || dist > MAX_SCAN_DIST_3D || dist < 0.15) continue;

    // Ball2 can rotate 360° (even to its back!) to scan any target within 2 wall tiles
    const toDir = toT.clone().divideScalar(dist);
    const angle = Math.acos(THREE.MathUtils.clamp(gazeDir.dot(toDir), -1, 1));

    if (angle < bestAngle) {
      // Verify no KOZ obstacle blocks line-of-sight to this target
      let blocked = false;
      for (const ob of state.obstacles) {
        const tOb = rayIntersectsBox(state.playerPos, toDir, ob.group.position, ob.halfX, ob.halfY, ob.halfZ, dist - 0.1);
        if (tOb !== null) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        bestAngle = angle;
        lockedTarget = target;
      }
    }
  }

  const scanHud = document.getElementById('scan-hud');
  const scanLabel = document.getElementById('scan-hud-label');
  const scanFill = document.getElementById('scan-bar-fill');

  const ringDistFade = THREE.MathUtils.clamp(Math.exp(-0.28 * centerDist), 0.18, 1.0);

  if (lockedTarget && state.phase === 'playing') {
    lockedTarget.scanProgress = Math.min(1, lockedTarget.scanProgress + dt / diff.scanDuration);
    lockedTarget.progRing.visible = true;
    const s = 0.4 + lockedTarget.scanProgress * 0.9;
    lockedTarget.progRing.scale.set(s, s, 1);

    // Gently brighten distance-attenuated volumetric cone & ring on active lock
    state.beamOuter.material.uniforms.uIntensity.value = 0.22;
    state.beamFootprint.material.opacity = 0.42;
    state.beamRing.material.color.setHex(0xfef9c3);
    state.beamRing.material.opacity = 0.48 * ringDistFade;
    beamSpotLight.intensity = 1.0 * ringDistFade;

    sound.updateScanHum(true, lockedTarget.scanProgress);

    scanHud.classList.add('active');
    scanLabel.textContent = `${t('scanLock')} #${lockedTarget.def.id} ${lockedTarget.def.name} (${Math.round(lockedTarget.scanProgress * 100)}%)`;
    scanFill.style.width = `${Math.round(lockedTarget.scanProgress * 100)}%`;

    if (lockedTarget.scanProgress >= 1) {
      completeTarget(lockedTarget);
    }
  } else {
    state.beamOuter.material.uniforms.uIntensity.value = 0.12;
    state.beamFootprint.material.opacity = 0.28;
    state.beamRing.material.color.setHex(0xfde047);
    state.beamRing.material.opacity = 0.28 * ringDistFade;
    beamSpotLight.intensity = 0.58 * ringDistFade;
    sound.updateScanHum(false, 0);
    scanHud.classList.remove('active');

    // Gently decay partial progress on non-locked targets
    for (const target of state.targets) {
      if (!target.scanned && target.scanProgress > 0) {
        target.scanProgress = Math.max(0, target.scanProgress - dt * 0.5);
        if (target.scanProgress <= 0.01) target.progRing.visible = false;
      }
    }
  }
}

function completeTarget(target) {
  target.scanned = true;
  target.scanProgress = 1;
  target.beaconMat.color.setHex(0x22c55e);
  target.beaconMat.opacity = 1.0;
  target.progMat.color.setHex(0x4ade80);
  target.progRing.visible = true;
  target.progRing.scale.set(1.25, 1.25, 1);
  target.bandMeshes.forEach((r) => { r.material.color.setHex(0x22c55e); r.material.opacity = 0.85; });
  target.badgeMat.map = target.badgeTexDone;
  target.badgeMat.needsUpdate = true;
  target.mapDot.classList.add('done');
  target.hudDot.classList.add('done');

  state.scannedCount++;
  document.getElementById('hud-scanned').textContent = String(state.scannedCount);

  sound.playTargetScanned();
  triggerFlash('scan', 220);
  showScannedCallout(target.def.id, target.def.name, state.scannedCount);

  if (state.scannedCount >= TARGET_DEFS.length) {
    triggerWin('all_targets');
  }
}

// ============================================================
// PLAYER MOVEMENT (Screen Touch + Keyboard + Reverse/Boost)
// ============================================================
function updatePlayerMovement(dt) {
  const diff = DIFFICULTIES[state.difficulty];
  const lateralSpeed = diff.lateralSpeed;
  const fwdSpeed = diff.cruiseSpeed * (state.boostHeld || state.keys.has('ShiftLeft') || state.keys.has('ShiftRight') ? 1.45 : 1.0);

  // Horizontal basis aligned with Ball2's current 360° lookYaw (so turning to its back moves naturally!)
  const fwdX = -Math.sin(state.lookYaw);
  const fwdZ = -Math.cos(state.lookYaw);
  const rightX = Math.cos(state.lookYaw);
  const rightZ = -Math.sin(state.lookYaw);

  let moveFwd = 0;
  let moveRight = 0;
  let desiredVy = 0;

  // 1. Touch-screen / Mouse drag movement on viewport (relative to Ball2's facing heading)
  if (state.touchActive) {
    moveRight = THREE.MathUtils.clamp(state.touchNormX * 1.15, -1, 1) * lateralSpeed;
    const dy = state.touchTargetY - state.playerPos.y;
    desiredVy = THREE.MathUtils.clamp(dy * 2.2, -lateralSpeed, lateralSpeed);
    moveFwd = state.reverseHeld ? -fwdSpeed * 0.70 : fwdSpeed;
  } else if (state.reverseHeld) {
    moveFwd = -fwdSpeed * 0.72;
  } else if (state.boostHeld) {
    moveFwd = fwdSpeed;
  }

  // 2. Desktop Keyboard WASD / Q E override/blend (relative to Ball2's facing heading)
  if (state.keys.has('KeyA')) moveRight -= lateralSpeed;
  if (state.keys.has('KeyD')) moveRight += lateralSpeed;
  if (state.keys.has('KeyW')) moveFwd += fwdSpeed;
  if (state.keys.has('KeyS')) moveFwd -= fwdSpeed * 0.70;
  if (state.keys.has('KeyE') || state.keys.has('Space')) desiredVy += lateralSpeed * 0.9;
  if (state.keys.has('KeyQ') || state.keys.has('KeyC')) desiredVy -= lateralSpeed * 0.9;

  const desiredVx = fwdX * moveFwd + rightX * moveRight;
  const desiredVz = fwdZ * moveFwd + rightZ * moveRight;

  // Realistic ducted-propeller microgravity acceleration & soft zero-g damping
  const isThrusting = Math.abs(desiredVx) > 0.02 || Math.abs(desiredVy) > 0.02 || Math.abs(desiredVz) > 0.02;
  const response = isThrusting ? 2.6 : 2.1;
  state.playerVel.x = THREE.MathUtils.lerp(state.playerVel.x, desiredVx, 1 - Math.exp(-response * dt));
  state.playerVel.y = THREE.MathUtils.lerp(state.playerVel.y, desiredVy, 1 - Math.exp(-response * dt));
  state.playerVel.z = THREE.MathUtils.lerp(state.playerVel.z, desiredVz, 1 - Math.exp(-response * dt));

  // Airflow bumping & buoyant micro-turbulence (riding pressurized cabin ventilation & 8-fan pulses)
  const speedNorm = Math.min(1, state.playerVel.length() / (diff.cruiseSpeed * 1.45));
  const turbAmp = 0.45 + speedNorm * 0.95 + state.suctionLevel * 1.25;

  state.airGustTimer -= dt;
  if (state.airGustTimer <= 0) {
    // Periodic soft air-pocket bump impulses (more frequent when moving or near air-leaks)
    state.airGustTimer = (0.28 + Math.random() * 0.36) / (0.85 + speedNorm * 0.55 + state.suctionLevel * 0.7);
    const gustY = (Math.random() - 0.5) * 0.24 * turbAmp;
    const gustX = (Math.random() - 0.5) * 0.16 * turbAmp;
    const gustR = (Math.random() - 0.5) * 0.22 * turbAmp;
    state.airBumpVelY += gustY;
    state.airBumpVelX += gustX;
    state.airBumpVelRoll += gustR;
    // Slight physical airflow nudge on Ball2's floating velocity too
    state.playerVel.y += gustY * 0.22;
    state.playerVel.x += gustX * 0.18;
  }

  // Spring-damper integration for buoyant air-cushion bobbing/bumping
  const stiff = 22.0;
  const damp = 4.2;
  state.airBumpVelX += (-stiff * state.airBumpX - damp * state.airBumpVelX) * dt;
  state.airBumpVelY += (-stiff * state.airBumpY - damp * state.airBumpVelY) * dt;
  state.airBumpVelRoll += (-18.0 * state.airBumpRoll - 3.8 * state.airBumpVelRoll) * dt;
  state.airBumpX = THREE.MathUtils.clamp(state.airBumpX + state.airBumpVelX * dt, -0.045, 0.045);
  state.airBumpY = THREE.MathUtils.clamp(state.airBumpY + state.airBumpVelY * dt, -0.055, 0.055);
  state.airBumpRoll = THREE.MathUtils.clamp(state.airBumpRoll + state.airBumpVelRoll * dt, -0.065, 0.065);

  // Modulate subtle 8-fan ducted propeller hum based on thrust speed
  sound.updatePropellerHum(speedNorm);

  state.playerPos.addScaledVector(state.playerVel, dt);

  // Clamp strictly inside the Kibo cabin interior with soft elastic air-cushion rebound
  const marginX = CABIN_HALF_W - PLAYER_RADIUS - 0.06;
  const minY = PLAYER_RADIUS + 0.06;
  const maxY = CABIN_HEIGHT - PLAYER_RADIUS - 0.06;
  if (state.playerPos.x <= -marginX || state.playerPos.x >= marginX) {
    state.airBumpVelRoll += (state.playerPos.x > 0 ? -0.06 : 0.06);
    state.playerVel.x *= -0.25;
  }
  if (state.playerPos.y <= minY || state.playerPos.y >= maxY) {
    state.airBumpVelY += (state.playerPos.y > CABIN_HEIGHT / 2 ? -0.08 : 0.08);
    state.playerVel.y *= -0.25;
  }
  state.playerPos.x = THREE.MathUtils.clamp(state.playerPos.x, -marginX, marginX);
  state.playerPos.y = THREE.MathUtils.clamp(state.playerPos.y, minY, maxY);
  state.playerPos.z = THREE.MathUtils.clamp(state.playerPos.z, AIRLOCK_Z + 0.6, -0.55);

  // Check Airlock completion!
  if (state.playerPos.z <= AIRLOCK_WIN_Z && state.phase === 'playing') {
    triggerWin('airlock');
  }
}

// ============================================================
// GAME LIFECYCLE (Start, Reset, Death, Win)
// ============================================================
function resetGameState() {
  state.elapsed = 0;
  state.playerPos.set(0, 1.15, START_Z);
  state.playerVel.set(0, 0, 0);
  state.lookYaw = 0;
  state.lookPitch = 0;
  state.shake = 0;
  state.bumpCooldown = 0;
  state.suctionLevel = 0;
  state.airBumpX = 0;
  state.airBumpY = 0;
  state.airBumpRoll = 0;
  state.airBumpVelX = 0;
  state.airBumpVelY = 0;
  state.airBumpVelRoll = 0;
  state.airGustTimer = 0.35;
  state.scannedCount = 0;
  state.winReason = null;
  state.joyX = 0;
  state.joyY = 0;
  state.touchActive = false;
  state.touchPointerId = null;
  state.reverseHeld = false;
  state.boostHeld = false;
  updateJoystickKnobVisual();
  document.getElementById('touch-reticle').classList.remove('active');

  // Clear breaches
  state.breachGroup.clear();
  state.breaches = [];
  state.nextBreachTimer = 1.65;
  document.getElementById('breach-banner').classList.remove('show');

  // Reset targets
  const bandColors = [0x38bdf8, 0xf59e0b, 0x22c55e];
  for (const tg of state.targets) {
    tg.scanned = false;
    tg.scanProgress = 0;
    tg.beaconMat.color.setHex(0xfacc15);
    tg.progMat.color.setHex(0xfef08a);
    tg.progRing.visible = false;
    tg.progRing.scale.set(0.001, 0.001, 1);
    tg.bandMeshes.forEach((r, idx) => { r.material.color.setHex(bandColors[idx]); r.material.opacity = 0.65; });
    tg.badgeMat.map = tg.badgeTexPending;
    tg.badgeMat.needsUpdate = true;
    tg.mapDot.classList.remove('done');
    tg.hudDot.classList.remove('done');
  }
  document.getElementById('scanned-callout')?.classList.remove('show');

  // Rebuild difficulty obstacles
  rebuildObstacles();
  updateHudMetrics();
}

function startMission() {
  sound.unlock();
  resetGameState();
  state.phase = 'playing';
  document.getElementById('start-modal').classList.add('hidden');
  document.getElementById('end-modal').classList.add('hidden');
}

function triggerDeath() {
  state.phase = 'dead';
  sound.updatePropellerHum(0);
  sound.updateVacuumHiss(0);
  sound.playDeath();
  triggerFlash('danger', 650);
  state.shake = 0.35;
  document.getElementById('breach-banner').classList.remove('show');
  document.getElementById('scan-hud').classList.remove('active');
  setTimeout(() => showEndModal('dead'), 380);
}

function triggerWin(reason) {
  state.phase = 'win';
  state.winReason = reason;
  sound.updatePropellerHum(0);
  sound.updateVacuumHiss(0);
  sound.playVictory();
  document.getElementById('breach-banner').classList.remove('show');
  document.getElementById('scan-hud').classList.remove('active');
  showEndModal(reason);
}

function showEndModal(outcome) {
  const modal = document.getElementById('end-modal');
  const card = document.getElementById('end-card');
  const icon = document.getElementById('end-icon');
  const title = document.getElementById('end-title');
  const sub = document.getElementById('end-sub');

  const distTraveled = Math.max(0, Math.abs(state.playerPos.z) - Math.abs(START_Z));

  card.classList.remove('dead', 'win');
  if (outcome === 'dead') {
    card.classList.add('dead');
    icon.textContent = '💥';
    title.textContent = t('overDeadTitle');
    sub.textContent = t('overDeadSub');
  } else if (outcome === 'all_targets') {
    card.classList.add('win');
    icon.textContent = '🏆';
    title.textContent = t('overWinAllTitle');
    sub.textContent = t('overWinAllSub');
  } else {
    card.classList.add('win');
    icon.textContent = '🚀';
    title.textContent = t('overWinAirlockTitle');
    sub.textContent = t('overWinAirlockSub');
  }

  let rank = 'F';
  if (outcome !== 'dead') {
    if (state.scannedCount === 10) rank = state.difficulty === 'hard' ? 'S+' : 'S';
    else if (state.scannedCount >= 7) rank = 'A';
    else if (state.scannedCount >= 4) rank = 'B';
    else rank = 'C';
  }

  document.getElementById('end-targets').textContent = `${state.scannedCount} / 10`;
  document.getElementById('end-dist').textContent = `${distTraveled.toFixed(1)} m`;
  document.getElementById('end-time').textContent = `${state.elapsed.toFixed(1)} s`;
  document.getElementById('end-rank').textContent = rank;

  modal.classList.remove('hidden');
}

// ============================================================
// HUD & FEEDBACK HELPERS
// ============================================================
let flashTimer = null;
function triggerFlash(cls, ms = 200) {
  const el = document.getElementById('fx-flash');
  el.className = `fx-flash ${cls}`;
  el.style.opacity = '1';
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { el.style.opacity = '0'; }, ms);
}

let calloutTimer = null;
function showScannedCallout(targetId, targetName, totalScanned) {
  const el = document.getElementById('scanned-callout');
  const numEl = document.getElementById('callout-num');
  const subEl = document.getElementById('callout-sub');
  if (!el || !numEl || !subEl) return;
  numEl.textContent = `#${targetId}`;
  subEl.textContent = `✓ ${targetName} · ${totalScanned} / ${TARGET_DEFS.length}`;
  el.classList.remove('show');
  // Force reflow so rapid consecutive scans replay the pop animation
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => el.classList.remove('show'), 1650);
}

let toastTimer = null;
function showToast(msg, isWarn = false) {
  const el = document.getElementById('game-toast');
  el.textContent = msg;
  el.classList.toggle('warn', isWarn);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function updateHudMetrics() {
  document.getElementById('hud-scanned').textContent = String(state.scannedCount);
  const remDist = Math.max(0, Math.abs(AIRLOCK_Z) - Math.abs(state.playerPos.z));
  document.getElementById('hud-dist').textContent = `${remDist.toFixed(1)}m`;
  document.getElementById('hud-time').textContent = `${state.elapsed.toFixed(1)}s`;
  document.getElementById('hud-diff').textContent = t(DIFFICULTIES[state.difficulty].labelKey);

  const pct = THREE.MathUtils.clamp((Math.abs(state.playerPos.z) / CABIN_LENGTH) * 100, 1, 99);
  document.getElementById('corridor-fill').style.width = `${pct.toFixed(1)}%`;
  document.getElementById('corridor-player').style.left = `${pct.toFixed(1)}%`;
}

// ============================================================
// INPUT CONTROLS: LEFT JOYSTICK + SCREEN TOUCH + KEYBOARD
// ============================================================
const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');

function updateJoystickKnobVisual() {
  const maxOffset = joyBase.clientWidth * 0.34;
  joyKnob.style.transform = `translate(${(state.joyX * maxOffset).toFixed(1)}px, ${(state.joyY * maxOffset).toFixed(1)}px)`;
}

function handleJoystickPointer(clientX, clientY) {
  const rect = joyBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.42;
  let dx = (clientX - cx) / maxR;
  let dy = (clientY - cy) / maxR;
  const mag = Math.hypot(dx, dy);
  if (mag > 1) {
    dx /= mag;
    dy /= mag;
  }
  state.joyX = dx;
  state.joyY = dy;
  updateJoystickKnobVisual();
}

let lastJoyTap = 0;
joyBase.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  sound.unlock();
  const nowTap = performance.now();
  if (nowTap - lastJoyTap < 280) {
    state.recenterActive = true;
  }
  lastJoyTap = nowTap;
  state.joyPointerId = e.pointerId;
  joyBase.setPointerCapture(e.pointerId);
  handleJoystickPointer(e.clientX, e.clientY);
});

joyBase.addEventListener('pointermove', (e) => {
  if (e.pointerId !== state.joyPointerId) return;
  e.stopPropagation();
  handleJoystickPointer(e.clientX, e.clientY);
});

const endJoystick = (e) => {
  if (e.pointerId !== state.joyPointerId) return;
  state.joyPointerId = null;
};
joyBase.addEventListener('pointerup', endJoystick);
joyBase.addEventListener('pointercancel', endJoystick);

// Screen Touch / Mouse Drag Movement on 3D Viewport
const touchReticle = document.getElementById('touch-reticle');

function updateTouchTarget(clientX, clientY) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const nx = (clientX / w) * 2 - 1; // [-1, 1] left -> right
  const ny = (clientY / h) * 2 - 1; // [-1, 1] top  -> bottom

  state.touchNormX = nx;
  state.touchTargetX = THREE.MathUtils.clamp(nx * 1.25, -CABIN_HALF_W + 0.24, CABIN_HALF_W - 0.24);
  state.touchTargetY = THREE.MathUtils.clamp(CABIN_HEIGHT / 2 - ny * 1.15, 0.24, CABIN_HEIGHT - 0.24);

  touchReticle.style.left = `${clientX}px`;
  touchReticle.style.top = `${clientY}px`;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (state.phase !== 'playing') return;
  if (e.pointerId === state.joyPointerId) return;
  sound.unlock();
  state.touchActive = true;
  state.touchPointerId = e.pointerId;
  renderer.domElement.setPointerCapture(e.pointerId);
  updateTouchTarget(e.clientX, e.clientY);
  touchReticle.classList.add('active');
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!state.touchActive || e.pointerId !== state.touchPointerId) return;
  updateTouchTarget(e.clientX, e.clientY);
});

const endTouchMove = (e) => {
  if (e.pointerId !== state.touchPointerId) return;
  state.touchActive = false;
  state.touchPointerId = null;
  touchReticle.classList.remove('active');
};
renderer.domElement.addEventListener('pointerup', endTouchMove);
renderer.domElement.addEventListener('pointercancel', endTouchMove);

// Assist buttons (Reverse & Boost)
function bindHoldButton(id, onState) {
  const btn = document.getElementById(id);
  const setOn = (e) => {
    e.stopPropagation();
    sound.unlock();
    btn.classList.add('active');
    onState(true);
  };
  const setOff = (e) => {
    e.stopPropagation();
    btn.classList.remove('active');
    onState(false);
  };
  btn.addEventListener('pointerdown', setOn);
  btn.addEventListener('pointerup', setOff);
  btn.addEventListener('pointercancel', setOff);
  btn.addEventListener('pointerleave', setOff);
}
bindHoldButton('btn-back', (v) => { state.reverseHeld = v; });
bindHoldButton('btn-boost', (v) => { state.boostHeld = v; });

// Keyboard support (Desktop testing & play)
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    if (state.phase === 'playing') e.preventDefault();
  }
  state.keys.add(e.code);
  if (e.key === 'Escape') {
    const rm = document.getElementById('remark-modal');
    if (!rm.classList.contains('hidden')) rm.classList.add('hidden');
  }
});
window.addEventListener('keyup', (e) => {
  state.keys.delete(e.code);
});

// ============================================================
// UI BUTTONS, DIFFICULTY SELECTOR & REMARK MODAL
// ============================================================
function selectDifficulty(diffKey) {
  if (!DIFFICULTIES[diffKey]) return;
  state.difficulty = diffKey;
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === diffKey);
  });
  document.getElementById('hud-diff').textContent = t(DIFFICULTIES[diffKey].labelKey);
  rebuildObstacles();
}

document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => selectDifficulty(btn.dataset.diff));
});

document.getElementById('btn-launch').addEventListener('click', startMission);
document.getElementById('btn-retry').addEventListener('click', startMission);
document.getElementById('btn-switch-diff').addEventListener('click', () => {
  document.getElementById('end-modal').classList.add('hidden');
  document.getElementById('start-modal').classList.remove('hidden');
  state.phase = 'menu';
});
document.getElementById('btn-menu').addEventListener('click', () => {
  document.getElementById('end-modal').classList.add('hidden');
  document.getElementById('start-modal').classList.remove('hidden');
  state.phase = 'menu';
  sound.updateScanHum(false, 0);
  sound.updatePropellerHum(0);
  sound.updateVacuumHiss(0);
});

// Mute toggle (compact icon button)
const muteBtn = document.getElementById('btn-mute');
muteBtn.addEventListener('click', () => {
  sound.unlock();
  sound.setMuted(!sound.muted);
  muteBtn.textContent = sound.muted ? '🔇' : '🔊';
});

// Fullscreen toggle (reclaims mobile browser address bar for spacious 3D play)
const fsBtn = document.getElementById('btn-fullscreen');
if (fsBtn) {
  fsBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });
}

// Remark modal (identical pattern to Kibo app)
const remarkModal = document.getElementById('remark-modal');
let pausedByRemark = false;
function setRemarkOpen(open) {
  remarkModal.classList.toggle('hidden', !open);
  if (open && state.phase === 'playing') {
    pausedByRemark = true;
    state.phase = 'paused';
    sound.updateScanHum(false, 0);
    sound.updatePropellerHum(0);
    sound.updateVacuumHiss(0);
  } else if (!open && pausedByRemark) {
    pausedByRemark = false;
    state.phase = 'playing';
  }
}
document.getElementById('btn-remark').addEventListener('click', () => setRemarkOpen(true));
document.getElementById('btn-remark-close').addEventListener('click', () => setRemarkOpen(false));
remarkModal.querySelectorAll('[data-close-remark]').forEach((el) => {
  el.addEventListener('click', () => setRemarkOpen(false));
});

// Copy Chat ID button inside Remark modal
document.getElementById('btn-copy-chat').addEventListener('click', async () => {
  const txt = document.getElementById('chat-id-text').textContent.trim();
  try {
    await navigator.clipboard.writeText(txt);
    const btn = document.getElementById('btn-copy-chat');
    btn.textContent = t('copied');
    setTimeout(() => { btn.textContent = t('copy'); }, 1500);
  } catch {
    // fallback ignored
  }
});

// Responsive resize
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.fov = w < h ? 88 : 78;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', onResize);

// ============================================================
// MAIN RENDER & GAME LOOP
// ============================================================
buildSpaceCabin();
buildTargets();
buildYellowScanBeam();
initI18n(() => {
  muteBtn.textContent = sound.muted ? '🔇' : '🔊';
  updateHudMetrics();
});
selectDifficulty('easy');
onResize();

// Expose tiny debug hook for automated browser checks (non-intrusive)
window.__BALL2_STATE__ = state;

let lastTs = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  if (state.phase === 'playing') {
    state.elapsed += dt;
    if (state.bumpCooldown > 0) state.bumpCooldown -= dt;
    updatePlayerMovement(dt);
    updateObstacles(dt);
    updateBreaches(dt);
    updateHudMetrics();
  }

  // Rotate Airlock beacon ring
  if (state.airlockRing) {
    state.airlockRing.rotation.z += dt * 1.4;
  }

  // Update Ball2's look orientation from left joystick (smoothly faces joystick direction!)
  updateLookOrientation(dt);

  // First-Person Camera positioned at Int-Ball2, turning toward joystick look direction
  let shakeX = 0;
  let shakeY = 0;
  if (state.shake > 0.002) {
    shakeX = (Math.random() - 0.5) * state.shake;
    shakeY = (Math.random() - 0.5) * state.shake;
    state.shake *= Math.exp(-8 * dt);
  } else {
    state.shake = 0;
  }

  // Gentle continuous microgravity float wave + damped airflow bumping offsets
  const floatWaveY = Math.sin(state.elapsed * 2.15) * 0.014 + Math.sin(state.elapsed * 5.3) * 0.005;
  const floatWaveX = Math.cos(state.elapsed * 1.65) * 0.010;
  const floatRoll  = Math.sin(state.elapsed * 1.85) * 0.014;

  camera.position.set(
    state.playerPos.x + shakeX + state.airBumpX + floatWaveX,
    state.playerPos.y + shakeY + state.airBumpY + floatWaveY,
    state.playerPos.z
  );
  camera.rotation.set(
    state.lookPitch + shakeY * 0.45 + state.airBumpY * 0.42,
    state.lookYaw + shakeX * 0.45 + state.airBumpX * 0.25,
    state.airBumpRoll + floatRoll
  );

  playerHeadLight.position.copy(state.playerPos);

  // Always update yellow scanner beam visuals (aligned with Ball2's gaze)
  updateScannerBeam(dt);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
