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

export async function readFile(path: string): Promise<FileResult> {
  const response = await octokit.repos.getContent({
    owner,
    repo,
    path,
  });

  if (Array.isArray(response.data) || response.data.type !== "file") {
    throw new Error(`Path "${path}" is not a file`);
  }

  const fileData = response.data as {
    content: string;
    sha: string;
    type: string;
  };

  const content = Buffer.from(fileData.content, "base64").toString("utf-8");

  return { content, sha: fileData.sha };
}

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