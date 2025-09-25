process.env.UV_THREADPOOL_SIZE = 256;
try {
  process.setpriority(process.pid, -20);
  if (process.platform === 'win32') {
    require('child_process').execSync(`powershell "Get-Process -Id ${process.pid} | ForEach-Object { $_.PriorityClass = 'RealTime' }"`);
    require('child_process').execSync(`powershell "$Process = Get-Process -Id ${process.pid}; $Process.ProcessorAffinity = 1"`);
  }
} catch {}

import http2 from 'http2';
import WebSocket from 'ws';
import fs from 'fs';

const wiase = '';
const ucht = '';

let mfaToken = '';
let vanity;
const guilds = {};
let ws;
let heartbeatTimer;

const client = http2.connect('https://canary.discord.com');
client.on('connect', connectWebSocket);
client.on('error', () => reconnect());
client.on('close', () => reconnect());

const sendPatchRequest = (code) => {
  const makeReq = () => {
    return new Promise((resolve, reject) => {
      const req = client.request({
        ':method': 'PATCH',
        ':path': `/api/v9/guilds/${TARGET_GUILD_ID}/vanity-url`,
        'authorization': TOKEN,
        'x-discord-mfa-authorization': mfaToken,
        'user-agent': 'Chrome/124',
        'x-super-properties': 'eyJicm93c2VyIjoiQ2hyb21lIiwiYnJvd3Nlcl91bWVyX2FnZW50IjoiQ2hyb21lIiwiY2xpZW50X251bWlsZF9udW1iZXIiOjM1NTYyNH0==',
        'content-type': 'application/json',
      });

      req.on('end', resolve);
      req.on('error', reject);

      req.write(JSON.stringify({ code }));
      req.end();
    });
  };

  (Array(1).fill(0).map(() => makeReq())).catch(() => {});

  setTimeout(() => {
    makeReq().catch(() => {});
  }, 10000);
};

setInterval(() => {
  if (client.destroyed) process.exit();
  const req = client.request({
    ':method': 'HEAD',
    ':path': '/api/users/@me',
    'authorization': TOKEN
  });
  req.end();
}, 3000);

function connectWebSocket() {
  ws = new WebSocket('wss://gateway.discord.gg/');

  ws.onopen = () => {};
  ws.onclose = () => { reconnect(); };
  ws.onerror = () => { reconnect(); };

  ws.onmessage = (message) => {
    try {
      const { d, op, t } = JSON.parse(message.data);
      switch (t) {
        case 'GUILD_UPDATE': {
          const existing = guilds[d.guild_id];
          if (existing && existing !== d.vanity_url_code) {
            vanity = existing;
            sendPatchRequest(existing);
          }
          break;
        }
        case 'READY': {
          d.guilds.forEach(({ id, vanity_url_code }) => {
            if (vanity_url_code) guilds[id] = vanity_url_code;
          });
          break;
        }
      }

      if (op === 10) {
        ws.send(JSON.stringify({
          op: 2, d: {
            token: TOKEN,
            intents: 1 << 0,
            properties: { os: 'linux', browser: 'firefox', device: 'wiase x iced' }
          }
        }));

        if (!heartbeatTimer) {
          heartbeatTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ op: 1, d: {} }));
            }
          }, d.heartbeat_interval * (0.85 + Math.random() * 0.3));
        }
      }

      if (op === 7) reconnect();
    } catch {}
  };
}

function reconnect() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = null;
  setTimeout(() => { connectWebSocket(); }, 3000);
}

const loadMfaToken = () => {
  fs.readFile('mfa.txt', 'utf8', (err, data) => {
    if (!err) mfaToken = data.trim();
  });
};
loadMfaToken();
fs.watch('mfa.txt', (eventType) => {
  if (eventType === 'change') loadMfaToken();
});
