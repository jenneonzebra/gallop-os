/**
 * Atomic multi-file GitHub commit client via the GitHub Git Data API.
 * Uses built-in fetch (Node.js 22+) with zero external dependencies.
 */

const GITHUB_API = 'https://api.github.com';

async function ghRequest(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${GITHUB_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'gallop-os-publish-blog/1.0',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {
    json = { message: text };
  }

  if (!res.ok) {
    const detail = json && json.message ? json.message : `HTTP ${res.status}`;
    const err = new Error(`GitHub API ${method} ${path} failed (${res.status}): ${detail}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/**
 * Fetch a UTF-8 text file from the target branch.
 */
export async function fetchRepoFile({ owner, repo, branch, filePath, token }) {
  const encodedPath = filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const data = await ghRequest(
    `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
    { token }
  );
  if (!data || typeof data.content !== 'string') {
    throw new Error(`Unexpected response when reading ${filePath} from GitHub`);
  }
  return Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
}

/**
 * Commit multiple text files atomically onto `branch` in a single Git commit.
 * files: Array<{ path: string, content: string }>
 */
export async function commitFilesAtomically({ owner, repo, branch, message, files, token }) {
  const refPath = `/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`;
  const refData = await ghRequest(refPath, { token });
  const latestCommitSha = refData.object.sha;

  const commitData = await ghRequest(
    `/repos/${owner}/${repo}/git/commits/${latestCommitSha}`,
    { token }
  );
  const baseTreeSha = commitData.tree.sha;

  const newTree = await ghRequest(`/repos/${owner}/${repo}/git/trees`, {
    token,
    method: 'POST',
    body: {
      base_tree: baseTreeSha,
      tree: files.map((file) => ({
        path: file.path,
        mode: '100644',
        type: 'blob',
        content: file.content,
      })),
    },
  });

  const newCommit = await ghRequest(`/repos/${owner}/${repo}/git/commits`, {
    token,
    method: 'POST',
    body: {
      message,
      tree: newTree.sha,
      parents: [latestCommitSha],
    },
  });

  await ghRequest(`/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
    token,
    method: 'PATCH',
    body: {
      sha: newCommit.sha,
      force: false,
    },
  });

  return {
    commitSha: newCommit.sha,
    commitUrl: newCommit.html_url || `https://github.com/${owner}/${repo}/commit/${newCommit.sha}`,
  };
}
