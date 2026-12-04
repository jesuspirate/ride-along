#!/usr/bin/env node
/* Ride along: an optional tiny server. Ride along is a plain static site and runs from any
   web host. This adds one thing static hosting cannot do: passing button presses from a phone
   to the TV, so the phone can be the remote. No dependencies, nothing stored, no accounts. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };
const SERVED = /^\/(index\.html|remote\.html|sw\.js|manifest\.webmanifest|(css|js|vendor|fonts|icons|voice)\/[\w.-]+)$/;
const MAX_ROOMS = 2000, MAX_PER_ROOM = 6, MAX_BODY = 2048;

function createServer() {
  const rooms = new Map(); // code -> Map(id -> response)
  const tell = (res, msg) => res.write('data: ' + JSON.stringify(msg) + '\n\n');
  const peers = (room) => room.forEach((res) => tell(res, { t: 'peers', n: room.size }));

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    if (url.pathname === '/api/ping') return json(200, { ok: true, app: 'ride-along' });

    const m = url.pathname.match(/^\/api\/room\/([A-Z2-9]{5})\/(events|send)$/);
    if (m) {
      const code = m[1];
      if (m[2] === 'events' && req.method === 'GET') {
        let room = rooms.get(code);
        if (!room) { if (rooms.size >= MAX_ROOMS) return json(503, { error: 'busy' }); room = new Map(); rooms.set(code, room); }
        if (room.size >= MAX_PER_ROOM) return json(429, { error: 'room full' });
        const id = crypto.randomBytes(6).toString('hex');
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        res.write('retry: 2000\n\n');
        room.set(id, res); tell(res, { t: 'hello', id }); peers(room);
        const beat = setInterval(() => res.write(': hi\n\n'), 25000);
        req.on('close', () => { clearInterval(beat); room.delete(id); if (room.size) peers(room); else rooms.delete(code); });
        return;
      }
      if (m[2] === 'send' && req.method === 'POST') {
        const room = rooms.get(code), from = url.searchParams.get('from');
        if (!room || !room.has(from)) return json(404, { error: 'not in this room' });
        let body = '', over = false;
        req.on('data', (c) => { body += c; if (body.length > MAX_BODY) { over = true; req.destroy(); } });
        req.on('end', () => {
          if (over) return;
          let msg; try { msg = JSON.parse(body); } catch (e) { return json(400, { error: 'bad message' }); }
          if (!msg || typeof msg !== 'object' || (msg.t !== 'cmd' && msg.t !== 'state')) return json(400, { error: 'bad message' });
          room.forEach((r, id) => { if (id !== from) tell(r, msg); });
          json(200, { ok: true });
        });
        return;
      }
      return json(405, { error: 'method' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'method' });
    const p = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!SERVED.test(p)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    fs.readFile(path.join(ROOT, p), (err, data) => {
      if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8787;
  createServer().listen(port, () => console.log('Ride along is on http://localhost:' + port));
}
module.exports = { createServer };
