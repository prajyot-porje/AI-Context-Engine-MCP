import { Octokit } from "@octokit/rest";
import dotenv from "dotenv";

dotenv.config();

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });

const owner = process.env.GITHUB_OWNER!;
const repo = process.env.GITHUB_REPO!;

export interface FileResult {
  content: string;
  sha: string;
}

/**
 * Read a file from the GitHub repo, decoding its base64 content.
 * @param path — repo-relative path, e.g. "context/me.md"
 */
export async function readFile(path: string): Promise<FileResult> {
  const response = await octokit.repos.getContent({
    owner,
    repo,
    path,
  });

  // getContent can return an array for directories — we only handle files
  if (Array.isArray(response.data) || response.data.type !== "file") {
    throw new Error(`Path "${path}" is not a file`);
  }

  const content = Buffer.from(response.data.content, "base64").toString(
    "utf-8"
  );

  return { content, sha: response.data.sha };
}

/**
 * Create or update a file in the GitHub repo.
 * @param path    — repo-relative path
 * @param content — full file content (will be base64-encoded automatically)
 * @param sha     — SHA of the file being replaced (required for updates)
 * @param message — commit message
 */
export async function writeFile(
  path: string,
  content: string,
  sha: string,
  message: string
): Promise<void> {
  await octokit.repos.createOrUpdateFileContents({
    owner,
    repo,
    path,
    message,
    content: Buffer.from(content, "utf-8").toString("base64"),
    sha,
  });
}
