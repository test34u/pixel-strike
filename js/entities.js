// 玩家、AI 机器人、远程玩家实体
import * as THREE from 'three';
import { PLAYER, WEAPONS, WEAPON_BY_KEY, BOT_PROFILES, BOT_NAMES } from './config.js';
import { createCharacter, createNameTag, createMuzzleFlash } from './models.js';

// ---------- 通用工具 ----------
export function rayAABB(o, d, min, max) {
  let tmin = 0;
  let tmax = Infinity;
  const oa = [o.x, o.y, o.z];
  const da = [d.x, d.y, d.z];
  const mn = [min.x, min.y, min.z];
  const mx = [max.x, max.y, max.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(da[i]) < 1e-9) {
      if (oa[i] < mn[i] || oa[i] > mx[i]) return -1;
    } else {
      let t1 = (mn[i] - oa[i]) / da[i];
      let t2 = (mx[i] - oa[i]) / da[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  return tmin > 0.001 ? tmin : -1;
}

export function getHitboxes(e) {
  const p = e.pos;
  const h = e.height || PLAYER.height;
  return [
    {
      part: 'head',
      min: { x: p.x - 0.18, y: p.y + h - 0.36, z: p.z - 0.18 },
      max: { x: p.x + 0.18, y: p.y + h - 0.01, z: p.z + 0.18 }
    },
    {
      part: 'body',
      min: { x: p.x - 0.27, y: p.y + 0.5, z: p.z - 0.24 },
      max: { x: p.x + 0.27, y: p.y + h - 0.36, z: p.z + 0.24 }
    },
    {
      part: 'legs',
      min: { x: p.x - 0.24, y: p.y, z: p.z - 0.22 },
      max: { x: p.x + 0.24, y: p.y + 0.5, z: p.z + 0.22 }
    }
  ];
}

function partMult(part, weapon) {
  if (part === 'head') return weapon.headMult;
  if (part === 'legs') return 0.75;
  return 1;
}

function falloff(weapon, dist) {
  if (dist <= weapon.falloffStart) return 1;
  if (dist >= weapon.falloffEnd) return weapon.falloffMin;
  const t = (dist - weapon.falloffStart) / (weapon.falloffEnd - weapon.falloffStart);
  return 1 + (weapon.falloffMin - 1) * t;
}

// ---------- 本地玩家 ----------
export class Player {
  constructor(camera, world, name = 'YOU', color = '#e8b04b') {
    this.camera = camera;
    this.world = world;
    this.name = name;
    this.color = color;
    this.isPlayer = true;
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.height = PLAYER.height;
    this.health = PLAYER.maxHealth;
    this.alive = true;
    this.kills = 0;
    this.deaths = 0;
    this.crouching = false;
    this.grounded = true;
    this.eyeH = PLAYER.eyeHeight;

    this.ammo = {};
    for (const w of WEAPONS) this.ammo[w.key] = { mag: w.mag, reserve: w.reserve };

    this.weaponIndex = 0;
    this.weapon = WEAPONS[0];
    this.prevWeaponIndex = 4;
    this.nextShotAt = 0;
    this.nextSwitchAt = 0;
    this.reloadingUntil = 0;
    this.bloom = 0;
    this.bob = 0;
    this.bobPhase = 0;
    this.vmRecoil = 0;
    this.deathTime = 0;
    this.stepTimer = 0;
    this.zoom = false;
    this.aimHold = false;
    this.viewModel = null;
    this.muzzleFlash = null;
    this.hurtFlash = 0;
  }

  get currentAmmo() {
    return this.ammo[this.weapon.key];
  }

  reset(spawn) {
    this.pos.x = spawn.x;
    this.pos.y = spawn.y || 0;
    this.pos.z = spawn.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.health = PLAYER.maxHealth;
    this.alive = true;
    this.kills = 0;
    this.deaths = 0;
    this.pitch = 0;
    this.crouching = false;
    this.grounded = true;
    this.reloadingUntil = 0;
    this.bloom = 0;
    this.zoom = false;
    for (const w of WEAPONS) this.ammo[w.key] = { mag: w.mag, reserve: w.reserve };
    this.setWeapon(0, true);
  }

  addLook(dx, dy, sens) {
    if (!this.alive) return;
    const s = sens * 0.0022;
    this.yaw -= dx * s;
    this.pitch -= dy * s;
    const lim = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  setWeapon(index, instant = false) {
    if (index === this.weaponIndex && !instant) return;
    const now = performance.now() / 1000;
    if (!instant && now < this.nextSwitchAt) return;
    this.prevWeaponIndex = this.weaponIndex;
    this.weaponIndex = index;
    this.weapon = WEAPONS[index];
    this.reloadingUntil = 0;
    this.zoom = false;
    this.nextSwitchAt = now + (instant ? 0 : 0.42);
    this.nextShotAt = Math.max(this.nextShotAt, now + (instant ? 0 : 0.32));
    this.bloom = 0;
    return true;
  }

  cycleWeapon(dir) {
    const n = WEAPONS.length;
    let i = this.weaponIndex;
    for (let k = 0; k < n; k++) {
      i = (i + dir + n) % n;
      if (this.ammo[WEAPONS[i].key].mag > 0 || this.ammo[WEAPONS[i].key].reserve > 0) break;
    }
    this.setWeapon(i);
  }

  reload() {
    const now = performance.now() / 1000;
    if (this.weapon.melee || now < this.reloadingUntil) return false;
    const a = this.currentAmmo;
    if (a.mag >= this.weapon.mag || a.reserve <= 0) return false;
    this.reloadingUntil = now + this.weapon.reload;
    return true;
  }

  update(dt, input) {
    const now = performance.now() / 1000;

    // 换弹完成
    if (this.reloadingUntil && now >= this.reloadingUntil) {
      const a = this.currentAmmo;
      const need = this.weapon.mag - a.mag;
      const take = Math.min(need, a.reserve);
      a.mag += take;
      a.reserve -= take;
      this.reloadingUntil = 0;
    }

    if (!this.alive) {
      this.deathTime += dt;
      const t = Math.min(1, this.deathTime * 2.2);
      this.eyeH = PLAYER.eyeHeight - t * 1.15;
      this.camera.position.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z);
      this.camera.rotation.z = t * 0.5;
      return;
    }

    this.crouching = !!input.crouch;
    const targetEye = this.crouching ? PLAYER.crouchEyeHeight : PLAYER.eyeHeight;
    this.eyeH += (targetEye - this.eyeH) * Math.min(1, dt * 12);

    let maxSpeed = PLAYER.speed;
    if (this.crouching) maxSpeed = PLAYER.crouchSpeed;
    else if (input.walk) maxSpeed = PLAYER.walkSpeed;
    if (this.zoom) maxSpeed *= 0.45;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let fx = 0;
    let fz = 0;
    if (input.forward) { fx -= sin; fz -= cos; }
    if (input.back) { fx += sin; fz += cos; }
    if (input.left) { fx -= cos; fz += sin; }
    if (input.right) { fx += cos; fz -= sin; }
    const flen = Math.hypot(fx, fz);
    if (flen > 0) { fx /= flen; fz /= flen; }

    const desiredX = fx * maxSpeed;
    const desiredZ = fz * maxSpeed;
    const accel = this.grounded ? 14 : 3.5;
    this.vel.x += (desiredX - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (desiredZ - this.vel.z) * Math.min(1, accel * dt);

    // 跳跃
    if (input.jump && this.grounded) {
      this.vel.y = PLAYER.jump;
      this.grounded = false;
    }
    this.vel.y -= PLAYER.gravity * dt;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    this.world.collide(this.pos, PLAYER.radius, this.grounded);
    const support = this.world.supportHeight(this.pos.x, this.pos.z, PLAYER.radius * 0.85, this.pos.y);
    if (this.pos.y <= support + 0.001) {
      this.pos.y = support;
      if (this.vel.y < 0) this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    if (this.pos.y < 0) { this.pos.y = 0; this.vel.y = 0; this.grounded = true; }

    // 头部摆动 + 脚步声
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && hSpeed > 0.6) {
      this.bobPhase += dt * hSpeed * 2.1;
      this.bob = Math.sin(this.bobPhase) * 0.035 * Math.min(1, hSpeed / 4);
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = input.walk ? 0.62 : (this.crouching ? 0.75 : 0.38);
        this.onFootstep && this.onFootstep(input.walk || this.crouching);
      }
    } else {
      this.bob *= 0.9;
    }

    // 射击扩散衰减
    this.bloom = Math.max(0, this.bloom - dt * 0.09);

    // 相机
    const zoomFov = this.zoom && this.weapon.zoom ? this.weapon.zoom : 75;
    if (Math.abs(this.camera.fov - zoomFov) > 0.1) {
      this.camera.fov += (zoomFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(this.pos.x, this.pos.y + this.eyeH + this.bob, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  currentSpread(now) {
    const w = this.weapon;
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    const movePenalty = Math.min(1, hSpeed / PLAYER.speed) * w.moveSpread;
    const crouchBonus = this.crouching ? 0.6 : 1;
    const airPenalty = this.grounded ? 0 : 0.06;
    const total = (w.spread * crouchBonus + movePenalty + airPenalty + this.bloom);
    return this.zoom ? w.spread * 0.2 : total;
  }

  // 尝试开火，返回射线方向数组（未开火返回 null）
  fire(now) {
    if (!this.alive) return null;
    if (now < this.nextShotAt || now < this.nextSwitchAt) return null;
    if (now < this.reloadingUntil) return null;

    const w = this.weapon;
    const a = this.currentAmmo;

    if (!w.melee) {
      if (a.mag <= 0) {
        this.nextShotAt = now + 0.25;
        return { empty: true, weapon: w };
      }
      a.mag--;
    }

    this.nextShotAt = now + 60 / w.rpm;

    // 后坐力
    const kick = w.kick * 0.0022 * (this.crouching ? 0.8 : 1) * (this.zoom ? 0.6 : 1);
    this.pitch = Math.min(Math.PI / 2 - 0.02, this.pitch + kick);
    this.yaw += (Math.random() - 0.5) * kick * 0.8;
    this.bloom += w.spread * 0.3 + 0.001;
    this.vmRecoil = Math.min(1, this.vmRecoil + 0.55);

    const spread = this.currentSpread(now);
    const dirs = [];
    const origin = {
      x: this.camera.position.x,
      y: this.camera.position.y,
      z: this.camera.position.z
    };
    const base = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);

    const pellets = w.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * spread;
      const v = base.clone()
        .addScaledVector(right, Math.cos(ang) * rad)
        .addScaledVector(up, Math.sin(ang) * rad)
        .normalize();
      dirs.push({ x: v.x, y: v.y, z: v.z });
    }
    return { dirs, origin, weapon: w };
  }

  takeDamage(amount) {
    if (!this.alive) return false;
    this.health -= amount;
    this.hurtFlash = Math.min(1, this.hurtFlash + 0.55);
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.deathTime = 0;
      this.zoom = false;
      this.deaths++;
      return true;
    }
    return false;
  }

  respawn(spawn) {
    this.pos.x = spawn.x;
    this.pos.y = spawn.y || 0;
    this.pos.z = spawn.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.health = PLAYER.maxHealth;
    this.alive = true;
    this.deathTime = 0;
    this.eyeH = PLAYER.eyeHeight;
    this.camera.rotation.z = 0;
    this.camera.fov = 75;
    this.camera.updateProjectionMatrix();
    for (const w of WEAPONS) this.ammo[w.key] = { mag: w.mag, reserve: w.reserve };
    this.setWeapon(0, true);
  }
}

// ---------- AI 机器人 ----------
export class Bot {
  constructor(world, scene, options = {}) {
    this.world = world;
    this.scene = scene;
    this.isPlayer = false;
    this.name = options.name || BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    this.color = options.color || '#d97a5a';
    this.difficulty = options.difficulty || 'normal';
    this.profile = BOT_PROFILES[this.difficulty];

    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0 };
    this.yaw = 0;
    this.height = PLAYER.height;
    this.health = PLAYER.maxHealth;
    this.alive = true;
    this.kills = 0;
    this.deaths = 0;

    this.weapon = WEAPON_BY_KEY.rifle;
    this.nextShotAt = 0;
    this.burstLeft = 0;
    this.burstRestUntil = 0;
    this.reactionTimer = 0;
    this.target = null;
    this.state = 'patrol';
    this.moveTarget = null;
    this.thinkTimer = 0;
    this.stuckTimer = 0;
    this.lastPos = { x: 0, z: 0 };
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeUntil = 0;
    this.deathTime = 0;
    this.respawnAt = 0;
    this.walkPhase = 0;
    this.recoilT = 0;

    // 渲染
    this.group = new THREE.Group();
    this.model = createCharacter(0x50627a);
    this.group.add(this.model);
    this.nameTag = createNameTag(this.name, this.color);
    this.group.add(this.nameTag);
    this.flash = createMuzzleFlash();
    this.flash.position.set(0.3, 1.02, -0.62);
    this.group.add(this.flash);
    this.flashT = 0;
    scene.add(this.group);
  }

  setDifficulty(d) {
    this.difficulty = d;
    this.profile = BOT_PROFILES[d];
  }

  spawn(spawn) {
    this.pos.x = spawn.x;
    this.pos.y = spawn.y || 0;
    this.pos.z = spawn.z;
    this.vel.x = this.vel.z = 0;
    this.health = PLAYER.maxHealth;
    this.alive = true;
    this.deathTime = 0;
    this.state = 'patrol';
    this.moveTarget = null;
    this.target = null;
    this.group.rotation.z = 0;
    this.model.position.y = 0;
    this.model.rotation.z = 0;
    this.model.rotation.x = 0;
    this.group.visible = true;
    this.nameTag.visible = true;
    this.yaw = Math.random() * Math.PI * 2;
  }

  get eyePos() {
    return { x: this.pos.x, y: this.pos.y + 1.55, z: this.pos.z };
  }

  distanceTo(e) {
    return Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
  }

  canSee(target) {
    if (!target.alive) return false;
    const from = this.eyePos;
    const to = { x: target.pos.x, y: target.pos.y + 1.3, z: target.pos.z };
    if (Math.hypot(to.x - from.x, to.z - from.z) > 65) return false;
    return this.world.visible(from, to);
  }

  pickTarget(entities) {
    let best = null;
    let bestScore = Infinity;
    for (const e of entities) {
      if (e === this || !e.alive) continue;
      const d = this.distanceTo(e);
      if (d > 60) continue;
      if (!this.canSee(e)) continue;
      let score = d;
      if (e.isPlayer) score *= 0.85;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  update(dt, now, entities, hooks) {
    if (!this.alive) {
      this.deathTime += dt;
      const t = Math.min(1, this.deathTime * 2.5);
      this.model.rotation.z = t * Math.PI * 0.48;
      this.model.position.y = -t * 0.15;
      this.nameTag.visible = t < 0.4;
      return;
    }

    const prof = this.profile;

    // 决策
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.18 + Math.random() * 0.12;
      const seen = this.pickTarget(entities);
      if (seen) {
        if (this.target !== seen) this.reactionTimer = prof.reaction * (0.7 + Math.random() * 0.6);
        this.target = seen;
        this.state = 'engage';
      } else if (this.target && (!this.target.alive || !this.canSee(this.target))) {
        this.target = null;
        this.state = 'hunt';
        this.moveTarget = this.target ? null : this.moveTarget;
      }
      if (!this.target && (!this.moveTarget || this.reached(this.moveTarget, 1.6))) {
        this.state = 'patrol';
        this.moveTarget = this.pickPatrolPoint();
      }
    }

    this.reactionTimer -= dt;

    // 移动目标
    let moveX = 0;
    let moveZ = 0;
    let speed = 3.4 * prof.speedMult;

    if (this.state === 'engage' && this.target) {
      const t = this.target;
      const dx = t.pos.x - this.pos.x;
      const dz = t.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      // 面向目标
      const wantYaw = Math.atan2(-dx, -dz);
      this.yaw = this.turnToward(this.yaw, wantYaw, prof.turn * dt);

      // 侧移拉扯
      if (now > this.strafeUntil) {
        this.strafeDir *= -1;
        this.strafeUntil = now + 0.7 + Math.random() * 1.1;
      }
      const ideal = this.weapon.zoom ? 26 : 14;
      const strafe = Math.min(1, Math.abs(d - ideal) / 8);
      moveX = (-dz / d) * this.strafeDir * strafe;
      moveZ = (dx / d) * this.strafeDir * strafe;
      if (d > ideal + 8) { moveX += dx / d; moveZ += dz / d; }
      else if (d < ideal - 8) { moveX -= dx / d * 0.8; moveZ -= dz / d * 0.8; }
      speed *= 0.75;
      this.tryShoot(now, t, hooks);
    } else {
      // 巡逻 / 追猎
      if (!this.moveTarget) this.moveTarget = this.pickPatrolPoint();
      const dx = this.moveTarget.x - this.pos.x;
      const dz = this.moveTarget.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.2) {
        this.moveTarget = this.pickPatrolPoint();
      } else {
        moveX = dx / d;
        moveZ = dz / d;
        const wantYaw = Math.atan2(-dx, -dz);
        this.yaw = this.turnToward(this.yaw, wantYaw, prof.turn * 0.6 * dt);
      }
      if (this.burstLeft > 0 || now < this.burstRestUntil) {
        this.strafeUntil = now + 0.5;
      }
    }

    // 避障
    const dirLen = Math.hypot(moveX, moveZ);
    if (dirLen > 0.01) {
      const nd = { x: moveX / dirLen, z: moveZ / dirLen };
      const origin = { x: this.pos.x, y: this.pos.y + 0.9, z: this.pos.z };
      const probe = (ang) => {
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const d = { x: nd.x * c - nd.z * s, y: 0, z: nd.x * s + nd.z * c };
        return this.world.raycast(origin, d, 1.9) ? 0 : 1;
      };
      if (!probe(0)) {
        let chosen = 0;
        if (probe(0.75)) chosen = 0.75;
        else if (probe(-0.75)) chosen = -0.75;
        else if (probe(1.5)) chosen = 1.5;
        else if (probe(-1.5)) chosen = -1.5;
        else chosen = Math.PI * 0.85 * this.strafeDir;
        const c = Math.cos(chosen);
        const s = Math.sin(chosen);
        const nx = nd.x * c - nd.z * s;
        const nz = nd.x * s + nd.z * c;
        moveX = nx * dirLen;
        moveZ = nz * dirLen;
      }
      this.vel.x += (moveX * speed - this.vel.x) * Math.min(1, dt * 9);
      this.vel.z += (moveZ * speed - this.vel.z) * Math.min(1, dt * 9);
    } else {
      this.vel.x *= 0.82;
      this.vel.z *= 0.82;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.world.collide(this.pos, PLAYER.radius, true);
    const sup = this.world.supportHeight(this.pos.x, this.pos.z, PLAYER.radius * 0.85, this.pos.y);
    this.pos.y = Math.max(0, Math.max(sup, this.pos.y - 8 * dt));
    if (this.pos.y < sup) this.pos.y = sup;

    // 卡住检测
    this.stuckTimer += dt;
    if (this.stuckTimer > 1.0) {
      const moved = Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z);
      if (moved < 0.25 && this.state !== 'engage') {
        this.moveTarget = this.pickPatrolPoint();
        this.strafeDir *= -1;
      }
      this.lastPos.x = this.pos.x;
      this.lastPos.z = this.pos.z;
      this.stuckTimer = 0;
    }

    // 渲染同步
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = this.yaw;

    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (hSpeed > 0.4) {
      this.walkPhase += dt * hSpeed * 2.4;
      const parts = this.model.userData.parts;
      parts.legL.rotation.x = Math.sin(this.walkPhase) * 0.62;
      parts.legR.rotation.x = -Math.sin(this.walkPhase) * 0.62;
    } else {
      const parts = this.model.userData.parts;
      parts.legL.rotation.x *= 0.85;
      parts.legR.rotation.x *= 0.85;
    }

    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flash.visible = this.flashT > 0;
    }
  }

  reached(p, r) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < r;
  }

  pickPatrolPoint() {
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < 4; i++) {
      const p = this.world.patrol[Math.floor(Math.random() * this.world.patrol.length)];
      const d = Math.hypot(p[0] - this.pos.x, p[1] - this.pos.z);
      const score = d + Math.random() * 6;
      if (d > 4 && score > bestScore) {
        bestScore = score;
        best = { x: p[0], z: p[1] };
      }
    }
    return best || { x: 0, z: 0 };
  }

  turnToward(cur, want, maxStep) {
    let diff = want - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const step = Math.max(-maxStep, Math.min(maxStep, diff));
    return cur + step;
  }

  tryShoot(now, target, hooks) {
    if (now < this.nextShotAt) return;
    if (this.reactionTimer > 0) return;
    const prof = this.profile;
    const d = this.distanceTo(target);

    // 点射控制：打一梭子后停顿
    if (this.burstLeft <= 0) {
      if (now < this.burstRestUntil) return;
      this.burstLeft = prof.burst;
    }

    // 枪口到目标的视线再确认
    const from = this.eyePos;
    const to = { x: target.pos.x, y: target.pos.y + 1.1, z: target.pos.z };
    if (!this.world.visible(from, to)) return;

    const w = this.weapon;
    this.nextShotAt = now + 60 / w.rpm;
    this.burstLeft--;
    if (this.burstLeft <= 0) {
      this.burstRestUntil = now + prof.rest + Math.random() * 0.35;
    }

    this.flashT = 0.05;
    this.flash.visible = true;
    this.recoilT = 1;

    hooks.onBotShoot(this, w);

    const moving = Math.hypot(this.vel.x, this.vel.z) > 1;
    const distFactor = Math.max(0.18, 1 - d / 55);
    const hitChance = Math.max(0.05, Math.min(0.9, prof.hitRate * distFactor * (moving ? 1.2 : 1)));
    if (Math.random() > hitChance) {
      hooks.onBotRay(this, this.aimDirectionTo(target, 1.4));
      return;
    }

    const headChance = Math.max(0.02, 0.2 - d / 320)
      * (this.difficulty === 'hard' ? 1.6 : this.difficulty === 'easy' ? 0.4 : 1);
    const isHead = Math.random() < headChance;
    const part = isHead ? 'head' : 'body';
    const dmg = w.damage * partMult(part, w) * falloff(w, d) * prof.damageMult;
    hooks.onBotHit(this, target, dmg, isHead);
    hooks.onBotRay(this, this.aimDirectionTo(target, 0));
  }

  aimDirectionTo(target, extraSpread = 0) {
    const from = this.eyePos;
    const to = { x: target.pos.x, y: target.pos.y + 1.15, z: target.pos.z };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const spread = extraSpread > 0 ? 0.06 * extraSpread : 0;
    return {
      x: dx / len + (Math.random() - 0.5) * spread,
      y: dy / len + (Math.random() - 0.5) * spread,
      z: dz / len + (Math.random() - 0.5) * spread
    };
  }

  takeDamage(amount) {
    if (!this.alive) return false;
    this.health -= amount;
    // 被击中后立刻转身搜索
    if (!this.target) this.thinkTimer = 0;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.deathTime = 0;
      this.deaths++;
      this.state = 'dead';
      return true;
    }
    return false;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

// ---------- 远程玩家（联机对手） ----------
export class RemotePlayer {
  constructor(scene, data) {
    this.id = data.id;
    this.name = data.name;
    this.color = data.color;
    this.isRemote = true;
    this.isPlayer = false;

    this.pos = { x: data.x || 0, y: data.y || 0, z: data.z || 0 };
    this.targetPos = { ...this.pos };
    this.yaw = data.yaw || 0;
    this.targetYaw = this.yaw;
    this.height = PLAYER.height;
    this.health = data.hp ?? 100;
    this.alive = data.alive !== false;
    this.kills = data.k || 0;
    this.deaths = data.d || 0;
    this.weaponKey = data.w || 'rifle';

    this.group = new THREE.Group();
    this.model = createCharacter(0x4a6a8a);
    this.group.add(this.model);
    this.nameTag = createNameTag(this.name, this.color);
    this.group.add(this.nameTag);
    this.flash = createMuzzleFlash();
    this.flash.position.set(0.3, 1.02, -0.62);
    this.group.add(this.flash);
    this.flashT = 0;
    this.walkPhase = 0;
    this.deathT = 0;
    scene.add(this.group);
    this.sync(0);
  }

  applyState(s) {
    this.targetPos.x = s.x;
    this.targetPos.y = s.y;
    this.targetPos.z = s.z;
    this.targetYaw = s.yaw;
    this.health = s.hp;
    this.alive = s.alive;
    this.kills = s.k;
    this.deaths = s.d;
    this.weaponKey = s.w;
  }

  update(dt) {
    const k = Math.min(1, dt * 14);
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x += (this.targetPos.x - this.pos.x) * k;
    this.pos.y += (this.targetPos.y - this.pos.y) * k;
    this.pos.z += (this.targetPos.z - this.pos.z) * k;

    let diff = this.targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 16);

    if (!this.alive) {
      this.deathT = Math.min(1, this.deathT + dt * 2.5);
      this.model.rotation.z = this.deathT * Math.PI * 0.48;
      this.model.position.y = -this.deathT * 0.15;
      this.nameTag.visible = this.deathT < 0.4;
    } else {
      this.deathT = 0;
      this.model.rotation.z = 0;
      this.model.position.y = 0;
      this.nameTag.visible = true;
      const moved = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ) / Math.max(dt, 0.001);
      if (moved > 0.5) {
        this.walkPhase += dt * Math.min(moved, 7) * 2.4;
        const parts = this.model.userData.parts;
        parts.legL.rotation.x = Math.sin(this.walkPhase) * 0.62;
        parts.legR.rotation.x = -Math.sin(this.walkPhase) * 0.62;
      } else {
        const parts = this.model.userData.parts;
        parts.legL.rotation.x *= 0.85;
        parts.legR.rotation.x *= 0.85;
      }
    }
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    this.sync();
  }

  sync() {
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = this.yaw;
  }

  muzzleFlash() {
    this.flashT = 0.06;
  }

  dispose(scene) {
    scene.remove(this.group);
  }
}
