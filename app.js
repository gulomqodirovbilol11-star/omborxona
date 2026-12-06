/**
 * 3D Mini Magazin va Ombor Nazorati (Real-time & QR-Pay)
 * Texnologiyalar: Three.js, OrbitControls, Web Audio API, FastAPI WebSocket, QRCode.js, Html5Qrcode
 */

// --- Boshlang'ich Konfiguratsiya ---
let serverInfo = {
  local_ip: window.location.hostname || '127.0.0.1',
  port: window.location.port || 8000,
  base_url: window.location.origin || 'http://localhost:8000',
  total_revenue: 0,
  total_sales_count: 0
};

// Ilova Holati (State)
let state = {
  products: [],
  totalRevenue: 0,
  totalSalesCount: 0,
  totalStockCount: 0,
  history: [],
  soundEnabled: true
};

// --- Web Audio API (Ovoz sintezi) ---
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
}

function playCashSound() {
  if (!state.soundEnabled) return;
  try {
    initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    // 1-ohang (987 Hz - B5)
    const osc1 = audioCtx.createOscillator();
    const gain1 = audioCtx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(987.77, audioCtx.currentTime);
    gain1.gain.setValueAtTime(0.25, audioCtx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    osc1.connect(gain1);
    gain1.connect(audioCtx.destination);
    osc1.start();
    osc1.stop(audioCtx.currentTime + 0.35);

    // 2-ohang (1318 Hz - E6)
    setTimeout(() => {
      if (!audioCtx) return;
      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1318.51, audioCtx.currentTime);
      gain2.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
      osc2.connect(gain2);
      gain2.connect(audioCtx.destination);
      osc2.start();
      osc2.stop(audioCtx.currentTime + 0.45);
    }, 90);
  } catch (e) {}
}

function playPopSound() {
  if (!state.soundEnabled) return;
  try {
    initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(540, audioCtx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.2);
  } catch (e) {}
}

function playBuzzerSound() {
  if (!state.soundEnabled) return;
  try {
    initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, audioCtx.currentTime);
    osc.frequency.setValueAtTime(110, audioCtx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.25);
  } catch (e) {}
}

// Pul formatlash
function formatMoney(amount) {
  return new Intl.NumberFormat('uz-UZ').format(amount) + " so'm";
}

// --- Three.js Sahna O'zgaruvchilari ---
let scene, camera, renderer, controls;
let shelfGroup;
let productMeshes = {}; // { [productId]: Array<THREE.Group> }
let outOfStockBadges = {}; // { [productId]: THREE.Mesh }
let activeAnimations = [];

// Raycaster va Hover
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hoveredProduct = null;
let hoveredItemMesh = null;

const TIER_HEIGHTS = [0.85, 1.95, 3.05, 4.15];
const SHELF_WIDTH = 5.2;
const SHELF_DEPTH = 1.3;
const ITEM_SPACING = 0.68;

// --- Three.js Init ---
function initThree() {
  const container = document.getElementById('canvas-container');

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0e17);
  scene.fog = new THREE.FogExp2(0x0a0e17, 0.04);

  camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 2.8, 6.8);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  container.appendChild(renderer.domElement);

  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  controls.minDistance = 3.2;
  controls.maxDistance = 12.0;
  controls.target.set(0, 2.4, 0);
  controls.update();

  setupLighting();
  createEnvironment();
  createShelf();

  window.addEventListener('resize', onWindowResize);
  renderer.domElement.addEventListener('mousemove', onMouseMove);
  renderer.domElement.addEventListener('click', onCanvasClick);

  animate();
}

// Yorug'liklar
function setupLighting() {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfff8ee, 0.95);
  dirLight.position.set(5, 9, 6);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 0.5;
  dirLight.shadow.camera.far = 25;
  dirLight.shadow.camera.left = -5;
  dirLight.shadow.camera.right = 5;
  dirLight.shadow.camera.top = 7;
  dirLight.shadow.camera.bottom = -1;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.35);
  fillLight.position.set(-6, 5, -4);
  scene.add(fillLight);

  const shelfSpot = new THREE.SpotLight(0xffffff, 0.8, 15, Math.PI / 3, 0.3, 1);
  shelfSpot.position.set(0, 7.5, 2.5);
  shelfSpot.target.position.set(0, 2.2, 0);
  scene.add(shelfSpot);
  scene.add(shelfSpot.target);
}

// Pol va Devor
function createEnvironment() {
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const ctx = floorCanvas.getContext('2d');
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  const step = 64;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const floorTexture = new THREE.CanvasTexture(floorCanvas);
  floorTexture.wrapS = THREE.RepeatWrapping;
  floorTexture.wrapT = THREE.RepeatWrapping;
  floorTexture.repeat.set(10, 10);

  const floorGeo = new THREE.PlaneGeometry(35, 35);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.6, metalness: 0.2 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallGeo = new THREE.PlaneGeometry(35, 18);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.1 });
  const backWall = new THREE.Mesh(wallGeo, wallMat);
  backWall.position.set(0, 9, -5.5);
  backWall.receiveShadow = true;
  scene.add(backWall);

  createStoreTopBanner();
}

function createStoreTopBanner() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#1e3a8a');
  grad.addColorStop(0.5, '#0284c7');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.roundRect ? ctx.roundRect(10, 10, 1004, 236, 30) : ctx.fillRect(10, 10, 1004, 236);
  ctx.fill();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 72px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OMBOR VA SAVDO JAVONI', 512, 128);

  const texture = new THREE.CanvasTexture(canvas);
  const bannerGeo = new THREE.BoxGeometry(4.6, 1.1, 0.08);
  const bannerMat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.3, metalness: 0.4 });
  const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
  bannerMesh.position.set(0, 5.4, 0);
  bannerMesh.castShadow = true;
  scene.add(bannerMesh);
}

// Javon (Rack)
function createShelf() {
  shelfGroup = new THREE.Group();
  scene.add(shelfGroup);

  const shelfWoodMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.2 });
  const frameMetalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 });
  const priceStripMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2, metalness: 0.3 });

  const legHeight = 5.0;
  const legGeo = new THREE.BoxGeometry(0.1, legHeight, 0.1);
  const legX = SHELF_WIDTH / 2 - 0.05;
  const legZ = SHELF_DEPTH / 2 - 0.05;
  const legY = legHeight / 2;

  [[-legX, legY, -legZ], [legX, legY, -legZ], [-legX, legY, legZ], [legX, legY, legZ]].forEach(pos => {
    const leg = new THREE.Mesh(legGeo, frameMetalMat);
    leg.position.set(...pos);
    leg.castShadow = true;
    leg.receiveShadow = true;
    shelfGroup.add(leg);
  });

  const backPanelGeo = new THREE.PlaneGeometry(SHELF_WIDTH - 0.1, 4.8);
  const backPanelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide });
  const backPanel = new THREE.Mesh(backPanelGeo, backPanelMat);
  backPanel.position.set(0, 2.5, -SHELF_DEPTH / 2 + 0.02);
  backPanel.receiveShadow = true;
  shelfGroup.add(backPanel);

  TIER_HEIGHTS.forEach((tierY, idx) => {
    const plankGeo = new THREE.BoxGeometry(SHELF_WIDTH, 0.09, SHELF_DEPTH);
    const plank = new THREE.Mesh(plankGeo, shelfWoodMat);
    plank.position.set(0, tierY, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    shelfGroup.add(plank);

    const stripGeo = new THREE.BoxGeometry(SHELF_WIDTH - 0.2, 0.1, 0.04);
    const strip = new THREE.Mesh(stripGeo, priceStripMat);
    strip.position.set(0, tierY - 0.01, SHELF_DEPTH / 2 + 0.02);
    shelfGroup.add(strip);
  });
}

// Qizil "TUGAGAN" 3D badge
function createOutOfStock3DBadge() {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ef4444';
  ctx.roundRect ? ctx.roundRect(4, 4, 248, 92, 16) : ctx.fillRect(4, 4, 248, 92);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TUGAGAN', 128, 50);

  const texture = new THREE.CanvasTexture(canvas);
  const planeGeo = new THREE.PlaneGeometry(0.85, 0.35);
  const planeMat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(planeGeo, planeMat);
  group.add(mesh);

  const sphereGeo = new THREE.SphereGeometry(0.12, 16, 16);
  const sphereMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff0000, emissiveIntensity: 0.6 });
  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  sphere.position.set(0, 0.3, 0);
  group.add(sphere);

  return group;
}

// --- Protsedural 3D Mahsulot Shakllari ---
function createBreadMesh() {
  const group = new THREE.Group();
  const breadGeo = new THREE.BoxGeometry(0.48, 0.3, 0.32, 4, 4, 4);
  const pos = breadGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * 0.92);
      pos.setZ(i, pos.getZ(i) * 0.92);
    }
  }
  breadGeo.computeVertexNormals();

  const breadMat = new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.85, metalness: 0.05 });
  const breadMesh = new THREE.Mesh(breadGeo, breadMat);
  breadMesh.castShadow = true;
  breadMesh.receiveShadow = true;
  group.add(breadMesh);

  const slitMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.9 });
  [-0.12, 0, 0.12].forEach(offset => {
    const slitGeo = new THREE.BoxGeometry(0.04, 0.03, 0.24);
    const slit = new THREE.Mesh(slitGeo, slitMat);
    slit.position.set(offset, 0.15, 0);
    group.add(slit);
  });
  return group;
}

function createMilkMesh() {
  const group = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(0.32, 0.52, 0.32);
  const milkMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 });
  const body = new THREE.Mesh(bodyGeo, milkMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const labelGeo = new THREE.BoxGeometry(0.325, 0.24, 0.325);
  const labelMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.set(0, -0.05, 0);
  group.add(label);

  const roofGeo = new THREE.ConeGeometry(0.24, 0.16, 4);
  const roof = new THREE.Mesh(roofGeo, milkMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 0.33, 0);
  roof.castShadow = true;
  group.add(roof);

  const capGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.set(0.07, 0.37, 0.07);
  group.add(cap);

  return group;
}

function createChocolateMesh() {
  const group = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(0.52, 0.08, 0.36);
  const chocoMat = new THREE.MeshStandardMaterial({ color: 0x3b1d11, roughness: 0.45, metalness: 0.15 });
  const base = new THREE.Mesh(baseGeo, chocoMat);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const segmentMat = new THREE.MeshStandardMaterial({ color: 0x4a2517, roughness: 0.4, metalness: 0.2 });
  for (let x = -0.16; x <= 0.16; x += 0.16) {
    for (let z = -0.09; z <= 0.09; z += 0.18) {
      const segGeo = new THREE.BoxGeometry(0.12, 0.03, 0.14);
      const seg = new THREE.Mesh(segGeo, segmentMat);
      seg.position.set(x, 0.05, z);
      group.add(seg);
    }
  }

  const foilGeo = new THREE.BoxGeometry(0.18, 0.085, 0.37);
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.95 });
  const foil = new THREE.Mesh(foilGeo, foilMat);
  foil.position.set(-0.17, 0, 0);
  group.add(foil);

  return group;
}

function createJuiceMesh() {
  const group = new THREE.Group();
  const bottleGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.58, 24);
  const juiceMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25, metalness: 0.1 });
  const bottle = new THREE.Mesh(bottleGeo, juiceMat);
  bottle.castShadow = true;
  bottle.receiveShadow = true;
  group.add(bottle);

  const labelGeo = new THREE.CylinderGeometry(0.163, 0.163, 0.28, 24);
  const labelMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.5 });
  const label = new THREE.Mesh(labelGeo, labelMat);
  group.add(label);

  const capGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.2 });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.set(0, 0.31, 0);
  group.add(cap);

  return group;
}

function createProductMeshById(productId) {
  switch (productId) {
    case 'bread': return createBreadMesh();
    case 'milk': return createMilkMesh();
    case 'chocolate': return createChocolateMesh();
    case 'juice': return createJuiceMesh();
    default: return createBreadMesh();
  }
}

function getProductYOffset(productId) {
  switch (productId) {
    case 'bread': return 0.20;
    case 'milk': return 0.32;
    case 'chocolate': return 0.10;
    case 'juice': return 0.34;
    default: return 0.25;
  }
}

function getSlotX(index, maxCount) {
  const startX = -((maxCount - 1) * ITEM_SPACING) / 2;
  return startX + index * ITEM_SPACING;
}

// Javondagi 3D modellarni server ma'lumotlari bilan to'liq sinxronlash
function sync3DProductsWithState() {
  state.products.forEach(product => {
    if (!productMeshes[product.id]) productMeshes[product.id] = [];
    const currentMeshes = productMeshes[product.id];
    const diff = product.stock - currentMeshes.length;

    const tierY = TIER_HEIGHTS[product.tier];
    const yOffset = getProductYOffset(product.id);

    // Agar model yetishmasa (kirim bo'lgan bo'lsa)
    if (diff > 0) {
      for (let i = 0; i < diff; i++) {
        const slotIdx = currentMeshes.length;
        const mesh = createProductMeshById(product.id);
        const x = getSlotX(slotIdx, product.max_stock || 6);
        const targetPos = new THREE.Vector3(x, tierY + yOffset, 0);

        attachProductMetadata(mesh, product.id, slotIdx);
        scene.add(mesh);
        currentMeshes.push(mesh);
        playRestockAnimation(mesh, targetPos);
      }
    } 
    // Agar model ko'p bo'lsa (sotuv bo'lgan bo'lsa)
    else if (diff < 0) {
      const toRemove = Math.abs(diff);
      for (let i = 0; i < toRemove; i++) {
        if (currentMeshes.length > 0) {
          const m = currentMeshes.pop();
          playSellAnimation(m);
        }
      }
    }

    // Badge holati
    if (!outOfStockBadges[product.id]) {
      const outBadge = createOutOfStock3DBadge();
      outBadge.position.set(SHELF_WIDTH / 2 + 0.65, tierY + 0.25, 0);
      shelfGroup.add(outBadge);
      outOfStockBadges[product.id] = outBadge;
    }
    outOfStockBadges[product.id].visible = (product.stock === 0);
  });
}

function attachProductMetadata(meshGroup, productId, itemIndex) {
  meshGroup.userData = { productId, itemIndex, isProduct: true };
  meshGroup.traverse(child => {
    if (child.isMesh) {
      child.userData = meshGroup.userData;
      if (child.material) {
        child.userData.originalEmissive = child.material.emissive ? child.material.emissive.clone() : new THREE.Color(0,0,0);
        child.userData.originalEmissiveIntensity = child.material.emissiveIntensity || 0;
      }
    }
  });
}

// --- Animatsiyalar ---
function playSellAnimation(mesh, onComplete) {
  const duration = 0.55;
  let elapsed = 0;
  const startPos = mesh.position.clone();
  const startScale = mesh.scale.clone();

  const anim = {
    update(delta) {
      elapsed += delta;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 2);

      mesh.position.y = startPos.y + ease * 0.9;
      mesh.rotation.y += delta * 6;
      mesh.rotation.x += delta * 4;

      const scaleFactor = Math.max(0, 1 - progress);
      mesh.scale.set(startScale.x * scaleFactor, startScale.y * scaleFactor, startScale.z * scaleFactor);

      if (progress >= 1) {
        scene.remove(mesh);
        if (onComplete) onComplete();
        return true;
      }
      return false;
    }
  };
  activeAnimations.push(anim);
}

function playRestockAnimation(mesh, targetPos, onComplete) {
  const duration = 0.6;
  let elapsed = 0;
  const startY = targetPos.y + 1.2;

  mesh.position.set(targetPos.x, startY, targetPos.z);
  mesh.scale.set(0.1, 0.1, 0.1);

  function easeOutBounce(x) {
    const n1 = 7.5625, d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    else if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    else if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    else return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }

  const anim = {
    update(delta) {
      elapsed += delta;
      const progress = Math.min(elapsed / duration, 1);
      const bounce = easeOutBounce(progress);

      mesh.position.y = startY - bounce * (startY - targetPos.y);
      const s = Math.min(progress * 1.2, 1);
      mesh.scale.set(s, s, s);

      if (progress >= 1) {
        mesh.position.copy(targetPos);
        mesh.scale.set(1, 1, 1);
        if (onComplete) onComplete();
        return true;
      }
      return false;
    }
  };
  activeAnimations.push(anim);
}

// --- API Aloqalari va WebSocket ---

async function fetchServerInfo() {
  try {
    const res = await fetch('/api/info');
    if (!res.ok) throw new Error('API xatosi');
    serverInfo = await res.json();

    const ipBadge = document.getElementById('serverIpDisplay');
    if (ipBadge) {
      ipBadge.textContent = `${serverInfo.local_ip}:${serverInfo.port}`;
    }

    state.totalRevenue = serverInfo.total_revenue || 0;
    state.totalSalesCount = serverInfo.total_sales_count || 0;
  } catch (err) {
    console.warn('Server info olishda xatolik:', err);
  }
}

async function fetchProducts() {
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('Mahsulotlar olinmadi');
    state.products = await res.json();
    sync3DProductsWithState();
    updateUI();
  } catch (err) {
    console.warn('Mahsulotlar yangilash xatosi:', err);
  }
}

async function fetchSalesHistory() {
  try {
    const res = await fetch('/api/sales');
    if (res.ok) {
      state.history = await res.json();
      renderHistory();
    }
  } catch (e) {}
}

// WebSocket ulanishi
let ws = null;
function setupWebSocket() {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${wsProtocol}//${window.location.host}/ws`;

  try {
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log('⚡ WebSocket serverga muvaffaqiyatli ulandi');
      document.querySelector('.server-status-pill').style.borderColor = 'rgba(16, 185, 129, 0.4)';
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleServerBroadcast(data);
      } catch (e) {}
    };

    ws.onclose = () => {
      console.warn('WebSocket uzildi. 3 soniyadan so\'ng qayta ulanadi...');
      setTimeout(setupWebSocket, 3000);
    };
  } catch (e) {
    console.warn('WebSocket ishga tushirishda xatolik:', e);
  }
}

// WebSocket orqali kelgan real-time hodisalar
function handleServerBroadcast(data) {
  if (data.type === 'SALE_EVENT') {
    // 1. Yangilangan mahsulotlar
    if (data.products) state.products = data.products;
    if (data.total_revenue !== undefined) state.totalRevenue = data.total_revenue;
    if (data.total_sales_count !== undefined) state.totalSalesCount = data.total_sales_count;

    // 2. 3D animatsiya
    const meshes = productMeshes[data.product_id];
    const qty = data.quantity || 1;
    for (let i = 0; i < qty; i++) {
      if (meshes && meshes.length > 0) {
        const m = meshes.pop();
        playSellAnimation(m);
      }
    }

    // 3. Bildirishnoma va tovush
    playCashSound();
    launchConfetti();

    if (data.source === 'mobile_qr') {
      showToast(`📱 <b>Telefondan yangi sotuv:</b> ${data.receipt.product_name} x${data.quantity} (+${formatMoney(data.receipt.total_price)})`, 'mobile-sale');
    } else {
      showToast(`✅ "${data.receipt.product_name}" sotildi (+${formatMoney(data.receipt.total_price)})`, 'success');
    }

    // 4. Chekni tarixga qo'shish
    if (data.receipt) {
      state.history.unshift(data.receipt);
    }

    sync3DProductsWithState();
    updateUI();
  } 
  else if (data.type === 'RESTOCK_EVENT') {
    if (data.products) state.products = data.products;
    sync3DProductsWithState();
    updateUI();
  }
  else if (data.type === 'RESET_EVENT') {
    if (data.products) state.products = data.products;
    state.totalRevenue = 0;
    state.totalSalesCount = 0;
    state.history = [];
    sync3DProductsWithState();
    updateUI();
    showToast('🔄 Ombor va savdo hisoboti qayta tiklandi', 'warning');
  }
  else if (data.type === 'CLEAR_HISTORY_EVENT') {
    state.history = [];
    renderHistory();
    showToast('🗑️ Sotuvlar tarixi tozalandi', 'warning');
  }
}

// Fallback Polling (Har 1 soniyada tekshirib turadi)
function startPeriodicSync() {
  setInterval(async () => {
    try {
      const res = await fetch('/api/products');
      if (res.ok) {
        const newProducts = await res.json();
        // O'zgarish borligini tekshirish
        const hasChange = JSON.stringify(newProducts) !== JSON.stringify(state.products);
        if (hasChange) {
          state.products = newProducts;
          sync3DProductsWithState();
          updateUI();
          fetchServerInfo();
        }
      }
    } catch (e) {}
  }, 1000);
}

// --- Desktop Sotuv va Kirim amallari ---
async function sellProduct(productId) {
  try {
    const res = await fetch('/api/sell', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId, quantity: 1, source: 'desktop' })
    });
    const data = await res.json();
    if (!res.ok) {
      playBuzzerSound();
      showToast(`⚠️ ${data.detail || 'Mahsulot tugagan!'}`, 'danger');
    }
  } catch (err) {
    showToast('Tarmoq xatosi: Serverga ulanib bo\'lmadi', 'danger');
  }
}

async function restockProduct(productId) {
  try {
    const res = await fetch('/api/restock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId })
    });
    const data = await res.json();
    if (res.ok) {
      playPopSound();
      showToast(`📦 Tovar qabul qilindi (+1 dona)`, 'success');
    } else {
      playBuzzerSound();
      showToast(`⚠️ ${data.detail}`, 'warning');
    }
  } catch (err) {
    showToast('Tarmoq xatosi', 'danger');
  }
}

async function resetAll() {
  try {
    await fetch('/api/reset', { method: 'POST' });
  } catch (e) {}
}

async function clearHistory() {
  try {
    await fetch('/api/sales/clear', { method: 'POST' });
  } catch (e) {}
}

// --- QR-Kod Ko'rish va Chop Etish (Modal) ---
let currentQrCodeInstance = null;
let currentCheckoutUrl = '';

function openQrModal(productId) {
  const product = state.products.find(p => p.id === productId);
  if (!product) return;

  const modal = document.getElementById('qrModal');
  const title = document.getElementById('qrModalTitle');
  const price = document.getElementById('qrModalPrice');
  const urlEl = document.getElementById('qrModalUrl');
  const qrContainer = document.getElementById('qrcode');

  title.textContent = product.name;
  price.textContent = formatMoney(product.price);

  // Telefon orqali ochiladigan aniq URL
  const host = serverInfo.local_ip || window.location.hostname;
  const port = serverInfo.port || window.location.port || 8000;
  currentCheckoutUrl = `http://${host}:${port}/checkout.html?id=${product.id}`;
  urlEl.textContent = currentCheckoutUrl;

  // QR kodni generatsiya qilish
  qrContainer.innerHTML = '';
  currentQrCodeInstance = new QRCode(qrContainer, {
    text: currentCheckoutUrl,
    width: 190,
    height: 190,
    colorDark: "#0f172a",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });

  modal.classList.add('show');
}

// --- Sayt Ichidagi QR Skaner (html5-qrcode) ---
let html5QrScanner = null;

function openScannerModal() {
  const modal = document.getElementById('scannerModal');
  const statusText = document.getElementById('scannerStatusText');
  modal.classList.add('show');
  statusText.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Kamera yoqilmoqda...`;

  if (!html5QrScanner) {
    html5QrScanner = new Html5Qrcode("qrReader");
  }

  const config = { fps: 10, qrbox: { width: 220, height: 220 } };

  html5QrScanner.start(
    { facingMode: "environment" },
    config,
    (decodedText) => {
      // Skaner muvaffaqiyatli o'qiganda
      playPopSound();
      stopScanner();
      modal.classList.remove('show');
      showToast(`🎯 QR-kod aniqlandi! Sahifa ochilmoqda...`, 'success');

      // Agar mahsulot ID si bo'lsa
      setTimeout(() => {
        window.open(decodedText, '_blank');
      }, 500);
    },
    () => {}
  ).then(() => {
    statusText.innerHTML = `<i class="fa-solid fa-circle-check" style="color: #10b981;"></i> Kamera tayyor: QR-kodni ko'rsating`;
  }).catch(err => {
    statusText.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="color: #ef4444;"></i> Kamera ruxsati berilmadi yoki mavjud emas`;
  });
}

function stopScanner() {
  if (html5QrScanner && html5QrScanner.isScanning) {
    html5QrScanner.stop().catch(() => {});
  }
}

// --- Konfetti va Toast ---
function launchConfetti() {
  if (typeof confetti === 'function') {
    confetti({
      particleCount: 35,
      spread: 60,
      origin: { y: 0.8 },
      colors: ['#3b82f6', '#10b981', '#38bdf8', '#f59e0b']
    });
  }
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = message;
  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentElement) toast.parentElement.removeChild(toast);
  }, 3200);
}

// --- Raycaster va Sichqoncha ---
function onMouseMove(event) {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  const allMeshes = [];
  Object.values(productMeshes).forEach(arr => {
    arr.forEach(group => {
      group.traverse(child => {
        if (child.isMesh) allMeshes.push(child);
      });
    });
  });

  const intersects = raycaster.intersectObjects(allMeshes, false);
  const tooltip = document.getElementById('tooltip3d');

  if (intersects.length > 0) {
    const hitMesh = intersects[0].object;
    const parentGroup = hitMesh.parent;
    const userData = hitMesh.userData || (parentGroup ? parentGroup.userData : null);

    if (userData && userData.isProduct) {
      document.body.style.cursor = 'pointer';

      if (hoveredItemMesh !== hitMesh) {
        resetHoverMesh();
        hoveredItemMesh = hitMesh;
        if (hitMesh.material && hitMesh.material.emissive) {
          hitMesh.material.emissive.setHex(0x38bdf8);
          hitMesh.material.emissiveIntensity = 0.5;
        }
      }

      const product = state.products.find(p => p.id === userData.productId);
      if (product && tooltip) {
        document.getElementById('tooltipName').textContent = product.name;
        document.getElementById('tooltipPrice').textContent = formatMoney(product.price);
        tooltip.style.left = event.clientX + 'px';
        tooltip.style.top = event.clientY + 'px';
        tooltip.classList.add('active');
      }

      hoveredProduct = userData.productId;
      return;
    }
  }

  document.body.style.cursor = 'default';
  resetHoverMesh();
  if (tooltip) tooltip.classList.remove('active');
  hoveredProduct = null;
}

function resetHoverMesh() {
  if (hoveredItemMesh) {
    if (hoveredItemMesh.material && hoveredItemMesh.material.emissive) {
      const orig = hoveredItemMesh.userData.originalEmissive || new THREE.Color(0,0,0);
      const intensity = hoveredItemMesh.userData.originalEmissiveIntensity || 0;
      hoveredItemMesh.material.emissive.copy(orig);
      hoveredItemMesh.material.emissiveIntensity = intensity;
    }
    hoveredItemMesh = null;
  }
}

function onCanvasClick(event) {
  if (event.button !== 0) return;

  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  const allMeshes = [];
  Object.values(productMeshes).forEach(arr => {
    arr.forEach(group => {
      group.traverse(child => {
        if (child.isMesh) allMeshes.push(child);
      });
    });
  });

  const intersects = raycaster.intersectObjects(allMeshes, false);
  if (intersects.length > 0) {
    const hitMesh = intersects[0].object;
    let rootGroup = hitMesh;
    while (rootGroup.parent && rootGroup.parent !== scene && !rootGroup.userData.isProduct) {
      rootGroup = rootGroup.parent;
    }

    const userData = hitMesh.userData.isProduct ? hitMesh.userData : rootGroup.userData;
    if (userData && userData.isProduct) {
      resetHoverMesh();
      const tooltip = document.getElementById('tooltip3d');
      if (tooltip) tooltip.classList.remove('active');
      sellProduct(userData.productId);
    }
  }
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix;
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Animatsiya Sikli ---
let clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  const elapsedTime = clock.getElapsedTime();

  controls.update();

  for (let i = activeAnimations.length - 1; i >= 0; i--) {
    const finished = activeAnimations[i].update(delta);
    if (finished) activeAnimations.splice(i, 1);
  }

  Object.values(outOfStockBadges).forEach(badge => {
    if (badge && badge.visible) {
      const scale = 1 + Math.sin(elapsedTime * 4) * 0.08;
      badge.scale.set(scale, scale, scale);
    }
  });

  renderer.render(scene, camera);
}

// --- UI Yangilash ---
function updateUI() {
  const totalRevEl = document.getElementById('totalRevenue');
  const totalSalesEl = document.getElementById('totalSalesCount');
  const totalStockEl = document.getElementById('totalStockCount');

  if (totalRevEl) totalRevEl.textContent = formatMoney(state.totalRevenue);
  if (totalSalesEl) totalSalesEl.textContent = state.totalSalesCount + ' dona';

  const currentTotalStock = state.products.reduce((sum, p) => sum + p.stock, 0);
  if (totalStockEl) totalStockEl.textContent = currentTotalStock + ' dona';

  renderProductCards();
  renderHistory();
}

function renderProductCards() {
  const container = document.getElementById('productsContainer');
  if (!container) return;

  container.innerHTML = '';

  state.products.forEach(product => {
    const card = document.createElement('div');
    card.className = `product-card ${product.stock === 0 ? 'out-of-stock' : ''}`;
    const maxStock = product.max_stock || 6;
    const percent = Math.round((product.stock / maxStock) * 100);
    const isLow = product.stock <= 1;

    card.innerHTML = `
      <div class="product-card-top">
        <div class="product-info-group">
          <div class="product-avatar" style="background: ${product.color}">
            <i class="fa-solid ${product.icon}"></i>
          </div>
          <div class="product-details">
            <h3>${product.name}</h3>
            <span class="tier-label">${product.tier + 1}-qavat javoni</span>
          </div>
        </div>
        <div class="product-price-tag">
          <div class="price-amount">${formatMoney(product.price)}</div>
          <span class="status-badge ${product.stock > 0 ? 'in-stock' : 'empty'}">
            ${product.stock > 0 ? 'Mavjud' : 'Tugagan'}
          </span>
        </div>
      </div>

      <div class="stock-progress-wrap">
        <div class="stock-labels">
          <span class="label-muted">Ombor qoldig'i:</span>
          <span class="stock-count-text">${product.stock} / ${maxStock} dona</span>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill ${isLow ? 'low' : ''}" style="width: ${percent}%"></div>
        </div>
      </div>

      <div class="product-card-actions">
        <button class="btn-sell" data-id="${product.id}" ${product.stock === 0 ? 'disabled' : ''}>
          <i class="fa-solid fa-cart-shopping"></i> Sotish (-1)
        </button>
        <button class="btn-restock" data-id="${product.id}" ${product.stock >= maxStock ? 'disabled' : ''}>
          <i class="fa-solid fa-plus"></i> +1 Kirim
        </button>
        <button class="btn-qr" data-id="${product.id}" title="Mobil xarid uchun QR-kod">
          <i class="fa-solid fa-qrcode"></i> QR-kod
        </button>
      </div>
    `;

    container.appendChild(card);
  });

  // Listenerlar
  container.querySelectorAll('.btn-sell').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      sellProduct(btn.getAttribute('data-id'));
    });
  });

  container.querySelectorAll('.btn-restock').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      restockProduct(btn.getAttribute('data-id'));
    });
  });

  container.querySelectorAll('.btn-qr').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openQrModal(btn.getAttribute('data-id'));
    });
  });
}

function renderHistory() {
  const container = document.getElementById('receiptsList');
  const badge = document.getElementById('historyBadge');
  if (!container) return;

  if (badge) badge.textContent = state.history.length;

  if (state.history.length === 0) {
    container.innerHTML = `
      <div class="empty-history">
        <i class="fa-solid fa-receipt"></i>
        <p>Hozircha sotuv cheklari mavjud emas</p>
      </div>
    `;
    return;
  }

  container.innerHTML = '';
  state.history.forEach(item => {
    const el = document.createElement('div');
    el.className = 'receipt-item';
    const isMobile = item.source === 'mobile_qr';
    const itemQty = item.quantity && item.quantity > 1 ? ` (${item.quantity} dona)` : '';

    el.innerHTML = `
      <div class="receipt-left">
        <div class="receipt-icon ${isMobile ? 'mobile' : ''}">
          <i class="fa-solid ${isMobile ? 'fa-mobile-screen' : 'fa-desktop'}"></i>
        </div>
        <div class="receipt-meta">
          <span class="receipt-name">${item.product_name || item.name}${itemQty}</span>
          <span class="receipt-time">${item.timestamp} &bull; ${item.id}</span>
        </div>
      </div>
      <div class="receipt-price">+${formatMoney(item.total_price || item.price)}</div>
    `;
    container.appendChild(el);
  });
}

// Kamera Presetlari
function setCameraPreset(type) {
  const duration = 0.8;
  let startPos = camera.position.clone();
  let startTarget = controls.target.clone();
  let endPos = new THREE.Vector3();
  let endTarget = new THREE.Vector3(0, 2.4, 0);

  if (type === 'front') endPos.set(0, 2.6, 6.6);
  else if (type === 'angle') endPos.set(4.8, 3.6, 5.2);
  else if (type === 'top') {
    endPos.set(0, 6.8, 2.5);
    endTarget.set(0, 2.0, 0);
  }

  let elapsed = 0;
  const anim = {
    update(delta) {
      elapsed += delta;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 0.5 - Math.cos(progress * Math.PI) / 2;

      camera.position.lerpVectors(startPos, endPos, ease);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      controls.update();

      return progress >= 1;
    }
  };
  activeAnimations.push(anim);

  document.querySelectorAll('.cam-presets .icon-btn').forEach(btn => btn.classList.remove('active'));
  if (type === 'front') document.getElementById('camFront').classList.add('active');
  if (type === 'angle') document.getElementById('camAngle').classList.add('active');
  if (type === 'top') document.getElementById('camTop').classList.add('active');
}

// --- DOM Hodisalari ---
function initDomEvents() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const targetContent = document.getElementById(btn.getAttribute('data-tab'));
      if (targetContent) targetContent.classList.add('active');
    });
  });

  const toggleBtn = document.getElementById('toggleSidebar');
  const sidebar = document.querySelector('.sidebar-hud');
  if (toggleBtn && sidebar) {
    toggleBtn.addEventListener('click', () => sidebar.classList.toggle('collapsed'));
  }

  document.getElementById('camFront').addEventListener('click', () => setCameraPreset('front'));
  document.getElementById('camAngle').addEventListener('click', () => setCameraPreset('angle'));
  document.getElementById('camTop').addEventListener('click', () => setCameraPreset('top'));

  const soundBtn = document.getElementById('btnSoundToggle');
  const soundIcon = document.getElementById('soundIcon');
  if (soundBtn && soundIcon) {
    soundBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      soundIcon.className = state.soundEnabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
      soundBtn.style.color = state.soundEnabled ? '#fff' : '#ef4444';
      showToast(state.soundEnabled ? '🔊 Ovoz yoqildi' : '🔇 Ovoz o\'chirildi', 'warning');
    });
  }

  // QR Modal Hodisalari
  const qrModal = document.getElementById('qrModal');
  document.getElementById('closeQrModal').addEventListener('click', () => qrModal.classList.remove('show'));
  document.getElementById('btnPrintQr').addEventListener('click', () => window.print());
  document.getElementById('btnOpenCheckoutDirect').addEventListener('click', () => {
    if (currentCheckoutUrl) window.open(currentCheckoutUrl, '_blank');
  });

  // Kamera Skaneri Hodisalari
  const scannerModal = document.getElementById('scannerModal');
  document.getElementById('btnOpenScanner').addEventListener('click', openScannerModal);
  document.getElementById('closeScannerModal').addEventListener('click', () => {
    stopScanner();
    scannerModal.classList.remove('show');
  });
  document.getElementById('btnStopScanner').addEventListener('click', () => {
    stopScanner();
    scannerModal.classList.remove('show');
  });

  // Reset Modali
  const resetBtn = document.getElementById('btnResetAll');
  const modal = document.getElementById('resetModal');
  const modalCancel = document.getElementById('modalCancel');
  const modalConfirm = document.getElementById('modalConfirm');

  if (resetBtn && modal) {
    resetBtn.addEventListener('click', () => modal.classList.add('show'));
    modalCancel.addEventListener('click', () => modal.classList.remove('show'));
    modalConfirm.addEventListener('click', () => {
      modal.classList.remove('show');
      resetAll();
    });
  }

  const clearHistBtn = document.getElementById('btnClearHistory');
  if (clearHistBtn) {
    clearHistBtn.addEventListener('click', () => {
      if (confirm('Sotuvlar tarixini tozalashni xohlaysizmi?')) {
        clearHistory();
      }
    });
  }
}

// Ishga tushirish
window.addEventListener('DOMContentLoaded', async () => {
  initThree();
  initDomEvents();
  await fetchServerInfo();
  await fetchProducts();
  await fetchSalesHistory();
  setupWebSocket();
  startPeriodicSync();
});
