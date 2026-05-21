import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { randomUUID } from "crypto";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { registerTools } from "./register-tools.js";

dotenv.config();

const sessions = new Map<string, { transport: StreamableHTTPServerTransport; server: McpServer }>();

// ── Start ───────────────────────────────────────────────────────────────────
async function main() {
  const stdioServer = new McpServer(
    {
      name: "prajyot-context-engine",
      version: "1.0.0",
    },
    { capabilities: { tools: {} } }
  );
  registerTools(stdioServer);
  const transport = new StdioServerTransport();
  await stdioServer.connect(transport);
  console.error("prajyot-context-engine MCP server running on stdio");

  const app = express();
  app.use(cors());
  app.use(express.json())

  app.get("/sse", async (req, res) => {
    const sseServer = new McpServer(
      {
        name: "prajyot-context-engine",
        version: "1.0.0",
      },
      { capabilities: { tools: {} } }
    );
    registerTools(sseServer);
    const sseTransport = new SSEServerTransport("/messages", res);
    (res as any).sseTransport = sseTransport;
    await sseServer.connect(sseTransport);
  });

  app.post("/messages", async (req, res) => {
    const sseTransport = (req.socket as any)._httpMessage?.sseTransport;
    if (sseTransport) {
      await sseTransport.handlePostMessage(req, res);
    } else {
      res.status(400).send("No active SSE transport for this connection");
    }
  });

  app.options("/mcp", (req, res) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");
    res.status(200).end();
  });

  app.post("/mcp", async (req, res) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");

    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    if (sessionId) {
      const session = sessions.get(sessionId);
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      await session.transport.handleRequest(req, res, req.body);
      return;
    }

    const server = new McpServer(
      {
        name: "prajyot-context-engine",
        version: "1.0.0",
      },
      { capabilities: { tools: {} } }
    );
    registerTools(server);

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        sessions.set(id, { transport, server });
      }
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  app.get("/mcp", async (req, res) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");

    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    const session = sessionId ? sessions.get(sessionId) : undefined;

    if (session) {
      await session.transport.handleRequest(req, res);
    } else {
      res.status(404).json({ error: "Session not found" });
    }
  });

  app.delete("/mcp", async (req, res) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");

    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    const session = sessionId ? sessions.get(sessionId) : undefined;

    if (session) {
      await session.transport.handleRequest(req, res);
      sessions.delete(sessionId!);
    } else {
      res.status(404).json({ error: "Session not found" });
    }
  });

  const port = process.env.PORT ?? 3000;
  app.listen(port, () => {
    console.error(`prajyot-context-engine MCP server running on SSE at http://localhost:${port}/sse`);
  });
}

main().catch((error) => {
  console.error("Fatal error starting MCP server:", error);
  process.exit(1);
});
