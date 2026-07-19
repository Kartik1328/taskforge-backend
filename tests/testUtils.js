import pool from '../src/config/db.js';
import { decryptId } from '../src/utils/idCipher.js';

let counter = 0;

// Guarantees a unique, easily-identifiable email per test run so parallel/repeat
// test runs never collide with each other or with real seed data.
export const uniqueEmail = (label) => {
  counter += 1;
  return `test.${label}.${Date.now()}.${counter}@example.com`;
};

export const deleteUserByEmail = async (email) => {
  await pool.query('DELETE FROM users WHERE email = ?', [email]);
};

export const deleteTaskById = async (id) => {
  if (!id) return;
  await pool.query('DELETE FROM tasks WHERE id = ?', [decryptId(id)]);
};

export const closePool = () => pool.end();
