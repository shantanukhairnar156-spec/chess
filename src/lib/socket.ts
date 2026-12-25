import { io } from 'socket.io-client';

export const socket = io(import.meta.env.VITE_SERVER_URL || undefined, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: Infinity,
  timeout: 10_000,
});

export function emitAck<T>(event: string, payload: unknown, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(event, payload, (error: Error | null, response: T) => {
      if (error) {
        reject(new Error('The table server did not answer. Check your connection and try again.'));
        return;
      }
      resolve(response);
    });
  });
}
