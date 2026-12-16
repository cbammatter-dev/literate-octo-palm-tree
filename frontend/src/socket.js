import { io } from 'socket.io-client';
import { getToken } from './api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

let socket;

export function getSocket() {
  const token = getToken();
  if (socket) {
    const current = socket.auth?.token;
    if (current !== token) {
      socket.auth = { token };
      if (socket.connected) socket.disconnect();
      if (token) socket.connect();
    }
    return socket;
  }

  socket = io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
    autoConnect: Boolean(token),
    auth: { token },
  });
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function joinInstanceRoom(instanceName) {
  const s = getSocket();
  if (!s.connected) s.connect();
  s.emit('join', instanceName);
  return s;
}
