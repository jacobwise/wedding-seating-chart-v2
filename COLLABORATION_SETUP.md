# Wedding Planner - Cloudflare Durable Objects Setup

This guide explains how to set up real-time collaboration using Cloudflare Durable Objects for your wedding planner app.

## What's Been Added

### 🚀 New Features
- **Real-time collaboration**: Multiple users can edit simultaneously
- **Persistent state**: Data survives browser refreshes and server restarts
- **WebSocket hibernation**: Efficient memory usage with automatic wake-up
- **User presence**: See who's online and what they're editing
- **Conflict resolution**: Operational transforms for concurrent edits

### 📁 New Files
- `workers/wedding-planner-durable.ts` - Durable Object implementation
- `workers/index.ts` - Cloudflare Worker entry point
- `src/lib/websocket-client.ts` - WebSocket client for real-time communication
- `src/lib/useCollaboration.ts` - React hook for collaboration state
- `src/lib/CollaborationBar.tsx` - UI component showing connected users
- `src/CollaborativeApp.tsx` - Updated app component with collaboration
- `wrangler.toml` - Cloudflare Workers configuration

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

This will install the new dependencies including `wrangler` and Cloudflare Workers types.

### 2. Cloudflare Account Setup

1. **Create a Cloudflare account** (if you don't have one): https://dash.cloudflare.com/sign-up
2. **Install Wrangler CLI** (already included in package.json)
3. **Authenticate with Cloudflare**:
   ```bash
   npx wrangler login
   ```

### 3. Deploy the Durable Object

```bash
# Deploy to Cloudflare Workers
npm run build:worker
```

This will:
- Deploy your Durable Object to Cloudflare's edge
- Set up the WebSocket endpoints
- Configure the hibernation-enabled persistence

### 4. Development Setup

#### Option A: Local Development with Cloudflare
```bash
# Terminal 1: Start the Cloudflare Worker locally
npm run dev:worker

# Terminal 2: Start the React app with collaborative features
npm run dev:collaborative
```

#### Option B: Original Single-User Mode
```bash
# Regular development without collaboration
npm run dev
```

### 5. Using the Collaborative Features

1. **Access the app**: Visit `http://localhost:5173` (or your Vite dev server URL)
2. **Multiple users**: Open the same URL in multiple browser tabs/windows
3. **Real-time sync**: Changes in one tab will appear instantly in others
4. **User presence**: See connected users in the top-right collaboration bar

## Configuration

### Environment Variables

Create a `.env.local` file:

```env
# WebSocket URL for the Cloudflare Worker
VITE_WEBSOCKET_URL=wss://your-worker.your-subdomain.workers.dev

# Optional: Custom plan ID for multi-tenancy
VITE_PLAN_ID=default-wedding-plan
```

### Wrangler Configuration

The `wrangler.toml` file contains:
- Durable Object bindings
- Environment configurations
- Migration settings

## Architecture Overview

```
┌─────────────────┐    WebSocket    ┌─────────────────┐
│   React App     │◄──────────────►│ Cloudflare      │
│   (Frontend)    │                 │ Worker          │
└─────────────────┘                 └─────────┬───────┘
                                              │
                                              ▼
                                    ┌─────────────────┐
                                    │ Durable Object  │
                                    │ (State Storage) │
                                    └─────────────────┘
```

### Key Components

1. **Durable Object** (`WeddingPlannerDurable`)
   - Manages persistent state (tables, guests)
   - Handles WebSocket connections with hibernation
   - Broadcasts changes to all connected clients

2. **WebSocket Client** (`WeddingPlannerWebSocket`)
   - Handles connection lifecycle
   - Automatic reconnection with exponential backoff
   - Message queuing and error handling

3. **Collaboration Hook** (`useCollaboration`)
   - React integration for real-time state
   - Optimistic updates with conflict resolution
   - User presence management

## Data Flow

1. **User Action** → Local state update (optimistic)
2. **WebSocket Message** → Sent to Durable Object
3. **Durable Object** → Persists change and broadcasts to other users
4. **Other Clients** → Receive update and sync their state

## Benefits

- ✅ **Zero-latency updates**: Optimistic UI with instant feedback
- ✅ **Automatic persistence**: No more localStorage limitations
- ✅ **Global scale**: Cloudflare's edge network
- ✅ **Cost-effective**: Pay only for what you use
- ✅ **Hibernation**: Efficient memory usage when idle

## Troubleshooting

### Common Issues

1. **WebSocket connection fails**
   - Check your `VITE_WEBSOCKET_URL` environment variable
   - Verify the Cloudflare Worker is deployed
   - Check browser console for connection errors

2. **State not syncing**
   - Ensure multiple clients are connected to the same plan ID
   - Check the collaboration bar for connection status
   - Verify the Durable Object is receiving messages

3. **Local development issues**
   - Make sure `wrangler dev` is running on port 8787
   - Check that the WebSocket URL points to `ws://localhost:8787`

### Debug Commands

```bash
# Check Wrangler status
npx wrangler whoami

# View Worker logs
npx wrangler tail

# List deployed Workers
npx wrangler deployments list
```

## Next Steps

1. **Custom domains**: Set up a custom domain for your Worker
2. **Authentication**: Add user authentication and authorization
3. **Advanced features**: Implement table locking, change history, etc.
4. **Performance**: Optimize for larger guest lists and more complex floor plans

## Production Deployment

```bash
# Build and deploy to production
npm run build
npm run build:worker

# Set production environment variables
npx wrangler secret put SOME_SECRET_KEY
```

Remember to update your `VITE_WEBSOCKET_URL` to point to your production Worker URL.