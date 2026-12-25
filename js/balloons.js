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
        title: '1. 充氣與預留安全尾巴',
        measure: '尾端預留約 6 指寬 (10cm)',
        tip: '打結前先輕輕放掉一點點氣，氣球會變軟更好打結，也比較不容易爆！',
        desc: '【第 1 條氣球】用打氣筒打氣，注意尾巴要留出約 6 根手指寬度不要充氣（給空氣往後擠的空間），然後將吹嘴打死結。',
        segments: [
          { type: 'seg', p1: [-2.8, 1.2, 0], p2: [2.8, 1.2, 0], r: 0.25 }
        ]
      },
      {
        title: '2. 捏出鼻子與兩顆耳朵',
        measure: '鼻子 3 指寬 ＋ 耳朵各 4 指寬',
        tip: '每轉完一顆氣泡都「不要放手」，用同一隻手的小指和無名指先夾住吹嘴，才不會散掉！',
        desc: '從打結的吹嘴端開始：量出約 3 指寬，往同一個方向轉 3 圈做成鼻子；接著再連折兩顆約 4 指寬的氣泡當作雙耳。',
        segments: [
          { type: 'seg', p1: [-2.3, 1.7, 0], p2: [-1.4, 1.7, 0], r: 0.26 },
          { type: 'seg', p1: [-1.4, 1.7, 0], p2: [-1.2, 2.55, 0.22], r: 0.25 },
          { type: 'seg', p1: [-1.2, 2.55, 0.22], p2: [-1.2, 2.55, -0.22], r: 0.25 },
          { type: 'seg', p1: [-1.2, 2.55, -0.22], p2: [-1.4, 1.7, 0], r: 0.25 }
        ]
      },
      {
        title: '3. 把雙耳對折鎖起來（鎖結）',
        measure: '兩顆耳朵疊在一起轉 3 圈',
        tip: '一定要把第 1 個扭結跟第 3 個扭結貼齊捏在一起轉，這樣手放開才不會彈開！',
        desc: '把剛折好的第 2、3 顆耳朵氣泡並排對折靠攏，雙手捏住接縫處一起旋轉 3 圈鎖緊（這就是最常用的「鎖結」），狗狗頭部完成！',
        segments: [
          { type: 'seg', p1: [-2.25, 1.65, 0], p2: [-1.35, 1.65, 0], r: 0.27 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, 0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.25, 2.55, -0.26], r: 0.25 },
          { type: 'seg', p1: [-1.35, 1.65, 0], p2: [-1.35, 0.85, 0], r: 0.25 }
        ]
      },
      {
        title: '4. 折出脖子與一對前腳',
        measure: '脖子 3 指寬 ＋ 前腳各 5 指寬',
        tip: '前腳要比耳朵稍微長一點點，狗狗站起來才不會頭重腳輕。',
        desc: '往下量 3 指寬轉出脖子，接著再量出兩段各約 5 指寬的氣泡，像剛剛鎖耳朵一樣並排對折轉 3 圈鎖起來，完成前腳！',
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
        title: '5. 量出狗狗的身體軀幹',
        measure: '身體約 6 指寬 (與前腳差不多長)',
        tip: '轉之前可以先用手指輕捏一下氣球中段，讓氣壓往尾巴分散一點。',
        desc: '從前腳鎖結處往後量約 6 指寬，旋轉 3 圈做出狗狗的身體；注意先握住身體尾端，不要讓前面的扭結鬆開。',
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
        title: '6. 完成後腳與蓬鬆小尾巴',
        measure: '後腳各 5 指寬 (與前腳等長)',
        tip: '如果尾巴末端還有一小段沒氣，雙手從身體往尾巴輕輕擠壓，末端就會澎成一顆圓球！',
        desc: '重複前腳的折法做出兩隻 5 指寬的後腳並對折轉 3 圈鎖緊；最後剩下的部分往後翹起就是尾巴，貴賓狗完成囉！',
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
        title: '1. 折出小熊鼻子與圓臉頰',
        measure: '尾巴留 7 指寬 ｜ 鼻子 2 指寬、臉頰各 3 指寬',
        tip: '把「吹嘴結」一起塞進臉頰鎖結處，小熊鼻子就會穩穩卡在正中間！',
        desc: '【第 1 條氣球】充氣預留約 7 指寬尾巴。從吹嘴轉 1 顆 2 指寬小圓球當鼻子，再連續轉兩顆 3 指寬氣泡，將鼻子吹嘴端繞進兩顆臉頰的接縫扭轉鎖住。',
        segments: [
          { type: 'seg', p1: [0, 1.9, 0.65], p2: [0, 1.9, 0.15], r: 0.26 },
          { type: 'seg', p1: [-0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'seg', p1: [0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 }
        ]
      },
      {
        title: '2. 捏出圓形可愛熊耳朵',
        measure: '耳朵小氣泡各 2 指寬',
        tip: '做熊耳結（捏耳結）時，把小氣泡輕輕「往外拉起來」再轉 3 圈，才不會卡到臉頰！',
        desc: '在兩側臉頰的頂端，各扭出一顆 2 指寬的小圓球，將這顆小圓球捏扁對折、往外拉住轉 3 圈，就會變成立體圓滾滾的小熊耳朵。',
        segments: [
          { type: 'seg', p1: [0, 1.9, 0.65], p2: [0, 1.9, 0.15], r: 0.26 },
          { type: 'seg', p1: [-0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'seg', p1: [0.6, 1.9, 0], p2: [0, 1.9, 0.15], r: 0.3 },
          { type: 'loop', center: [-0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 },
          { type: 'loop', center: [0.55, 2.5, 0], normal: [0, 0, 1], loopR: 0.26, tubeR: 0.16 }
        ]
      },
      {
        title: '3. 折出短脖子與張開雙手',
        measure: '脖子 1.5 指寬 ＋ 雙手各 4 指寬',
        tip: '雙手的折法跟貴賓狗的前腳一模一樣：兩段等長對折轉 3 圈鎖起來！',
        desc: '在頭部下方轉出一小節脖子，接著量出兩段各 4 指寬的氣泡，並排對折一起轉 3 圈鎖緊，形成張開的圓潤雙手。',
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
        title: '4. 完成圓肚與坐姿雙腳',
        measure: '肚子 4 指寬 ＋ 雙腳各 3.5 指寬',
        tip: '最後多餘的尾巴可以直接擠進雙腳鎖結的中間藏起來，讓小熊可以穩穩坐著！',
        desc: '往下量 4 指寬轉出圓肚，接著折出兩段 3.5 指寬的氣泡對折鎖結變成坐姿雙腳，可愛小熊大功告成！',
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
        measure: '尾巴留 6 指寬 ｜ 鼻子 3 指寬、鹿角各 2 指寬',
        tip: '鹿角比貴賓狗耳朵短一半，這樣長頸鹿的頭才會小巧可愛！',
        desc: '【第 1 條氣球】充氣留 6 指寬尾巴。從吹嘴轉 3 指寬做鼻子，再連折兩顆 2 指寬小氣泡並一起轉 3 圈鎖成小鹿角。',
        segments: [
          { type: 'seg', p1: [-1.8, 3.0, 0], p2: [-1.0, 3.0, 0], r: 0.25 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, 0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, -0.22], r: 0.2 }
        ]
      },
      {
        title: '2. 伸展超長優雅脖子',
        measure: '脖子約 2 個手掌寬 (18~20cm)',
        tip: '抓出長脖子後先用拇指與食指捏住底部轉 3 圈，避免前面鹿角散開。',
        desc: '從鹿角下方往下量出約 2 個手掌寬的長段作為長頸鹿的招牌長脖子，然後旋轉 3 圈固定節點。',
        segments: [
          { type: 'seg', p1: [-1.8, 3.0, 0], p2: [-1.0, 3.0, 0], r: 0.25 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, 0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.9, 3.65, -0.22], r: 0.2 },
          { type: 'seg', p1: [-1.0, 3.0, 0], p2: [-0.85, 0.9, 0], r: 0.24 }
        ]
      },
      {
        title: '3. 修長前腳與短短的身體',
        measure: '前腳各 6 指寬 ＋ 身體只需 3 指寬',
        tip: '秘訣是「腿長身體短」！身體只要短短 3 指寬，比例看起來就會超像長頸鹿！',
        desc: '在脖子下方折兩段各 6 指寬的修長前腳並對折轉 3 圈鎖住；接著往後只量短短 3 指寬轉出身體。',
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
        measure: '後腳各 6 指寬 (與前腳等長)',
        tip: '調整一下前後腳讓它站平，最後剩餘的小段往後就是小尾巴！',
        desc: '重複前腳的折法做出兩段 6 指寬的後腳對折鎖緊，剩下的尾端往後立起當尾巴，長頸鹿完成！',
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
        title: '1. 幾乎全滿充氣拉直',
        measure: '尾端只留 1.5 指寬 (2cm)',
        tip: '寶劍不需要太多折數，所以可以充得很飽，劍身才會筆直挺立不軟垂！',
        desc: '【第 1 條氣球】打氣至尾端僅留約 1.5 指寬並打結，雙手輕輕從頭到尾捏順一下氣球，讓它直挺挺的。',
        segments: [
          { type: 'seg', p1: [0, 0.6, 0], p2: [0, 3.4, 0], r: 0.25 }
        ]
      },
      {
        title: '2. 折出左右兩個 S 型護手環',
        measure: '在距離尾端 1 個手掌寬處折成「S」型',
        tip: '把氣球彎成大「S」型再捏住中心點一起轉，一次就會出現兩個對稱的護手圓環，超簡單！',
        desc: '從吹嘴這端往下量 1 個手掌寬作為握把位置，把氣球向上折成兩個大小一致的「8 字型」圓環，在交叉點捏緊轉 3 圈鎖住。',
        segments: [
          { type: 'seg', p1: [0, 0.6, 0], p2: [0, 3.4, 0], r: 0.25 },
          { type: 'loop', center: [-0.58, 0.55, 0], normal: [0, 0, 1], loopR: 0.45, tubeR: 0.2 },
          { type: 'loop', center: [0.58, 0.55, 0], normal: [0, 0, 1], loopR: 0.45, tubeR: 0.2 }
        ]
      },
      {
        title: '3. 劍身穿過護手環固定',
        measure: '握把約 1 個手掌寬',
        tip: '劍身不要用硬塞的，先讓兩個護手環稍微拉開再把長劍穿過去，才不會摩擦爆破！',
        desc: '把上面長長的那段劍身，從兩個護手環中間的交叉縫隙穿過去調整挺直，超帥氣的海盜寶劍就完成啦！',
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
        title: '1. 第 1 條氣球打結成大圓圈',
        measure: '預留 5 指寬尾巴再把頭尾綁在一起',
        tip: '先把氣球頭跟尾打死結綁成一個大呼拉圈，再將大圈平均折成兩半扭轉，花瓣大小才會一致！',
        desc: '【第 1 條氣球（紫色）】充氣留 5 指寬尾巴，把吹嘴與尾巴綁在一起成大圓圈；先在對面捏住扭出兩片對稱花瓣。',
        segments: [
          { type: 'loop', center: [0, 2.35, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 }
        ]
      },
      {
        title: '2. 捏成五瓣花朵花冠',
        measure: '每片花瓣約 4 指寬扁環',
        tip: '把五個點集中捏在正中心一起旋轉 3 圈，花瓣就會像風車一樣綻放開來！',
        desc: '將大氣球圈均分成五等份，依序折成五片花瓣並把五個折點集中捏在花朵中心一起轉 3 圈鎖緊。',
        segments: [
          { type: 'loop', center: [0, 2.35, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [0.42, 1.05, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [-0.42, 1.05, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 },
          { type: 'loop', center: [-0.68, 1.85, 0], normal: [0, 0, 1], loopR: 0.55, tubeR: 0.22 }
        ]
      },
      {
        title: '3. 加上第 2 條黃花心與第 3 條綠花莖',
        measure: '黃色花心 2.5 指寬圓球 ＋ 綠色雙葉片各 5 指寬',
        tip: '注意！這步需要拿新氣球：黃色氣球頂端做一顆圓球塞進花心卡住，再接綠色氣球對折出兩片葉子！',
        desc: '【需第 2 條黃色 ＋ 第 3 條綠色氣球】黃色氣球頂端轉 1 顆圓球穿過紫色花心卡住固定；再用綠色氣球從花朵後方接上，往下折出兩片對稱葉子鎖結，超美花朵完成！',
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
        title: '1. 頭尾綁成大圈並壓出心型凹槽',
        measure: '尾巴留 4 指寬 ｜ 頭尾相接綁成大圈',
        tip: '愛心不需要一直轉，重點是用「手掌溫度輕揉塑形」，氣球就會乖乖定型！',
        desc: '【第 1 條氣球】充氣留 4 指寬尾巴，把頭尾打死結綁成一個大圓圈；找到圓圈正上方，雙手輕輕往下壓並用手握住定型出愛心頂端的凹槽。',
        segments: [
          { type: 'seg', p1: [0, -0.25, 0], p2: [-1.15, 1.05, 0], r: 0.26 },
          { type: 'seg', p1: [-1.15, 1.05, 0], p2: [-0.75, 2.05, 0], r: 0.26 },
          { type: 'seg', p1: [-0.75, 2.05, 0], p2: [0, 1.5, 0], r: 0.26 }
        ]
      },
      {
        title: '2. 雙手輕揉捏出對稱愛心尖端',
        measure: '底部打結處捏出尖尖的心尾',
        tip: '如果左右兩邊弧度不夠圓，把氣球放到「腋下」或雙手輕柔彎折幾秒就會很圓潤囉！',
        desc: '將左右兩側弧度調整對稱，接著用拇指與食指捏住正底部打結處輕輕往下拉尖，浪漫又立體的愛心就完成啦！',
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

