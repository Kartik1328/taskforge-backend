import request from 'supertest';
import app from '../src/app.js';
import { uniqueEmail, deleteUserByEmail, deleteTaskById, closePool } from './testUtils.js';

describe('Task API', () => {
  const userEmail = uniqueEmail('tasks-user');
  const adminEmail = uniqueEmail('tasks-admin');
  const outsiderEmail = uniqueEmail('tasks-outsider');
  const password = 'password123';

  let userToken, userId;
  let adminToken, adminId;
  let outsiderToken;
  const createdTaskIds = [];

  beforeAll(async () => {
    const userRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Tasks Regular User', email: userEmail, password });
    userToken = userRes.body.data.token;
    userId = userRes.body.data.user.id;

    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Tasks Admin User', email: adminEmail, password, role: 'admin' });
    adminToken = adminRes.body.data.token;
    adminId = adminRes.body.data.user.id;

    const outsiderRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Tasks Outsider User', email: outsiderEmail, password });
    outsiderToken = outsiderRes.body.data.token;
  });

  afterAll(async () => {
    await Promise.all(createdTaskIds.map(deleteTaskById));
    await deleteUserByEmail(userEmail);
    await deleteUserByEmail(adminEmail);
    await deleteUserByEmail(outsiderEmail);
    await closePool();
  });

  it('rejects task creation without a token', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'No auth task' });
    expect(res.status).toBe(401);
  });

  it('lets a regular user create a task, always assigned to themselves', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'User task', priority: 'high', assigneeId: adminId });

    expect(res.status).toBe(201);
    expect(res.body.message).toBe('Task created successfully');
    expect(res.body.data.assignee_id).toBe(userId);
    createdTaskIds.push(res.body.data.id);
  });

  it('lets an admin create a task assigned to someone else', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Admin-assigned task', priority: 'low', assigneeId: userId });

    expect(res.status).toBe(201);
    expect(res.body.data.assignee_id).toBe(userId);
    createdTaskIds.push(res.body.data.id);
  });

  it("returns only the user's own tasks via the GetUserTasks stored procedure path", async () => {
    const res = await request(app).get('/api/tasks').set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.every((t) => t.assignee_id === userId)).toBe(true);
    expect(res.body.data.some((t) => t.id === createdTaskIds[1])).toBe(true);
  });

  it('paginates the stored-procedure-backed task list', async () => {
    const res = await request(app)
      .get('/api/tasks?page=1&limit=1')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
  });

  it('paginates the dynamic-query task list (search filter bypasses the stored procedure)', async () => {
    const res = await request(app)
      .get('/api/tasks?search=task&page=1&limit=1')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(2);
    expect(res.body.pagination.totalPages).toBeGreaterThanOrEqual(2);
  });

  it('forbids a non-owner, non-admin from updating a task', async () => {
    const res = await request(app)
      .put(`/api/tasks/${createdTaskIds[0]}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ status: 'done' });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/not authorized/i);
  });

  it('deletes a task and returns a 200 with a confirmation message', async () => {
    const createRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Task to delete' });
    const taskId = createRes.body.data.id;

    const res = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: 'Task deleted successfully', data: null });

    const getRes = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(getRes.status).toBe(404);
  });
});
