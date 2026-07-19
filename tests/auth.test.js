import request from 'supertest';
import app from '../src/app.js';
import { uniqueEmail, deleteUserByEmail, closePool } from './testUtils.js';

describe('Auth API', () => {
  const email = uniqueEmail('auth');
  const password = 'password123';

  afterAll(async () => {
    await deleteUserByEmail(email);
    await closePool();
  });

  it('registers a new user and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Auth Test User', email, password });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('User registered successfully');
    expect(res.body.data.user.email).toBe(email);
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  it('rejects registering the same email twice', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Auth Test User', email, password });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/already exists/i);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email, password });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Login successful');
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  it('rejects login with the wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid email or password/i);
  });

  it('rejects registration payloads that fail validation', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: '123' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
