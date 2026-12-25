import * as THREE from 'three';

/**
 * 建立發光的 3D 旋轉方向箭頭環 (標示氣球扭轉方向與位置)
 */
function createTwistGuideRing() {
  const ringGroup = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide
  });

  // 270 度弧形軌道
  const arcGeo = new THREE.TorusGeometry(0.42, 0.024, 12, 36, Math.PI * 1.5);
  arcGeo.rotateY(Math.PI / 2);
  const arc = new THREE.Mesh(arcGeo, mat);
  ringGroup.add(arc);

  // 箭頭錐體
  const coneGeo = new THREE.ConeGeometry(0.07, 0.16, 16);
  const cone = new THREE.Mesh(coneGeo, mat);
  cone.position.set(0, 0.42, 0);
  cone.rotation.x = Math.PI / 2;
  ringGroup.add(cone);

  ringGroup.visible = false;
  return ringGroup;
}

/**
 * 3D 扭轉方向與鎖結視覺指引控制器 (無手部模型，純淨聚焦氣球與旋轉指示環)
 */
export class HandDemoController {
  constructor(scene) {
    this.scene = scene;
    this.enabled = true;

    this.root = new THREE.Group();
    this.guideRing = createTwistGuideRing();

    // 鎖結脈衝光圈 (標示兩顆氣泡捏在一起鎖結的關鍵位置)
    const lockGeo = new THREE.RingGeometry(0.24, 0.36, 36);
    lockGeo.rotateY(Math.PI / 2);
    this.lockPulseMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    this.lockPulseRing = new THREE.Mesh(lockGeo, this.lockPulseMat);
    this.lockPulseRing.visible = false;

    this.root.add(this.guideRing, this.lockPulseRing);
    this.root.visible = false;
    this.scene.add(this.root);

    this.isPlaying = false;
    this.elapsed = 0;
    this.duration = 1.6;
    this.actionType = 'twist';
    this.centerPos = new THREE.Vector3(0, 1.3, 0);
    this.axisDir = new THREE.Vector3(1, 0, 0);
    this.quatAlign = new THREE.Quaternion();
  }

  setEnabled(val) {
    this.enabled = val;
    if (!val) this.stop();
  }

  stop() {
    this.isPlaying = false;
    this.root.visible = false;
    this.guideRing.visible = false;
    this.lockPulseRing.visible = false;
  }

  playDemo(centerPos, axisDir = new THREE.Vector3(1, 0, 0), actionType = 'twist') {
    if (!this.enabled) return;

    this.centerPos.copy(centerPos);
    this.axisDir.copy(axisDir).normalize();
    this.actionType = actionType;
    this.elapsed = 0;
    this.isPlaying = true;
    this.root.visible = true;
    this.guideRing.visible = actionType === 'twist';
    this.lockPulseRing.visible = actionType === 'fold';

    this.root.position.copy(this.centerPos);
    this.quatAlign.setFromUnitVectors(new THREE.Vector3(1, 0, 0), this.axisDir);
    this.root.quaternion.copy(this.quatAlign);
    this.guideRing.position.set(0, 0, 0);
  }

  update(dt) {
    if (!this.isPlaying || !this.enabled) return;

    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;
    const t = Math.min(1, this.elapsed / this.duration);

    if (this.guideRing.visible) {
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.guideRing.rotation.x = ease * Math.PI * 3.5;
      this.root.scale.setScalar(t > 0.8 ? 1 - (t - 0.8) * 1.5 : 1);
    }

    if (this.lockPulseRing.visible) {
      const pulse = 1 + Math.sin(t * Math.PI * 6) * 0.32;
      this.lockPulseRing.scale.setScalar(pulse);
      this.lockPulseMat.opacity = 0.45 + 0.5 * Math.abs(Math.cos(t * Math.PI * 4));
    }

    if (t >= 1) {
      this.stop();
    }
  }
}
