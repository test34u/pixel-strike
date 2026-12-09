// 联机客户端封装
export class Net {
  constructor() {
    this.ws = null;
    this.id = 0;
    this.connected = false;
    this.handlers = new Map();
    this.lastStateSent = 0;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
  }

  emit(type, data) {
    const list = this.handlers.get(type);
    if (list) for (const fn of list) fn(data);
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  connect(url, name) {
    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        this.ws = new WebSocket(url);
      } catch (e) {
        reject(new Error('服务器地址无效'));
        return;
      }
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { this.ws.close(); } catch { /* ignore */ }
        reject(new Error('连接超时，请检查服务器地址'));
      }, 7000);

      this.ws.onopen = () => {
        this.send({ t: 'join', name });
      };

      this.ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.t === 'welcome') {
          this.id = msg.id;
          this.connected = true;
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(msg);
          }
          this.emit('welcome', msg);
          return;
        }
        if (msg.t === 'full') {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error('服务器已满（最多 10 人）'));
          }
          return;
        }
        this.emit(msg.t, msg);
      };

      this.ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error('无法连接服务器'));
      };

      this.ws.onclose = () => {
        const was = this.connected;
        this.connected = false;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('连接被关闭'));
          return;
        }
        if (was) this.emit('close', {});
      };
    });
  }

  sendState(player, now) {
    if (now - this.lastStateSent < 0.05) return;
    this.lastStateSent = now;
    this.send({
      t: 'st',
      x: +player.pos.x.toFixed(2),
      y: +player.pos.y.toFixed(2),
      z: +player.pos.z.toFixed(2),
      yaw: +player.yaw.toFixed(3),
      pitch: +player.pitch.toFixed(3),
      w: player.weapon.key,
      hp: Math.round(player.health),
      alive: player.alive,
      k: player.kills,
      d: player.deaths
    });
  }

  close() {
    this.connected = false;
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
  }
}
