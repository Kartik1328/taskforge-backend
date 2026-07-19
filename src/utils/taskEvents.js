import { getIO } from '../config/socket.js';
import { serializeTask } from './serializers.js';

// Notifies the task's assignee, its creator, and all admins — the same set of people
// the REST API already lets view that task. `extraUserIds` covers a reassignment's
// previous assignee, who should still see the task disappear from their board.
// Room routing uses the raw (unencrypted) ids since that's server-internal; the
// emitted payload is serialized so clients never see real database ids, matching
// what the REST API returns.
export const emitTaskEvent = (event, task, extraUserIds = []) => {
  const io = getIO();
  if (!io) return;

  const userIds = new Set([task.assignee_id, task.created_by, ...extraUserIds].filter(Boolean));
  const payload = serializeTask(task);
  userIds.forEach((id) => io.to(`user:${id}`).emit(event, payload));
  io.to('role:admin').emit(event, payload);
};
