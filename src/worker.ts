import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerTools } from "./register-tools.js";

let workerServer: McpServer | null = null;
let workerTransport: WebStandardStreamableHTTPServerTransport | null = null;

async function getWorkerServer() {
  if (!workerServer) {
    workerServer = new McpServer(
      {
        name: "prajyot-context-engine-worker",
        version: "1.0.0",
      },
      { capabilities: { tools: {} } }
    );
    registerTools(workerServer);
    
    workerTransport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: () => crypto.randomUUID(),
    });
    
    await workerServer.connect(workerTransport);
  }
  return { server: workerServer, transport: workerTransport! };
}

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    // 1. Inject environment variables dynamically from Cloudflare bindings into process.env
    // This allows library code using process.env (like octokit, openai client) to function correctly
    if (env) {
      for (const key of Object.keys(env)) {
        if (typeof env[key] === "string") {
          process.env[key] = env[key];
        }
      }
    }

    // 2. Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, mcp-session-id",
        },
      });
    }

    // 3. Get the initialized MCP server and transport
    const { transport } = await getWorkerServer();

    // 4. Delegate the request to the Web Standard HTTP transport
    const response = await transport.handleRequest(request);
    
    // 5. Append CORS headers to the response to ensure the MCP client can connect
    const newHeaders = new Headers(response.headers);
    newHeaders.set("Access-Control-Allow-Origin", "*");
    newHeaders.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    newHeaders.set("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");
    
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  }
};
