const initializeSocket = (io) => {
  io.on('connection', (socket) => {
    console.log(`[WS] Client connected: ${socket.id}`);

    socket.on('some-event', (data) => {
      console.log('[WS] some-event received:', data);
      socket.broadcast.emit('some-event', data);
    });

    socket.on('disconnect', () => {
      console.log(`[WS] Client disconnected: ${socket.id}`);
    });
  });
};

export default initializeSocket;
