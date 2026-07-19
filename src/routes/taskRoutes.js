import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { taskRules, validate } from '../middleware/validators.js';
import {
  createTask,
  getTasks,
  getTask,
  updateTask,
  deleteTask,
} from '../controllers/taskController.js';

const router = express.Router();

router.use(protect); // every task route requires a valid JWT

router.route('/')
  .get(getTasks)
  .post(taskRules, validate, createTask);

router.route('/:id')
  .get(getTask)
  .put(updateTask)
  .delete(deleteTask);

export default router;