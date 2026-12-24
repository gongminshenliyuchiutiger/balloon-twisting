import * as THREE from 'three';

/**
 * 計算長條氣球目前的內部氣壓與橡膠應力百分比 (0 ~ 120)
 * 段數越多、節段過短、折角越極端或扭轉圈數越多，氣壓越接近 100% 爆裂臨界值
 */
export function calculateBalloonPressure(segments) {
  if (!segments || segments.length === 0) return 15;

  // 基礎充氣壓力
  let pressure = 15;

  // 每多一個扭結，內部空氣空間被壓縮
  const twistCount = segments.length - 1;
  pressure += twistCount * 11;

  segments.forEach((seg, idx) => {
    // 節段越短，局部壓力越集中
    if (seg.length < 0.75) {
      pressure += (0.75 - seg.length) * 26;
    }

    // 第一段以後的關節彎折與扭轉應力
    if (idx > 0) {
      const bendTotal = Math.abs(seg.pitch || 0) + Math.abs(seg.yaw || 0);
      if (bendTotal > 90) {
        pressure += (bendTotal - 90) * 0.14;
      }
      const rollAbs = Math.abs(seg.roll || 0);
      if (rollAbs > 90) {
        pressure += (rollAbs - 90) * 0.12;
      }
    }
  });

  return Math.round(Math.min(120, pressure));
}

/**
 * 高效能氣球爆裂物理粒子系統 (使用單一 InstancedMesh，僅佔 1 次 Draw Call)
 */
export class BurstParticleSystem {
  constructor(scene, count = 48) {
    this.scene = scene;
    this.count = count;
    this.active = false;
    this.elapsed = 0;

    // 三角形橡膠碎片幾何
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.12);
    shape.lineTo(-0.09, -0.08);
    shape.lineTo(0.1, -0.05);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    this.mat = new THREE.MeshStandardMaterial({
      color: '#ff3b82',
      roughness: 0.3,
      metalness: 0.1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1
    });

    this.instancedMesh = new THREE.InstancedMesh(geo, this.mat, this.count);
    this.instancedMesh.visible = false;
    this.instancedMesh.castShadow = true;
    this.scene.add(this.instancedMesh);

    // 衝擊波圓環
    const ringGeo = new THREE.RingGeometry(0.15, 0.28, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    this.shockwave = new THREE.Mesh(ringGeo, this.ringMat);
    this.shockwave.visible = false;
    this.scene.add(this.shockwave);

    this.particles = [];
    this.dummy = new THREE.Object3D();
    for (let i = 0; i < this.count; i++) {
      this.particles.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1
      });
    }
  }

  trigger(origin = new THREE.Vector3(0, 1.2, 0), hexColor = '#ff3b82') {
    this.active = true;
    this.elapsed = 0;
    this.mat.color.set(hexColor);
    this.mat.opacity = 1;
    this.instancedMesh.visible = true;

    this.shockwave.visible = true;
    this.shockwave.position.copy(origin);
    this.shockwave.scale.set(1, 1, 1);
    this.ringMat.opacity = 0.9;

    for (let i = 0; i < this.count; i++) {
      const p = this.particles[i];
      p.pos.copy(origin).add(new THREE.Vector3(
        (Math.random() - 0.5) * 1.6,
        (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.6
      ));

      const theta = Math.random() * Math.PI * 2;
      const speed = 2.8 + Math.random() * 5.2;
      p.vel.set(
        Math.cos(theta) * speed,
        1.8 + Math.random() * 4.5,
        Math.sin(theta) * speed
      );

      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      p.scale = 0.7 + Math.random() * 0.9;
    }
  }

  update(dt) {
    if (!this.active) return;

    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;

    // 更新衝擊波
    if (this.shockwave.visible) {
      const s = 1 + this.elapsed * 16;
      this.shockwave.scale.set(s, 1, s);
      this.ringMat.opacity = Math.max(0, 0.9 - this.elapsed * 2.6);
      if (this.ringMat.opacity <= 0) this.shockwave.visible = false;
    }

    const gravity = -14.5;
    const floorY = -0.52;

    for (let i = 0; i < this.count; i++) {
      const p = this.particles[i];
      p.vel.y += gravity * clampedDt;
      p.vel.multiplyScalar(0.985); // 空氣阻力

      p.pos.addScaledVector(p.vel, clampedDt);

      // 地板反彈
      if (p.pos.y < floorY) {
        p.pos.y = floorY;
        p.vel.y *= -0.45;
        p.vel.x *= 0.75;
        p.vel.z *= 0.75;
      }

      p.rot.x += p.rotVel.x * clampedDt;
      p.rot.y += p.rotVel.y * clampedDt;
      p.rot.z += p.rotVel.z * clampedDt;

      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.instancedMesh.instanceMatrix.needsUpdate = true;

    // 2.2 秒後逐漸淡出
    if (this.elapsed > 1.8) {
      this.mat.opacity = Math.max(0, 1 - (this.elapsed - 1.8) * 1.4);
      if (this.mat.opacity <= 0) {
        this.active = false;
        this.instancedMesh.visible = false;
      }
    }
  }
}
