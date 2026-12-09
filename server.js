const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const ROOT = __dirname;
const MAX_PLAYERS = 10;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(ROOT, path.normalize(urlPath).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });

const COLORS = ['#e8b04b', '#4bb3e8', '#8be84b', '#e84b8b', '#b34be8', '#e8624b', '#4be8c6', '#e8e04b', '#9a9a9a', '#e8e8e8'];
let nextId = 1;
const players = new Map(); // id -> {id,name,color,state,socket}

function makePlayer(name) {
  const id = nextId++;
  return {
    id,
    name: name || 'PLAYER',
    color: COLORS[(id - 1) % COLORS.length],
    state: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, w: 'rifle', hp: 100, alive: true, k: 0, d: 0 },
    socket: null
  };
}

function snapshot() {
  const list = [];
  for (const p of players.values()) {
    list.push({ id: p.id, name: p.name, color: p.color, ...p.state });
  }
  return { t: 'snap', players: list };
}

function broadcast(msg, exceptId) {
  const data = JSON.stringify(msg);
  for (const p of players.values()) {
    if (p.id === exceptId) continue;
    if (p.socket && p.socket.readyState === 1) p.socket.send(data);
  }
}

wss.on('connection', (socket) => {
  let me = null;

  socket.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.t === 'join') {
      if (players.size >= MAX_PLAYERS) {
        socket.send(JSON.stringify({ t: 'full' }));
        return;
      }
      me = makePlayer(String(msg.name || 'PLAYER').slice(0, 14).toUpperCase());
      me.socket = socket;
      players.set(me.id, me);
      socket.send(JSON.stringify({
        t: 'welcome',
        id: me.id,
        color: me.color,
        snap: snapshot()
      }));
      broadcast({ t: 'sys', msg: `${me.name} 加入了战斗` });
      return;
    }

    if (!me) return;

    if (msg.t === 'st') {
      const s = me.state;
      if (typeof msg.x === 'number') s.x = msg.x;
      if (typeof msg.y === 'number') s.y = msg.y;
      if (typeof msg.z === 'number') s.z = msg.z;
      if (typeof msg.yaw === 'number') s.yaw = msg.yaw;
      if (typeof msg.pitch === 'number') s.pitch = msg.pitch;
      if (typeof msg.w === 'string') s.w = msg.w;
      if (typeof msg.hp === 'number') s.hp = msg.hp;
      if (typeof msg.alive === 'boolean') s.alive = msg.alive;
      return;
    }

    if (msg.t === 'shot') {
      broadcast({ t: 'shot', id: me.id, o: msg.o, d: msg.d, w: msg.w, snd: msg.snd }, me.id);
      return;
    }

    if (msg.t === 'hit') {
      const target = players.get(msg.target);
      if (target && target.socket && target.socket.readyState === 1) {
        target.socket.send(JSON.stringify({ t: 'hit', from: me.id, dmg: msg.dmg, head: !!msg.head, w: msg.w }));
      }
      return;
    }

    if (msg.t === 'died') {
      const killer = players.get(msg.by);
      me.state.d++;
      me.state.alive = false;
      if (killer && killer !== me) {
        killer.state.k++;
        broadcast({ t: 'kill', killer: killer.name, victim: me.name, w: msg.w || 'rifle', head: !!msg.head });
      } else {
        broadcast({ t: 'kill', killer: '', victim: me.name, w: msg.w || 'rifle', head: !!msg.head });
      }
      return;
    }

    if (msg.t === 'respawn') {
      me.state.alive = true;
      me.state.hp = 100;
      return;
    }

    if (msg.t === 'chat') {
      const text = String(msg.msg || '').slice(0, 80);
      if (text) broadcast({ t: 'chat', name: me.name, color: me.color, msg: text });
    }
  });

  socket.on('close', () => {
    if (!me) return;
    players.delete(me.id);
    broadcast({ t: 'leave', id: me.id });
    broadcast({ t: 'sys', msg: `${me.name} 离开了战斗` });
  });
});

setInterval(() => {
  if (players.size === 0) return;
  broadcast(snapshot());
}, 60);

server.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  console.log('');
  console.log('  ██  PIXEL STRIKE 已启动');
  console.log(`  本机:   http://localhost:${PORT}`);
  ips.forEach((ip) => console.log(`  局域网: http://${ip}:${PORT}   (同一 WiFi 下可联机)`));
  console.log('');
});
