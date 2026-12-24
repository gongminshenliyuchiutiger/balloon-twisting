import * as THREE from 'three';

/**
 * 建立一隻立體擬真的 3D 手部模型 (含手掌、大拇指、四指抓握姿勢與袖口)
 * @param {'left'|'right'} side
 */
function createHandMesh(side = 'right') {
  const handGroup = new THREE.Group();
  const mirror = side === 'left' ? -1 : 1;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: '#fcd5b5',
    roughness: 0.45,
    metalness: 0.02,
    sheen: 0.4,
    sheenColor: new THREE.Color('#ffedd5')
  });

  const cuffMat = new THREE.MeshStandardMaterial({
    color: side === 'left' ? '#38bdf8' : '#ff4d8d',
    roughness: 0.5,
    metalness: 0.1
  });

  // 手腕與袖口
  const cuffGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.22, 16);
  cuffGeo.rotateZ(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, cuffMat);
  cuff.position.set(mirror * 0.38, 0, 0);
  cuff.castShadow = true;
  handGroup.add(cuff);

  // 手掌本體
  const palmGeo = new THREE.BoxGeometry(0.32, 0.26, 0.14);
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(mirror * 0.16, 0, 0);
  palm.castShadow = true;
  handGroup.add(palm);

  // 圓潤手掌邊緣
  const palmCapGeo = new THREE.CapsuleGeometry(0.08, 0.2, 8, 14);
  palmCapGeo.rotateX(Math.PI / 2);
  const palmCap = new THREE.Mesh(palmCapGeo, skinMat);
  palmCap.position.set(mirror * 0.03, 0, 0);
  handGroup.add(palmCap);

  // 四根彎曲抓握的手指 (朝向氣球捏合)
  const fingersPivot = new THREE.Group();
  fingersPivot.position.set(mirror * 0.02, 0.08, 0);
  const fingerOffsets = [-0.08, -0.025, 0.03, 0.085];

  fingerOffsets.forEach((zOff, i) => {
    const fLen = i === 1 || i === 2 ? 0.18 : 0.15;
    const fGeo = new THREE.CapsuleGeometry(0.032, fLen, 6, 10);
    fGeo.rotateZ(mirror * (Math.PI / 2.6));
    const fMesh = new THREE.Mesh(fGeo, skinMat);
    fMesh.position.set(-mirror * 0.1, 0.04, zOff);
    fMesh.castShadow = true;
    fingersPivot.add(fMesh);
  });
  handGroup.add(fingersPivot);

  // 大拇指 (對向捏住氣球)
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(mirror * 0.04, -0.08, 0.06);
  const thumbGeo = new THREE.CapsuleGeometry(0.036, 0.14, 6, 10);
  thumbGeo.rotateZ(mirror * (-Math.PI / 3.2));
  const thumbMesh = new THREE.Mesh(thumbGeo, skinMat);
  thumbMesh.position.set(-mirror * 0.08, -0.02, 0);
  thumbMesh.castShadow = true;
  thumbPivot.add(thumbMesh);
  handGroup.add(thumbPivot);

  handGroup.userData = { fingersPivot, thumbPivot, mirror };
  return handGroup;
}

/**
 * 建立發光的 3D 旋轉方向箭頭環 (標示雙手扭轉方向)
 */
function createTwistGuideRing() {
  const ringGroup = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide
  });

  // 270 度弧形軌道
  const arcGeo = new THREE.TorusGeometry(0.46, 0.026, 10, 32, Math.PI * 1.5);
  arcGeo.rotateY(Math.PI / 2);
  const arc = new THREE.Mesh(arcGeo, mat);
  ringGroup.add(arc);

  // 箭頭錐體
  const coneGeo = new THREE.ConeGeometry(0.075, 0.18, 14);
  const cone = new THREE.Mesh(coneGeo, mat);
  cone.position.set(0, 0.46, 0);
  cone.rotation.x = Math.PI / 2;
  ringGroup.add(cone);

  ringGroup.visible = false;
  return ringGroup;
}

/**
 * 3D 雙手教學示範控制器
 * 負責在「經典範本步驟切換」與「自由扭轉」時，演出真實雙手抓握與旋轉氣球的動畫
 */
export class HandDemoController {
  constructor(scene) {
    this.scene = scene;
    this.enabled = true;

    this.root = new THREE.Group();
    this.leftHand = createHandMesh('left');
    this.rightHand = createHandMesh('right');
    this.guideRing = createTwistGuideRing();

    // 鎖結脈衝光圈 (標示兩顆氣泡捏在一起鎖結的關鍵位置)
    const lockGeo = new THREE.RingGeometry(0.22, 0.34, 32);
    lockGeo.rotateY(Math.PI / 2);
    this.lockPulseMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    this.lockPulseRing = new THREE.Mesh(lockGeo, this.lockPulseMat);
    this.lockPulseRing.visible = false;

    this.root.add(this.leftHand, this.rightHand, this.guideRing, this.lockPulseRing);
    this.root.visible = false;
    this.scene.add(this.root);

    // 動畫狀態
    this.isPlaying = false;
    this.elapsed = 0;
    this.duration = 1.65;
    this.actionType = 'twist'; // 'twist' | 'fold' | 'inflate'
    this.centerPos = new THREE.Vector3(0, 1.3, 0);
    this.axisDir = new THREE.Vector3(1, 0, 0);
    this.quatAlign = new THREE.Quaternion();
  }

  setEnabled(val) {
    this.enabled = val;
    if (!val) {
      this.stop();
    }
  }

  stop() {
    this.isPlaying = false;
    this.root.visible = false;
    this.guideRing.visible = false;
  }

  /**
   * 觸發一次擬真雙手操作教學動畫
   * @param {THREE.Vector3} centerPos 扭轉或折疊的核心位置
   * @param {THREE.Vector3} axisDir 氣球軸線方向
   * @param {'twist'|'fold'|'inflate'} actionType 動作類型
   */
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

    // 將示範群組對齊氣球軸線 (+X 對齊 axisDir)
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

    // 階段 1 (0 ~ 0.22): 雙手靠近抓握
    // 階段 2 (0.22 ~ 0.78): 實際扭轉 / 折疊動作
    // 階段 3 (0.78 ~ 1.0): 鬆開退回兩側
    let grip = 1;
    let spread = 0.42;
    let twistAngle = 0;
    let foldAngle = 0;

    if (t < 0.22) {
      const p = t / 0.22;
      const ease = 1 - Math.pow(1 - p, 3);
      spread = 1.4 - ease * 0.98;
      grip = ease;
      this.root.scale.setScalar(0.85 + 0.15 * ease);
    } else if (t < 0.78) {
      const p = (t - 0.22) / 0.56;
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      spread = 0.42;
      grip = 1;

      if (this.actionType === 'twist') {
        // 右手繞著氣球軸線真實旋轉 2.5 圈 (5π)
        twistAngle = ease * Math.PI * 3.5;
      } else if (this.actionType === 'fold') {
        // 雙手同時向內對折彎曲
        foldAngle = Math.sin(ease * Math.PI) * 0.85;
      } else if (this.actionType === 'inflate') {
        // 充氣拉開手勢
        spread = 0.42 + ease * 1.1;
      }
    } else {
      const p = (t - 0.78) / 0.22;
      const ease = p * p;
      spread = 0.42 + ease * 1.1;
      grip = 1 - ease;
      if (this.actionType === 'twist') {
        twistAngle = Math.PI * 3.5;
      }
      this.root.scale.setScalar(1 - 0.25 * ease);
    }

    // 更新左手位置與微幅穩定姿態
    this.leftHand.position.set(-spread, 0, 0);
    this.leftHand.rotation.set(0, 0, -foldAngle * 0.5);

    // 更新右手位置與實際旋轉扭轉動作
    this.rightHand.position.set(spread, 0, 0);
    this.rightHand.rotation.set(twistAngle, 0, foldAngle * 0.5);

    // 同步手指捏合動作
    [this.leftHand, this.rightHand].forEach((hand) => {
      const { fingersPivot, thumbPivot, mirror } = hand.userData;
      fingersPivot.rotation.z = mirror * (0.25 * (1 - grip));
      thumbPivot.rotation.z = mirror * (-0.25 * (1 - grip));
    });

    // 旋轉方向指示環跟著同步轉動
    if (this.guideRing.visible) {
      this.guideRing.rotation.x = twistAngle;
    }

    // 鎖結脈衝光圈呼吸擴散效果
    if (this.lockPulseRing.visible) {
      const pulse = 1 + Math.sin(t * Math.PI * 6) * 0.35;
      this.lockPulseRing.scale.setScalar(pulse);
      this.lockPulseMat.opacity = 0.45 + 0.5 * Math.abs(Math.cos(t * Math.PI * 4));
    }

    if (t >= 1) {
      this.stop();
    }
  }
}
