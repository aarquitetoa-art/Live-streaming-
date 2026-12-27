import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createSignalingHub } from '../src/server/signalingHub.ts';

test('WebSocket signaling hub tracks room presence, welcomes clients, and rejects unauthenticated chat', async () => {
  const server = createServer();
  const hub = createSignalingHub(server);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const wsUrl = `ws://127.0.0.1:${address.port}/ws`;

  const client = new WebSocket(wsUrl);
  const received: Array<Record<string, unknown>> = [];

  await new Promise<void>((resolve, reject) => {
    client.on('message', (data) => {
      const parsed = JSON.parse(data.toString()) as Record<string, unknown>;
      received.push(parsed);
      if (parsed.type === 'ws:welcome') {
        client.send(JSON.stringify({ type: 'room:join', roomId: 'room_test_1', isHost: false }));
      } else if (parsed.type === 'room:presence') {
        assert.equal(parsed.viewerCount, 1);
        client.send(JSON.stringify({ type: 'chat:send', body: 'Tentativa sem login' }));
      } else if (parsed.type === 'ws:error') {
        assert.match(String(parsed.error), /Authentication/i);
        resolve();
      }
    });
    client.on('error', reject);
  });

  assert.equal(hub.getStats().activeRooms, 1);
  assert.equal(hub.getStats().connectedClients, 1);

  client.close();
  await new Promise((r) => setTimeout(r, 50));
  hub.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
