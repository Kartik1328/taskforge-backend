import pool from '../config/db.js';

export const findUserByEmail = async (email) => {
  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
  return rows[0];
};

export const findUserById = async (id) => {
  const [rows] = await pool.query(
    'SELECT id, name, email, role, created_at FROM users WHERE id = ?',
    [id]
  );
  return rows[0];
};

export const createUser = async ({ name, email, hashedPassword, role = 'user' }) => {
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
    [name, email, hashedPassword, role]
  );
  return { id: result.insertId, name, email, role };
};

export const getAllUsers = async ({ page = 1, limit = 10 } = {}) => {
  const offset = (page - 1) * limit;

  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM users');
  const [rows] = await pool.query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY name ASC LIMIT ? OFFSET ?',
    [limit, offset]
  );
  return { users: rows, total };
};