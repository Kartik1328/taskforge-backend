import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { getUsers } from '../controllers/userController.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('admin'), getUsers);

export default router;
