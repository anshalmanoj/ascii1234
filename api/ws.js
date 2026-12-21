// Vercel Function entry point for the AVADRA multiplayer WebSocket server.
// Vercel serves this at /api/ws (see vercel.json rewrite for /ws) and upgrades
// the connection in place; the client keeps using wss://<current-host>/ws.
import http from 'node:http';
import { attachMultiplayerServer, getMultiplayerStats } from '../server/index.js';

const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/api/ws') {
    const body = JSON.stringify({ ok: true, ...getMultiplayerStats() });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(body);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('AVADRA Multiplayer Server\n');
});

// Accept the upgrade on any path: Vercel rewrites /ws -> /api/ws, so the path
// the function sees can be either one.
attachMultiplayerServer(server);

export default server;
