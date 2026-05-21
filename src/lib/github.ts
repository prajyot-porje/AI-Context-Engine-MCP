import { Octokit } from "@octokit/rest";
import dotenv from "dotenv";

dotenv.config();

export interface FileResult {
  content: string;
  sha: string;
}

let octokit: Octokit | null = null;
let owner: string = "";
let repo: string = "";

function getGithubClient() {
  if (!octokit) {
    const token = process.env.GITHUB_TOKEN;
    owner = process.env.GITHUB_OWNER!;
    repo = process.env.GITHUB_REPO!;
    if (!token || !owner || !repo) {
      throw new Error("Missing GITHUB_TOKEN, GITHUB_OWNER, or GITHUB_REPO environment variables");
    }
    octokit = new Octokit({ auth: token });
  }
  return { octokit, owner, repo };
}

export async function readFile(path: string): Promise<FileResult> {
  const { octokit: client, owner: ownerName, repo: repoName } = getGithubClient();
  const response = await client.repos.getContent({
    owner: ownerName,
    repo: repoName,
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
  const { octokit: client, owner: ownerName, repo: repoName } = getGithubClient();
  await client.repos.createOrUpdateFileContents({
    owner: ownerName,
    repo: repoName,
    path,
    message,
    content: Buffer.from(content, "utf-8").toString("base64"),
    sha,
  });
}