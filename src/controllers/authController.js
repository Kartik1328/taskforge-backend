import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { findUserByEmail, createUser } from '../models/userModel.js';
import { serializeUser } from '../utils/serializers.js';

const generateToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    throw new ApiError(409, 'A user with this email already exists');
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await createUser({ name, email, hashedPassword, role });
  const token = generateToken(user);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: { user: serializeUser(user), token },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await findUserByEmail(email);
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const token = generateToken(user);
  const { password: _discard, ...safeUser } = user;

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: { user: serializeUser(safeUser), token },
  });
});