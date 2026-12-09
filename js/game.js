// 游戏主逻辑：渲染、输入、射击、战斗流程
import * as THREE from 'three';
import { World } from './world.js';
import { Player, Bot, RemotePlayer, getHitboxes, rayAABB } from './entities.js';
import { WEAPON_BY_KEY, PLAYER, BOT_NAMES } from './config.js';
import { createViewModel, createMuzzleFlash } from './models.js';
import * as Audio from './audio.js';

const SENS_KEY = 'pixelstrike_sens';
const VOL_KEY = 'pixelstrike_vol';

export class Game {
  constructor(canvas, hud) {
    this.canvas = canvas;
    this.hud = hud;
    this.running = false;
    this.paused = false;
    this.mode = 'solo';
    this.remotes = new Map();
    this.bots = [];
    this.tracers = [];
    this.particles = [];
    this.effectsGroup = null;
    this.lastTime = 0;
    this.accum = 0;
    this.sens = parseFloat(localStorage.getItem(SENS_KEY) || '1');
    this.chatOpen = false;

    this.input = {
      forward: false, back: false, left: false, right: false,
      jump: false, walk: false, crouch: false, aim: false,
      firing: false
    };
    this.fireOnce = false;

    this.initThree();
    this.bindEvents();
  }

  // ---------- 初始化 ----------
  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(0.45);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setClearColor(0x8fa7b5);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9db4c0);
    this.scene.fog = new THREE.Fog(0xa8bcc6, 42, 110);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.02, 220);
    this.scene.add(this.camera);

    const hemi = new THREE.HemisphereLight(0xdce8f0, 0x6b573c, 1.15);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffeacb, 1.45);
    sun.position.set(28, 46, 18);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x9fb4d8, 0.35);
    fill.position.set(-24, 20, -30);
    this.scene.add(fill);

    this.effectsGroup = new THREE.Group();
    this.scene.add(this.effectsGroup);

    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9 });

    this.world = new World(this.scene);

    this.vmRoot = new THREE.Group();
    this.camera.add(this.vmRoot);
    this.vmFlash = createMuzzleFlash();
    this.vmFlash.scale.set(0.4, 0.4, 1);

    this.player = new Player(this.camera, this.world, 'YOU', '#e8b04b');
    this.player.onFootstep = (silent) => {
      if (!silent) Audio.playFootstep();
    };

    this.reloadVM(this.player.weapon.key);

    this.loop = this.loop.bind(this);
    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  reloadVM(key) {
    if (this.currentVM) {
      this.vmRoot.remove(this.currentVM);
      this.currentVM.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
    }
    const vm = createViewModel(key);
    vm.position.set(0.27, -0.28, -0.54);
    vm.scale.setScalar(0.7);
    this.vmRoot.add(vm);
    if (this.vmFlash.parent) this.vmFlash.parent.remove(this.vmFlash);
    const m = vm.userData.muzzle || { x: 0, y: 0, z: -0.5 };
    this.vmFlash.position.set(m.x, m.y, m.z);
    vm.add(this.vmFlash);
    this.vmFlash.visible = false;
    this.currentVM = vm;
    this.vmKey = key;
  }

  // ---------- 输入 ----------
  bindEvents() {
    document.addEventListener('keydown', (e) => {
      if (!this.running) return;
      if (this.chatOpen) return;

      switch (e.code) {
        case 'KeyW': this.input.forward = true; break;
        case 'KeyS': this.input.back = true; break;
        case 'KeyA': this.input.left = true; break;
        case 'KeyD': this.input.right = true; break;
        case 'Space': this.input.jump = true; e.preventDefault(); break;
        case 'ShiftLeft': case 'ShiftRight': this.input.walk = true; break;
        case 'ControlLeft': case 'ControlRight': this.input.crouch = true; break;
        case 'KeyR':
          if (this.player.reload()) Audio.playReload();
          break;
        case 'KeyQ':
          this.player.setWeapon(this.player.prevWeaponIndex);
          break;
        case 'Tab':
          e.preventDefault();
          this.showScoreboard(true);
          break;
        case 'KeyY':
          if (this.mode === 'online') this.openChat();
          break;
        case 'Escape':
          if (!this.locked) this.pause();
          break;
        case 'Digit1': this.switchTo(0); break;
        case 'Digit2': this.switchTo(1); break;
        case 'Digit3': this.switchTo(2); break;
        case 'Digit4': this.switchTo(3); break;
        case 'Digit5': this.switchTo(4); break;
        case 'Digit6': this.switchTo(5); break;
        default: break;
      }
    });

    document.addEventListener('keyup', (e) => {
      if (!this.running) return;
      switch (e.code) {
        case 'KeyW': this.input.forward = false; break;
        case 'KeyS': this.input.back = false; break;
        case 'KeyA': this.input.left = false; break;
        case 'KeyD': this.input.right = false; break;
        case 'Space': this.input.jump = false; break;
        case 'ShiftLeft': case 'ShiftRight': this.input.walk = false; break;
        case 'ControlLeft': case 'ControlRight': this.input.crouch = false; break;
        case 'Tab':
          if (!this.chatOpen) this.showScoreboard(false);
          break;
        default: break;
      }
    });

    document.addEventListener('mousedown', (e) => {
      if (!this.running || !this.locked) return;
      if (e.button === 0) {
        this.input.firing = true;
        this.fireOnce = true;
      } else if (e.button === 2) {
        this.input.aim = true;
        if (this.player.weapon.zoom) this.player.zoom = true;
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.input.firing = false;
      if (e.button === 2) {
        this.input.aim = false;
        this.player.zoom = false;
      }
    });

    document.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('mousemove', (e) => {
      if (!this.running || !this.locked) return;
      this.player.addLook(e.movementX, e.movementY, this.sens);
    });

    document.addEventListener('wheel', (e) => {
      if (!this.running || !this.locked) return;
      this.player.cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked && this.running && !this.chatOpen) {
        this.pause();
      }
    });

    const chatInput = document.getElementById('chat-input');
    chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = chatInput.value.trim();
        if (text && this.net) this.net.send({ t: 'chat', msg: text });
        this.closeChat();
      } else if (e.key === 'Escape') {
        this.closeChat();
      }
    });
  }

  switchTo(index) {
    if (this.player.setWeapon(index)) {
      Audio.playClick(700, 0.04, 0.1);
    }
  }

  get sensValue() {
    return this.sens;
  }

  setSens(v) {
    this.sens = v;
    localStorage.setItem(SENS_KEY, String(v));
  }

  showScoreboard(show) {
    this.scoreboardOpen = show;
    this.hud.scoreboard(this.buildScoreRows(), show);
  }

  buildScoreRows() {
    const rows = [{
      name: this.player.name + ' (你)',
      color: this.player.color,
      kills: this.player.kills,
      deaths: this.player.deaths,
      alive: this.player.alive,
      me: true
    }];
    for (const b of this.bots) {
      rows.push({ name: b.name, color: b.color, kills: b.kills, deaths: b.deaths, alive: b.alive });
    }
    for (const r of this.remotes.values()) {
      rows.push({ name: r.name, color: r.color, kills: r.kills, deaths: r.deaths, alive: r.alive });
    }
    rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    return rows;
  }

  openChat() {
    this.chatOpen = true;
    this.hud.showChatInput(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  closeChat() {
    this.chatOpen = false;
    this.hud.showChatInput(false);
    this.requestLock();
  }

  requestLock() {
    if (this.chatOpen) return;
    try {
      const pr = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
      if (pr && pr.catch) pr.catch(() => {});
    } catch {
      /* 某些浏览器需要在用户手势中调用 */
    }
  }

  pause() {
    if (!this.running) return;
    this.paused = true;
    this.input.firing = false;
    this.input.forward = this.input.back = this.input.left = this.input.right = false;
    this.hud.setPaused(true);
    if (this.onPauseState) this.onPauseState(true);
  }

  resume() {
    this.paused = false;
    this.hud.setPaused(false);
    if (this.onPauseState) this.onPauseState(false);
    this.lastTime = performance.now() / 1000;
    this.requestLock();
    Audio.resumeAudio();
  }

  // ---------- 开始 / 停止 ----------
  start(config) {
    this.config = config;
    this.mode = config.mode;
    this.net = config.net || null;
    this.hud.showMenu(false);
    this.hud.showHud(true);
    this.hud.setPaused(false);

    for (const b of this.bots) b.dispose();
    this.bots = [];
    for (const r of this.remotes.values()) r.dispose(this.scene);
    this.remotes.clear();
    for (const t of this.tracers) this.scene.remove(t);
    this.tracers = [];
    for (const p of this.particles) this.effectsGroup.remove(p.mesh);
    this.particles = [];

    if (this.mode === 'solo') {
      const count = config.bots || 0;
      const used = new Set();
      for (let i = 0; i < count; i++) {
        let name;
        do {
          name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
        } while (used.has(name));
        used.add(name);
        const bot = new Bot(this.world, this.scene, {
          name,
          difficulty: config.difficulty || 'normal',
          color: ['#d97a5a', '#5aa8d9', '#8ad95a', '#c95ad9', '#d9c85a'][i % 5]
        });
        const occupied = this.bots.map((b) => b.pos).concat([this.player.pos]);
        bot.spawn(this.world.randomSpawn(occupied));
        this.bots.push(bot);
      }
    }

    const spawn = this.world.randomSpawn(this.bots.map((b) => b.pos));
    this.player.name = config.name || 'YOU';
    this.player.reset(spawn);
    this.player.spawnProtectUntil = performance.now() / 1000 + 2.0;
    const dx = -spawn.x;
    const dz = -spawn.z;
    this.player.yaw = Math.atan2(-dx, -dz);
    this.player.pitch = 0;
    this.respawnTimer = 0;
    this.locked = false;
    this.paused = false;
    this.running = true;
    this.lastTime = performance.now() / 1000;
    this.hud.setScore(0, 0);
    this.hud.centerMessage(this.mode === 'online' ? '加入战斗' : '击杀敌人 · 目标：最高分', 2000);
    this.requestLock();
    Audio.resumeAudio();

    if (!this.rafId) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  stop() {
    this.running = false;
    this.paused = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.showHud(false);
    this.hud.showMenu(true);
    this.hud.setPaused(false);
    if (this.net) {
      this.net.close();
      this.net = null;
    }
    for (const b of this.bots) b.dispose();
    this.bots = [];
    for (const r of this.remotes.values()) r.dispose(this.scene);
    this.remotes.clear();
  }

  // ---------- 主循环 ----------
  loop(ts) {
    this.rafId = requestAnimationFrame(this.loop);
    const now = ts / 1000;
    let dt = now - this.lastTime;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this.lastTime = now;

    if (this.running && !this.paused) {
      this.update(dt, now);
    }
    if (this.running) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  update(dt, now) {
    const p = this.player;

    // 换弹提示
    const a = p.currentAmmo;
    const needReload = !p.weapon.melee && a.mag === 0 && a.reserve > 0 && p.alive;
    this.hud.reloadHint(needReload);

    p.update(dt, this.input);

    if (p.alive) {
      // 开火
      const auto = p.weapon.auto;
      if (this.input.firing && (auto || this.fireOnce)) {
        this.fireOnce = false;
        this.playerShoot(now);
      }
    }

    // 机器人
    for (const bot of this.bots) {
      if (!bot.alive && bot.respawnAt && now >= bot.respawnAt) {
        const spawn = this.world.randomSpawn(this.allAlivePositions());
        bot.spawn(spawn);
        bot.respawnAt = 0;
      }
      const targets = [p, ...this.bots.filter((b) => b !== bot), ...this.remotes.values()];
      bot.update(dt, now, targets, {
        onBotShoot: (shooter, weapon) => this.onEnemyShot(shooter, weapon),
        onBotRay: (shooter, dir) => this.onEnemyRay(shooter, dir),
        onBotHit: (shooter, target, dmg, head) => {
          this.applyDamage(target, dmg, head ? 'head' : 'body', weapon_(shooter.weapon.key), shooter, head);
        }
      });
      if (!bot.alive && !bot.respawnAt) {
        bot.respawnAt = now + PLAYER.respawnTime + Math.random() * 2;
      }
    }

    // 远程玩家
    for (const r of this.remotes.values()) r.update(dt);

    this.resolveEntityOverlap();

    // 玩家死亡重生
    if (!p.alive) {
      this.respawnTimer += dt;
      if (this.respawnTimer >= PLAYER.respawnTime) {
        this.respawnTimer = 0;
        const spawn = this.world.randomSpawn(this.allAlivePositions());
        p.respawn(spawn);
        p.spawnProtectUntil = now + 2.0;
        this.hud.centerMessage('重生', 900);
        this.hud.setHealth(100);
        if (this.net) this.net.send({ t: 'respawn' });
      }
    }

    // 网络同步
    if (this.net && this.net.connected) {
      this.net.sendState(p, now);
    }

    // 特效
    this.updateEffects(dt);
    this.updateViewModel(dt, now);

    // HUD
    this.hud.setHealth(p.health);
    this.hud.setScore(p.kills, p.deaths);
    this.hud.setWeapon(p);
    this.hud.setCrosshair(p.currentSpread(now), p.zoom);
    if (this.scoreboardOpen && Math.random() < 0.05) {
      this.hud.scoreboard(this.buildScoreRows(), true);
    }
  }

  allAlivePositions() {
    const list = [];
    if (this.player.alive) list.push(this.player.pos);
    for (const b of this.bots) if (b.alive) list.push(b.pos);
    for (const r of this.remotes.values()) if (r.alive) list.push(r.pos);
    return list;
  }

  // 防止角色互相重叠（玩家不会被推动）
  resolveEntityOverlap() {
    const list = [this.player, ...this.bots, ...this.remotes.values()].filter((e) => e.alive);
    const minD = 0.66;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        let d = Math.hypot(dx, dz);
        let nx;
        let nz;
        if (d < 1e-3) {
          const ang = (i * 2.399 + j) % (Math.PI * 2);
          nx = Math.cos(ang);
          nz = Math.sin(ang);
          d = 0;
        } else {
          nx = dx / d;
          nz = dz / d;
        }
        if (d >= minD) continue;
        const push = (minD - d) / 2;
        const aFixed = a === this.player;
        const bFixed = b === this.player;
        if (!aFixed) { a.pos.x -= nx * push; a.pos.z -= nz * push; }
        if (!bFixed) { b.pos.x += nx * push; b.pos.z += nz * push; }
        if (!aFixed) this.world.collide(a.pos, PLAYER.radius, true);
        if (!bFixed) this.world.collide(b.pos, PLAYER.radius, true);
      }
    }
  }

  // ---------- 射击 ----------
  playerShoot(now) {
    const p = this.player;
    const res = p.fire(now);
    if (!res) return;
    if (res.empty) {
      Audio.playClick(260, 0.04, 0.12);
      return;
    }

    const { dirs, origin, weapon } = res;
    this.muzzleFlashT = 0.05;
    this.vmFlash.visible = true;
    Audio.playShot(weapon.sound);

    const targets = [...this.bots.filter((b) => b.alive), ...[...this.remotes.values()].filter((r) => r.alive)];
    let anyHit = false;
    let anyKill = false;

    for (const dir of dirs) {
      const result = this.hitscan(origin, dir, weapon, targets);
      if (result.hit && result.hit.target) {
        const t = result.hit.target;
        const dmg = weapon.damage * this.partMultiplier(result.hit.part, weapon) * this.falloffOf(weapon, result.hit.dist);
        const head = result.hit.part === 'head';
        anyHit = true;
        this.spark(result.hit.point, true);
        if (t.isRemote) {
          // 联机：把伤害发给对方
          if (this.net) {
            this.net.send({
              t: 'hit',
              target: t.id,
              dmg: Math.round(dmg),
              head,
              w: weapon.key
            });
          }
        } else {
          const died = this.applyDamage(t, dmg, result.hit.part, weapon.key, p, head);
          if (died) anyKill = true;
        }
      } else if (result.wall) {
        this.spark(result.wall.point, false);
      }
      // 曳光（只对非霰弹或首发）
      if (dirs.length <= 2 || Math.random() < 0.4) {
        const end = result.hit
          ? result.hit.point
          : (result.wall ? result.wall.point : {
            x: origin.x + dir.x * weapon.range,
            y: origin.y + dir.y * weapon.range,
            z: origin.z + dir.z * weapon.range
          });
        this.addTracer(
          { x: this.camera.position.x, y: this.camera.position.y - 0.12, z: this.camera.position.z },
          end
        );
      }
    }

    if (anyHit) {
      this.hud.hitmarker(anyKill);
      Audio.playHit(false);
    }

    if (this.net) {
      this.net.send({
        t: 'shot',
        o: [+this.camera.position.x.toFixed(2), +this.camera.position.y.toFixed(2), +this.camera.position.z.toFixed(2)],
        d: dirs.map((d) => [+d.x.toFixed(3), +d.y.toFixed(3), +d.z.toFixed(3)]),
        w: weapon.key,
        snd: weapon.sound.freq
      });
    }
  }

  hitscan(origin, dir, weapon, targets) {
    const wall = this.world.raycast(origin, dir, weapon.range);
    let bestDist = wall ? wall.dist : weapon.range;
    let hit = null;

    for (const t of targets) {
      if (!t.alive) continue;
      for (const hb of getHitboxes(t)) {
        const d = rayAABB(origin, dir, hb.min, hb.max);
        if (d > 0 && d < bestDist) {
          bestDist = d;
          hit = {
            target: t,
            part: hb.part,
            dist: d,
            point: { x: origin.x + dir.x * d, y: origin.y + dir.y * d, z: origin.z + dir.z * d }
          };
        }
      }
    }
    return { hit, wall: wall && (!hit || wall.dist < bestDist + 0.001) ? wall : null };
  }

  partMultiplier(part, weapon) {
    if (part === 'head') return weapon.headMult;
    if (part === 'legs') return 0.75;
    return 1;
  }

  falloffOf(weapon, dist) {
    if (dist <= weapon.falloffStart) return 1;
    if (dist >= weapon.falloffEnd) return weapon.falloffMin;
    const t = (dist - weapon.falloffStart) / (weapon.falloffEnd - weapon.falloffStart);
    return 1 + (weapon.falloffMin - 1) * t;
  }

  applyDamage(target, amount, part, weaponKey, attacker, head) {
    if (!target || !target.alive) return false;
    if (target === this.player && performance.now() / 1000 < (this.player.spawnProtectUntil || 0)) {
      return false;
    }
    const died = target.takeDamage(amount);

    if (target === this.player) {
      this.hud.damageFlash();
      Audio.playHurt();
      if (died) {
        Audio.playDeath();
        if (this.net) {
          this.net.send({
            t: 'died',
            by: attacker && attacker.netId ? attacker.netId : 0,
            w: weaponKey,
            head
          });
        }
        this.hud.centerMessage(`被 ${attacker ? attacker.name : '环境'} 击杀`, 2200);
      }
    } else {
      if (Math.random() < 0.5) Audio.playImpact();
    }

    if (died) this.registerKill(attacker || this.player, target, weaponKey, head);
    return died;
  }

  registerKill(killer, victim, weaponKey, head) {
    const killerIsPlayer = killer === this.player;
    const victimIsPlayer = victim === this.player;

    if (killer && killer !== victim) {
      killer.kills = (killer.kills || 0) + 1;
    }

    if (killerIsPlayer) {
      this.hud.hitmarker(true);
      Audio.playKill();
      this.hud.centerMessage(head ? '爆头击杀！' : '击杀！', 1100);
      this.hud.setScore(this.player.kills, this.player.deaths);
    }

    this.hud.feed(
      killerIsPlayer ? '你' : (killer.name || ''),
      victimIsPlayer ? '你' : victim.name,
      weaponKey,
      head
    );
  }

  // ---------- 敌人视觉/听觉效果 ----------
  onEnemyShot(shooter, weapon) {
    const d = Math.hypot(
      shooter.pos.x - this.player.pos.x,
      shooter.pos.y - this.player.pos.y,
      shooter.pos.z - this.player.pos.z
    );
    const volScale = Math.max(0.08, 1 - d / 70);
    if (Math.random() < 0.85) {
      Audio.playShot({ ...weapon.sound, noise: (weapon.sound.noise || 0.5) * volScale });
    }
    this.spawnEnemyTracer(shooter);
  }

  onEnemyRay(shooter, dir) {
    // 敌人射线命中墙面时也产生火花（简化：只做曳光）
    const origin = { x: shooter.eyePos.x, y: shooter.eyePos.y, z: shooter.eyePos.z };
    const wall = this.world.raycast(origin, dir, shooter.weapon.range);
    if (wall) {
      this.addTracer(origin, wall.point, 0xc98b4a);
    }
  }

  spawnEnemyTracer(shooter) {
    // 简化：从敌人枪口朝玩家方向画短曳光
    const from = { x: shooter.pos.x, y: shooter.pos.y + 1.3, z: shooter.pos.z };
    const to = {
      x: from.x + (this.player.pos.x - from.x) * 0.5,
      y: from.y + (this.player.pos.y + 1.2 - from.y) * 0.5,
      z: from.z + (this.player.pos.z - from.z) * 0.5
    };
    this.addTracer(from, to, 0xffc86b);
  }

  // ---------- 网络事件 ----------
  handleNetMessage(type, msg) {
    switch (type) {
      case 'snap':
        this.applySnapshot(msg.players);
        break;
      case 'shot': {
        const wpn = WEAPON_BY_KEY[msg.w] || WEAPON_BY_KEY.rifle;
        const o = { x: msg.o[0], y: msg.o[1], z: msg.o[2] };
        const d = { x: msg.d[0], y: msg.d[1], z: msg.d[2] };
        Audio.playShot(wpn.sound);
        const wall = this.world.raycast(o, d, wpn.range);
        if (wall) this.addTracer(o, wall.point, 0xffd27a);
        break;
      }
      case 'hit': {
        // 本地玩家被远程玩家击中
        const from = this.remotes.get(msg.from);
        const dmg = msg.dmg * 0.9;
        const died = this.applyDamage(this.player, dmg, msg.head ? 'head' : 'body', msg.w, from || { name: '敌人' }, msg.head);
        if (died) {
          this.hud.centerMessage(`被 ${from ? from.name : '敌人'} 击杀`, 2200);
        }
        break;
      }
      case 'kill':
        this.hud.feed(msg.killer, msg.victim, msg.w, msg.head);
        break;
      case 'sys':
        this.hud.systemMessage(msg.msg);
        break;
      case 'chat':
        this.hud.chat(msg.name, msg.color, msg.msg);
        break;
      case 'leave':
        this.removeRemote(msg.id);
        break;
      case 'close':
        this.hud.systemMessage('与服务器断开连接');
        break;
      default:
        break;
    }
  }

  applySnapshot(list) {
    const seen = new Set();
    for (const s of list) {
      if (this.net && s.id === this.net.id) continue;
      seen.add(s.id);
      let r = this.remotes.get(s.id);
      if (!r) {
        r = new RemotePlayer(this.scene, s);
        r.netId = s.id;
        this.remotes.set(s.id, r);
      } else {
        r.name = s.name;
        r.kills = s.k;
        r.deaths = s.d;
      }
      r.applyState(s);
    }
    for (const id of [...this.remotes.keys()]) {
      if (!seen.has(id)) this.removeRemote(id);
    }
  }

  removeRemote(id) {
    const r = this.remotes.get(id);
    if (r) {
      r.dispose(this.scene);
      this.remotes.delete(id);
    }
  }

  // ---------- 特效 ----------
  addTracer(from, to, color = 0xffe9a8) {
    const a = new THREE.Vector3(from.x, from.y, from.z);
    const b = new THREE.Vector3(to.x, to.y, to.z);
    const dist = a.distanceTo(b);
    if (dist < 0.05) return;
    const geo = new THREE.BoxGeometry(0.022, 0.022, dist);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.lookAt(b);
    this.effectsGroup.add(mesh);
    this.tracers.push({ mesh, life: 0.07, maxLife: 0.07 });
  }

  spark(point, isHit) {
    const count = isHit ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const size = 0.04 + Math.random() * 0.04;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size, size, size),
        new THREE.MeshBasicMaterial({ color: isHit ? 0xd94a2f : 0xd8c08a })
      );
      mesh.position.set(point.x, point.y, point.z);
      this.effectsGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: {
          x: (Math.random() - 0.5) * 3.5,
          y: Math.random() * 3 + 1,
          z: (Math.random() - 0.5) * 3.5
        },
        life: 0.35 + Math.random() * 0.25
      });
    }
    Audio.playImpact();
  }

  updateEffects(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.mesh.material.opacity = Math.max(0, (t.life / t.maxLife) * 0.85);
      if (t.life <= 0) {
        this.effectsGroup.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 12 * dt;
      p.mesh.position.x += p.vel.x * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.position.z += p.vel.z * dt;
      if (p.mesh.position.y < 0) p.mesh.position.y = 0;
      if (p.life <= 0) {
        this.effectsGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    if (this.muzzleFlashT > 0) {
      this.muzzleFlashT -= dt;
      if (this.muzzleFlashT <= 0) this.vmFlash.visible = false;
    }
  }

  updateViewModel(dt, now) {
    const p = this.player;
    if (this.vmKey !== p.weapon.key) this.reloadVM(p.weapon.key);
    const vm = this.currentVM;
    if (!vm) return;

    p.vmRecoil = Math.max(0, p.vmRecoil - dt * 7.5);
    const r = p.vmRecoil;

    let reloadT = 0;
    if (p.reloadingUntil) {
      const prog = 1 - (p.reloadingUntil - now) / p.weapon.reload;
      reloadT = Math.sin(Math.max(0, Math.min(1, prog)) * Math.PI);
    }
    let switchT = 0;
    if (now < p.nextSwitchAt) {
      switchT = Math.min(1, (p.nextSwitchAt - now) / 0.42);
    }

    const bobX = Math.sin(p.bobPhase) * 0.012;
    const bobY = Math.abs(Math.cos(p.bobPhase)) * 0.012;
    const target = vm;
    target.position.set(
      0.27 + bobX,
      -0.28 + bobY - switchT * 0.4 - reloadT * 0.14,
      -0.54 + r * 0.055
    );
    target.rotation.set(-r * 0.16 + reloadT * 0.55 + switchT * 0.3, reloadT * 0.25, switchT * 0.5);
    target.visible = !(p.zoom && p.weapon.zoom) && p.alive;
  }
}

function weapon_(key) {
  return key || 'rifle';
}
