import { z } from "zod";
import { judgeContext } from "../lib/openrouter.js";
import { readFile, writeFile } from "../lib/github.js";

export const SaveContextSchema = z.object({
  summary: z.string().describe("What happened in the session"),
  scope: z
    .string()
    .describe(
      'Context scope — one of: "me", "agency", "agency/{project}", "personal/{project}"'
    ),
  goal: z.string().describe("What the user wanted to achieve"),
  achieved: z.boolean().describe("Was the goal achieved"),
});

export type SaveContextInput = z.infer<typeof SaveContextSchema>;

interface GeminiJudgment {
  should_save: boolean;
  reason: string;
  entry?: string;
  score?: number;
}

export interface SaveContextResult {
  saved: boolean;
  reason?: string;
  entry?: string;
  score?: number;
  file?: string;
}

/**
 * Judge whether a session summary is worth saving, and if so, append
 * it to the relevant context file on GitHub.
 */
export async function saveContext(
  input: SaveContextInput
): Promise<SaveContextResult> {
  const { summary, scope, goal, achieved } = input;

  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

  // --- Step 1: Ask Gemini to judge ---
  const prompt = `You are a context engine for a personal AI assistant.

A user just finished an AI session. Evaluate whether this summary contains information worth permanently saving to their context graph.

Session goal: ${goal}
Goal achieved: ${achieved}
Summary: ${summary}
Scope: ${scope}

Return JSON only, no markdown, no explanation:
{
  "should_save": boolean,
  "reason": "string (one sentence)",
  "entry": "string (if should_save is true: a single concise bullet point starting with today's date ${today} in format YYYY-MM-DD, written as a decision or fact, max 20 words)",
  "score": number (0.0 to 1.0, how useful this is for future context)
}`;

  const rawResponse = await judgeContext(prompt);

  // --- Step 2: Parse Gemini response ---
  let judgment: GeminiJudgment;
  try {
    // Strip potential markdown code fences from response
    const cleaned = rawResponse
      .replace(/```json\s*/gi, "")
      .replace(/```\s*/g, "")
      .trim();
    judgment = JSON.parse(cleaned);
  } catch {
    throw new Error(
      `Failed to parse Gemini response as JSON: ${rawResponse}`
    );
  }

  // --- Step 3: If not worth saving, return early ---
  if (!judgment.should_save) {
    return { saved: false, reason: judgment.reason };
  }

  // --- Step 4: Append entry to the target file on GitHub ---
  function scopeToFile(scope: string): string {
    if (scope === "me") return "me.md";
    if (scope === "agency") return "agency.md";
    if (scope.startsWith("agency/")) return `projects/agency/${scope.slice(7)}.md`;
    if (scope.startsWith("personal/")) return `projects/personal/${scope.slice(9)}.md`;
    return "me.md";
  }
  const targetFile = scopeToFile(scope);
  const entry = judgment.entry!;
  const score = judgment.score ?? 0;

  const { content, sha } = await readFile(targetFile);

  // Insert the new entry after the "## Decisions log" header
  const decisionHeader = "## Decisions log";
  const headerIndex = content.indexOf(decisionHeader);

  let updatedContent: string;
  if (headerIndex !== -1) {
    const insertPos = headerIndex + decisionHeader.length;
    const before = content.slice(0, insertPos);
    const after = content.slice(insertPos);
    updatedContent = `${before}\n- ${entry} (score: ${score})${after}`;
  } else {
    // If no Decisions log header exists, append one at the end
    updatedContent = `${content}\n\n${decisionHeader}\n- ${entry} (score: ${score})\n`;
  }

  // Update frontmatter last_updated
  updatedContent = updatedContent.replace(
    /last_updated:\s*\d{4}-\d{2}-\d{2}/,
    `last_updated: ${today}`
  );

  const commitMessage = `context: update ${targetFile} via save_context [${today}]`;

  await writeFile(targetFile, updatedContent, sha, commitMessage);

  return {
    saved: true,
    entry,
    score,
    file: targetFile,
  };
}
