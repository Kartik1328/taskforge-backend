import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { taskRules, validate } from '../middleware/validators.js';
import { decryptId } from '../utils/idCipher.js';
import {
  createTask,
  getTasks,
  getTask,
  updateTask,
  deleteTask,
} from '../controllers/taskController.js';

const router = express.Router();

router.use(protect); // every task route requires a valid JWT

// Task ids are encrypted in API responses (see src/utils/idCipher.js), so every
// :id param arrives as ciphertext and must be decrypted back to the real row id.
router.param('id', (req, res, next, id) => {
  req.params.id = decryptId(id);
  next();
});

router.route('/')
  .get(getTasks)
  .post(taskRules, validate, createTask);

router.route('/:id')
  .get(getTask)
  .put(updateTask)
  .delete(deleteTask);

export default router;