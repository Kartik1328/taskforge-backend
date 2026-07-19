import { getIO } from '../config/socket.js';

// Notifies the task's assignee, its creator, and all admins — the same set of people
// the REST API already lets view that task. `extraUserIds` covers a reassignment's
// previous assignee, who should still see the task disappear from their board.
export const emitTaskEvent = (event, task, extraUserIds = []) => {
  const io = getIO();
  if (!io) return;

  const userIds = new Set([task.assignee_id, task.created_by, ...extraUserIds].filter(Boolean));
  userIds.forEach((id) => io.to(`user:${id}`).emit(event, task));
  io.to('role:admin').emit(event, task);
};
