// 入口：菜单、模式选择、生命周期
import { Game } from './game.js';
import { HUD } from './hud.js';
import { Net } from './net.js';
import { setVolume, initAudio } from './audio.js';

const canvas = document.getElementById('game');
const hud = new HUD();
const game = new Game(canvas, hud);

const SENS_KEY = 'pixelstrike_sens';
const VOL_KEY = 'pixelstrike_vol';
const NAME_KEY = 'pixelstrike_name';

// ---------- 菜单 Tab ----------
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.add('hidden'));
    tab.classList.add('active');
    const panel = document.querySelector(`.panel[data-panel="${tab.dataset.tab}"]`);
    if (panel) panel.classList.remove('hidden');
  });
});

// ---------- 滑块 ----------
const botCount = document.getElementById('bot-count');
const botCountVal = document.getElementById('bot-count-val');
botCount.addEventListener('input', () => {
  botCountVal.textContent = botCount.value;
});

// ---------- 昵称 ----------
const nickInput = document.getElementById('nick');
nickInput.value = localStorage.getItem(NAME_KEY) || '';
nickInput.addEventListener('input', () => {
  localStorage.setItem(NAME_KEY, nickInput.value);
});

// ---------- 服务器地址 ----------
const serverInput = document.getElementById('server-url');
function defaultServer() {
  if (location.protocol === 'file:') return 'ws://localhost:8080/ws';
  const host = location.host || 'localhost:8080';
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${host}/ws`;
}
serverInput.value = defaultServer();

// GitHub Pages 等纯静态托管无法运行 WebSocket 服务，给出明确提示
const staticHost = /\.github\.io$/i.test(location.hostname);
if (staticHost) {
  const note = document.querySelector('.panel[data-panel="online"] .note');
  if (note) {
    note.textContent = '当前为静态托管（GitHub Pages），只能游玩单机模式。外网联机请把上面的服务器地址改成你自建的 Node 服务地址（例如 Render / Railway 部署的 wss 地址）。';
  }
}

function toWsUrl(input) {
  let s = (input || '').trim();
  if (!s) s = location.host || 'localhost:8080';
  if (!/^wss?:\/\//i.test(s)) {
    if (/^https?:\/\//i.test(s)) s = s.replace(/^https/i, 'ws');
    else s = 'ws://' + s;
  }
  s = s.replace(/\/+$/, '');
  if (!/\/ws$/i.test(s)) s += '/ws';
  return s;
}

function playerName() {
  const n = (nickInput.value || '').trim();
  return (n || 'PLAYER').toUpperCase().slice(0, 12);
}

// ---------- 单人 ----------
document.getElementById('btn-solo').addEventListener('click', () => {
  initAudio();
  game.start({
    mode: 'solo',
    bots: parseInt(botCount.value, 10),
    difficulty: document.getElementById('bot-diff').value,
    name: playerName()
  });
});

// ---------- 联机 ----------
const btnOnline = document.getElementById('btn-online');
let connecting = false;

btnOnline.addEventListener('click', async () => {
  if (connecting) return;
  connecting = true;
  initAudio();
  const url = toWsUrl(serverInput.value);
  serverInput.value = url;
  btnOnline.textContent = '连接中…';
  const net = new Net();
  try {
    const welcome = await net.connect(url, playerName());

    net.on('snap', (msg) => game.handleNetMessage('snap', msg));
    net.on('shot', (msg) => game.handleNetMessage('shot', msg));
    net.on('hit', (msg) => game.handleNetMessage('hit', msg));
    net.on('kill', (msg) => game.handleNetMessage('kill', msg));
    net.on('sys', (msg) => game.handleNetMessage('sys', msg));
    net.on('chat', (msg) => game.handleNetMessage('chat', msg));
    net.on('leave', (msg) => game.handleNetMessage('leave', msg));
    net.on('close', () => game.handleNetMessage('close', {}));

    game.start({ mode: 'online', net, name: playerName() });
    if (welcome && welcome.snap) game.applySnapshot(welcome.snap.players);
  } catch (err) {
    hud.systemMessage(err.message || '连接失败');
    alert(err.message || '连接失败');
  } finally {
    connecting = false;
    btnOnline.textContent = '加入战斗';
  }
});

// ---------- 暂停菜单 ----------
document.getElementById('btn-resume').addEventListener('click', () => game.resume());
document.getElementById('btn-quit').addEventListener('click', () => {
  game.stop();
  location.reload();
});

const sensInput = document.getElementById('sens');
const sensVal = document.getElementById('sens-val');
sensInput.value = localStorage.getItem(SENS_KEY) || '1';
sensVal.textContent = Number(sensInput.value).toFixed(1);
game.setSens(parseFloat(sensInput.value));
sensInput.addEventListener('input', () => {
  const v = parseFloat(sensInput.value);
  sensVal.textContent = v.toFixed(1);
  game.setSens(v);
});

const volInput = document.getElementById('vol');
const volVal = document.getElementById('vol-val');
volInput.value = localStorage.getItem(VOL_KEY) || '0.6';
volVal.textContent = Math.round(parseFloat(volInput.value) * 100);
setVolume(parseFloat(volInput.value));
volInput.addEventListener('input', () => {
  const v = parseFloat(volInput.value);
  volVal.textContent = Math.round(v * 100);
  setVolume(v);
  localStorage.setItem(VOL_KEY, String(v));
});

// 点击任意处恢复音频上下文
document.addEventListener('click', () => initAudio(), { once: true });

// 页面初始化
hud.showMenu(true);
hud.loading(false);
canvas.focus && canvas.focus();

// 调试入口（便于在控制台检查状态）
window.__game = game;
