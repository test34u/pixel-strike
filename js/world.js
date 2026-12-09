// 地图构建、碰撞与射线检测
import * as THREE from 'three';

function makePixelTexture(hex, variance = 0.09) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d');
  const base = new THREE.Color(hex);
  const tmp = new THREE.Color();
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = (Math.random() - 0.5) * variance * 2;
      tmp.copy(base).offsetHSL(0, 0, n);
      g.fillStyle = '#' + tmp.getHexString();
      g.fillRect(x, y, 1, 1);
      if (Math.random() < 0.05) {
        tmp.copy(base).offsetHSL(0, 0, -0.09);
        g.fillStyle = '#' + tmp.getHexString();
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MATS = {
  wall: { color: 0xc9ab7c, var: 0.07 },
  wall2: { color: 0xb08a5e, var: 0.08 },
  crate: { color: 0x8f6b3d, var: 0.1 },
  crate2: { color: 0x9c7a4a, var: 0.1 }
};

// [x, z, w, d, h, mat]
const MAP_DUST = [
  // 外墙
  [0, -29, 60, 2, 6, 'wall'],
  [0, 29, 60, 2, 6, 'wall'],
  [-29, 0, 2, 60, 6, 'wall'],
  [29, 0, 2, 60, 6, 'wall'],

  // 中央堡垒
  [-4.5, -6, 5, 1, 3.4, 'wall2'],
  [4.5, -6, 5, 1, 3.4, 'wall2'],
  [-4.5, 6, 5, 1, 3.4, 'wall2'],
  [4.5, 6, 5, 1, 3.4, 'wall2'],
  [-7, 0, 1, 12, 3.4, 'wall2'],
  [7, 0, 1, 12, 3.4, 'wall2'],
  [-3.5, 1.5, 2, 2, 1.1, 'crate'],
  [3.5, -1.5, 2, 2, 1.1, 'crate'],

  // 四角掩体
  [-17, -13, 4, 4, 2.6, 'wall2'],
  [17, -13, 4, 4, 2.6, 'wall2'],
  [-17, 13, 4, 4, 2.6, 'wall2'],
  [17, 13, 4, 4, 2.6, 'wall2'],

  // 中路矮箱
  [0, -17, 3, 3, 1.0, 'crate'],
  [0, 17, 3, 3, 1.0, 'crate'],
  [-11, 0, 2.5, 2.5, 1.0, 'crate'],
  [11, 0, 2.5, 2.5, 1.0, 'crate'],

  // 两侧长墙
  [-23, -8, 1.2, 9, 3.2, 'wall2'],
  [23, 8, 1.2, 9, 3.2, 'wall2'],
  [-23, 10, 1.2, 7, 3.2, 'wall2'],
  [23, -10, 1.2, 7, 3.2, 'wall2'],

  // 角区箱堆
  [-24, -22, 3, 3, 2.4, 'crate2'],
  [-21, -24, 2.5, 2.5, 1.0, 'crate'],
  [24, 22, 3, 3, 2.4, 'crate2'],
  [21, 24, 2.5, 2.5, 1.0, 'crate'],
  [24, -22, 3, 3, 2.4, 'crate2'],
  [-24, 22, 3, 3, 2.4, 'crate2'],
  [-21, 24, 2.5, 2.5, 1.0, 'crate'],
  [21, -24, 2.5, 2.5, 1.0, 'crate'],

  // 柱子
  [-13, -22, 1.4, 1.4, 4, 'wall2'],
  [13, 22, 1.4, 1.4, 4, 'wall2'],
  [-13, 22, 1.4, 1.4, 4, 'wall2'],
  [13, -22, 1.4, 1.4, 4, 'wall2']
];

const SPAWNS = [
  [-18, -25], [18, 25], [-18, 25], [18, -25], [-25, 0], [25, 0], [-8, -25], [8, 25]
];

const PATROL = [
  [0, -22], [0, 22], [-18, 0], [18, 0], [0, -10], [0, 10],
  [-11, -15], [11, 15], [-11, 15], [11, -15], [-22, -18], [22, 18],
  [-22, 18], [22, -18], [0, 0], [-6, -12], [6, 12]
];

function rayBox(o, d, box) {
  let tmin = 0;
  let tmax = Infinity;
  let axis = -1;
  let sign = 0;
  const oa = [o.x, o.y, o.z];
  const da = [d.x, d.y, d.z];
  const mn = [box.min.x, box.min.y, box.min.z];
  const mx = [box.max.x, box.max.y, box.max.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(da[i]) < 1e-9) {
      if (oa[i] < mn[i] || oa[i] > mx[i]) return null;
    } else {
      let t1 = (mn[i] - oa[i]) / da[i];
      let t2 = (mx[i] - oa[i]) / da[i];
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        axis = i;
        sign = s;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  if (tmin <= 0.001 || axis < 0) return null;
  return { t: tmin, normal: { x: axis === 0 ? sign : 0, y: axis === 1 ? sign : 0, z: axis === 2 ? sign : 0 } };
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.spawns = SPAWNS.slice();
    this.patrol = PATROL.slice();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.build();
  }

  build() {
    const textures = {};
    const mats = {};
    for (const key of Object.keys(MATS)) {
      textures[key] = makePixelTexture(MATS[key].color, MATS[key].var);
      mats[key] = new THREE.MeshLambertMaterial({ map: textures[key] });
    }

    // 地面
    const gTex = makePixelTexture(0xc2a67e, 0.06);
    gTex.repeat.set(30, 30);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshLambertMaterial({ map: gTex })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    this.group.add(ground);

    // 地面上的深色路面（装饰，无碰撞）
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x9c8664 });
    [[0, 0, 4, 50], [0, 0, 50, 4]].forEach(([x, z, w, d]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.012, z);
      this.group.add(m);
    });

    const edgeMat = new THREE.LineBasicMaterial({ color: 0x2a2118, transparent: true, opacity: 0.55 });

    for (const [x, z, w, d, h, matKey] of MAP_DUST) {
      const tex = textures[matKey].clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, w / 3), Math.max(1, h / 3));
      const mat = new THREE.MeshLambertMaterial({ map: tex });

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, h / 2, z);
      this.group.add(mesh);

      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat);
      edges.position.copy(mesh.position);
      this.group.add(edges);

      this.colliders.push({
        min: { x: x - w / 2, y: 0, z: z - d / 2 },
        max: { x: x + w / 2, y: h, z: z + d / 2 }
      });
    }
  }

  // 垂直支撑高度（可站立面）
  supportHeight(x, z, radius, feetY) {
    let support = 0;
    for (const c of this.colliders) {
      if (x + radius < c.min.x || x - radius > c.max.x) continue;
      if (z + radius < c.min.z || z - radius > c.max.z) continue;
      if (feetY >= c.max.y - 0.45) support = Math.max(support, c.max.y);
    }
    return support;
  }

  // 水平碰撞：推出 + 自动上台阶
  collide(pos, radius, grounded) {
    let stepped = false;
    for (const c of this.colliders) {
      if (c.max.y <= pos.y + 0.05) continue; // 站在其顶部
      if (c.min.y >= pos.y + 1.8) continue;

      const cx = Math.max(c.min.x, Math.min(pos.x, c.max.x));
      const cz = Math.max(c.min.z, Math.min(pos.z, c.max.z));
      let dx = pos.x - cx;
      let dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;

      // 低矮台阶：自动踩上去
      const step = c.max.y - pos.y;
      if (grounded && step > 0 && step <= 0.5) {
        const insideX = pos.x > c.min.x && pos.x < c.max.x;
        const insideZ = pos.z > c.min.z && pos.z < c.max.z;
        if (!(insideX && insideZ)) {
          pos.y = c.max.y;
          stepped = true;
          continue;
        }
      }

      if (d2 < 1e-8) {
        // 圆心在盒内：沿最近面推出
        const left = pos.x - c.min.x;
        const right = c.max.x - pos.x;
        const front = pos.z - c.min.z;
        const back = c.max.z - pos.z;
        const m = Math.min(left, right, front, back);
        if (m === left) pos.x = c.min.x - radius;
        else if (m === right) pos.x = c.max.x + radius;
        else if (m === front) pos.z = c.min.z - radius;
        else pos.z = c.max.z + radius;
      } else {
        const dist = Math.sqrt(d2);
        pos.x = cx + (dx / dist) * radius;
        pos.z = cz + (dz / dist) * radius;
      }
    }
    return stepped;
  }

  // 射线检测：返回最近的命中点
  raycast(origin, dir, maxDist = 200) {
    let best = null;
    let bestT = maxDist;

    for (const c of this.colliders) {
      const hit = rayBox(origin, dir, c);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        best = { dist: hit.t, normal: hit.normal };
      }
    }
    // 地面
    if (dir.y < -1e-6) {
      const t = -origin.y / dir.y;
      if (t > 0.001 && t < bestT) {
        bestT = t;
        best = { dist: t, normal: { x: 0, y: 1, z: 0 } };
      }
    }
    if (!best) return null;
    best.point = {
      x: origin.x + dir.x * best.dist,
      y: origin.y + dir.y * best.dist,
      z: origin.z + dir.z * best.dist
    };
    return best;
  }

  // 两点之间是否被遮挡
  visible(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.001) return true;
    const dir = { x: dx / len, y: dy / len, z: dz / len };
    const hit = this.raycast(a, dir, len - 0.05);
    return !hit;
  }

  randomSpawn(avoid) {
    let best = this.spawns[Math.floor(Math.random() * this.spawns.length)];
    let bestScore = -1;
    for (let i = 0; i < 12; i++) {
      const s = this.spawns[Math.floor(Math.random() * this.spawns.length)];
      let score;
      if (avoid && avoid.length) {
        score = Infinity;
        for (const p of avoid) score = Math.min(score, Math.hypot(p.x - s[0], p.z - s[1]));
      } else {
        score = Math.random();
      }
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return { x: best[0], y: 0, z: best[1] };
  }
}
