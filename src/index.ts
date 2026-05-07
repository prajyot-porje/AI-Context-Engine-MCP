import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { randomUUID } from "crypto";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { z } from "zod";

import { getContext } from "./tools/get-context.js";
import { saveContext } from "./tools/save-context.js";

dotenv.config();

function registerTools(server: McpServer) {
  // ── Tool: get_context ───────────────────────────────────────────────────────
  // @ts-ignore: TS2589: Type instantiation is excessively deep
  server.tool(
    "get_context",
    "Retrieve assembled personal/agency context from the context graph on GitHub. " +
      'Supports scopes: "me", "agency", "agency/{project}", "personal/{project}".',
    {
      scope: z
        .string()
        .describe(
          'Context scope — one of: "me", "agency", "agency/{project}", "personal/{project}"'
        ),
    },
    async (params) => {
      try {
        const result = await getContext(params);
        return { content: [{ type: "text" as const, text: result }] };
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : String(error);
        console.error(`[get_context] Error: ${message}`);
        return {
          content: [{ type: "text" as const, text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // ── Tool: save_context ──────────────────────────────────────────────────────
  // @ts-ignore: TS2589: Type instantiation is excessively deep
  server.tool(
    "save_context",
    "Evaluate a session summary with AI and, if worthy, append it to the " +
      "decisions log in the appropriate context file on GitHub.",
    {
      summary: z.string().describe("What happened in the session"),
      scope: z
        .string()
        .describe(
          'Context scope — one of: "me", "agency", "agency/{project}", "personal/{project}"'
        ),
      goal: z.string().describe("What the user wanted to achieve"),
      achieved: z.boolean().describe("Was the goal achieved"),
    },
    async (params) => {
      try {
        const result = await saveContext(params);
        return {
          content: [
            { type: "text" as const, text: JSON.stringify(result, null, 2) },
          ],
        };
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : String(error);
        console.error(`[save_context] Error: ${message}`);
        return {
          content: [{ type: "text" as const, text: `Error: ${message}` }],
          isError: true,
        };
      }
    }
  );
}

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
