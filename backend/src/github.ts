function parseRepo(repo: string): { owner: string; name: string } {
  const clean = repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
  const parts = clean.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error("A valid GitHub repository must use owner/repository format.");
  return { owner: parts[0], name: parts[1] };
}

async function githubJson(url: string, token?: string): Promise<any> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "SecureCode-AI",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });
  if (!response.ok) throw new Error(`GitHub request failed (${response.status}).`);
  return response.json();
}

export async function fetchRecentCommits(repo: string, branch?: string, token?: string) {
  const { owner, name } = parseRepo(repo);
  const params = new URLSearchParams({ per_page: "20", ...(branch ? { sha: branch } : {}) });
  const commits = await githubJson(`https://api.github.com/repos/${owner}/${name}/commits?${params}`, token) as Array<any>;
  return commits.map((commit) => ({
    sha: commit.sha,
    shortSha: commit.sha?.slice(0, 7),
    message: commit.commit?.message,
    author: commit.commit?.author?.name,
    date: commit.commit?.author?.date
  }));
}

export async function fetchRepoZip(repo: string, branch?: string, token?: string) {
  const { owner, name } = parseRepo(repo);
  let resolvedBranch = branch;
  if (!resolvedBranch) {
    const metadata = await githubJson(`https://api.github.com/repos/${owner}/${name}`, token) as { default_branch?: string };
    resolvedBranch = metadata.default_branch || "main";
  }
  const response = await fetch(`https://codeload.github.com/${owner}/${name}/zip/refs/heads/${encodeURIComponent(resolvedBranch)}`, {
    headers: { "User-Agent": "SecureCode-AI", ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  });
  if (!response.ok) throw new Error(`GitHub could not fetch repository ZIP (${response.status}).`);
  return { buffer: Buffer.from(await response.arrayBuffer()), fullName: `${owner}/${name}`, branch: resolvedBranch };
}

export async function fetchCommitPatch(repo: string, sha: string, token?: string) {
  const { owner, name } = parseRepo(repo);
  const commit = await githubJson(`https://api.github.com/repos/${owner}/${name}/commits/${encodeURIComponent(sha)}`, token) as any;
  const patchText = (commit.files || [])
    .map((file: any) => `// === ${file.filename} ===\n${file.patch || ""}`)
    .join("\n\n");
  return {
    fullName: `${owner}/${name}`,
    shortSha: commit.sha?.slice(0, 7) || sha.slice(0, 7),
    sha: commit.sha || sha,
    patchText
  };
}
