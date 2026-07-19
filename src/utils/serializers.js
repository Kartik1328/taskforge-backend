import { encryptId } from './idCipher.js';

export const serializeTask = (task) => {
  if (!task) return task;
  return {
    ...task,
    id: encryptId(task.id),
    assignee_id: encryptId(task.assignee_id),
    created_by: encryptId(task.created_by),
  };
};

export const serializeTasks = (tasks) => tasks.map(serializeTask);

export const serializeUser = (user) => {
  if (!user) return user;
  return { ...user, id: encryptId(user.id) };
};

export const serializeUsers = (users) => users.map(serializeUser);
