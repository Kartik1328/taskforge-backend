CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status ENUM('todo', 'in_progress', 'done') DEFAULT 'todo',
  priority ENUM('low', 'medium', 'high') DEFAULT 'medium',
  assignee_id INT,
  due_date DATE,
  created_by INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

DELIMITER //

CREATE PROCEDURE GetUserTasks(
  IN p_user_id INT,
  IN p_status VARCHAR(20)
)
BEGIN
  SELECT t.*, u.name AS assignee_name
  FROM tasks t
  LEFT JOIN users u ON t.assignee_id = u.id
  WHERE t.assignee_id = p_user_id
    AND (p_status IS NULL OR t.status = p_status)
  ORDER BY
    FIELD(t.priority, 'high', 'medium', 'low'),
    t.due_date ASC;
END //

DELIMITER ;