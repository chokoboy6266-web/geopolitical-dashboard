// @ts-nocheck
const BLUESKY_HANDLE = process.env.BLUESKY_HANDLE;
const BLUESKY_APP_PASSWORD = process.env.BLUESKY_APP_PASSWORD;
const THREADS_ACCESS_TOKEN = process.env.THREADS_ACCESS_TOKEN;
const THREADS_USER_ID = process.env.THREADS_USER_ID;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd() + '…';
}

export async function postToBluesky(text: string, opts?: { url?: string; title?: string; description?: string; imageUrl?: string }): Promise<void> {
  if (!BLUESKY_HANDLE || !BLUESKY_APP_PASSWORD) return;
  try {
    const sessionRes = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: BLUESKY_HANDLE, password: BLUESKY_APP_PASSWORD })
    });
    const session = await sessionRes.json();
    if (!session.accessJwt) throw new Error(session.message || 'Bluesky login failed');

    const truncated = truncate(text, 300);

    // Bluesky doesn't auto-linkify URLs in post text - each one needs an explicit
    // byte-range "facet" annotation for the link to be clickable.
    const facets: any[] = [];
    for (const urlMatch of truncated.matchAll(/https?:\/\/\S+/g)) {
      const byteStart = Buffer.byteLength(truncated.slice(0, urlMatch.index), 'utf8');
      const byteEnd = byteStart + Buffer.byteLength(urlMatch[0], 'utf8');
      facets.push({
        index: { byteStart, byteEnd },
        features: [{ $type: 'app.bsky.richtext.facet#link', uri: urlMatch[0] }]
      });
    }
    const linkUrl = opts?.url || facets[0]?.features[0]?.uri;

    // Hashtags need the same treatment, otherwise they are plain text and nobody finds the post by them
    for (const tagMatch of truncated.matchAll(/#[\p{L}\p{N}_]+/gu)) {
      const byteStart = Buffer.byteLength(truncated.slice(0, tagMatch.index), 'utf8');
      facets.push({
        index: { byteStart, byteEnd: byteStart + Buffer.byteLength(tagMatch[0], 'utf8') },
        features: [{ $type: 'app.bsky.richtext.facet#tag', tag: tagMatch[0].slice(1) }]
      });
    }

    // Link card with image also needs an explicit embed - it doesn't unfurl automatically either.
    // Try the article's own image first, falling back to the brand banner if unavailable.
    let embed: any;
    if (linkUrl) {
      const candidateImages = [opts?.imageUrl, 'https://geopolitical-dashboard-steel.vercel.app/brand/banner-1500x500.png'].filter(Boolean);
      for (const imageUrl of candidateImages) {
        try {
          const imgRes = await fetch(imageUrl as string);
          if (!imgRes.ok) continue;
          const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
          const imgBuf = Buffer.from(await imgRes.arrayBuffer());
          const uploadRes = await fetch('https://bsky.social/xrpc/com.atproto.repo.uploadBlob', {
            method: 'POST',
            headers: { 'Content-Type': contentType, Authorization: `Bearer ${session.accessJwt}` },
            body: imgBuf
          });
          const uploadData = await uploadRes.json();
          if (uploadData.blob) {
            embed = {
              $type: 'app.bsky.embed.external',
              external: {
                uri: linkUrl,
                title: opts?.title || 'Geopolitical Dashboard',
                description: opts?.description || 'How the world reports the same story.',
                thumb: uploadData.blob
              }
            };
            break;
          }
        } catch (e) {
          console.error('Bluesky embed image attempt failed:', e);
        }
      }
    }

    const record = {
      $type: 'app.bsky.feed.post',
      text: truncated,
      createdAt: new Date().toISOString(),
      ...(facets.length ? { facets } : {}),
      ...(embed ? { embed } : {})
    };

    const postRes = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessJwt}`
      },
      body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record })
    });
    const postData = await postRes.json();
    if (!postRes.ok) throw new Error(postData.message || 'Bluesky post failed');
  } catch (e) {
    console.error('Bluesky Error:', e);
  }
}

export async function postToThreads(text: string): Promise<void> {
  if (!THREADS_ACCESS_TOKEN || !THREADS_USER_ID) return;
  try {
    const createRes = await fetch(`https://graph.threads.net/v1.0/${THREADS_USER_ID}/threads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        media_type: 'TEXT',
        text: truncate(text, 500),
        access_token: THREADS_ACCESS_TOKEN
      })
    });
    const createData = await createRes.json();
    if (!createData.id) throw new Error(createData.error?.message || 'Threads container creation failed');

    const publishRes = await fetch(`https://graph.threads.net/v1.0/${THREADS_USER_ID}/threads_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        creation_id: createData.id,
        access_token: THREADS_ACCESS_TOKEN
      })
    });
    const publishData = await publishRes.json();
    if (!publishRes.ok) throw new Error(publishData.error?.message || 'Threads publish failed');
  } catch (e) {
    console.error('Threads Error:', e);
  }
}
