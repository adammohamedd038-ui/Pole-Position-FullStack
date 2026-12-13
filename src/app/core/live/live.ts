// Live notifications: Socket.IO pushes a message when news, races, results or a
// race reminder are published, so the page does not need to poll.
import { signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { API_URL } from '../config';

export interface Notice { id: number; kind: string; message: string; }

const latest = signal<Notice | null>(null);
let socket: Socket | null = null;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

function show(notice: Notice) {
  latest.set(notice);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => latest.set(null), 7000);
}

export const live = {
  latest: () => latest(),

  dismiss() {
    latest.set(null);
  },

  // One connection for the whole app. Socket.IO reconnects by itself when the
  // server restarts, so there is no retry code here.
  connect() {
    if (socket) return;
    socket = io(API_URL, { withCredentials: true, transports: ['websocket', 'polling'] });
    socket.on('notification', (notice: Notice) => show(notice));
    // 'hello' and connection errors need no handling: Socket.IO keeps retrying.
  },
};
