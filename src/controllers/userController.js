import asyncHandler from '../utils/asyncHandler.js';
import * as UserModel from '../models/userModel.js';
import { serializeUsers } from '../utils/serializers.js';

export const getUsers = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);

  const { users, total } = await UserModel.getAllUsers({ page, limit });
  res.status(200).json({
    success: true,
    message: users.length ? 'Users fetched successfully' : 'No users found',
    data: serializeUsers(users),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 0 },
  });
});
