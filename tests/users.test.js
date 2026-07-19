import request from 'supertest';
import app from '../src/app.js';
import { uniqueEmail, deleteUserByEmail, closePool } from './testUtils.js';

describe('Users API', () => {
  const userEmail = uniqueEmail('users-user');
  const adminEmail = uniqueEmail('users-admin');
  const password = 'password123';

  let userToken;
  let adminToken;

  beforeAll(async () => {
    const userRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Users Regular User', email: userEmail, password });
    userToken = userRes.body.data.token;

    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Users Admin User', email: adminEmail, password, role: 'admin' });
    adminToken = adminRes.body.data.token;
  });

  afterAll(async () => {
    await deleteUserByEmail(userEmail);
    await deleteUserByEmail(adminEmail);
    await closePool();
  });

  it('rejects listing users without a token', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
  });

  it('forbids a non-admin from listing users', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/not permitted/i);
  });

  it('lets an admin list users, excluding password hashes', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Users fetched successfully');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((u) => u.email === adminEmail)).toBe(true);
    res.body.data.forEach((u) => expect(u).not.toHaveProperty('password'));
  });
});
