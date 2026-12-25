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
const createDefaultChain = (color = '#34d399', origin = [-2.6, 1.15, 0]) => ({
  color,
  origin,
  segments: [{ length: 5.2, radius: 0.25, pitch: 0, yaw: 0, roll: 0 }]
});

const state = {
  mode: 'preset', // 'preset' | 'custom'
  activePresetId: 'dog',
  currentStepIndex: 0,
  isPlaying: false,
  playTimer: null,
  selectedColor: '#34d399',
  selectedMaterial: 'latex',
  wireframe: false,
  autoRotate: false,
  // 自由創作：多條氣球鏈架構
  balloonChains: [createDefaultChain('#34d399')],
  activeChainIndex: 0,
  activeSegIndex: 0,
  twistPercent: 50,
  clickableMeshes: [],
  dragHandleMeshes: [],
  pressure: 15,
  isPopped: false
};

// ============================================================================
// Three.js 場景初始化
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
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

// 三點式工作室燈光
scene.add(new THREE.AmbientLight('#dbeafe', 0.85));

const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
keyLight.position.set(4, 7, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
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

// 圓形展示台
const stageGroup = new THREE.Group();
const stageMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(3.4, 3.6, 0.14, 64),
  new THREE.MeshStandardMaterial({ color: '#1e243b', roughness: 0.55, metalness: 0.25 })
);
stageMesh.position.y = -0.62;
stageMesh.receiveShadow = true;
stageGroup.add(stageMesh);

const gridHelper = new THREE.PolarGridHelper(3.35, 12, 6, 64, 0x38bdf8, 0x334155);
gridHelper.position.y = -0.54;
gridHelper.material.opacity = 0.26;
gridHelper.material.transparent = true;
stageGroup.add(gridHelper);
scene.add(stageGroup);

// 氣球根節點、爆裂粒子系統與 3D 雙手示範控制器
const balloonRoot = new THREE.Group();
scene.add(balloonRoot);
const burstSystem = new BurstParticleSystem(scene, 48);
const handDemo = new HandDemoController(scene);

// 同步動畫用的新節段參考
let animatedStepGroup = null;
let targetBounceScale = 1;

// ============================================================================
// 渲染氣球模型
// ============================================================================
function clearBalloonRoot() {
  while (balloonRoot.children.length > 0) {
    balloonRoot.remove(balloonRoot.children[0]);
  }
  animatedStepGroup = null;
}

function getActiveChain() {
  return state.balloonChains[state.activeChainIndex] || state.balloonChains[0];
}

function renderCurrentScene(animateBounce = true, animateNewStep = false) {
  clearBalloonRoot();
  const baseMat = createBalloonMaterial(state.selectedColor, state.selectedMaterial, state.wireframe);

  if (state.mode === 'preset') {
    state.clickableMeshes = [];
    state.dragHandleMeshes = [];
    const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId) || BALLOON_PRESETS[0];
    const step = preset.steps[state.currentStepIndex] || preset.steps[preset.steps.length - 1];
    const prevStep = state.currentStepIndex > 0 ? preset.steps[state.currentStepIndex - 1] : null;
    const prevCount = prevStep ? prevStep.segments.length : 0;

    step.segments.forEach((seg, idx) => {
      const segMat = seg.colorOverride
        ? createBalloonMaterial(seg.colorOverride, state.selectedMaterial, state.wireframe)
        : baseMat;

      const isNewInStep = idx >= prevCount && state.currentStepIndex > 0;
      const mesh = seg.type === 'loop'
        ? createBalloonLoopMesh(seg.center, seg.normal, seg.loopR, seg.tubeR, segMat, isNewInStep)
        : createBalloonSegmentMesh(seg.p1, seg.p2, seg.r, segMat, isNewInStep);

      if (animateNewStep && isNewInStep) {
        mesh.scale.set(0.25, 0.25, 0.25);
        if (!animatedStepGroup) animatedStepGroup = [];
        animatedStepGroup.push(mesh);
      }
      balloonRoot.add(mesh);
    });
  } else if (!state.isPopped) {
    state.clickableMeshes = [];
    state.dragHandleMeshes = [];

    state.balloonChains.forEach((chain, cIdx) => {
      const isActive = cIdx === state.activeChainIndex;
      const { rootGroup, clickableMeshes, dragHandleMesh } = buildInteractiveBalloonChain(
        chain.segments,
        state.activeSegIndex,
        state.twistPercent,
        chain.color,
        state.selectedMaterial,
        state.wireframe,
        cIdx,
        isActive,
        chain.origin
      );
      state.clickableMeshes.push(...clickableMeshes);
      if (dragHandleMesh) state.dragHandleMeshes.push(dragHandleMesh);
      balloonRoot.add(rootGroup);
    });
  } else {
    state.clickableMeshes = [];
    state.dragHandleMeshes = [];
  }

  if (animateBounce) {
    balloonRoot.scale.set(0.88, 0.88, 0.88);
    targetBounceScale = 1;
  }
}

// ============================================================================
// Toast 與 UI 輔助
// ============================================================================
const toastEl = document.getElementById('toast');
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// ============================================================================
// 經典範本與步驟雙手同步教學
// ============================================================================
const presetListEl = document.getElementById('preset-list');
const stepBadgeEl = document.getElementById('step-badge');
const stepTitleEl = document.getElementById('step-title');
const stepDescEl = document.getElementById('step-desc');
const stepSliderEl = document.getElementById('step-slider');
const timelineBarEl = document.getElementById('timeline-bar');
const playPauseBtn = document.getElementById('btn-play-pause');

function initPresetsUI() {
  presetListEl.innerHTML = '';
  BALLOON_PRESETS.forEach((preset) => {
    const isMulti = (preset.balloonCount || 1) > 1;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-card ${preset.id === state.activePresetId ? 'active' : ''}`;
    btn.dataset.presetId = preset.id;
    btn.innerHTML = `
      <div class="preset-card-top">
        <span class="preset-icon"><i class="fa-solid ${preset.icon}"></i></span>
        <span class="balloon-count-badge ${isMulti ? 'multi' : 'single'}">
          ${isMulti ? `需 ${preset.balloonCount} 條` : '1 條'}
        </span>
      </div>
      <span class="preset-name">${preset.name}</span>
      <span class="preset-steps-tag">${preset.steps.length} 步驟教學</span>
    `;
    btn.addEventListener('click', () => selectPreset(preset.id));
    presetListEl.appendChild(btn);
  });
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

function selectPreset(presetId) {
  stopAutoPlay();
  state.activePresetId = presetId;
  const preset = BALLOON_PRESETS.find((p) => p.id === presetId);
  state.currentStepIndex = 0;
  state.selectedColor = preset.defaultColor;

  syncColorSwatchUI();
  updatePresetCardsUI();
  updateStepInfoUI();
  renderCurrentScene(true, true);
  triggerPresetStepHandDemo();
  showToast(`已載入「${preset.name}」第 1 步教學`);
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

  const measureEl = document.getElementById('step-measure');
  const tipEl = document.getElementById('step-tip');
  if (measureEl) measureEl.textContent = step.measure || '依圖示比例扭轉';
  if (tipEl) tipEl.textContent = step.tip || '慢慢扭轉 3 圈即可固定形狀';

  const noteEl = document.getElementById('preset-balloon-note');
  const noteTextEl = document.getElementById('preset-balloon-note-text');
  const isMulti = (preset.balloonCount || 1) > 1;
  noteEl.className = `preset-balloon-note ${isMulti ? 'multi' : 'single'}`;
  noteTextEl.textContent = preset.balloonNote || '1 條綠色氣球即可完成';

  stepSliderEl.min = 1;
  stepSliderEl.max = total;
  stepSliderEl.value = idx + 1;
}

function stopAutoPlay() {
  state.isPlaying = false;
  clearInterval(state.playTimer);
  playPauseBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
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
    renderCurrentScene(true, true);
    triggerPresetStepHandDemo();
  }
  state.isPlaying = true;
  playPauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';

  state.playTimer = setInterval(() => {
    if (state.currentStepIndex < preset.steps.length - 1) {
      state.currentStepIndex += 1;
      updateStepInfoUI();
      renderCurrentScene(false, true);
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
    renderCurrentScene(false, true);
    triggerPresetStepHandDemo();
  }
});

document.getElementById('btn-next-step').addEventListener('click', () => {
  stopAutoPlay();
  const preset = BALLOON_PRESETS.find((p) => p.id === state.activePresetId);
  if (state.currentStepIndex < preset.steps.length - 1) {
    state.currentStepIndex += 1;
    updateStepInfoUI();
    renderCurrentScene(false, true);
    triggerPresetStepHandDemo();
  }
});

document.getElementById('btn-demo-hands').addEventListener('click', triggerPresetStepHandDemo);
playPauseBtn.addEventListener('click', toggleAutoPlay);

document.getElementById('btn-replay').addEventListener('click', () => {
  stopAutoPlay();
  state.currentStepIndex = 0;
  updateStepInfoUI();
  renderCurrentScene(true, true);
  triggerPresetStepHandDemo();
  toggleAutoPlay();
});

stepSliderEl.addEventListener('input', (e) => {
  stopAutoPlay();
  state.currentStepIndex = parseInt(e.target.value, 10) - 1;
  updateStepInfoUI();
  renderCurrentScene(false, true);
  triggerPresetStepHandDemo();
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
      if (state.mode === 'custom') {
        getActiveChain().color = c.hex;
        syncCustomPanelUI();
      }
      syncColorSwatchUI();
      renderCurrentScene(false);
    });
    swatchesEl.appendChild(btn);
  });
}

function syncColorSwatchUI() {
  const activeHex = state.mode === 'custom' ? getActiveChain().color : state.selectedColor;
  document.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color.toLowerCase() === activeHex.toLowerCase());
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

    if (targetMode === 'custom') {
      syncCustomPanelUI();
    }
    syncColorSwatchUI();
    renderCurrentScene(true);
    showToast(targetMode === 'preset' ? '切換至經典範本模式' : '切換至自由創作模擬系統');
  });
});

// ============================================================================
// 自由創作模式控制 (多條氣球 + 直接拖曳手把 + 氣壓物理)
// ============================================================================
const customCountBadge = document.getElementById('custom-segment-count');
const chainTabsEl = document.getElementById('chain-tabs');
const tailInfoValEl = document.getElementById('tail-info-val');
const segmentPillsEl = document.getElementById('segment-pills');
const twistPosInput = document.getElementById('twist-pos');
const valTwistPosEl = document.getElementById('val-twist-pos');
const activeJointLabel = document.getElementById('active-joint-label');
const pitchInput = document.getElementById('joint-pitch');
const yawInput = document.getElementById('joint-yaw');
const rollInput = document.getElementById('joint-roll');

function syncCustomPanelUI() {
  const chain = getActiveChain();
  const segments = chain.segments;
  const count = segments.length;

  customCountBadge.textContent = count === 1 ? '1 段 (完整)' : `${count} 段`;

  // 更新多條氣球切換標籤
  chainTabsEl.innerHTML = '';
  state.balloonChains.forEach((ch, cIdx) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `chain-tab ${cIdx === state.activeChainIndex ? 'active' : ''}`;
    tab.innerHTML = `<span class="dot" style="background:${ch.color}"></span>氣球 ${cIdx + 1}`;
    tab.addEventListener('click', () => {
      state.activeChainIndex = cIdx;
      state.activeSegIndex = 0;
      syncColorSwatchUI();
      syncCustomPanelUI();
      renderCurrentScene(false);
    });
    chainTabsEl.appendChild(tab);
  });

  // 260Q 剩餘預留尾巴長度計算 (每多一個扭結消耗空氣空間)
  const tailCm = Math.max(2, 22 - (count - 1) * 3);
  tailInfoValEl.textContent = `預留尾巴 ${tailCm}cm`;

  // 更新段數選擇膠囊
  segmentPillsEl.innerHTML = '';
  segments.forEach((_, idx) => {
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

  const activeSeg = segments[state.activeSegIndex] || segments[0];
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

// 接續一條新氣球
document.getElementById('btn-add-balloon').addEventListener('click', () => {
  if (state.balloonChains.length >= 4) {
    showToast('最多支援同時接續 4 條長條氣球');
    return;
  }
  pushHistory();
  clearPoppedState();
  const nextColor = BALLOON_COLORS[(state.balloonChains.length * 2) % BALLOON_COLORS.length].hex;
  const offsetZ = (state.balloonChains.length % 2 === 0 ? 1 : -1) * 0.55 * Math.ceil(state.balloonChains.length / 2);

  state.balloonChains.push(createDefaultChain(nextColor, [-2.2, 1.35, offsetZ]));
  state.activeChainIndex = state.balloonChains.length - 1;
  state.activeSegIndex = 0;
  state.twistPercent = 50;

  syncColorSwatchUI();
  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playBendBlip(1.25);
  showToast(`已接上第 ${state.balloonChains.length} 條不同顏色氣球！`);
});

// 氣壓物理計算與爆裂模擬
const pressureCardEl = document.getElementById('pressure-card');
const pressureValEl = document.getElementById('pressure-val');
const pressureBarFillEl = document.getElementById('pressure-bar-fill');
const poppedBannerEl = document.getElementById('popped-banner');

function updatePressurePhysics(allowPop = true) {
  const chain = getActiveChain();
  const pressure = calculateBalloonPressure(chain.segments);
  state.pressure = pressure;

  const clampedPct = Math.min(100, pressure);
  pressureBarFillEl.style.width = `${clampedPct}%`;

  pressureCardEl.classList.remove('warning', 'danger');
  if (pressure >= 100) {
    pressureCardEl.classList.add('danger');
    pressureValEl.textContent = '100% (臨界爆裂!)';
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
  state.dragHandleMeshes = [];

  soundEngine.playBalloonPop();
  burstSystem.trigger(new THREE.Vector3(0, 1.2, 0), getActiveChain().color);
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
  state.balloonChains = [createDefaultChain(getActiveChain().color)];
  state.activeChainIndex = 0;
  state.activeSegIndex = 0;
  state.twistPercent = 50;
  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playBendBlip(1.2);
  showToast('已重新充氣完整長條氣球');
});

twistPosInput.addEventListener('input', () => {
  state.twistPercent = parseInt(twistPosInput.value, 10);
  valTwistPosEl.textContent = `${state.twistPercent}%`;
  renderCurrentScene(false);
});

function handleJointSliderChange() {
  const activeSeg = getActiveChain().segments[state.activeSegIndex];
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

document.querySelectorAll('.quick-btn[data-bend]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const activeSeg = getActiveChain().segments[state.activeSegIndex];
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

// 真實工藝 1：相鄰 2 段折起來一起扭轉鎖結 (Lock Twist / 鎖耳結)
document.getElementById('btn-lock-fold').addEventListener('click', () => {
  const chain = getActiveChain();
  if (chain.segments.length < 2) {
    showToast('請先扭轉分出至少 2 段氣球，才能對折鎖結');
    return;
  }

  pushHistory();
  const idxA = Math.min(state.activeSegIndex, chain.segments.length - 2);
  const segA = chain.segments[idxA];
  const segB = chain.segments[idxA + 1];

  // 將兩段對折靠攏形成鎖耳/鎖腳圈，並一起扭轉
  segA.pitch = 72;
  segA.yaw = 18;
  segB.pitch = -148;
  segB.yaw = -18;
  segB.roll = (segB.roll + 120) % 180;

  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playTwistSqueak();
  updatePressurePhysics(true);

  if (!state.isPopped) {
    const meshA = state.clickableMeshes.find(
      (m) => m.userData.chainIndex === state.activeChainIndex && m.userData.segmentIndex === idxA
    );
    if (meshA && meshA.parent) {
      const worldPos = new THREE.Vector3();
      meshA.parent.getWorldPosition(worldPos);
      handDemo.playDemo(worldPos, new THREE.Vector3(1, 0, 0), 'fold');
    }
    showToast(`已將第 ${idxA + 1}、${idxA + 2} 段對折並一起扭轉鎖結！`);
  }
});

// 真實工藝 2：2 個氣球段或 2 條氣球靠攏一起扭轉鎖合
document.getElementById('btn-group-twist').addEventListener('click', () => {
  if (state.balloonChains.length >= 2) {
    pushHistory();
    const activeChain = getActiveChain();
    const targetChainIdx = state.activeChainIndex === 0 ? 1 : state.activeChainIndex - 1;
    const targetChain = state.balloonChains[targetChainIdx];

    // 找出目標氣球目前關節的世界座標，將活躍氣球靠攏交會並同步扭轉
    const targetMesh = state.clickableMeshes.find(
      (m) => m.userData.chainIndex === targetChainIdx && m.userData.segmentIndex === 0
    );
    if (targetMesh && targetMesh.parent) {
      const p = new THREE.Vector3();
      targetMesh.parent.getWorldPosition(p);
      activeChain.origin = [p.x + 0.65, p.y, p.z];
    } else {
      activeChain.origin = [...targetChain.origin];
    }

    activeChain.segments[0].yaw = (activeChain.segments[0].yaw + 45) % 165;
    activeChain.segments[0].roll = (activeChain.segments[0].roll + 90) % 180;
    targetChain.segments[0].roll = (targetChain.segments[0].roll + 90) % 180;

    syncCustomPanelUI();
    renderCurrentScene(true);
    soundEngine.playTwistSqueak();
    updatePressurePhysics(true);

    if (!state.isPopped) {
      handDemo.playDemo(new THREE.Vector3(...activeChain.origin), new THREE.Vector3(1, 0, 0), 'twist');
      showToast(`已將氣球 ${targetChainIdx + 1} 與氣球 ${state.activeChainIndex + 1} 靠攏一起扭轉！`);
    }
    return;
  }

  // 若僅單條氣球，將目前相鄰 2 段同步一起旋轉扭結
  const chain = getActiveChain();
  if (chain.segments.length < 2) {
    showToast('請先分段或接續第 2 條氣球，才能 2 個一起扭轉');
    return;
  }

  pushHistory();
  const idxA = Math.min(state.activeSegIndex, chain.segments.length - 2);
  const segA = chain.segments[idxA];
  const segB = chain.segments[idxA + 1];

  segA.yaw = Math.min(165, Math.max(-165, segA.yaw + 35));
  segB.yaw = Math.min(165, Math.max(-165, segB.yaw - 35));
  segA.roll = (segA.roll + 90) % 180;
  segB.roll = (segB.roll + 90) % 180;

  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playTwistSqueak();
  updatePressurePhysics(true);

  if (!state.isPopped) {
    const meshA = state.clickableMeshes.find(
      (m) => m.userData.chainIndex === state.activeChainIndex && m.userData.segmentIndex === idxA
    );
    if (meshA && meshA.parent) {
      const worldPos = new THREE.Vector3();
      meshA.parent.getWorldPosition(worldPos);
      handDemo.playDemo(worldPos, new THREE.Vector3(1, 0, 0), 'twist');
    }
    showToast(`已將第 ${idxA + 1}、${idxA + 2} 段同步一起扭轉！`);
  }
});

document.getElementById('btn-twist-split').addEventListener('click', () => {
  const chain = getActiveChain();
  const idx = state.activeSegIndex;
  const target = chain.segments[idx];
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
  const seg2 = { length: len2, radius: target.radius, pitch: 0, yaw: 30, roll: 0 };

  chain.segments.splice(idx, 1, seg1, seg2);
  state.activeSegIndex = idx + 1;
  state.twistPercent = 50;

  syncCustomPanelUI();
  renderCurrentScene(true);
  soundEngine.playTwistSqueak();
  updatePressurePhysics(true);

  if (!state.isPopped) {
    const targetMesh = state.clickableMeshes.find(
      (m) => m.userData.chainIndex === state.activeChainIndex && m.userData.segmentIndex === idx + 1
    );
    if (targetMesh && targetMesh.parent) {
      const worldPos = new THREE.Vector3();
      targetMesh.parent.getWorldPosition(worldPos);
      const worldDir = new THREE.Vector3(1, 0, 0).applyQuaternion(
        targetMesh.parent.getWorldQuaternion(new THREE.Quaternion())
      );
      handDemo.playDemo(worldPos, worldDir, 'twist');
    }
    showToast(`已扭轉分出第 ${idx + 2} 段，可開始折彎旋轉！`);
  }
});

document.getElementById('btn-merge-segment').addEventListener('click', () => {
  const chain = getActiveChain();
  if (chain.segments.length <= 1) {
    showToast('目前只有一整條完整氣球，無扭結可解開');
    return;
  }
  pushHistory();
  const idx = state.activeSegIndex;
  const mergeIdx = idx === 0 ? 1 : idx;
  chain.segments[mergeIdx - 1].length += chain.segments[mergeIdx].length;
  chain.segments.splice(mergeIdx, 1);
  state.activeSegIndex = Math.max(0, mergeIdx - 1);

  syncCustomPanelUI();
  renderCurrentScene(false);
  soundEngine.playBendBlip(0.85);
  showToast('已解開該處扭結並合併氣球段');
});

document.getElementById('btn-clear-custom').addEventListener('click', () => {
  pushHistory();
  clearPoppedState();
  state.balloonChains = [createDefaultChain('#34d399')];
  state.activeChainIndex = 0;
  state.activeSegIndex = 0;
  state.twistPercent = 50;
  syncColorSwatchUI();
  syncCustomPanelUI();
  renderCurrentScene(true);
  showToast('已重置為完整長條氣球');
});

// ============================================================================
// 3D 畫布 Raycaster 點擊選段 + 直接拖曳黃色球手把折彎
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downPos = { x: 0, y: 0 };
let isDraggingHandle = false;
let dragStartPointer = { x: 0, y: 0 };
let dragStartAngles = { pitch: 0, yaw: 0 };

function updateNDC(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
  if (state.mode !== 'custom' || state.isPopped) return;

  updateNDC(e);
  raycaster.setFromCamera(pointerNDC, camera);
  const handleHits = raycaster.intersectObjects(state.dragHandleMeshes, false);

  if (handleHits.length > 0) {
    pushHistory();
    isDraggingHandle = true;
    controls.enabled = false;
    dragStartPointer = { x: e.clientX, y: e.clientY };
    const seg = getActiveChain().segments[state.activeSegIndex];
    dragStartAngles = { pitch: seg.pitch, yaw: seg.yaw };
    renderer.domElement.style.cursor = 'grabbing';
  }
});

window.addEventListener('pointermove', (e) => {
  if (!isDraggingHandle) return;
  const dx = e.clientX - dragStartPointer.x;
  const dy = e.clientY - dragStartPointer.y;

  const seg = getActiveChain().segments[state.activeSegIndex];
  if (!seg) return;

  seg.yaw = Math.min(165, Math.max(-165, Math.round(dragStartAngles.yaw - dx * 0.6)));
  seg.pitch = Math.min(165, Math.max(-165, Math.round(dragStartAngles.pitch - dy * 0.6)));

  syncCustomPanelUI();
  renderCurrentScene(false);
  updatePressurePhysics(true);
});

window.addEventListener('pointerup', (e) => {
  if (isDraggingHandle) {
    isDraggingHandle = false;
    controls.enabled = true;
    renderer.domElement.style.cursor = 'grab';
    soundEngine.playBendBlip();
    return;
  }

  if (state.mode !== 'custom' || state.isPopped) return;
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6 || e.target !== renderer.domElement) return;

  updateNDC(e);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(state.clickableMeshes, false);

  if (hits.length > 0) {
    const hit = hits[0];
    const cIdx = hit.object.userData.chainIndex;
    const segIdx = hit.object.userData.segmentIndex;
    const segLen = hit.object.userData.segLength;

    const localPoint = hit.object.parent.worldToLocal(hit.point.clone());
    const clampedPct = Math.min(85, Math.max(15, Math.round((localPoint.x / segLen) * 100)));

    state.activeChainIndex = cIdx;
    state.activeSegIndex = segIdx;
    state.twistPercent = clampedPct;
    syncColorSwatchUI();
    syncCustomPanelUI();
    renderCurrentScene(false);
    soundEngine.playBendBlip(1.1);
    showToast(`已選中氣球 ${cIdx + 1} 第 ${segIdx + 1} 段 (${clampedPct}% 位置)`);
  }
});

// ============================================================================
// 復原 / 重做 / JSON 匯入匯出 / 更多選單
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
    balloonChains: state.balloonChains,
    activeChainIndex: state.activeChainIndex,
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
  if (historyPast.length > 0 && historyPast[historyPast.length - 1] === snap) return;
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
  state.balloonChains = data.balloonChains || [createDefaultChain('#34d399')];
  state.activeChainIndex = Math.min(data.activeChainIndex || 0, state.balloonChains.length - 1);
  state.activeSegIndex = Math.min(data.activeSegIndex || 0, getActiveChain().segments.length - 1);
  state.twistPercent = data.twistPercent || 50;

  document.querySelectorAll('.mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === state.mode);
  });
  document.getElementById('panel-preset').classList.toggle('active', state.mode === 'preset');
  document.getElementById('panel-custom').classList.toggle('active', state.mode === 'custom');
  timelineBarEl.classList.toggle('hidden', state.mode !== 'preset');

  document.querySelectorAll('.mat-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.material === state.selectedMaterial);
  });
  updateMenuButtonState(btnWireframe, state.wireframe);

  syncColorSwatchUI();
  updatePresetCardsUI();
  updateStepInfoUI();
  syncCustomPanelUI();
  renderCurrentScene(false);
}

function undo() {
  if (historyPast.length === 0) return;
  historyFuture.push(captureSnapshot());
  applySnapshot(historyPast.pop());
  updateHistoryButtons();
  showToast('已復原上一步操作');
}

function redo() {
  if (historyFuture.length === 0) return;
  historyPast.push(captureSnapshot());
  applySnapshot(historyFuture.pop());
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

// 更多選單控制
const btnMoreMenu = document.getElementById('btn-more-menu');
const moreMenuPopover = document.getElementById('more-menu-popover');

function updateMenuButtonState(btn, isActive) {
  btn.classList.toggle('active', isActive);
  btn.setAttribute('aria-pressed', String(isActive));
  const statusSpan = btn.querySelector('.menu-status');
  if (statusSpan) statusSpan.textContent = isActive ? '開' : '關';
}

btnMoreMenu.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = moreMenuPopover.classList.contains('hidden');
  moreMenuPopover.classList.toggle('hidden', !willOpen);
  btnMoreMenu.classList.toggle('active', willOpen);
  btnMoreMenu.setAttribute('aria-expanded', String(willOpen));
  if (willOpen) toggleCapturePopover(false);
});

window.addEventListener('click', (e) => {
  if (!moreMenuPopover.contains(e.target) && e.target !== btnMoreMenu) {
    moreMenuPopover.classList.add('hidden');
    btnMoreMenu.classList.remove('active');
    btnMoreMenu.setAttribute('aria-expanded', 'false');
  }
});

// 獨立 BGM / SFX 開關
const btnBgmToggle = document.getElementById('btn-bgm-toggle');
const btnSfxToggle = document.getElementById('btn-sfx-toggle');

let bgmStarted = false;
const wakeAudioOnFirstGesture = () => {
  if (!bgmStarted && soundEngine.bgmEnabled) {
    soundEngine.startBGM();
    bgmStarted = true;
  }
  window.removeEventListener('pointerdown', wakeAudioOnFirstGesture);
  window.removeEventListener('keydown', wakeAudioOnFirstGesture);
};
window.addEventListener('pointerdown', wakeAudioOnFirstGesture);
window.addEventListener('keydown', wakeAudioOnFirstGesture);

btnBgmToggle.addEventListener('click', () => {
  const next = !soundEngine.bgmEnabled;
  soundEngine.setBgmEnabled(next);
  updateMenuButtonState(btnBgmToggle, next);
  showToast(next ? '已開啟背景音樂 (BGM)' : '已關閉背景音樂');
});

btnSfxToggle.addEventListener('click', () => {
  const next = !soundEngine.sfxEnabled;
  soundEngine.setSfxEnabled(next);
  updateMenuButtonState(btnSfxToggle, next);
  showToast(next ? '已開啟物理音效 (SFX)' : '已關閉物理音效');
});

// 3D 扭轉方向指引環開關
const btnHands = document.getElementById('btn-hands');
btnHands.addEventListener('click', () => {
  const nextState = !handDemo.enabled;
  handDemo.setEnabled(nextState);
  btnHands.classList.toggle('active', nextState);
  btnHands.setAttribute('aria-pressed', String(nextState));
  showToast(nextState ? '已開啟 3D 旋轉方向指引環' : '已關閉 3D 旋轉指引環');
});

// 自動旋轉、線框、重置視角
const btnAutoRotate = document.getElementById('btn-auto-rotate');
btnAutoRotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 2.2;
  updateMenuButtonState(btnAutoRotate, state.autoRotate);
});

const btnWireframe = document.getElementById('btn-wireframe');
btnWireframe.addEventListener('click', () => {
  pushHistory();
  state.wireframe = !state.wireframe;
  updateMenuButtonState(btnWireframe, state.wireframe);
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

// 匯出 / 匯入 JSON
document.getElementById('btn-export-json').addEventListener('click', () => {
  const payload = {
    app: 'Balloon Twisting 3D',
    version: 2,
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
      // 向下相容舊版單條格式
      if (Array.isArray(data.chainSegments) && !data.balloonChains) {
        data.balloonChains = [{
          color: data.selectedColor || '#34d399',
          origin: [-2.6, 1.15, 0],
          segments: data.chainSegments
        }];
      }
      if (!data || !Array.isArray(data.balloonChains) || data.balloonChains.length === 0) {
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
  updateMenuButtonState(btnAutoRotate, false);
  setCameraView([0.4, 2.3, 6.2], [0, 1.2, 0]);

  applySnapshot(JSON.stringify({
    mode: 'custom',
    activePresetId: 'dog',
    currentStepIndex: 0,
    selectedColor: '#34d399',
    selectedMaterial: 'latex',
    wireframe: false,
    balloonChains: [createDefaultChain('#34d399')],
    activeChainIndex: 0,
    activeSegIndex: 0,
    twistPercent: 50
  }));
  showToast('已一鍵刪除並重置全部設定');
});

// ============================================================================
// 拍照與錄影工作室 (含一鍵 360° 旋轉展示短片)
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
  if (willOpen) moreMenuPopover.classList.add('hidden');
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

function drawCompositeFrame(targetCtx, targetW, targetH) {
  const grad = targetCtx.createRadialGradient(
    targetW * 0.55, targetH * 0.4, 10,
    targetW * 0.5, targetH * 0.5, Math.max(targetW, targetH) * 0.75
  );
  grad.addColorStop(0, '#232a45');
  grad.addColorStop(0.55, '#141828');
  grad.addColorStop(1, '#0c0f1a');
  targetCtx.fillStyle = grad;
  targetCtx.fillRect(0, 0, targetW, targetH);

  renderer.render(scene, camera);
  const srcCanvas = renderer.domElement;
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let cropW = srcRatio > targetRatio ? srcH * targetRatio : srcW;
  let cropH = srcRatio > targetRatio ? srcH : srcW / targetRatio;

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

document.getElementById('btn-snapshot').addEventListener('click', () => {
  soundEngine.playShutter();
  const { w, h } = getTargetDimensions();
  const offCanvas = document.createElement('canvas');
  offCanvas.width = w;
  offCanvas.height = h;
  drawCompositeFrame(offCanvas.getContext('2d'), w, h);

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

let mediaRecorder = null;
let recordedChunks = [];
let recInterval = null;
let recSeconds = 0;
let recLoopId = null;
let auto360Timeout = null;

const btnRecordToggle = document.getElementById('btn-record-toggle');
const recordBtnText = document.getElementById('record-btn-text');
const recordStatus = document.getElementById('record-status');
const recordTimer = document.getElementById('record-timer');

function stopRecording() {
  clearTimeout(auto360Timeout);
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  cancelAnimationFrame(recLoopId);
  clearInterval(recInterval);
  btnRecordToggle.classList.remove('recording');
  recordBtnText.textContent = '開始錄影 (WebM)';
  recordStatus.classList.add('hidden');
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 2.2;
}

function startRecordingSession(is360 = false) {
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
    a.download = `balloon-twisting-${is360 ? '360-' : ''}${w}x${h}-${Date.now()}.webm`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已儲存 ${w}×${h} ${is360 ? '360° 展示' : ''}影片檔`);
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

  if (is360) {
    controls.autoRotate = true;
    controls.autoRotateSpeed = 16.5; // 約 3.6 秒轉完一圈
    showToast('正在自動環繞錄製 360° 展示短片...');
    auto360Timeout = setTimeout(() => {
      stopRecording();
    }, 3600);
  }
}

btnRecordToggle.addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    stopRecording();
  } else {
    startRecordingSession(false);
  }
});

document.getElementById('btn-record-360').addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') return;
  startRecordingSession(true);
});

// ============================================================================
// RWD 行動端面板收合 + 頂部防遮擋 + 主動畫迴圈
// ============================================================================
const controlPanel = document.getElementById('control-panel');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
btnTogglePanel.addEventListener('click', () => {
  const isCollapsed = controlPanel.classList.toggle('collapsed');
  btnTogglePanel.classList.toggle('active', !isCollapsed);
  btnTogglePanel.setAttribute('aria-expanded', String(!isCollapsed));
});

const appHeaderEl = document.querySelector('.app-header');
function syncPanelTopOffset() {
  if (window.innerWidth > 640 && appHeaderEl && controlPanel) {
    const rect = appHeaderEl.getBoundingClientRect();
    controlPanel.style.top = `${Math.round(rect.bottom + 12)}px`;
  } else if (controlPanel) {
    controlPanel.style.top = 'auto';
  }
}
if (typeof ResizeObserver !== 'undefined' && appHeaderEl) {
  new ResizeObserver(syncPanelTopOffset).observe(appHeaderEl);
}
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 640 ? 1.5 : 2));
  syncPanelTopOffset();
});

const clock = new THREE.Clock();

function enhancedAnimate() {
  requestAnimationFrame(enhancedAnimate);
  const dt = clock.getDelta();

  // 彈性縮放補間
  if (Math.abs(balloonRoot.scale.x - targetBounceScale) > 0.002) {
    balloonRoot.scale.lerp(new THREE.Vector3(1, 1, 1), 0.14);
  }

  // 經典範本新節段與雙手示範同步伸展補間
  if (animatedStepGroup && animatedStepGroup.length > 0) {
    let allDone = true;
    animatedStepGroup.forEach((m) => {
      if (m.scale.x < 0.995) {
        m.scale.lerp(new THREE.Vector3(1, 1, 1), 0.12);
        allDone = false;
      }
    });
    if (allDone) animatedStepGroup = null;
  }

  // 高壓緊繃震顫警告效果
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
syncPanelTopOffset();
renderCurrentScene(true, true);
initMascotDrag('mascot-widget');
enhancedAnimate();
