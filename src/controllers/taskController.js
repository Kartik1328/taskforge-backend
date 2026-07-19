import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import * as TaskModel from '../models/taskModel.js';
import { emitTaskEvent } from '../utils/taskEvents.js';
import { decryptId } from '../utils/idCipher.js';
import { serializeTask, serializeTasks } from '../utils/serializers.js';

export const createTask = asyncHandler(async (req, res) => {
  const { title, description, status, priority, assigneeId, dueDate } = req.body;
  const isAdmin = req.user.role === 'admin';

  // Non-admins can only create tasks assigned to themselves
  const finalAssigneeId = isAdmin ? (assigneeId ? decryptId(assigneeId) : req.user.id) : req.user.id;

  const task = await TaskModel.createTask({
    title,
    description,
    status,
    priority,
    assigneeId: finalAssigneeId,
    dueDate,
    createdBy: req.user.id,
  });

  emitTaskEvent('task:created', task);
  res.status(201).json({ success: true, message: 'Task created successfully', data: serializeTask(task) });
});

export const getTasks = asyncHandler(async (req, res) => {
  const { status, priority, search, sortBy } = req.query;
  const isAdmin = req.user.role === 'admin';

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);

  const { tasks, total } = await TaskModel.getTasks({
    userId: req.user.id,
    isAdmin,
    status,
    priority,
    search,
    sortBy,
    page,
    limit,
  });

  res.status(200).json({
    success: true,
    message: tasks.length ? 'Tasks fetched successfully' : 'No tasks found',
    data: serializeTasks(tasks),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 0 },
  });
});

export const getTask = asyncHandler(async (req, res) => {
  const task = await TaskModel.getTaskById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  const isOwner = task.assignee_id === req.user.id || task.created_by === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to view this task');
  }

  res.status(200).json({ success: true, message: 'Task fetched successfully', data: serializeTask(task) });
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
    updates.assignee_id = decryptId(updates.assigneeId);
    delete updates.assigneeId;
  }
  if (updates.dueDate !== undefined) {
    updates.due_date = updates.dueDate;
    delete updates.dueDate;
  }

  const updated = await TaskModel.updateTask(req.params.id, updates);
  const reassigned = updates.assignee_id !== undefined && updates.assignee_id !== task.assignee_id;
  emitTaskEvent('task:updated', updated, reassigned ? [task.assignee_id] : []);
  res.status(200).json({ success: true, message: 'Task updated successfully', data: serializeTask(updated) });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await TaskModel.getTaskById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  const isOwner = task.created_by === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to delete this task');
  }

  await TaskModel.deleteTask(req.params.id);
  emitTaskEvent('task:deleted', task);
  res.status(200).json({ success: true, message: 'Task deleted successfully', data: null });
});