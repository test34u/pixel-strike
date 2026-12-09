// HUD 与界面更新
import { WEAPONS } from './config.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.el = {
      hud: $('hud'),
      menu: $('menu'),
      pause: $('pause'),
      crosshair: $('crosshair'),
      hitmarker: $('hitmarker'),
      damage: $('damage'),
      hpVal: $('hp-val'),
      hpBar: $('hp-bar'),
      kVal: $('k-val'),
      dVal: $('d-val'),
      kills: $('my-kills'),
      weaponName: $('weapon-name'),
      ammoMag: $('ammo-mag'),
      ammoRes: $('ammo-res'),
      slots: $('weapon-slots'),
      feed: $('feed'),
      scoreboard: $('scoreboard'),
      sbBody: $('sb-body'),
      centerMsg: $('center-msg'),
      reloadHint: $('reload-hint'),
      chatBar: $('chat-bar'),
      chatInput: $('chat-input'),
      loading: $('loading')
    };
    this.slotEls = [];
    this.buildSlots();
    this.damageTimer = 0;
  }

  buildSlots() {
    this.el.slots.innerHTML = '';
    WEAPONS.forEach((w) => {
      const d = document.createElement('div');
      d.className = 'wslot';
      d.textContent = `${w.slot} ${w.short}`;
      this.el.slots.appendChild(d);
      this.slotEls.push(d);
    });
  }

  showMenu(show) {
    this.el.menu.classList.toggle('hidden', !show);
    this.el.hud.classList.toggle('hidden', show);
  }

  showHud(show) {
    this.el.hud.classList.toggle('hidden', !show);
  }

  setPaused(paused) {
    this.el.pause.classList.toggle('hidden', !paused);
  }

  setHealth(hp) {
    const v = Math.max(0, Math.round(hp));
    this.el.hpVal.textContent = v;
    this.el.hpBar.style.width = `${v}%`;
    this.el.hpBar.classList.toggle('low', v <= 35);
  }

  setScore(k, d) {
    this.el.kVal.textContent = k;
    this.el.dVal.textContent = d;
    this.el.kills.textContent = k;
  }

  setWeapon(player) {
    const w = player.weapon;
    const a = player.ammo[w.key];
    this.el.weaponName.textContent = w.name;
    if (w.melee) {
      this.el.ammoMag.textContent = '—';
      this.el.ammoRes.textContent = '—';
    } else {
      this.el.ammoMag.textContent = a.mag;
      this.el.ammoRes.textContent = a.reserve;
    }
    this.slotEls.forEach((el, i) => el.classList.toggle('active', i === player.weaponIndex));
  }

  setCrosshair(spread, zoom) {
    const gap = Math.max(3, Math.min(46, 4 + spread * 520));
    const len = zoom ? 10 : 7;
    const cs = this.el.crosshair.style;
    cs.setProperty('--gap', `${gap.toFixed(1)}px`);
    cs.setProperty('--len', `${len}px`);
    this.el.crosshair.style.opacity = zoom ? '0.35' : '1';
  }

  hitmarker(kill = false) {
    const h = this.el.hitmarker;
    h.classList.remove('show', 'kill');
    void h.offsetWidth;
    h.classList.add('show');
    if (kill) h.classList.add('kill');
  }

  damageFlash() {
    const d = this.el.damage;
    d.style.opacity = '0.85';
    clearTimeout(this.damageTimer);
    this.damageTimer = setTimeout(() => { d.style.opacity = '0'; }, 90);
  }

  centerMessage(text, duration = 1200) {
    const c = this.el.centerMsg;
    c.textContent = text;
    c.classList.add('show');
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => c.classList.remove('show'), duration);
  }

  reloadHint(show) {
    this.el.reloadHint.classList.toggle('show', show);
  }

  feed(killer, victim, weaponKey, head) {
    const w = WEAPONS.find((x) => x.key === weaponKey);
    const label = w ? w.short : (weaponKey || '').toUpperCase();
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.innerHTML = killer
      ? `<span class="k">${escapeHtml(killer)}</span> <span>[${label}${head ? ' · <span class="hs">HS</span>' : ''}]</span> <span class="v">${escapeHtml(victim)}</span>`
      : `<span class="v">${escapeHtml(victim)}</span> <span>[${label}]</span>`;
    this.el.feed.appendChild(item);
    setTimeout(() => item.remove(), 5200);
    while (this.el.feed.children.length > 6) this.el.feed.firstChild.remove();
  }

  systemMessage(text) {
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.innerHTML = `<span class="v">${escapeHtml(text)}</span>`;
    this.el.feed.appendChild(item);
    setTimeout(() => item.remove(), 5000);
  }

  chat(name, color, msg) {
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.innerHTML = `<span class="k" style="color:${color}">${escapeHtml(name)}:</span> <span class="v">${escapeHtml(msg)}</span>`;
    this.el.feed.appendChild(item);
    setTimeout(() => item.remove(), 7000);
  }

  scoreboard(rows, show) {
    this.el.scoreboard.classList.toggle('hidden', !show);
    if (!show) return;
    this.el.sbBody.innerHTML = rows.map((r) => `
      <tr class="${r.me ? 'me' : ''} ${r.alive ? '' : 'dead'}">
        <td><span class="dot" style="background:${r.color}"></span>${escapeHtml(r.name)}</td>
        <td>${r.kills}</td>
        <td>${r.deaths}</td>
        <td>${r.alive ? '存活' : '阵亡'}</td>
      </tr>`).join('');
  }

  showChatInput(show) {
    this.el.chatBar.classList.toggle('hidden', !show);
    if (show) {
      this.el.chatInput.value = '';
      setTimeout(() => this.el.chatInput.focus(), 10);
    }
  }

  loading(show) {
    this.el.loading.classList.toggle('hidden', !show);
  }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
