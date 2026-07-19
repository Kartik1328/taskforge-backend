import http from 'http';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import app from '../src/app.js';
import { initSocket } from '../src/config/socket.js';
import { uniqueEmail, deleteUserByEmail, deleteTaskById, closePool } from './testUtils.js';

describe('Real-time task events', () => {
  let httpServer, port, token, socket;
  const email = uniqueEmail('socket-user');
  const password = 'password123';
  let createdTaskId;

  beforeAll(async () => {
    httpServer = http.createServer(app);
    initSocket(httpServer);
    await new Promise((resolve) => httpServer.listen(0, resolve));
    port = httpServer.address().port;

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Socket User', email, password });
    token = res.body.data.token;

    socket = ioClient(`http://localhost:${port}`, { auth: { token } });
    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
  });

  afterAll(async () => {
    socket.disconnect();
    await deleteTaskById(createdTaskId);
    await deleteUserByEmail(email);
    await closePool();
    await new Promise((resolve) => httpServer.close(resolve));
  });

  it('rejects a socket connection without a valid token', async () => {
    const badSocket = ioClient(`http://localhost:${port}`, { auth: { token: 'garbage' } });
    const error = await new Promise((resolve) => badSocket.on('connect_error', resolve));
    expect(error.message).toMatch(/not authorized/i);
    badSocket.disconnect();
  });

  it('emits task:created to the creator when a task is made', async () => {
    const eventPromise = new Promise((resolve) => socket.once('task:created', resolve));

    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Realtime task' });
    createdTaskId = res.body.data.id;

    const emitted = await eventPromise;
    expect(emitted.id).toBe(createdTaskId);
    expect(emitted.title).toBe('Realtime task');
  });

  it('emits task:updated when the task changes', async () => {
    const eventPromise = new Promise((resolve) => socket.once('task:updated', resolve));

    await request(app)
      .put(`/api/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'done' });

    const emitted = await eventPromise;
    expect(emitted.id).toBe(createdTaskId);
    expect(emitted.status).toBe('done');
  });

  it('emits task:deleted when the task is removed', async () => {
    const eventPromise = new Promise((resolve) => socket.once('task:deleted', resolve));

    await request(app)
      .delete(`/api/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${token}`);

    const emitted = await eventPromise;
    expect(emitted.id).toBe(createdTaskId);
    createdTaskId = null;
  });
});
