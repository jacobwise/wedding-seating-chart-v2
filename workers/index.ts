// Cloudflare Worker Entry Point
// Routes requests to the appropriate Durable Object

export interface Env {
  WEDDING_PLANNER_DURABLE: DurableObjectNamespace;
}

import { WeddingPlannerDurable } from './wedding-planner-durable';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    
    // Extract plan ID from the URL (or use a default for single-plan setup)
    const planId = url.searchParams.get('planId') || 'default-wedding-plan';
    
    // Handle CORS preflight requests
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    // Get the Durable Object instance
    const id = env.WEDDING_PLANNER_DURABLE.idFromName(planId);
    const durableObject = env.WEDDING_PLANNER_DURABLE.get(id);

    // Route requests based on path
    if (url.pathname.startsWith('/api/') || request.headers.get('Upgrade') === 'websocket') {
      // Forward API calls and WebSocket upgrades to the Durable Object
      const response = await durableObject.fetch(request);
      
      // Add CORS headers for API responses
      if (!request.headers.get('Upgrade')) {
        const headers = new Headers(response.headers);
        headers.set('Access-Control-Allow-Origin', '*');
        headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      }
      
      return response;
    }

    // Serve the React app for other routes (you'll need to build and upload the static files)
    return new Response(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Wedding Planner</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body>
          <div id="root"></div>
          <script>
            // This is a placeholder - you'll replace this with your built React app
            document.getElementById('root').innerHTML = '<h1>Wedding Planner App</h1><p>Please build and deploy your React app here.</p>';
          </script>
        </body>
      </html>
    `, {
      headers: {
        'Content-Type': 'text/html',
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
};

// Export the Durable Object
export { WeddingPlannerDurable };