import { chmodSync, existsSync, unlinkSync } from 'node:fs';
import { createConnection, createServer, type Server } from 'node:net';

export interface IpcRequest {
  id: string;
  op: string;
  [key: string]: unknown;
}

export interface IpcResponse {
  id: string;
  ok: boolean;
  result?: unknown;
  error?: { code: string; message: string };
}

export class IpcError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'IpcError';
    this.code = code;
  }
}

const MAX_LINE_BYTES = 8 * 1024 * 1024;

export function ipcCall<T = unknown>(
  socketPath: string,
  request: Omit<IpcRequest, 'id'> & { id?: string },
  timeoutMs = 5000,
): Promise<T> {
  const id = request.id ?? Math.random().toString(36).slice(2);
  const line = `${JSON.stringify({ ...request, id })}\n`;
  return new Promise<T>((resolve, reject) => {
    const socket = createConnection(socketPath);
    let buffer = '';
    let settled = false;
    const finish = (error: Error | null, value?: T): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolve(value as T);
    };
    const timer = setTimeout(() => finish(new IpcError('IPC_TIMEOUT', 'linkd IPC request timed out')), timeoutMs);
    timer.unref();
    socket.setEncoding('utf8');
    socket.on('connect', () => socket.write(line));
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      const newline = buffer.indexOf('\n');
      if (newline < 0) {
        if (Buffer.byteLength(buffer) > MAX_LINE_BYTES) finish(new IpcError('IPC_TOO_LARGE', 'linkd IPC reply is too large'));
        return;
      }
      let response: IpcResponse;
      try {
        response = JSON.parse(buffer.slice(0, newline)) as IpcResponse;
      } catch {
        finish(new IpcError('IPC_BAD_REPLY', 'linkd IPC reply is not JSON'));
        return;
      }
      if (!response.ok) {
        finish(new IpcError(response.error?.code ?? 'IPC_ERROR', response.error?.message ?? 'linkd IPC failed'));
      } else {
        finish(null, response.result as T);
      }
    });
    socket.on('error', (error: NodeJS.ErrnoException) => {
      finish(new IpcError(error.code ?? 'IPC_UNAVAILABLE', error.message));
    });
    socket.on('close', () => {
      if (!settled) finish(new IpcError('IPC_CLOSED', 'linkd closed the IPC connection'));
    });
  });
}

export interface IpcServerHandle {
  close(): Promise<void>;
}

export async function startIpcServer(
  socketPath: string,
  handler: (request: IpcRequest) => Promise<unknown> | unknown,
): Promise<IpcServerHandle> {
  if (process.platform !== 'win32' && existsSync(socketPath)) unlinkSync(socketPath);
  const server: Server = createServer((socket) => {
    socket.setEncoding('utf8');
    let buffer = '';
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line.trim()) continue;
        void (async () => {
          let request: IpcRequest;
          try {
            request = JSON.parse(line) as IpcRequest;
            if (!request || typeof request.id !== 'string' || typeof request.op !== 'string') {
              throw new IpcError('IPC_BAD_REQUEST', 'IPC request requires id and op');
            }
          } catch (error) {
            const response: IpcResponse = {
              id: '',
              ok: false,
              error: { code: 'IPC_BAD_REQUEST', message: error instanceof Error ? error.message : 'invalid IPC request' },
            };
            socket.write(`${JSON.stringify(response)}\n`);
            return;
          }
          try {
            const result = await handler(request);
            socket.write(`${JSON.stringify({ id: request.id, ok: true, result } satisfies IpcResponse)}\n`);
          } catch (error) {
            const code = error instanceof IpcError ? error.code : 'IPC_OPERATION_FAILED';
            const message = error instanceof Error ? error.message : 'IPC operation failed';
            socket.write(`${JSON.stringify({ id: request.id, ok: false, error: { code, message } } satisfies IpcResponse)}\n`);
          }
        })();
      }
      if (Buffer.byteLength(buffer) > MAX_LINE_BYTES) socket.destroy();
    });
    socket.on('error', () => {});
  });
  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    server.once('error', onError);
    server.listen(socketPath, () => {
      server.off('error', onError);
      resolve();
    });
  });
  if (process.platform !== 'win32') {
    try {
      chmodSync(socketPath, 0o600);
    } catch {
      // The socket remains protected by the 0700 data directory.
    }
  }
  return {
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          if (process.platform !== 'win32' && existsSync(socketPath)) {
            try {
              unlinkSync(socketPath);
            } catch {
              // Socket may already be removed by shutdown.
            }
          }
          resolve();
        });
        server.unref();
      }),
  };
}
