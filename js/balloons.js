import * as THREE from 'three';

/**
 * 預設繽紛氣球色票
 */
export const BALLOON_COLORS = [
  { name: '櫻桃粉', hex: '#ff3b82' },
  { name: '晴空藍', hex: '#38bdf8' },
  { name: '萊姆黃', hex: '#facc15' },
  { name: '薰衣草紫', hex: '#a855f7' },
  { name: '薄荷綠', hex: '#34d399' },
  { name: '珊瑚橘', hex: '#fb923c' },
  { name: '珍珠白', hex: '#f8fafc' },
  { name: '寶石紅', hex: '#ef4444' }
];

/**
 * 依據色彩與材質類型建立 Three.js 物理材質
 */
export function createBalloonMaterial(hexColor, materialType = 'latex', wireframe = false) {
  const color = new THREE.Color(hexColor);

  if (materialType === 'metallic') {
    return new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      wireframe
    });
  }

  if (materialType === 'crystal') {
    return new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.05,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.72,
      ior: 1.45,
      wireframe
    });
  }

  // 預設亮面乳膠 (Latex)
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.02,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    sheen: 0.25,
    sheenColor: new THREE.Color('#ffffff'),
    wireframe
  });
}

/**
 * 在兩點之間建立一節逼真的 3D 氣球節段（含膠囊本體與兩端扭結）
 */
export function createBalloonSegmentMesh(p1Arr, p2Arr, radius = 0.28, material, isHighlighted = false) {
  const group = new THREE.Group();
  const p1 = new THREE.Vector3(...p1Arr);
  const p2 = new THREE.Vector3(...p2Arr);
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const totalLen = dir.length();

  if (totalLen < 0.001) return group;

  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const bodyLen = Math.max(0.02, totalLen - radius * 1.45);

  // 氣球膠囊本體
  const capsuleGeo = new THREE.CapsuleGeometry(radius, bodyLen, 16, 28);
  const mat = isHighlighted
    ? material.clone()
    : material;

  if (isHighlighted && !mat.wireframe) {
    mat.emissive = new THREE.Color('#ffffff');
    mat.emissiveIntensity = 0.18;
  }

  const capsuleMesh = new THREE.Mesh(capsuleGeo, mat);
  capsuleMesh.castShadow = true;
  capsuleMesh.receiveShadow = true;

  // 旋轉對齊 p1 -> p2
  const up = new THREE.Vector3(0, 1, 0);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
  capsuleMesh.quaternion.copy(quaternion);
  capsuleMesh.position.copy(mid);
  group.add(capsuleMesh);

  // 兩端小扭結節點 (模擬氣球扭轉處的收束感)
  const knotGeo = new THREE.SphereGeometry(radius * 0.34, 14, 14);
  const knot1 = new THREE.Mesh(knotGeo, mat);
  knot1.position.copy(p1);
  knot1.castShadow = true;

  const knot2 = new THREE.Mesh(knotGeo, mat);
  knot2.position.copy(p2);
  knot2.castShadow = true;

  group.add(knot1, knot2);
  return group;
}

/**
 * 建立弧形氣球環（用於花瓣、寶劍護手、愛心）
 */
export function createBalloonLoopMesh(centerArr, normalArr, loopRadius, tubeRadius, material, isHighlighted = false) {
  const torusGeo = new THREE.TorusGeometry(loopRadius, tubeRadius, 20, 42);
  const mat = isHighlighted ? material.clone() : material;
  if (isHighlighted && !mat.wireframe) {
    mat.emissive = new THREE.Color('#ffffff');
    mat.emissiveIntensity = 0.18;
  }
  const mesh = new THREE.Mesh(torusGeo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(...centerArr);

  const zAxis = new THREE.Vector3(0, 0, 1);
  const targetNormal = new THREE.Vector3(...normalArr).normalize();
  mesh.quaternion.setFromUnitVectors(zAxis, targetNormal);
  return mesh;
}

/**
 * 6 款經典氣球造型範本資料庫
 * 每個範本包含步驟說明與對應的 3D 節段清單
 */
export const BALLOON_PRESETS = [
  {
    id: 'dog',
    name: '經典貴賓狗',
    icon: 'fa-dog',
    balloonCount: 1,
    balloonNote: '1 條綠色氣球即可完成',
    defaultColor: '#34d399',
    steps: [
      {
        title: '1. 充氣預留尾巴',
        desc: '【第 1 條氣球】充氣至尾端留約 10 公分不充氣，左手握住吹嘴端，右手將氣球拉直準備扭轉。',
        segments: [
          { type: 'seg', p1: [-2.8, 1.2, 0], p2: [2.8, 1.2, 0], r: 0.25 }
        ]
      },
      {
        title: '2. 折出鼻子與雙耳',
        desc: '左手捏住吹嘴下方約 5 公分處，右手順時針轉 3 圈做出鼻子；接著再連轉兩顆等長氣泡作為雙耳。',
        segments: [
          { type: 'seg', p1: [-2.3, 1.7, 0], p2: [-1.4, 1.7, 0], r: 0.26 },
          { type: 'seg', p1: [-1.4, 1.7, 0], p2: [-1.2, 2.55, 0.22], r: 0.25 },
          { type: 'seg', p1: [-1.2, 2.55, 0.22], p2: [-1.2, 2.55, -0.22], r: 0.25 },
          { type: 'seg', p1: [-1.2, 2.55, -0.22], p2: [-1.4, 1.7, 0], r: 0.25 }
        ]
      },
      {
        title: '3. 鎖結固定頭部',
        desc: '將第 2、3 顆耳朵氣泡對折並一起扭轉三圈（鎖結 Lock Twist），完成可愛的貴賓狗頭部。',
        segments: [
          { type: 'seg', p1: [-2.25, 1.65, 0], p2: [-1.35, 1.65, 0], r: 0.27 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, 0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, -0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.35, 0.85, 0], r: 0.25 }
        ]
      },
      {
        title: '4. 折出前腳與鎖結',
        desc: '扭出一小段脖子後，再扭出兩顆等長的氣泡對折鎖結，形成貴賓狗的前腳。',
        segments: [
          { type: 'seg', p1: [-2.25, 1.65, 0], p2: [-1.35, 1.65, 0], r: 0.27 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, 0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, -0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.35, 0.85, 0], r: 0.25 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [-1.55, -0.3, 0.3], r: 0.24 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [-1.55, -0.3, -0.3], r: 0.24 }
        ]
      },
      {
        title: '5. 延伸身體軀幹',
        desc: '往後扭出約 10 公分的身體主幹，比例保持與前腳相當，讓整體站姿更穩固。',
        segments: [
          { type: 'seg', p1: [-2.25, 1.65, 0], p2: [-1.35, 1.65, 0], r: 0.27 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, 0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, -0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.35, 0.85, 0], r: 0.25 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [-1.55, -0.3, 0.3], r: 0.24 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [-1.55, -0.3, -0.3], r: 0.24 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [0.4, 0.85, 0], r: 0.27 }
        ]
      },
      {
        title: '6. 完成後腳與蓬鬆尾巴',
        desc: '重複前腳的折法做出後腳鎖結，最後將尾端空氣擠向末端形成蓬鬆球狀尾巴，貴賓狗大功告成！',
        segments: [
          { type: 'seg', p1: [-2.25, 1.65, 0], p2: [-1.35, 1.65, 0], r: 0.27 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, 0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, -0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.35, 0.85, 0], r: 0.25 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [-1.55, -0.3, 0.3], r: 0.24 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [-1.55, -0.3, -0.3], r: 0.24 },
          { type: 'seg', p1: [-1.35, 0.85, 0], p2: [0.4, 0.85, 0], r: 0.27 },
          { type: 'seg', p1: [0.4, 0.85, 0], p2: [0.6, -0.3, 0.3], r: 0.24 },
          { type: 'seg', p1: [0.4, 0.85, 0], p2: [0.6, -0.3, -0.3], r: 0.24 },
          { type: 'seg', p1: [0.4, 0.85, 0], p2: [1.35, 1.55, 0], r: 0.22 },
          { type: 'seg', p1: [1.35, 1.55, 0], p2: [1.65, 1.85, 0], r: 0.32 }
        ]
      }
    ]
  },
  {
    id: 'bear',
    name: '可愛小熊',
    icon: 'fa-paw',
    balloonCount: 1,
    balloonNote: '1 條綠色氣球即可完成',
    defaultColor: '#34d399',
    steps: [
      {
        title: '1. 折出小熊雙頰與鼻子',
        desc: '【第 1 條氣球】左手捏住吹嘴扭出一顆小圓球當鼻子，右手再左右各扭一顆飽滿氣泡並對折鎖成臉頰。',
        segments: [
          { type: 'seg', p1: [0, 1.9, 0.65], p2: [0, 1.9, 0.15], r: 0.26 },
          { type: 'seg', p1: [-0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'seg', p1: [0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 }
        ]
      },
      {
        title: '2. 加上圓形熊耳結',
        desc: '在頭頂兩側做出「熊耳結 (Pinch Twist)」，讓小熊耳朵立體俏皮。',
        segments: [
          { type: 'seg', p1: [0, 1.9, 0.65], p2: [0, 1.9, 0.15], r: 0.26 },
          { type: 'seg', p1: [-0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'seg', p1: [0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'loop', center: [-0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 },
          { type: 'loop', center: [0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 }
        ]
      },
      {
        title: '3. 折出小熊雙手',
        desc: '往下扭出短脖子，接著左右對折鎖出圓潤的短手臂。',
        segments: [
          { type: 'seg', p1: [0, 1.9, 0.65], p2: [0, 1.9, 0.15], r: 0.26 },
          { type: 'seg', p1: [-0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'seg', p1: [0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'loop', center: [-0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 },
          { type: 'loop', center: [0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 },
          { type: 'seg', p1: [0, 1.65, 0], p2: [0, 1.15, 0], r: 0.26 },
          { type: 'seg', p1: [0, 1.15, 0], p2: [-0.95, 0.9, 0.2], r: 0.24 },
          { type: 'seg', p1: [0, 1.15, 0], p2: [0.95, 0.9, 0.2], r: 0.24 }
        ]
      },
      {
        title: '4. 圓肚與坐姿雙腳',
        desc: '扭出飽滿的圓肚軀幹，最後在底部鎖出兩隻往前伸的坐姿小腳，可愛小熊完成！',
        segments: [
          { type: 'seg', p1: [0, 1.9, 0.65], p2: [0, 1.9, 0.15], r: 0.26 },
          { type: 'seg', p1: [-0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'seg', p1: [0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'loop', center: [-0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 },
          { type: 'loop', center: [0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 },
          { type: 'seg', p1: [0, 1.65, 0], p2: [0, 1.15, 0], r: 0.26 },
          { type: 'seg', p1: [0, 1.15, 0], p2: [-0.95, 0.9, 0.2], r: 0.24 },
          { type: 'seg', p1: [0, 1.15, 0], p2: [0.95, 0.9, 0.2], r: 0.24 },
          { type: 'seg', p1: [0, 1.15, 0], p2: [0, 0.15, 0], r: 0.34 },
          { type: 'seg', p1: [0, 0.15, 0], p2: [-0.55, -0.25, 0.75], r: 0.26 },
          { type: 'seg', p1: [0, 0.15, 0], p2: [0.55, -0.25, 0.75], r: 0.26 }
        ]
      }
    ]
  },
  {
    id: 'giraffe',
    name: '長頸鹿',
    icon: 'fa-crown',
    balloonCount: 1,
    balloonNote: '1 條綠色氣球即可完成',
    defaultColor: '#34d399',
    steps: [
      {
        title: '1. 頭部與小鹿角',
        desc: '【第 1 條氣球】左手固定鼻子段，右手連扭兩顆小氣泡並一起轉 3 圈鎖成可愛小鹿角。',
        segments: [
          { type: 'seg', p1: [-1.8, 3.0, 0], p2: [-1.0, 3.0, 0], r: 0.25 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, 0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, -0.22], r: 0.2 }
        ]
      },
      {
        title: '2. 超長優雅脖子',
        desc: '垂直向上延伸出長頸鹿招牌的修長頸部，約佔整條氣球三分之一長度。',
        segments: [
          { type: 'seg', p1: [-1.8, 3.0, 0], p2: [-1.0, 3.0, 0], r: 0.25 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, 0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, -0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.85, 0.9, 0], r: 0.24 }
        ]
      },
      {
        title: '3. 修長前腳與短身體',
        desc: '在脖子下方鎖出修長前腳，並扭出一段短小緊湊的身體。',
        segments: [
          { type: 'seg', p1: [-1.8, 3.0, 0], p2: [-1.0, 3.0, 0], r: 0.25 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, 0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, -0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.85, 0.9, 0], r: 0.24 },
          { type: 'seg', p1: [-0.85, 0.9, 0], p2: [-1.0, -0.45, 0.28], r: 0.22 },
          { type: 'seg', p1: [-0.85, 0.9, 0], p2: [-1.0, -0.45, -0.28], r: 0.22 },
          { type: 'seg', p1: [-0.85, 0.9, 0], p2: [0.35, 0.9, 0], r: 0.25 }
        ]
      },
      {
        title: '4. 修長後腳與小尾巴',
        desc: '折出與前腳等長的後腳並鎖結，最後留下細長可愛的小尾巴即完成！',
        segments: [
          { type: 'seg', p1: [-1.8, 3.0, 0], p2: [-1.0, 3.0, 0], r: 0.25 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, 0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, -0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.85, 0.9, 0], r: 0.24 },
          { type: 'seg', p1: [-0.85, 0.9, 0], p2: [-1.0, -0.45, 0.28], r: 0.22 },
          { type: 'seg', p1: [-0.85, 0.9, 0], p2: [-1.0, -0.45, -0.28], r: 0.22 },
          { type: 'seg', p1: [-0.85, 0.9, 0], p2: [0.35, 0.9, 0], r: 0.25 },
          { type: 'seg', p1: [0.35, 0.9, 0], p2: [0.5, -0.45, 0.28], r: 0.22 },
          { type: 'seg', p1: [0.35, 0.9, 0], p2: [0.5, -0.45, -0.28], r: 0.22 },
          { type: 'seg', p1: [0.35, 0.9, 0], p2: [0.95, 1.35, 0], r: 0.18 }
        ]
      }
    ]
  },
  {
    id: 'sword',
    name: '海盜寶劍',
    icon: 'fa-shield-halved',
    balloonCount: 1,
    balloonNote: '1 條綠色氣球即可完成',
    defaultColor: '#34d399',
    steps: [
      {
        title: '1. 幾乎全滿充氣',
        desc: '【第 1 條氣球】充氣至尾端僅留 2 公分，雙手輕揉氣球使氣壓均勻，準備折出筆直劍身。',
        segments: [
          { type: 'seg', p1: [0, 0.6, 0], p2: [0, 3.4, 0], r: 0.25 }
        ]
      },
      {
        title: '2. 折出兩道護手環',
        desc: '在距離劍柄處連續折出兩個對稱的圓環（Loop Twist），形成霸氣的雙側護手。',
        segments: [
          { type: 'seg', p1: [0, 0.6, 0], p2: [0, 3.4, 0], r: 0.25 },
          { type: 'loop', center: [-0.58, 0.55, 0], normal: [0, 0, 1], loopR: 0.45, tubeR: 0.2 },
          { type: 'loop', center: [0.58, 0.55, 0], normal: [0, 0, 1], loopR: 0.45, tubeR: 0.2 }
        ]
      },
      {
        title: '3. 鎖定劍柄完成',
        desc: '將劍身與護手環交叉穿過固定，下方預留握把位置，經典海盜寶劍完成！',
        segments: [
          { type: 'seg', p1: [0, 0.55, 0], p2: [0, 3.45, 0], r: 0.25 },
          { type: 'loop', center: [-0.58, 0.55, 0], normal: [0, 0, 1], loopR: 0.45, tubeR: 0.2 },
          { type: 'loop', center: [0.58, 0.55, 0], normal: [0, 0, 1], loopR: 0.45, tubeR: 0.2 },
          { type: 'seg', p1: [0, 0.55, 0], p2: [0, -0.45, 0], r: 0.26 }
        ]
      }
    ]
  },
  {
    id: 'flower',
    name: '五瓣花朵',
    icon: 'fa-fan',
    balloonCount: 3,
    balloonNote: '需 3 條氣球：主色花瓣 ＋ 黃色花心 ＋ 綠色花莖',
    defaultColor: '#a855f7',
    steps: [
      {
        title: '1. 折出第一與第二花瓣',
        desc: '【第 1 條氣球（紫色）】首尾打結成大圓環後對分捏住，右手順時針轉 3 圈鎖出對稱兩片花瓣。',
        segments: [
          { type: 'loop', center: [0, 2.35, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 }
        ]
      },
      {
        title: '2. 完成五瓣花冠',
        desc: '均勻分配氣球長度，折出五片大小一致的飽滿花瓣並集中鎖在中心。',
        segments: [
          { type: 'loop', center: [0, 2.35, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.42, 1.05, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [-0.42, 1.05, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [-0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 }
        ]
      },
      {
        title: '3. 搭配第 2 條花心與第 3 條花莖',
        desc: '【需第 2 條黃色氣球 ＋ 第 3 條綠色氣球】黃色氣球頂端扭一顆圓球穿過花心卡住；再取綠色氣球接續折出雙葉片花莖即完成！',
        segments: [
          { type: 'loop', center: [0, 2.35, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.42, 1.05, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [-0.42, 1.05, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [-0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'seg', p1: [0, 1.68, -0.18], p2: [0, 1.68, 0.28], r: 0.34, colorOverride: '#facc15' },
          { type: 'seg', p1: [0, 1.68, -0.1], p2: [0, -0.5, -0.1], r: 0.22, colorOverride: '#34d399' },
          { type: 'loop', center: [-0.52, 0.35, -0.1], normal: [0, 0, 1], loopR: 0.4, tubeR: 0.16, colorOverride: '#34d399' },
          { type: 'loop', center: [0.52, 0.35, -0.1], normal: [0, 0, 1], loopR: 0.4, tubeR: 0.16, colorOverride: '#34d399' }
        ]
      }
    ]
  },
  {
    id: 'heart',
    name: '立體愛心',
    icon: 'fa-heart',
    balloonCount: 1,
    balloonNote: '1 條綠色氣球即可完成',
    defaultColor: '#34d399',
    steps: [
      {
        title: '1. 塑造心型左右雙弧',
        desc: '【第 1 條氣球】首尾打結成大圈，雙手輕揉彎折出柔和弧線，於中央頂端下壓捏出愛心凹槽。',
        segments: [
          { type: 'seg', p1: [0, -0.25, 0], p2: [-1.15, 1.05, 0], r: 0.26 },
          { type: 'seg', p1: [-1.15, 1.05, 0], p2: [-0.75, 2.05, 0], r: 0.26 },
          { type: 'seg', p1: [-0.75, 2.05, 0], p2: [0, 1.5, 0], r: 0.26 }
        ]
      },
      {
        title: '2. 對稱完成愛心造型',
        desc: '將另一側彎折出對稱心型弧度並於底部尖端捏合，浪漫立體愛心完成！',
        segments: [
          { type: 'seg', p1: [0, -0.25, 0], p2: [-1.15, 1.05, 0], r: 0.26 },
          { type: 'seg', p1: [-1.15, 1.05, 0], p2: [-0.75, 2.05, 0], r: 0.26 },
          { type: 'seg', p1: [-0.75, 2.05, 0], p2: [0, 1.5, 0], r: 0.26 },
          { type: 'seg', p1: [0, 1.5, 0], p2: [0.75, 2.05, 0], r: 0.26 },
          { type: 'seg', p1: [0.75, 2.05, 0], p2: [1.15, 1.05, 0], r: 0.26 },
          { type: 'seg', p1: [1.15, 1.05, 0], p2: [0, -0.25, 0], r: 0.26 }
        ]
      }
    ]
  }
];

/**
 * 依據節段鏈 (Chain) 建立可即時折疊旋轉的 3D 長條氣球
 * 採用巢狀 Group (前向運動學)，調整任一關節角度會帶動後續所有節段連動旋轉
 */
export function buildInteractiveBalloonChain(
  segments,
  activeIndex,
  twistPercent,
  hexColor,
  materialType,
  wireframe = false,
  chainIndex = 0,
  isActiveChain = true,
  originArr = [-2.6, 1.15, 0]
) {
  const rootGroup = new THREE.Group();
  const baseMat = createBalloonMaterial(hexColor, materialType, wireframe);
  const clickableMeshes = [];
  let dragHandleMesh = null;

  // 該條長條氣球的起始位置
  const startOrigin = new THREE.Group();
  startOrigin.position.set(...originArr);
  rootGroup.add(startOrigin);

  let currentParent = startOrigin;

  segments.forEach((seg, idx) => {
    const isSelected = isActiveChain && idx === activeIndex;
    const jointGroup = new THREE.Group();

    // 套用該節相對於上一節的彎折與軸向扭轉 (Pitch: Z軸上下折, Yaw: Y軸左右折, Roll: X軸扭轉)
    const euler = new THREE.Euler(
      THREE.MathUtils.degToRad(seg.roll || 0),
      THREE.MathUtils.degToRad(seg.yaw || 0),
      THREE.MathUtils.degToRad(seg.pitch || 0),
      'YZX'
    );
    jointGroup.quaternion.setFromEuler(euler);
    currentParent.add(jointGroup);

    const len = seg.length;
    const r = seg.radius || 0.26;
    const bodyLen = Math.max(0.04, len - r * 1.4);

    // 氣球膠囊本體（沿著局部 +X 軸延伸）
    const mat = isSelected && !wireframe ? baseMat.clone() : baseMat;
    if (isSelected && !wireframe) {
      mat.emissive = new THREE.Color('#38bdf8');
      mat.emissiveIntensity = 0.14;
    }

    const capsuleGeo = new THREE.CapsuleGeometry(r, bodyLen, 16, 28);
    // CapsuleGeometry 預設沿 +Y，旋轉 -90 度使其沿 +X
    capsuleGeo.rotateZ(-Math.PI / 2);

    const capsuleMesh = new THREE.Mesh(capsuleGeo, mat);
    capsuleMesh.position.set(len * 0.5, 0, 0);
    capsuleMesh.castShadow = true;
    capsuleMesh.receiveShadow = true;
    capsuleMesh.userData = {
      chainIndex,
      segmentIndex: idx,
      segLength: len
    };
    jointGroup.add(capsuleMesh);
    clickableMeshes.push(capsuleMesh);

    // 第一節起點加上「吹嘴打結 (Nozzle)」
    if (idx === 0) {
      const nozzleGeo = new THREE.ConeGeometry(r * 0.35, r * 0.8, 16);
      nozzleGeo.rotateZ(Math.PI / 2);
      const nozzle = new THREE.Mesh(nozzleGeo, baseMat);
      nozzle.position.set(-r * 0.25, 0, 0);
      nozzle.castShadow = true;
      jointGroup.add(nozzle);
    } else {
      // 與上一節交接處的扭結點
      const knotGeo = new THREE.SphereGeometry(r * 0.36, 14, 14);
      const knot = new THREE.Mesh(knotGeo, baseMat);
      knot.position.set(0, 0, 0);
      knot.castShadow = true;
      jointGroup.add(knot);
    }

    // 最後一節尾端加上「未充氣小尾巴 (Tail Tip)」
    if (idx === segments.length - 1) {
      const tailGeo = new THREE.CylinderGeometry(r * 0.18, r * 0.24, 0.36, 14);
      tailGeo.rotateZ(-Math.PI / 2);
      const tail = new THREE.Mesh(tailGeo, baseMat);
      tail.position.set(len + 0.16, 0, 0);
      tail.castShadow = true;
      jointGroup.add(tail);
    }

    // 若是目前選中的節段：顯示「關節發光環」、「扭轉切割環」與「3D 直接拖曳彎折球手把」
    if (isSelected) {
      // 青色關節環 (標示旋轉支點)
      const jointRingGeo = new THREE.TorusGeometry(r * 1.18, 0.025, 12, 32);
      jointRingGeo.rotateY(Math.PI / 2);
      const jointRingMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const jointRing = new THREE.Mesh(jointRingGeo, jointRingMat);
      jointRing.position.set(0, 0, 0);
      jointGroup.add(jointRing);

      // 粉紫扭轉切割預覽環 (標示將要扭轉分段的位置)
      const cutX = len * (twistPercent / 100);
      const cutRingGeo = new THREE.TorusGeometry(r * 1.24, 0.032, 12, 32);
      cutRingGeo.rotateY(Math.PI / 2);
      const cutRingMat = new THREE.MeshBasicMaterial({ color: '#ff4d8d' });
      const cutRing = new THREE.Mesh(cutRingGeo, cutRingMat);
      cutRing.position.set(cutX, 0, 0);
      jointGroup.add(cutRing);

      // 黃色 3D 直接拖曳彎折球手把 (置於該節末端外側)
      const handleGeo = new THREE.SphereGeometry(r * 0.56, 18, 18);
      const handleMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
      dragHandleMesh = new THREE.Mesh(handleGeo, handleMat);
      dragHandleMesh.position.set(len, 0, 0);
      dragHandleMesh.userData = { isDragHandle: true, chainIndex, segmentIndex: idx };
      jointGroup.add(dragHandleMesh);
    }

    // 下一節的起點掛載於本節末端 (len, 0, 0)
    const nextAnchor = new THREE.Group();
    nextAnchor.position.set(len, 0, 0);
    jointGroup.add(nextAnchor);
    currentParent = nextAnchor;
  });

  return { rootGroup, clickableMeshes, dragHandleMesh };
}

