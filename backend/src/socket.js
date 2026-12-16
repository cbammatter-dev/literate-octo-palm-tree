export function setupSocket(io) {
  io.on('connection', (socket) => {
    socket.on('join', (instanceName) => {
      if (!instanceName || typeof instanceName !== 'string') return;
      socket.join(instanceName);
      socket.emit('joined', { instanceName });
    });

    socket.on('leave', (instanceName) => {
      if (!instanceName || typeof instanceName !== 'string') return;
      socket.leave(instanceName);
    });
  });
}
