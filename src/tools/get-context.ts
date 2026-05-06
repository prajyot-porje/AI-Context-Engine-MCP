import { z } from "zod";
import { assembleContext } from "../lib/assembler.js";

export const GetContextSchema = z.object({
  scope: z
    .string()
    .describe(
      'Context scope — one of: "me", "agency", "agency/{project}", "personal/{project}"'
    ),
});

export type GetContextInput = z.infer<typeof GetContextSchema>;

/**
 * Fetch and assemble context files from GitHub based on the given scope.
 */
export async function getContext(input: GetContextInput): Promise<string> {
  const { scope } = input;
  const assembled = await assembleContext(scope);

  if (!assembled) {
    return `No context files found for scope "${scope}".`;
  }

  return assembled;
}
