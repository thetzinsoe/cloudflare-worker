// src/index.js
let userID; // UUID - read from VLESS_UUID environment variable

import { connect } from 'cloudflare:sockets';

export default {
  async fetch(request, env, ctx) {
    try {
      // Initialize UUID from environment variable
      userID = (env && env.VLESS_UUID) || '8ad7add4-a335-4744-9918-a7676998e30b';

      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader !== 'websocket') {
        // Normal HTTP request – show a harmless page
        return new Response('<html><body><h1>Hello World</h1></body></html>', {
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return await vlessOverWSHandler(request);
    } catch (err) {
      console.error('Fatal error:', err.stack);
      return new Response('Internal Server Error', { status: 500 });
    }
  },
};

async function vlessOverWSHandler(request) {
  const webSocketPair = new WebSocketPair();
  const [client, server] = webSocketPair;
  server.accept();

  let address = '';
  let port = 0;
  const log = (info, event) => {
    console.log(`[${address}:${port}] ${info}`, event || '');
  };

  try {
    const earlyDataHeader = request.headers.get('sec-websocket-protocol') || '';
    const readableWebSocketStream = makeReadableWebSocketStream(server, earlyDataHeader, log);

    let remoteSocket = null;
    let remoteSocketWriter = null;

    await readableWebSocketStream.pipeTo(new WritableStream({
      async write(chunk, controller) {
        try {
          if (remoteSocket && remoteSocketWriter) {
            await remoteSocketWriter.write(chunk);
            return;
          }

          // --- Parse VLESS header ---
          if (chunk.byteLength < 24) {
            throw new Error('Invalid VLESS header length');
          }

          const vlessBuffer = new Uint8Array(chunk);

          // Validate UUID (bytes 1-16)
          const receivedUUID = bytesToUUID(vlessBuffer.slice(1, 17));
          if (!userID || receivedUUID !== userID) {
            throw new Error(`Invalid UUID: ${receivedUUID}`);
          }

          // Command (byte 17) – we only support TCP (1)
          const command = vlessBuffer[17];
          if (command !== 1) {
            throw new Error(`Unsupported command: ${command}`);
          }

          // Address type (byte 18)
          const addressType = vlessBuffer[18];
          let addressLength = 0;
          let addressIndex = 19;

          if (addressType === 1) { // IPv4
            addressLength = 4;
            address = Array.from(vlessBuffer.slice(addressIndex, addressIndex + addressLength)).join('.');
          } else if (addressType === 2) { // Domain
            addressLength = vlessBuffer[addressIndex];
            addressIndex++;
            address = new TextDecoder().decode(vlessBuffer.slice(addressIndex, addressIndex + addressLength));
          } else if (addressType === 3) { // IPv6
            addressLength = 16;
            address = Array.from(vlessBuffer.slice(addressIndex, addressIndex + addressLength))
              .map(b => b.toString(16).padStart(2, '0'))
              .join(':');
          } else {
            throw new Error(`Unsupported address type: ${addressType}`);
          }

          addressIndex += addressLength;

          // Port
          port = (vlessBuffer[addressIndex] << 8) | vlessBuffer[addressIndex + 1];

          // Remaining data (already after the header)
          const remainingData = chunk.slice(addressIndex + 2);

          log(`Connecting to ${address}:${port}`);

          // Create TCP connection
          remoteSocket = connect({
            hostname: address,
            port: port,
            allowHalfOpen: true
          });

          remoteSocketWriter = remoteSocket.writable.getWriter();

          // Send any initial data
          if (remainingData.byteLength > 0) {
            await remoteSocketWriter.write(remainingData);
          }

          // Pipe remote -> client
          remoteSocket.readable.pipeTo(new WritableStream({
            async write(remoteChunk) {
              try {
                server.send(remoteChunk);
              } catch (err) {
                log('Error sending to client:', err);
              }
            },
            close() {
              log('Remote connection closed');
              server.close();
            },
            abort(err) {
              log('Remote connection aborted:', err);
              server.close();
            }
          })).catch(err => {
            log('Remote pipe error:', err);
          });

        } catch (err) {
          log('Error processing chunk:', err);
          controller.error(err);
          if (remoteSocketWriter) {
            await remoteSocketWriter.close().catch(() => {});
          }
          if (remoteSocket) {
            remoteSocket = null;
            remoteSocketWriter = null;
          }
          server.close();
        }
      },
      close() {
        log('WebSocket closed');
        if (remoteSocketWriter) {
          remoteSocketWriter.close().catch(() => {});
        }
        remoteSocket = null;
        remoteSocketWriter = null;
      },
      abort(err) {
        log('WebSocket aborted:', err);
        if (remoteSocketWriter) {
          remoteSocketWriter.close().catch(() => {});
        }
        remoteSocket = null;
        remoteSocketWriter = null;
      }
    }));

  } catch (err) {
    log('Fatal error:', err);
    server.close();
  }

  return new Response(null, {
    status: 101,
    webSocket: client,
    headers: {
      'Sec-WebSocket-Protocol': request.headers.get('Sec-WebSocket-Protocol') || ''
    }
  });
}

function makeReadableWebSocketStream(webSocketServer, earlyDataHeader, log) {
  let readableStreamCancel = false;

  return new ReadableStream({
    start(controller) {
      webSocketServer.addEventListener('message', (event) => {
        if (readableStreamCancel) return;
        try {
          controller.enqueue(event.data);
        } catch (err) {
          log('Error enqueuing data:', err);
        }
      });

      webSocketServer.addEventListener('close', () => {
        readableStreamCancel = true;
        try {
          controller.close();
        } catch (err) {
          log('Error closing stream:', err);
        }
      });

      webSocketServer.addEventListener('error', (err) => {
        readableStreamCancel = true;
        controller.error(err);
      });

      // Handle early data if present
      if (earlyDataHeader) {
        try {
          const earlyData = atob(earlyDataHeader);
          controller.enqueue(new TextEncoder().encode(earlyData));
        } catch (err) {
          log('Error processing early data:', err);
        }
      }
    },
    cancel() {
      readableStreamCancel = true;
      webSocketServer.close();
    }
  });
}

function bytesToUUID(bytes) {
  const hex = Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
