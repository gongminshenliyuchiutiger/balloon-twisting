import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BALLOON_COLORS,
  BALLOON_PRESETS,
  createBalloonMaterial,
  createBalloonSegmentMesh,
  createBalloonLoopMesh,
  buildInteractiveBalloonChain
} from './balloons.js';
import { initMascotDrag } from './mascot.js';
import { soundEngine } from './audio.js';
import { calculateBalloonPressure, BurstParticleSystem } from './physics.js';
import { HandDemoController } from './hands.js';

// ============================================================================
// 全域狀態管理
// ============================================================================
const state = {
  mode: 'preset', // 'preset' | 'custom'
  activePresetId: 'dog',
  currentStepIndex: 0,
  isPlaying: false,
  playTimer: null,
  selectedColor: '#ff3b82',
  selectedMaterial: 'latex', // 'latex' | 'metallic' | 'crystal'
  wireframe: false,
  autoRotate: false,
  // 自由創作：互動式長條氣球鏈
  chainSegments: [
    { length: 5.2, radius: 0.25, pitch: 0, yaw: 0, roll: 0 }
  ],
  activeSegIndex: 0,
  twistPercent: 50,
  clickableMeshes: [],
  pressure: 15,
  isPopped: false
};

// ============================================================================
// Three.js 場景初始化
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(0.4, 2.3, 6.2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 640 ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 1.2, 0);
controls.minDistance = 2.2;
controls.maxDistance = 14;

// 三點式專業工作室燈光
const ambientLight = new THREE.AmbientLight('#dbeafe', 0.85);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
keyLight.position.set(4, 7, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.width = 1024;
keyLight.shadow.mapSize.height = 1024;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 20;
keyLight.shadow.bias = -0.001;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight('#38bdf8', 1.1);
rimLight.position.set(-5, 4, -4);
scene.add(rimLight);

const fillLight = new THREE.PointLight('#ff4d8d', 0.9, 14);
fillLight.position.set(3, 1.5, -3);
scene.add(fillLight);

// 工作室圓形展示台與柔和陰影接收面
const stageGroup = new THREE.Group();
const stageGeo = new THREE.CylinderGeometry(3.4, 3.6, 0.14, 64);
const stageMat = new THREE.MeshStandardMaterial({
  color: '#1e243b',
  roughness: 0.55,
  metalness: 0.25
});
const stageMesh = new THREE.Mesh(stageGeo, stageMat);
stageMesh.position.y = -0.62;
stageMesh.receiveShadow = true;
stageGroup.add(stageMesh);

const gridHelper = new THREE.PolarGridHelper(3.35, 12, 6, 64, 0x38bdf8, 0x334155);
gridHelper.position.y = -0.54;
gridHelper.material.opacity = 0.26;
gridHelper.material.transparent = true;
stageGroup.add(gridHelper);
scene.add(stageGroup);

// 氣球模型根節點與爆裂物理粒子系統、3D 雙手教學示範控制器
const balloonRoot = new THREE.Group();
scene.add(balloonRoot);
const burstSystem = new BurstParticleSystem(scene, 48);
const handDemo = new HandDemoController(scene);

// 動畫彈性縮放目標值
let targetBounceScale = 1;

// ============================================================================
// 渲染氣球模型
// ============================================================================
function clearBalloonRoot() {
  while (balloonRoot.children.length > 0) {
    const child = balloonRoot.children[0];
    balloonRoot.remove(child);
  }
}

function renderCurrentScene(animateBounce = true) {
  clearBalloonRoot();
  const baseMat = createBalloonMaterial(state.selectedColor, state.selectedMaterial, state.wireframe);

  if (state.mode === 'preset') {
    const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId) || BALLOON_PRESETS[0];
    const step = preset.steps[state.currentStepIndex] || preset.steps[preset.steps.length - 1];

    step.segments.forEach((seg, idx) => {
      const segMat = seg.colorOverride
        ? createBalloonMaterial(seg.colorOverride, state.selectedMaterial, state.wireframe)
        : baseMat;

      if (seg.type === 'loop') {
        const mesh = createBalloonLoopMesh(seg.center, seg.normal, seg.loopR, seg.tubeR, segMat);
        balloonRoot.add(mesh);
      } else {
        const isLast = idx === step.segments.length - 1 && state.currentStepIndex > 0;
        const mesh = createBalloonSegmentMesh(seg.p1, seg.p2, seg.r, segMat, isLast);
        balloonRoot.add(mesh);
      }
    });
  } else if (!state.isPopped) {
    // 自由創作模式：一整條可隨時決定扭轉位置與折疊的 3D 長條氣球
    const { rootGroup, clickableMeshes } = buildInteractiveBalloonChain(
      state.chainSegments,
      state.activeSegIndex,
      state.twistPercent,
      state.selectedColor,
      state.selectedMaterial,
      state.wireframe
    );
    state.clickableMeshes = clickableMeshes;
    balloonRoot.add(rootGroup);
  } else {
    state.clickableMeshes = [];
  }

  if (animateBounce) {
    balloonRoot.scale.set(0.86, 0.86, 0.86);
    targetBounceScale = 1;
  }
}

// ============================================================================
// UI 綁定與互動邏輯
// ============================================================================
const presetListEl = document.getElementById('preset-list');
const stepBadgeEl = document.getElementById('step-badge');
const stepTitleEl = document.getElementById('step-title');
const stepDescEl = document.getElementById('step-desc');
const stepSliderEl = document.getElementById('step-slider');
const timelineBarEl = document.getElementById('timeline-bar');
const playPauseBtn = document.getElementById('btn-play-pause');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// 初始化經典範本卡片
function initPresetsUI() {
  presetListEl.innerHTML = '';
  BALLOON_PRESETS.forEach((preset) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-card ${preset.id === state.activePresetId ? 'active' : ''}`;
    btn.dataset.presetId = preset.id;
    btn.innerHTML = `
      <div class="preset-card-top">
        <span class="preset-icon"><i class="fa-solid ${preset.icon}"></i></span>
        <span class="preset-steps-tag">${preset.steps.length} 步驟</span>
      </div>
      <span class="preset-name">${preset.name}</span>
    `;
    btn.addEventListener('click', () => selectPreset(preset.id));
    presetListEl.appendChild(btn);
  });
}

function selectPreset(presetId) {
  stopAutoPlay();
  state.activePresetId = presetId;
  const preset = BALLOON_PRESETS.find((p) => p.id === presetId);
  // 預設顯示最後完成步驟，或讓使用者點播放從頭看
  state.currentStepIndex = preset.steps.length - 1;
  state.selectedColor = preset.defaultColor;

  syncColorSwatchUI();
  updatePresetCardsUI();
  updateStepInfoUI();
  renderCurrentScene(true);
  showToast(`已載入「${preset.name}」3D 造型`);
}

function updatePresetCardsUI() {
  document.querySelectorAll('.preset-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.presetId === state.activePresetId);
  });
}

function updateStepInfoUI() {
  const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId) || BALLOON_PRESETS[0];
  const total = preset.steps.length;
  const idx = Math.min(Math.max(0, state.currentStepIndex), total - 1);
  state.currentStepIndex = idx;

  const step = preset.steps[idx];
  stepBadgeEl.textContent = `步驟 ${idx + 1} / ${total}`;
  stepTitleEl.textContent = step.title;
  stepDescEl.textContent = step.desc;

  stepSliderEl.min = 1;
  stepSliderEl.max = total;
  stepSliderEl.value = idx + 1;
}

// 步驟播放控制
function stopAutoPlay() {
  state.isPlaying = false;
  clearInterval(state.playTimer);
  playPauseBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
}

function triggerPresetStepHandDemo() {
  if (state.mode !== 'preset') return;
  const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId) || BALLOON_PRESETS[0];
  const step = preset.steps[state.currentStepIndex];
  if (!step || !step.segments || step.segments.length === 0) return;

  const targetSeg = step.segments[step.segments.length - 1];
  if (targetSeg.type === 'loop') {
    handDemo.playDemo(new THREE.Vector3(...targetSeg.center), new THREE.Vector3(1, 0, 0), 'fold');
    soundEngine.playTwistSqueak();
  } else {
    const p1 = new THREE.Vector3(...targetSeg.p1);
    const p2 = new THREE.Vector3(...targetSeg.p2);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
    const action = state.currentStepIndex === 0 ? 'inflate' : 'twist';
    handDemo.playDemo(mid, dir, action);
    if (action === 'twist') soundEngine.playTwistSqueak();
  }
}

function toggleAutoPlay() {
  if (state.isPlaying) {
    stopAutoPlay();
    return;
  }

  const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId);
  if (state.currentStepIndex >= preset.steps.length - 1) {
    state.currentStepIndex = 0;
    updateStepInfoUI();
    renderCurrentScene(true);
    triggerPresetStepHandDemo();
  }

  state.isPlaying = true;
  playPauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';

  state.playTimer = setInterval(() => {
    if (state.currentStepIndex < preset.steps.length - 1) {
      state.currentStepIndex += 1;
      updateStepInfoUI();
      renderCurrentScene(true);
      triggerPresetStepHandDemo();
    } else {
      stopAutoPlay();
      showToast(`「${preset.name}」步驟演示完畢`);
    }
  }, 1900);
}

document.getElementById('btn-prev-step').addEventListener('click', () => {
  stopAutoPlay();
  if (state.currentStepIndex > 0) {
    state.currentStepIndex -= 1;
    updateStepInfoUI();
    renderCurrentScene(true);
    triggerPresetStepHandDemo();
  }
});

document.getElementById('btn-next-step').addEventListener('click', () => {
  stopAutoPlay();
  const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId);
  if (state.currentStepIndex < preset.steps.length - 1) {
    state.currentStepIndex += 1;
    updateStepInfoUI();
    renderCurrentScene(true);
    triggerPresetStepHandDemo();
  }
});

document.getElementById('btn-demo-hands').addEventListener('click', () => {
  triggerPresetStepHandDemo();
});

playPauseBtn.addEventListener('click', toggleAutoPlay);

document.getElementById('btn-replay').addEventListener('click', () => {
  stopAutoPlay();
  state.currentStepIndex = 0;
  updateStepInfoUI();
  renderCurrentScene(true);
  toggleAutoPlay();
});

stepSliderEl.addEventListener('input', (e) => {
  stopAutoPlay();
  state.currentStepIndex = parseInt(e.target.value, 10) - 1;
  updateStepInfoUI();
  renderCurrentScene(false);
});

// ============================================================================
// 顏色與材質切換
// ============================================================================
const swatchesEl = document.getElementById('color-swatches');

function initColorSwatches() {
  swatchesEl.innerHTML = '';
  BALLOON_COLORS.forEach((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn ${c.hex === state.selectedColor ? 'active' : ''}`;
    btn.style.backgroundColor = c.hex;
    btn.title = c.name;
    btn.setAttribute('aria-label', c.name);
    btn.dataset.color = c.hex;
    btn.addEventListener('click', () => {
      pushHistory();
      state.selectedColor = c.hex;
      syncColorSwatchUI();
      renderCurrentScene(false);
    });
    swatchesEl.appendChild(btn);
  });
}

function syncColorSwatchUI() {
  document.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color.toLowerCase() === state.selectedColor.toLowerCase());
  });
}

document.querySelectorAll('.mat-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    pushHistory();
    document.querySelectorAll('.mat-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.selectedMaterial = btn.dataset.material;
    renderCurrentScene(false);
  });
});

// ============================================================================
// 模式切換 (經典範本 vs 自由創作)
// ============================================================================
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetMode = btn.dataset.mode;
    if (state.mode === targetMode) return;

    stopAutoPlay();
    pushHistory();
    state.mode = targetMode;

    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    document.getElementById('panel-preset').classList.toggle('active', targetMode === 'preset');
    document.getElementById('panel-custom').classList.toggle('active', targetMode === 'custom');
    timelineBarEl.classList.toggle('hidden', targetMode !== 'preset');

    renderCurrentScene(true);
    if (targetMode === 'custom') {
      syncCustomPanelUI();
    }
    showToast(targetMode === 'preset' ? '切換至經典範本模式' : '切換至自由創作模擬系統');
  });
});

// ============================================================================
// 自由創作模式控制 (真實長條氣球扭轉與關節折疊)
// ============================================================================
const customCountBadge = document.getElementById('custom-segment-count');
const segmentPillsEl = document.getElementById('segment-pills');
const twistPosInput = document.getElementById('twist-pos');
const valTwistPosEl = document.getElementById('val-twist-pos');
const activeJointLabel = document.getElementById('active-joint-label');
const pitchInput = document.getElementById('joint-pitch');
const yawInput = document.getElementById('joint-yaw');
const rollInput = document.getElementById('joint-roll');

function syncCustomPanelUI() {
  const count = state.chainSegments.length;
  customCountBadge.textContent = count === 1 ? '1 段 (完整)' : `${count} 段`;

  // 更新段數選擇膠囊
  segmentPillsEl.innerHTML = '';
  state.chainSegments.forEach((_, idx) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `seg-pill ${idx === state.activeSegIndex ? 'active' : ''}`;
    pill.textContent = `第 ${idx + 1} 段`;
    pill.addEventListener('click', () => {
      state.activeSegIndex = idx;
      syncCustomPanelUI();
      renderCurrentScene(false);
    });
    segmentPillsEl.appendChild(pill);
  });

  // 同步目前選中節段的扭轉位置與關節角度
  const activeSeg = state.chainSegments[state.activeSegIndex] || state.chainSegments[0];
  twistPosInput.value = state.twistPercent;
  valTwistPosEl.textContent = `${state.twistPercent}%`;

  activeJointLabel.textContent = state.activeSegIndex === 0
    ? '整條朝向'
    : `第 ${state.activeSegIndex} 與 ${state.activeSegIndex + 1} 段關節`;

  pitchInput.value = activeSeg.pitch;
  yawInput.value = activeSeg.yaw;
  rollInput.value = activeSeg.roll;
  document.getElementById('val-pitch').textContent = `${activeSeg.pitch}°`;
  document.getElementById('val-yaw').textContent = `${activeSeg.yaw}°`;
  document.getElementById('val-roll').textContent = `${activeSeg.roll}°`;

  updatePressurePhysics(false);
}

// ============================================================================
// 氣球物理氣壓計算與爆裂模擬
// ============================================================================
const pressureCardEl = document.getElementById('pressure-card');
const pressureValEl = document.getElementById('pressure-val');
const pressureBarFillEl = document.getElementById('pressure-bar-fill');
const poppedBannerEl = document.getElementById('popped-banner');

function updatePressurePhysics(allowPop = true) {
  const pressure = calculateBalloonPressure(state.chainSegments);
  state.pressure = pressure;

  const clampedPct = Math.min(100, pressure);
  pressureBarFillEl.style.width = `${clampedPct}%`;

  pressureCardEl.classList.remove('warning', 'danger');
  if (pressure >= 100) {
    pressureCardEl.classList.add('danger');
    pressureValEl.textContent = `100% (臨界爆裂!)`;
    if (allowPop && !state.isPopped && state.mode === 'custom') {
      triggerBalloonPop();
    }
  } else if (pressure >= 75) {
    pressureCardEl.classList.add('danger');
    pressureValEl.textContent = `${pressure}% (極度危險)`;
  } else if (pressure >= 55) {
    pressureCardEl.classList.add('warning');
    pressureValEl.textContent = `${pressure}% (緊繃注意)`;
  } else {
    pressureValEl.textContent = `${pressure}% (安全)`;
  }
}

function triggerBalloonPop() {
  state.isPopped = true;
  clearBalloonRoot();
  state.clickableMeshes = [];

  soundEngine.playBalloonPop();
  burstSystem.trigger(new THREE.Vector3(0, 1.2, 0), state.selectedColor);
  poppedBannerEl.classList.remove('hidden');
  showToast('砰！氣球內部氣壓過高爆裂了！');
}

function clearPoppedState() {
  state.isPopped = false;
  poppedBannerEl.classList.add('hidden');
}

document.getElementById('btn-pop-undo').addEventListener('click', () => {
  clearPoppedState();
  undo();
});

document.getElementById('btn-pop-reinflate').addEventListener('click', () => {
  pushHistory();
  clearPoppedState();
  state.chainSegments = [{ length: 5.2, radius: 0.25, pitch: 0, yaw: 0, roll: 0 }];
  state.activeSegIndex = 0;
  state.twistPercent = 50;
  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playBendBlip(1.2);
  showToast('已重新充氣完整長條氣球');
});

// 扭轉位置滑桿即時移動預覽環
twistPosInput.addEventListener('input', () => {
  state.twistPercent = parseInt(twistPosInput.value, 10);
  valTwistPosEl.textContent = `${state.twistPercent}%`;
  renderCurrentScene(false);
});

// 關節彎折與旋轉滑桿即時連動
function handleJointSliderChange() {
  const activeSeg = state.chainSegments[state.activeSegIndex];
  if (!activeSeg) return;
  activeSeg.pitch = parseInt(pitchInput.value, 10);
  activeSeg.yaw = parseInt(yawInput.value, 10);
  activeSeg.roll = parseInt(rollInput.value, 10);

  document.getElementById('val-pitch').textContent = `${activeSeg.pitch}°`;
  document.getElementById('val-yaw').textContent = `${activeSeg.yaw}°`;
  document.getElementById('val-roll').textContent = `${activeSeg.roll}°`;
  renderCurrentScene(false);
  updatePressurePhysics(true);
}

pitchInput.addEventListener('pointerdown', pushHistory);
yawInput.addEventListener('pointerdown', pushHistory);
rollInput.addEventListener('pointerdown', pushHistory);
pitchInput.addEventListener('input', handleJointSliderChange);
yawInput.addEventListener('input', handleJointSliderChange);
rollInput.addEventListener('input', handleJointSliderChange);

// 快捷彎折按鈕
document.querySelectorAll('.quick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const activeSeg = state.chainSegments[state.activeSegIndex];
    if (!activeSeg) return;
    pushHistory();
    const action = btn.dataset.bend;
    if (action === '90-up') activeSeg.pitch = 90;
    if (action === '90-side') activeSeg.yaw = 90;
    if (action === 'fold') activeSeg.pitch = 165;
    if (action === 'straight') {
      activeSeg.pitch = 0;
      activeSeg.yaw = 0;
      activeSeg.roll = 0;
    }
    syncCustomPanelUI();
    renderCurrentScene(false);
    soundEngine.playBendBlip();
    updatePressurePhysics(true);
  });
});

// 在此處扭轉分段
document.getElementById('btn-twist-split').addEventListener('click', () => {
  const idx = state.activeSegIndex;
  const target = state.chainSegments[idx];
  if (!target) return;

  const ratio = state.twistPercent / 100;
  const len1 = target.length * ratio;
  const len2 = target.length * (1 - ratio);

  if (len1 < 0.35 || len2 < 0.35) {
    showToast('此氣球段過短，無法再細分扭轉');
    return;
  }

  pushHistory();
  const seg1 = { ...target, length: len1 };
  const seg2 = {
    length: len2,
    radius: target.radius,
    pitch: 0,
    yaw: 30, // 扭轉後給予微幅折角，讓使用者立刻看到扭結分段效果
    roll: 0
  };

  state.chainSegments.splice(idx, 1, seg1, seg2);
  state.activeSegIndex = idx + 1;
  state.twistPercent = 50;

  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playTwistSqueak();
  updatePressurePhysics(true);
  if (!state.isPopped) {
    // 觸發雙手在該扭結處實際捏住旋轉的動畫
    const jointMesh = state.clickableMeshes[idx + 1];
    if (jointMesh && jointMesh.parent) {
      const worldPos = new THREE.Vector3();
      jointMesh.parent.getWorldPosition(worldPos);
      const worldDir = new THREE.Vector3(1, 0, 0).applyQuaternion(
        jointMesh.parent.getWorldQuaternion(new THREE.Quaternion())
      );
      handDemo.playDemo(worldPos, worldDir, 'twist');
    }
    showToast(`已扭轉分出第 ${idx + 2} 段，可開始折彎旋轉！`);
  }
});

// 解開扭結 (與前一段合併)
document.getElementById('btn-merge-segment').addEventListener('click', () => {
  if (state.chainSegments.length <= 1) {
    showToast('目前只有一整條完整氣球，無扭結可解開');
    return;
  }
  pushHistory();
  const idx = state.activeSegIndex;
  const mergeIdx = idx === 0 ? 1 : idx;
  const prevSeg = state.chainSegments[mergeIdx - 1];
  const currSeg = state.chainSegments[mergeIdx];

  prevSeg.length += currSeg.length;
  state.chainSegments.splice(mergeIdx, 1);
  state.activeSegIndex = Math.max(0, mergeIdx - 1);

  syncCustomPanelUI();
  renderCurrentScene(false);
  soundEngine.playBendBlip(0.85);
  showToast('已解開該處扭結並合併氣球段');
});

// 重置為完整長氣球
document.getElementById('btn-clear-custom').addEventListener('click', () => {
  pushHistory();
  clearPoppedState();
  state.chainSegments = [
    { length: 5.2, radius: 0.25, pitch: 0, yaw: 0, roll: 0 }
  ];
  state.activeSegIndex = 0;
  state.twistPercent = 50;
  syncCustomPanelUI();
  renderCurrentScene(true);
  showToast('已重置為完整長條氣球');
});

// 3D 畫布 Raycaster 點擊選取氣球段與扭轉位置
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (state.mode !== 'custom') return;
  // 若移動超過 6px 視為旋轉 3D 視角，不觸發點擊選段
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(state.clickableMeshes, false);

  if (hits.length > 0) {
    const hit = hits[0];
    const segIdx = hit.object.userData.segmentIndex;
    const segLen = hit.object.userData.segLength;

    // 將世界交點轉回該節段所在的關節局部座標系，計算點擊處在該段上的 X 比例
    const localPoint = hit.object.parent.worldToLocal(hit.point.clone());
    const rawPct = Math.round((localPoint.x / segLen) * 100);
    const clampedPct = Math.min(85, Math.max(15, rawPct));

    state.activeSegIndex = segIdx;
    state.twistPercent = clampedPct;
    syncCustomPanelUI();
    renderCurrentScene(false);
    showToast(`已選中第 ${segIdx + 1} 段 (${clampedPct}% 位置)`);
  }
});

// ============================================================================
// 頂部工具列與視角快捷控制
// ============================================================================
const btnAutoRotate = document.getElementById('btn-auto-rotate');
btnAutoRotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 2.2;
  btnAutoRotate.classList.toggle('active', state.autoRotate);
  btnAutoRotate.setAttribute('aria-pressed', String(state.autoRotate));
});

const btnWireframe = document.getElementById('btn-wireframe');
btnWireframe.addEventListener('click', () => {
  state.wireframe = !state.wireframe;
  btnWireframe.classList.toggle('active', state.wireframe);
  btnWireframe.setAttribute('aria-pressed', String(state.wireframe));
  renderCurrentScene(false);
});

function setCameraView(posArr, targetArr = [0, 1.2, 0]) {
  camera.position.set(...posArr);
  controls.target.set(...targetArr);
  controls.update();
}

document.getElementById('btn-reset-camera').addEventListener('click', () => {
  setCameraView([0.4, 2.3, 6.2], [0, 1.2, 0]);
  showToast('已重置 3D 視角');
});

document.querySelectorAll('.dock-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    if (view === 'front') setCameraView([0, 1.5, 6.2]);
    if (view === 'side') setCameraView([6.2, 1.5, 0]);
    if (view === 'top') setCameraView([0, 7.2, 0.2]);
  });
});

document.getElementById('btn-explode-view').addEventListener('click', () => {
  setCameraView([0.3, 1.8, 3.6], [0, 1.3, 0]);
});

// 手機版控制面板收合切換
const controlPanel = document.getElementById('control-panel');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
btnTogglePanel.addEventListener('click', () => {
  const isCollapsed = controlPanel.classList.toggle('collapsed');
  btnTogglePanel.classList.toggle('active', !isCollapsed);
  btnTogglePanel.setAttribute('aria-expanded', String(!isCollapsed));
});

// ============================================================================
// RWD 視窗縮放與動畫主迴圈
// ============================================================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);

  // 彈性縮放補間
  if (Math.abs(balloonRoot.scale.x - targetBounceScale) > 0.002) {
    balloonRoot.scale.lerp(new THREE.Vector3(1, 1, 1), 0.14);
  }

  controls.update();
  renderer.render(scene, camera);
}

// ============================================================================
// 復原 (Undo) / 重做 (Redo) / JSON 匯入匯出 / 一鍵重置全部設定
// ============================================================================
const historyPast = [];
const historyFuture = [];
const MAX_HISTORY = 40;
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');

function captureSnapshot() {
  return JSON.stringify({
    mode: state.mode,
    activePresetId: state.activePresetId,
    currentStepIndex: state.currentStepIndex,
    selectedColor: state.selectedColor,
    selectedMaterial: state.selectedMaterial,
    wireframe: state.wireframe,
    chainSegments: state.chainSegments,
    activeSegIndex: state.activeSegIndex,
    twistPercent: state.twistPercent
  });
}

function updateHistoryButtons() {
  btnUndo.disabled = historyPast.length === 0;
  btnRedo.disabled = historyFuture.length === 0;
}

function pushHistory() {
  const snap = captureSnapshot();
  if (historyPast.length > 0 && historyPast[historyPast.length - 1] === snap) {
    return;
  }
  historyPast.push(snap);
  if (historyPast.length > MAX_HISTORY) historyPast.shift();
  historyFuture.length = 0;
  updateHistoryButtons();
}

function applySnapshot(snapJson) {
  const data = JSON.parse(snapJson);
  stopAutoPlay();
  clearPoppedState();

  state.mode = data.mode;
  state.activePresetId = data.activePresetId;
  state.currentStepIndex = data.currentStepIndex;
  state.selectedColor = data.selectedColor;
  state.selectedMaterial = data.selectedMaterial;
  state.wireframe = Boolean(data.wireframe);
  state.chainSegments = data.chainSegments;
  state.activeSegIndex = Math.min(data.activeSegIndex, data.chainSegments.length - 1);
  state.twistPercent = data.twistPercent;

  // 同步所有 UI
  document.querySelectorAll('.mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === state.mode);
  });
  document.getElementById('panel-preset').classList.toggle('active', state.mode === 'preset');
  document.getElementById('panel-custom').classList.toggle('active', state.mode === 'custom');
  timelineBarEl.classList.toggle('hidden', state.mode !== 'preset');

  document.querySelectorAll('.mat-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.material === state.selectedMaterial);
  });
  btnWireframe.classList.toggle('active', state.wireframe);
  btnWireframe.setAttribute('aria-pressed', String(state.wireframe));

  syncColorSwatchUI();
  updatePresetCardsUI();
  updateStepInfoUI();
  syncCustomPanelUI();
  renderCurrentScene(false);
}

function undo() {
  if (historyPast.length === 0) return;
  historyFuture.push(captureSnapshot());
  const prev = historyPast.pop();
  applySnapshot(prev);
  updateHistoryButtons();
  showToast('已復原上一步操作');
}

function redo() {
  if (historyFuture.length === 0) return;
  historyPast.push(captureSnapshot());
  const next = historyFuture.pop();
  applySnapshot(next);
  updateHistoryButtons();
  showToast('已重做操作');
}

btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if (
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
    ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
  ) {
    e.preventDefault();
    redo();
  }
});

// 匯出 JSON
document.getElementById('btn-export-json').addEventListener('click', () => {
  const payload = {
    app: 'Balloon Twisting 3D',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: JSON.parse(captureSnapshot())
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `balloon-twisting-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('已匯出 JSON 專案檔');
});

// 匯入 JSON
const jsonFileInput = document.getElementById('json-file-input');
document.getElementById('btn-import-json').addEventListener('click', () => {
  jsonFileInput.value = '';
  jsonFileInput.click();
});

jsonFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const data = parsed.data || parsed;
      if (!data || !Array.isArray(data.chainSegments) || data.chainSegments.length === 0) {
        throw new Error('無效的氣球專案結構');
      }
      pushHistory();
      applySnapshot(JSON.stringify(data));
      showToast('已成功匯入 JSON 專案');
    } catch (err) {
      showToast('匯入失敗：JSON 格式不正確');
    }
  };
  reader.readAsText(file);
});

// 一鍵刪除全部設定
document.getElementById('btn-reset-all').addEventListener('click', () => {
  pushHistory();

  state.autoRotate = false;
  controls.autoRotate = false;
  btnAutoRotate.classList.remove('active');
  btnAutoRotate.setAttribute('aria-pressed', 'false');

  setCameraView([0.4, 2.3, 6.2], [0, 1.2, 0]);

  const defaultSnap = JSON.stringify({
    mode: 'custom',
    activePresetId: 'dog',
    currentStepIndex: 5,
    selectedColor: '#ff3b82',
    selectedMaterial: 'latex',
    wireframe: false,
    chainSegments: [{ length: 5.2, radius: 0.25, pitch: 0, yaw: 0, roll: 0 }],
    activeSegIndex: 0,
    twistPercent: 50
  });
  applySnapshot(defaultSnap);
  showToast('已一鍵刪除並重置全部設定');
});

// ============================================================================
// 拍照與錄影工作室 (支援指定尺寸與構圖預覽範圍裁切)
// ============================================================================
const capturePopover = document.getElementById('capture-popover');
const btnToggleCapture = document.getElementById('btn-toggle-capture');
const btnCloseCapture = document.getElementById('btn-close-capture');
const capWidthInput = document.getElementById('cap-width');
const capHeightInput = document.getElementById('cap-height');
const chkPreviewFrame = document.getElementById('chk-preview-frame');
const previewOverlay = document.getElementById('preview-frame-overlay');
const previewBox = document.getElementById('preview-frame-box');
const frameSizeTag = document.getElementById('frame-size-tag');

function getTargetDimensions() {
  const w = Math.min(3840, Math.max(320, parseInt(capWidthInput.value, 10) || 1080));
  const h = Math.min(3840, Math.max(320, parseInt(capHeightInput.value, 10) || 1080));
  return { w, h };
}

function updatePreviewFrameBox() {
  const isOpen = !capturePopover.classList.contains('hidden');
  const showFrame = isOpen && chkPreviewFrame.checked;

  previewOverlay.classList.toggle('hidden', !showFrame);
  if (!showFrame) return;

  const { w, h } = getTargetDimensions();
  frameSizeTag.textContent = `${w} × ${h}`;

  const maxBoxW = window.innerWidth * 0.72;
  const maxBoxH = window.innerHeight * 0.68;
  const ratio = w / h;

  let boxW = maxBoxW;
  let boxH = boxW / ratio;
  if (boxH > maxBoxH) {
    boxH = maxBoxH;
    boxW = boxH * ratio;
  }

  previewBox.style.width = `${Math.round(boxW)}px`;
  previewBox.style.height = `${Math.round(boxH)}px`;
}

function toggleCapturePopover(forceState) {
  const willOpen = typeof forceState === 'boolean'
    ? forceState
    : capturePopover.classList.contains('hidden');

  capturePopover.classList.toggle('hidden', !willOpen);
  btnToggleCapture.classList.toggle('active', willOpen);
  btnToggleCapture.setAttribute('aria-expanded', String(willOpen));
  updatePreviewFrameBox();
}

btnToggleCapture.addEventListener('click', () => toggleCapturePopover());
btnCloseCapture.addEventListener('click', () => toggleCapturePopover(false));

document.querySelectorAll('.ratio-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.ratio-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    capWidthInput.value = btn.dataset.w;
    capHeightInput.value = btn.dataset.h;
    updatePreviewFrameBox();
  });
});

capWidthInput.addEventListener('input', updatePreviewFrameBox);
capHeightInput.addEventListener('input', updatePreviewFrameBox);
chkPreviewFrame.addEventListener('change', updatePreviewFrameBox);
window.addEventListener('resize', updatePreviewFrameBox);

/**
 * 將目前 3D 畫布依照預覽框比例與目標尺寸合成繪製到指定 Canvas 上
 */
function drawCompositeFrame(targetCtx, targetW, targetH) {
  // 1. 繪製背景工作室漸層
  const grad = targetCtx.createRadialGradient(
    targetW * 0.55, targetH * 0.4, 10,
    targetW * 0.5, targetH * 0.5, Math.max(targetW, targetH) * 0.75
  );
  grad.addColorStop(0, '#232a45');
  grad.addColorStop(0.55, '#141828');
  grad.addColorStop(1, '#0c0f1a');
  targetCtx.fillStyle = grad;
  targetCtx.fillRect(0, 0, targetW, targetH);

  // 2. 確保 WebGL 渲染最新一幀
  renderer.render(scene, camera);
  const srcCanvas = renderer.domElement;

  // 計算來源畫布的中心裁切區域 (符合 targetW / targetH 比例)
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let cropW = srcW;
  let cropH = srcH;
  if (srcRatio > targetRatio) {
    cropW = srcH * targetRatio;
  } else {
    cropH = srcW / targetRatio;
  }

  // 若有開啟預覽框，依預覽框視覺佔比縮放裁切範圍
  const dpr = renderer.getPixelRatio();
  if (!previewOverlay.classList.contains('hidden')) {
    const boxRect = previewBox.getBoundingClientRect();
    if (boxRect.width > 0 && boxRect.height > 0) {
      cropW = Math.min(srcW, boxRect.width * dpr);
      cropH = Math.min(srcH, boxRect.height * dpr);
    }
  }

  const sx = (srcW - cropW) / 2;
  const sy = (srcH - cropH) / 2;
  targetCtx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, targetW, targetH);
}

// 立即拍照 (PNG)
document.getElementById('btn-snapshot').addEventListener('click', () => {
  soundEngine.playShutter();
  const { w, h } = getTargetDimensions();
  const offCanvas = document.createElement('canvas');
  offCanvas.width = w;
  offCanvas.height = h;
  const ctx = offCanvas.getContext('2d');

  drawCompositeFrame(ctx, w, h);

  offCanvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `balloon-twisting-${w}x${h}-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已儲存 ${w}×${h} 高畫質照片`);
  }, 'image/png');
});

// 錄影 (WebM)
let mediaRecorder = null;
let recordedChunks = [];
let recInterval = null;
let recSeconds = 0;
let recLoopId = null;

const btnRecordToggle = document.getElementById('btn-record-toggle');
const recordBtnText = document.getElementById('record-btn-text');
const recordStatus = document.getElementById('record-status');
const recordTimer = document.getElementById('record-timer');

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  cancelAnimationFrame(recLoopId);
  clearInterval(recInterval);
  btnRecordToggle.classList.remove('recording');
  recordBtnText.textContent = '開始錄影 (WebM)';
  recordStatus.classList.add('hidden');
}

btnRecordToggle.addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    stopRecording();
    return;
  }

  if (typeof MediaRecorder === 'undefined') {
    showToast('您的瀏覽器不支援錄影功能');
    return;
  }

  const { w, h } = getTargetDimensions();
  const recCanvas = document.createElement('canvas');
  recCanvas.width = w;
  recCanvas.height = h;
  const recCtx = recCanvas.getContext('2d');

  const renderRecFrame = () => {
    drawCompositeFrame(recCtx, w, h);
    recLoopId = requestAnimationFrame(renderRecFrame);
  };
  renderRecFrame();

  const stream = recCanvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  recordedChunks = [];
  mediaRecorder = new MediaRecorder(stream, { mimeType });

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `balloon-twisting-${w}x${h}-${Date.now()}.webm`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已儲存 ${w}×${h} 影片檔`);
  };

  mediaRecorder.start(200);
  recSeconds = 0;
  recordTimer.textContent = '00:00';
  recordStatus.classList.remove('hidden');
  btnRecordToggle.classList.add('recording');
  recordBtnText.textContent = '停止並下載影片';

  recInterval = setInterval(() => {
    recSeconds += 1;
    const mm = String(Math.floor(recSeconds / 60)).padStart(2, '0');
    const ss = String(recSeconds % 60).padStart(2, '0');
    recordTimer.textContent = `${mm}:${ss}`;
  }, 1000);
});

// ============================================================================
// 音效與背景音樂控制 (使用者首次互動時自動喚醒 BGM)
// ============================================================================
const btnSound = document.getElementById('btn-sound');
let bgmStarted = false;

const wakeAudioOnFirstGesture = () => {
  if (!bgmStarted && soundEngine.enabled) {
    soundEngine.startBGM();
    bgmStarted = true;
  }
  window.removeEventListener('pointerdown', wakeAudioOnFirstGesture);
  window.removeEventListener('keydown', wakeAudioOnFirstGesture);
};
window.addEventListener('pointerdown', wakeAudioOnFirstGesture);
window.addEventListener('keydown', wakeAudioOnFirstGesture);

btnSound.addEventListener('click', () => {
  const nextState = !soundEngine.enabled;
  soundEngine.setEnabled(nextState);
  btnSound.classList.toggle('active', nextState);
  btnSound.setAttribute('aria-pressed', String(nextState));
  btnSound.innerHTML = nextState
    ? '<i class="fa-solid fa-volume-high"></i>'
    : '<i class="fa-solid fa-volume-xmark"></i>';
  showToast(nextState ? '已開啟背景音樂與物理音效' : '已靜音');
});

// 3D 雙手教學示範開關
const btnHands = document.getElementById('btn-hands');
btnHands.addEventListener('click', () => {
  const nextState = !handDemo.enabled;
  handDemo.setEnabled(nextState);
  btnHands.classList.toggle('active', nextState);
  btnHands.setAttribute('aria-pressed', String(nextState));
  showToast(nextState ? '已開啟 3D 雙手教學示範' : '已關閉 3D 雙手示範');
});

// 覆寫原本 animate 以加入高效能粒子更新與高壓震顫特效
const clock = new THREE.Clock();

function enhancedAnimate() {
  requestAnimationFrame(enhancedAnimate);
  const dt = clock.getDelta();

  // 彈性縮放補間
  if (Math.abs(balloonRoot.scale.x - targetBounceScale) > 0.002) {
    balloonRoot.scale.lerp(new THREE.Vector3(1, 1, 1), 0.14);
  }

  // 高壓緊繃震顫警告效果 (氣壓 >= 70% 時氣球微微震動)
  if (state.mode === 'custom' && !state.isPopped && state.pressure >= 70) {
    const intensity = ((state.pressure - 70) / 30) * 0.025;
    balloonRoot.position.set(
      (Math.random() - 0.5) * intensity,
      (Math.random() - 0.5) * intensity,
      (Math.random() - 0.5) * intensity
    );
  } else {
    balloonRoot.position.set(0, 0, 0);
  }

  // 更新爆裂橡膠碎片物理模擬與 3D 雙手示範動畫
  burstSystem.update(dt);
  handDemo.update(dt);

  controls.update();
  renderer.render(scene, camera);
}

// 啟動初始化
initPresetsUI();
initColorSwatches();
updateStepInfoUI();
syncCustomPanelUI();
updateHistoryButtons();
renderCurrentScene(true);
initMascotDrag('mascot-widget');
enhancedAnimate();
