import pool from '../config/db.js';

export const createTask = async ({ title, description, status, priority, assigneeId, dueDate, createdBy }) => {
  const [result] = await pool.query(
    `INSERT INTO tasks (title, description, status, priority, assignee_id, due_date, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [title, description, status || 'todo', priority || 'medium', assigneeId, dueDate, createdBy]
  );
  return getTaskById(result.insertId);
};

export const getTaskById = async (id) => {
  const [rows] = await pool.query(
    `SELECT t.*, u.name AS assignee_name, c.name AS created_by_name
     FROM tasks t
     LEFT JOIN users u ON t.assignee_id = u.id
     LEFT JOIN users c ON t.created_by = c.id
     WHERE t.id = ?`,
    [id]
  );
  return rows[0];
};

// Calls the GetUserTasks stored procedure (src/sql/schema.sql) — used for the common
// "my tasks" dashboard view, which matches the procedure's fixed priority/due_date ordering.
export const getUserTasksViaProcedure = async (userId, status) => {
  const [results] = await pool.query('CALL GetUserTasks(?, ?)', [userId, status || null]);
  return results[0];
};

// Builds filters dynamically but SAFELY — every value stays a placeholder param, never concatenated
export const getTasks = async ({ userId, isAdmin, status, priority, search, sortBy, page = 1, limit = 10 }) => {
  const offset = (page - 1) * limit;

  // Non-admins viewing their own tasks with no priority/search override is exactly what
  // the stored procedure covers, so delegate to it instead of building a dynamic query.
  // The procedure has no LIMIT/OFFSET params, so pagination is applied in-process — fine
  // at this dataset size, and keeps the procedure's own fixed ordering intact.
  if (!isAdmin && !priority && !search && (!sortBy || sortBy === 'priority')) {
    const all = await getUserTasksViaProcedure(userId, status);
    return { tasks: all.slice(offset, offset + limit), total: all.length };
  }

  const conditions = [];
  const params = [];

  if (!isAdmin) {
    conditions.push('t.assignee_id = ?');
    params.push(userId);
  }
  if (status) {
    conditions.push('t.status = ?');
    params.push(status);
  }
  if (priority) {
    conditions.push('t.priority = ?');
    params.push(priority);
  }
  if (search) {
    conditions.push('(t.title LIKE ? OR t.description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const sortMap = {
    priority: `FIELD(t.priority, 'high', 'medium', 'low')`,
    dueDate: 't.due_date ASC',
  };
  const orderClause = sortMap[sortBy] || 't.created_at DESC';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM tasks t ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT t.*, u.name AS assignee_name
     FROM tasks t
     LEFT JOIN users u ON t.assignee_id = u.id
     ${whereClause}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { tasks: rows, total };
};

export const updateTask = async (id, fields) => {
  const allowed = ['title', 'description', 'status', 'priority', 'assignee_id', 'due_date'];
  const keys = Object.keys(fields).filter((k) => allowed.includes(k));

  if (keys.length === 0) return getTaskById(id);

  const setClause = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => fields[k]);

  await pool.query(`UPDATE tasks SET ${setClause} WHERE id = ?`, [...values, id]);
  return getTaskById(id);
};

export const deleteTask = async (id) => {
  const [result] = await pool.query('DELETE FROM tasks WHERE id = ?', [id]);
  return result.affectedRows > 0;
};