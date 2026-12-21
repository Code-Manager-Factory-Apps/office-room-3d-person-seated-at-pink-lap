import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const CAMERA_PRESETS = {
  photo: {
    pos: new THREE.Vector3(2.48, 1.56, 3.28),
    target: new THREE.Vector3(-0.82, 1.04, -0.78),
    fov: 56
  },
  'person-front': {
    pos: new THREE.Vector3(-1.32, 1.38, 0.75),
    target: new THREE.Vector3(-2.36, 1.26, 0.75),
    fov: 38
  },
  'person-3q': {
    pos: new THREE.Vector3(-1.36, 1.42, 1.52),
    target: new THREE.Vector3(-2.30, 1.22, 0.76),
    fov: 42
  },
  'room-3q': {
    pos: new THREE.Vector3(2.58, 2.22, 2.86),
    target: new THREE.Vector3(-0.62, 0.90, -0.42),
    fov: 50
  },
  side: {
    pos: new THREE.Vector3(2.75, 1.36, 0.12),
    target: new THREE.Vector3(-1.60, 0.96, 0.12),
    fov: 48
  },
  rear: {
    pos: new THREE.Vector3(-0.35, 1.62, -3.12),
    target: new THREE.Vector3(-1.35, 0.96, 0.65),
    fov: 52
  },
  top: {
    pos: new THREE.Vector3(-0.08, 2.70, -0.10),
    target: new THREE.Vector3(-0.08, 0.0, -0.14),
    fov: 58
  }
};

const canvas = document.getElementById('scene-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');
const toastEl = document.getElementById('toast');
const btnToggleRefs = document.getElementById('btn-toggle-refs');
const btnCloseRefs = document.getElementById('btn-close-refs');
const refPanel = document.getElementById('ref-panel');
const btnExportGlb = document.getElementById('btn-export-glb');
const presetButtons = Array.from(document.querySelectorAll('#camera-presets [data-preset]'));
const shadingButtons = Array.from(document.querySelectorAll('#shading-modes [data-shading]'));

// Renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Scene & Camera
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141820);

const initialPreset = CAMERA_PRESETS.photo;
const camera = new THREE.PerspectiveCamera(
  initialPreset.fov,
  window.innerWidth / Math.max(window.innerHeight, 1),
  0.05,
  45
);
camera.position.copy(initialPreset.pos);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(initialPreset.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.35;
controls.maxDistance = 8.5;
controls.maxPolarAngle = Math.PI * 0.495;
controls.update();

// PMREM Environment
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.55;
roomEnv.dispose();
pmremGenerator.dispose();

// Interior Lighting
function setupLighting() {
  const hemi = new THREE.HemisphereLight(0xeef4ff, 0x7c7064, 0.62);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.32);
  keyLight.position.set(1.2, 2.78, 1.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.3;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -4.2;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const pendantZs = [0.55, -0.65, -1.85];
  for (const z of pendantZs) {
    const pendantLight = new THREE.PointLight(0xffe8c8, 1.05, 6.2, 1.6);
    pendantLight.position.set(-1.60, 1.95, z);
    scene.add(pendantLight);
  }

  const duskFill = new THREE.DirectionalLight(0x7aa4d6, 0.45);
  duskFill.position.set(0.0, 1.8, -4.5);
  scene.add(duskFill);

  const roundTableLight = new THREE.PointLight(0xfff4e4, 0.65, 5.2, 1.6);
  roundTableLight.position.set(2.05, 2.35, -0.75);
  scene.add(roundTableLight);
}
setupLighting();

// Root Group
const sceneRoot = new THREE.Group();
sceneRoot.name = 'OfficeRoomScene';
scene.add(sceneRoot);

// Shading Mode Management
let currentShadingMode = 'studio';
const clayMaterialCache = new Map();
const wireMaterialCache = new Map();

function getClayMaterial(origMat) {
  const key = origMat ? `${origMat.side ?? THREE.FrontSide}` : 'default';
  if (!clayMaterialCache.has(key)) {
    clayMaterialCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color: 0xdad5ce,
        roughness: 0.85,
        metalness: 0.02,
        side: origMat?.side ?? THREE.FrontSide
      })
    );
  }
  return clayMaterialCache.get(key);
}

function getWireMaterial(origMat) {
  if (!origMat) {
    if (!wireMaterialCache.has('default')) {
      wireMaterialCache.set(
        'default',
        new THREE.MeshStandardMaterial({
          color: 0x9ec5e8,
          roughness: 0.6,
          metalness: 0.1,
          wireframe: true
        })
      );
    }
    return wireMaterialCache.get('default');
  }
  if (!wireMaterialCache.has(origMat.uuid)) {
    const cloned = origMat.clone();
    cloned.wireframe = true;
    wireMaterialCache.set(origMat.uuid, cloned);
  }
  return wireMaterialCache.get(origMat.uuid);
}

function mapMaterialForMode(mat, mode) {
  if (mode === 'clay') return getClayMaterial(mat);
  if (mode === 'wireframe') return getWireMaterial(mat);
  return mat;
}

function setShadingMode(mode) {
  if (!['studio', 'clay', 'wireframe'].includes(mode)) return;
  currentShadingMode = mode;

  sceneRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    if (!obj.userData.__origMaterial) {
      obj.userData.__origMaterial = obj.material;
    }
    const orig = obj.userData.__origMaterial;
    if (mode === 'studio') {
      obj.material = orig;
    } else if (Array.isArray(orig)) {
      obj.material = orig.map((m) => mapMaterialForMode(m, mode));
    } else {
      obj.material = mapMaterialForMode(orig, mode);
    }
  });

  for (const btn of shadingButtons) {
    btn.classList.toggle('is-active', btn.dataset.shading === mode);
  }
}

// Smooth Camera Preset Transitions
let camAnim = null;

function setCameraPreset(presetName, immediate = false) {
  const preset = CAMERA_PRESETS[presetName];
  if (!preset) return;

  for (const btn of presetButtons) {
    btn.classList.toggle('is-active', btn.dataset.preset === presetName);
  }

  if (immediate) {
    camAnim = null;
    camera.position.copy(preset.pos);
    controls.target.copy(preset.target);
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
    controls.update();
    return;
  }

  camAnim = {
    startPos: camera.position.clone(),
    endPos: preset.pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: preset.target.clone(),
    startFov: camera.fov,
    endFov: preset.fov,
    elapsed: 0,
    duration: 0.72
  };
}

controls.addEventListener('start', () => {
  camAnim = null;
});

// Toast Helper
let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 2600);
}

// GLB Export
function exportGLB() {
  const prevMode = currentShadingMode;
  if (prevMode !== 'studio') {
    setShadingMode('studio');
  }

  btnExportGlb.disabled = true;
  showToast('Exporting binary .glb…');

  const exporter = new GLTFExporter();
  exporter.parse(
    sceneRoot,
    (result) => {
      if (prevMode !== 'studio') {
        setShadingMode(prevMode);
      }
      btnExportGlb.disabled = false;

      if (!(result instanceof ArrayBuffer)) {
        showToast('GLB export failed: unexpected output.');
        return;
      }

      const blob = new Blob([result], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'office-room-3d.glb';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Downloaded office-room-3d.glb (${(blob.size / 1024).toFixed(0)} KB)`);
    },
    (err) => {
      if (prevMode !== 'studio') {
        setShadingMode(prevMode);
      }
      btnExportGlb.disabled = false;
      console.error('GLTFExporter error:', err);
      showToast('GLB export failed.');
    },
    { binary: true }
  );
}

// Reference Photos Toggle
function setRefPanelOpen(open) {
  refPanel.classList.toggle('is-collapsed', !open);
  refPanel.setAttribute('aria-hidden', String(!open));
  btnToggleRefs.setAttribute('aria-expanded', String(open));
}

btnToggleRefs.addEventListener('click', () => {
  const isOpen = !refPanel.classList.contains('is-collapsed');
  setRefPanelOpen(!isOpen);
});
btnCloseRefs.addEventListener('click', () => setRefPanelOpen(false));
btnExportGlb.addEventListener('click', exportGLB);

for (const btn of presetButtons) {
  btn.addEventListener('click', () => setCameraPreset(btn.dataset.preset));
}
for (const btn of shadingButtons) {
  btn.addEventListener('click', () => setShadingMode(btn.dataset.shading));
}

// Resize Handler
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = Math.max(window.innerHeight, 1);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
});

// Load & Mount All 7 Scene Modules
async function loadSceneModules() {
  const moduleSpecs = [
    { path: './room-shell.js', fn: 'buildRoomShell' },
    { path: './ceiling-lights.js', fn: 'buildCeilingAndLights' },
    { path: './conference-furniture.js', fn: 'buildConferenceFurniture' },
    { path: './table-props.js', fn: 'buildTableProps' },
    { path: './right-furniture-plants.js', fn: 'buildRightFurnitureAndPlants' },
    { path: './person-head.js', fn: 'buildPersonHead', isHead: true },
    { path: './person-body.js', fn: 'buildPersonBody' }
  ];

  const readyPromises = [];

  await Promise.all(
    moduleSpecs.map(async (spec) => {
      try {
        const mod = await import(spec.path);
        const builder = mod[spec.fn];
        if (typeof builder !== 'function') {
          console.warn(`Missing export ${spec.fn} in ${spec.path}`);
          return;
        }
        const group = builder();
        if (spec.isHead && group) {
          group.position.set(-2.40, 1.155, 0.75);
          group.rotation.set(0.02, Math.PI / 2, 0);
          if (group.userData?.ready instanceof Promise) {
            readyPromises.push(group.userData.ready.catch((e) => console.warn('Head texture ready error:', e)));
          }
        }
        if (group) {
          sceneRoot.add(group);
        }
      } catch (err) {
        console.warn(`Module ${spec.path} not loaded:`, err.message);
      }
    })
  );

  if (readyPromises.length > 0) {
    loadingText.textContent = 'Applying portrait textures…';
    await Promise.all(readyPromises);
  }

  sceneRoot.traverse((obj) => {
    if (obj.isMesh && !obj.userData.__origMaterial) {
      obj.userData.__origMaterial = obj.material;
    }
  });

  if (currentShadingMode !== 'studio') {
    setShadingMode(currentShadingMode);
  }

  loadingOverlay.classList.add('is-hidden');
}

// Render Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (camAnim) {
    camAnim.elapsed += dt;
    const rawT = Math.min(camAnim.elapsed / camAnim.duration, 1);
    const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, t);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, t);
    camera.fov = THREE.MathUtils.lerp(camAnim.startFov, camAnim.endFov, t);
    camera.updateProjectionMatrix();

    if (rawT >= 1) {
      camAnim = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

// Expose Public API
window.__OFFICE_APP__ = {
  scene,
  camera,
  controls,
  sceneRoot,
  setCameraPreset,
  setShadingMode,
  exportGLB
};

animate();
loadSceneModules();
