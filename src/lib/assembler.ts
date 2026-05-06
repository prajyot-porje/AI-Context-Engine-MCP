import { readFile } from "./github.js";

/**
 * Given a scope string, resolve which context files to fetch, read them from
 * GitHub, and concatenate them with clear separators.
 *
 * Scope formats:
 *   "me"                    → context/me.md
 *   "agency"                → context/me.md + context/agency.md
 *   "agency/{project}"      → context/me.md + context/agency.md + context/projects/agency/{project}.md
 *   "personal/{project}"    → context/me.md + context/projects/personal/{project}.md
 */
export async function assembleContext(scope: string): Promise<string> {
  const filePaths = resolveFilePaths(scope);
  const sections: string[] = [];

  for (const filePath of filePaths) {
    try {
      const { content } = await readFile(filePath);
      const filename = filePath.split("/").pop() ?? filePath;
      sections.push(
        `\n\n---\n## ${filename}\n---\n\n${content}`
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : String(error);
      console.warn(`[assembler] Skipping "${filePath}": ${message}`);
    }
  }

  return sections.join("").trim();
}

/**
 * Map a scope string to an ordered list of repo-relative file paths.
 */
function resolveFilePaths(scope: string): string[] {
  if (scope === "me") {
    return ["context/me.md"];
  }

  if (scope === "agency") {
    return ["context/me.md", "context/agency.md"];
  }

  if (scope.startsWith("agency/")) {
    const project = scope.slice("agency/".length);
    return [
      "context/me.md",
      "context/agency.md",
      `context/projects/agency/${project}.md`,
    ];
  }

  if (scope.startsWith("personal/")) {
    const project = scope.slice("personal/".length);
    return [
      "context/me.md",
      `context/projects/personal/${project}.md`,
    ];
  }

  // Fallback — treat as a direct file reference under context/
  return [`context/${scope}.md`];
}
