// 低多边形 / 像素化模型：武器视图模型、人形角色、贴图精灵
import * as THREE from 'three';

const GUN_DARK = 0x2a2b2f;
const GUN_MID = 0x3d3f45;
const GUN_WOOD = 0x6b4527;
const GUN_METAL = 0x55585e;

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  m.position.set(x, y, z);
  return m;
}

// 第一人称武器模型（相机子节点，枪口朝 -Z）
export function createViewModel(key) {
  const g = new THREE.Group();
  const add = (...args) => {
    const b = box(...args);
    g.add(b);
    return b;
  };
  let muzzle = { x: 0, y: 0.02, z: -0.55 };

  if (key === 'rifle') {
    add(0.075, 0.1, 0.44, GUN_DARK, 0, 0, 0);
    add(0.028, 0.028, 0.36, GUN_METAL, 0, 0.015, -0.36);
    add(0.062, 0.062, 0.22, GUN_WOOD, 0, -0.002, -0.26);
    const mag = add(0.05, 0.18, 0.09, GUN_DARK, 0, -0.11, -0.04);
    mag.rotation.x = 0.22;
    const grip = add(0.046, 0.13, 0.075, GUN_WOOD, 0, -0.1, 0.13);
    grip.rotation.x = -0.3;
    add(0.05, 0.085, 0.2, GUN_WOOD, 0, -0.01, 0.3);
    add(0.022, 0.032, 0.03, GUN_MID, 0, 0.068, -0.18);
    add(0.022, 0.032, 0.03, GUN_MID, 0, 0.068, 0.05);
  } else if (key === 'smg') {
    add(0.07, 0.09, 0.34, GUN_DARK, 0, 0, 0);
    add(0.026, 0.026, 0.22, GUN_METAL, 0, 0.012, -0.27);
    add(0.055, 0.055, 0.14, GUN_MID, 0, -0.005, -0.2);
    add(0.055, 0.2, 0.07, GUN_DARK, 0, -0.12, -0.06);
    add(0.044, 0.11, 0.07, GUN_MID, 0, -0.09, 0.11);
    add(0.04, 0.06, 0.16, GUN_MID, 0, -0.005, 0.24);
  } else if (key === 'shotgun') {
    add(0.08, 0.1, 0.5, GUN_DARK, 0, 0, -0.05);
    add(0.036, 0.036, 0.42, GUN_METAL, 0, 0.03, -0.4);
    add(0.05, 0.05, 0.2, GUN_WOOD, 0, -0.03, -0.32);
    add(0.05, 0.14, 0.3, GUN_WOOD, 0, -0.02, 0.32);
    add(0.046, 0.11, 0.07, GUN_WOOD, 0, -0.09, 0.1);
    muzzle = { x: 0, y: 0.03, z: -0.62 };
  } else if (key === 'sniper') {
    add(0.08, 0.11, 0.55, GUN_DARK, 0, 0, -0.05);
    add(0.03, 0.03, 0.55, GUN_METAL, 0, 0.015, -0.58);
    const scope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8),
      new THREE.MeshLambertMaterial({ color: 0x1a1c20 })
    );
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.1, -0.08);
    g.add(scope);
    add(0.05, 0.16, 0.3, GUN_WOOD, 0, -0.02, 0.36);
    add(0.046, 0.11, 0.07, GUN_WOOD, 0, -0.09, 0.12);
    add(0.03, 0.03, 0.06, GUN_MID, 0, 0.06, -0.3);
    muzzle = { x: 0, y: 0.015, z: -0.87 };
  } else if (key === 'pistol') {
    add(0.055, 0.075, 0.28, GUN_DARK, 0, 0, -0.03);
    add(0.02, 0.02, 0.1, GUN_METAL, 0, 0.012, -0.2);
    const grip = add(0.048, 0.14, 0.07, GUN_MID, 0, -0.09, 0.06);
    grip.rotation.x = -0.22;
    muzzle = { x: 0, y: 0.012, z: -0.26 };
  } else {
    // knife
    add(0.035, 0.05, 0.16, 0x3a2a1c, 0, 0, 0.06);
    const blade = add(0.012, 0.05, 0.26, 0xb9c0c8, 0, 0.005, -0.13);
    blade.rotation.z = 0.04;
    add(0.06, 0.02, 0.03, 0x2a2018, 0, 0.005, -0.01);
    muzzle = { x: 0, y: 0, z: -0.2 };
  }

  g.userData.muzzle = muzzle;
  g.userData.base = g.position.clone();
  return g;
}

// 第三人称小人（正面朝 -Z）
export function createCharacter(color = 0x4a7ab0) {
  const group = new THREE.Group();
  const skin = 0xc89a6a;
  const cloth = color;
  const pants = 0x33384a;

  const mk = (w, h, d, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));
    m.position.set(x, y, z);
    return m;
  };

  const legL = mk(0.17, 0.82, 0.19, pants, -0.11, 0.41, 0);
  const legR = mk(0.17, 0.82, 0.19, pants, 0.11, 0.41, 0);
  const torso = mk(0.46, 0.6, 0.25, cloth, 0, 1.12, 0);
  const head = mk(0.3, 0.3, 0.3, skin, 0, 1.57, 0);
  const helmet = mk(0.32, 0.12, 0.32, 0x2b2f36, 0, 1.73, 0);
  const eyeL = mk(0.05, 0.05, 0.03, 0x1a1a1a, -0.07, 1.58, -0.155);
  const eyeR = mk(0.05, 0.05, 0.03, 0x1a1a1a, 0.07, 1.58, -0.155);
  const armL = mk(0.13, 0.52, 0.15, cloth, -0.3, 1.14, 0);
  const armR = mk(0.13, 0.52, 0.15, cloth, 0.3, 1.14, 0);

  // 手中的枪
  const gun = mk(0.07, 0.09, 0.5, 0x2a2b2f, 0.3, 1.0, -0.28);
  const gunTip = mk(0.03, 0.03, 0.2, 0x45484e, 0.3, 1.02, -0.58);

  // 头顶名字使用 sprite 外部添加

  group.add(legL, legR, torso, head, helmet, eyeL, eyeR, armL, armR, gun, gunTip);

  // 手臂前伸持枪姿态
  armR.rotation.x = -1.15;
  armR.position.set(0.26, 1.3, -0.14);
  armL.rotation.x = -1.0;
  armL.rotation.z = 0.35;
  armL.position.set(-0.18, 1.3, -0.16);

  group.userData.parts = { legL, legR, torso, head, armL, armR, gun, gunTip };
  return group;
}

export function createNameTag(name, color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 30px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 10, 256, 44);
  ctx.fillStyle = color;
  ctx.fillText(name, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.y = 2.1;
  return sprite;
}

// 枪口闪光贴图
let flashTex = null;
function getFlashTexture() {
  if (flashTex) return flashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,230,1)');
  grd.addColorStop(0.25, 'rgba(255,220,120,0.95)');
  grd.addColorStop(0.55, 'rgba(255,150,40,0.5)');
  grd.addColorStop(1, 'rgba(255,120,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 32, 32);
  flashTex = new THREE.CanvasTexture(c);
  return flashTex;
}

export function createMuzzleFlash() {
  const mat = new THREE.SpriteMaterial({
    map: getFlashTexture(),
    transparent: true,
    depthTest: false,
    blending: THREE.AdditiveBlending
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(0.35, 0.35, 1);
  s.visible = false;
  return s;
}
