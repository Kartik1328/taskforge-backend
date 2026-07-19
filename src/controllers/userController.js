import asyncHandler from '../utils/asyncHandler.js';
import * as UserModel from '../models/userModel.js';

export const getUsers = asyncHandler(async (req, res) => {
  const users = await UserModel.getAllUsers();
  res.status(200).json({
    success: true,
    message: users.length ? 'Users fetched successfully' : 'No users found',
    data: users,
  });
});
