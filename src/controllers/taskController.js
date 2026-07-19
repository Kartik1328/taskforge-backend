import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import * as TaskModel from '../models/taskModel.js';

export const createTask = asyncHandler(async (req, res) => {
  const { title, description, status, priority, assigneeId, dueDate } = req.body;
  const isAdmin = req.user.role === 'admin';

  // Non-admins can only create tasks assigned to themselves
  const finalAssigneeId = isAdmin ? (assigneeId || req.user.id) : req.user.id;

  const task = await TaskModel.createTask({
    title,
    description,
    status,
    priority,
    assigneeId: finalAssigneeId,
    dueDate,
    createdBy: req.user.id,
  });

  res.status(201).json({ success: true, message: 'Task created successfully', data: task });
});

export const getTasks = asyncHandler(async (req, res) => {
  const { status, priority, search, sortBy } = req.query;
  const isAdmin = req.user.role === 'admin';

  const tasks = await TaskModel.getTasks({
    userId: req.user.id,
    isAdmin,
    status,
    priority,
    search,
    sortBy,
  });

  res.status(200).json({
    success: true,
    message: tasks.length ? 'Tasks fetched successfully' : 'No tasks found',
    data: tasks,
  });
});

export const getTask = asyncHandler(async (req, res) => {
  const task = await TaskModel.getTaskById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  const isOwner = task.assignee_id === req.user.id || task.created_by === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to view this task');
  }

  res.status(200).json({ success: true, message: 'Task fetched successfully', data: task });
});

export const updateTask = asyncHandler(async (req, res) => {
  const task = await TaskModel.getTaskById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  const isOwner = task.assignee_id === req.user.id || task.created_by === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to update this task');
  }

  // Only admins can reassign a task to someone else
  const updates = { ...req.body };
  if (updates.assigneeId !== undefined) {
    if (req.user.role !== 'admin') {
      throw new ApiError(403, 'Only admins can reassign tasks');
    }
    updates.assignee_id = updates.assigneeId;
    delete updates.assigneeId;
  }
  if (updates.dueDate !== undefined) {
    updates.due_date = updates.dueDate;
    delete updates.dueDate;
  }

  const updated = await TaskModel.updateTask(req.params.id, updates);
  res.status(200).json({ success: true, message: 'Task updated successfully', data: updated });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await TaskModel.getTaskById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  const isOwner = task.created_by === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to delete this task');
  }

  await TaskModel.deleteTask(req.params.id);
  res.status(200).json({ success: true, message: 'Task deleted successfully', data: null });
});