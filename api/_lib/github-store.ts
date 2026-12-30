// @ts-nocheck
const GITHUB_TOKEN = process.env.Github;
const REPO = 'chokoboy6266-web/geopolitical-dashboard';

// Failures throw on purpose: carrying on with an empty list would repost old news and
// drop the saved history, and nobody would notice the feed had stopped updating.
async function githubRequest(path: string, init: any = {}): Promise<any> {
  if (!GITHUB_TOKEN) throw new Error('GitHub token is not set');
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `token ${GITHUB_TOKEN}` }
  });
  if (!res.ok) {
    const hint = res.status === 401 ? ' - token is expired or invalid' : '';
    throw new Error(`GitHub ${init.method || 'GET'} ${path} failed: ${res.status}${hint}`);
  }
  return res.json();
}

export async function getJsonFile(path: string): Promise<any[]> {
  const data = await githubRequest(path);
  const content = Buffer.from(data.content, 'base64').toString().trim();
  return JSON.parse(content || '[]');
}

export async function updateJsonFile(path: string, items: any[], commitMessage: string): Promise<void> {
  const { sha } = await githubRequest(path);
  await githubRequest(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: commitMessage,
      content: Buffer.from(JSON.stringify(items, null, 2)).toString('base64'),
      sha
    })
  });
}
