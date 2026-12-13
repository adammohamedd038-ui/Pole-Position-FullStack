'use strict';
// Socket.IO server. The browser opens one connection (path /socket.io) and then
// receives a message whenever the backend publishes something new: a news post,
// a race, corrected results or a race reminder.
const { Server } = require('socket.io');
const config = require('./platform-config');

let io = null;

function init(server) {
  io = new Server(server, {
    path: '/socket.io',
    serveClient: false, // the Angular app uses the socket.io-client package
    maxHttpBufferSize: 10000, // browsers only listen here, they never send data
    cors: { origin: config.corsOrigins, credentials: true },
  });
  io.on('connection', (socket) => {
    // Nothing is sent back to the server from a page, so no message handlers exist.
    socket.emit('hello', { message: 'Connected to the Pole Position live feed' });
  });
  return io;
}

// notify() passes { type, data }: the type is the Socket.IO event name, so a page
// listens with socket.on('notification', ...).
function broadcast(payload) {
  if (!io || !payload || !payload.type) return; // not started (for example in tests)
  io.emit(payload.type, payload.data);
}

function close() {
  if (!io) return;
  io.close();
  io = null;
}

module.exports = { init, broadcast, close };
