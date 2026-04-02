import { io } from 'socket.io-client';

let socketInstance = null;

const getSocket = () => {
  if (!socketInstance) {
    const SOCKET_URL =
      process.env.NODE_ENV === 'production'
        ? 'https://testify.develop.entrata.io'
        : 'http://localhost:8080';

    socketInstance = io(SOCKET_URL, {
      withCredentials: true,
    });
  }
  return socketInstance;
};

const socket = getSocket();

export default socket;
