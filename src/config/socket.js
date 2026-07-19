import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

let io;

// Every connection joins a per-user room and, if applicable, the shared admin room —
// this mirrors the same ownership rules (assignee/creator/admin) the REST API enforces.
export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL, credentials: true },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Not authorized, no token provided'));

    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      next();
    } catch (err) {
      next(new Error('Not authorized, token invalid or expired'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    if (socket.user.role === 'admin') socket.join('role:admin');
  });

  return io;
};

// Returns undefined (rather than throwing) when sockets aren't initialized — e.g. in
// Supertest-only tests that hit `app` directly without booting an http server.
export const getIO = () => io;
