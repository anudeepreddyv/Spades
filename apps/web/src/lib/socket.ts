import { io, Socket } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SERVER_URL, {
      // Try WebSocket first; fall back to HTTP long-polling only if it's blocked.
      // (Default order is polling-first, which can get stuck on slow polling
      // on some mobile networks / antivirus setups.)
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,      // first retry after 0.5s (default 1s)
      reconnectionDelayMax: 3000,  // never wait more than 3s between retries (default 5s)
      timeout: 10000,              // give up on a single connect attempt after 10s
    });
  }
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}