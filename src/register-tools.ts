import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getContext } from "./tools/get-context.js";
import { saveContext } from "./tools/save-context.js";

export function registerTools(server: McpServer) {
  // ── Tool: get_context ───────────────────────────────────────────────────────
  // Cast to any to bypass complex generic type checking which crashes the TS compiler on resource-constrained containers
  (server as any).tool(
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
    async (params: any) => {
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
  // Cast to any to bypass complex generic type checking which crashes the TS compiler on resource-constrained containers
  (server as any).tool(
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
    async (params: any) => {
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
