# My Secure Tunnel

A personal VLESS over WebSocket proxy deployed on Cloudflare Workers.

> ⚠️ **This project is for personal use only.** Not intended for public distribution or sharing.

## Overview

This is a self-hosted tunneling solution that allows you to route your internet traffic through Cloudflare's network using the VLESS protocol. It's designed for personal use to bypass network restrictions and enhance privacy.

## Features

- **VLESS Protocol**: Lightweight proxy protocol with UUID-based authentication
- **WebSocket Transport**: Traffic disguised as regular WebSocket connections
- **Cloudflare Workers**: Serverless deployment with global CDN distribution
- **No Dedicated Server Required**: Runs entirely on Cloudflare's edge network

## Configuration

### Setting the UUID

Before deploying, set your unique UUID:

```bash
npx wrangler secret put VLESS_UUID
```

Enter a valid UUID (format: `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).

### Default UUID

If no UUID is set via environment variable, the following default is used (for testing only):
```
8ad7add4-a335-4744-9918-a7676998e30b
```

⚠️ **Change this to your own UUID for security!**

## Usage

### Development

```bash
npm run dev
```

Visit http://localhost:8787 to test.

### Deployment

```bash
npm run deploy
```

### Testing

```bash
npm test
```

## Client Configuration

Connect using any VLESS-compatible client with the following settings:

| Setting | Value |
|---------|-------|
| Protocol | VLESS |
| Address | `<your-worker-subdomain>.workers.dev` |
| Port | 443 |
| UUID | Your configured UUID |
| Transport | WebSocket |
| Path | `/` |

## Security Notes

- 🔐 Always use your own UUID - never share the default
- 🔒 The VLESS protocol provides encryption; consider adding TLS
- 🚫 Do not share this configuration with others
- 📝 Regularly rotate your UUID for better security

## Tech Stack

- Cloudflare Workers
- VLESS Protocol
- WebSocket
- Vitest (testing)

## License

Private - For personal use only.

---

MIT License - See [LICENSE](../LICENSE) file for details.
