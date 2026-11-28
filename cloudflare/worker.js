/**
 * Cloudflare Worker for Johnson Family Tree (editable password-protected mode).
 *
 * Serves the static SPA shell publicly, enforces password authentication on all
 * tree data and media endpoints via an HttpOnly session cookie (or Bearer token),
 * persists edits to R2 with optimistic concurrency (ETag / If-Match) and automatic
 * `_history/` snapshots, and streams media uploads and HTTP Range video playback
 * directly against the bound R2 bucket.
 *
 * Required bindings:
 *   - BUCKET (R2Bucket)
 *   - AUTH_HASH (secret: SHA-256 hex of the PBKDF2-derived 32-char hex token)
 *   - AUTH_SALT (text: hex salt used by the client for PBKDF2-SHA256)
 *   - AUTH_ITERATIONS (text, optional, default "100000")
 *   - SITE_TITLE (text, optional, default "Johnson Family Tree")
 *   - SLUG_PREFIX (text, optional, e.g. "" or "johnson-family-tree/")
 */

const SESSION_COOKIE = 'ft_session';
const VIDEO_EXTS = new Set(['mp4', 'm4v', 'mov', 'webm', 'ogv', 'ogg', 'mkv', 'avi']);
const DOC_EXTS = new Set(['htm', 'html', 'pdf', 'txt']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.ogg': 'video/ogg',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function getMimeType(filename) {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return 'application/octet-stream';
  return MIME_TYPES[filename.slice(dot).toLowerCase()] || 'application/octet-stream';
}

function normalizePrefix(raw) {
  const clean = String(raw || '').replace(/^\/+|\/+$/g, '');
  return clean ? `${clean}/` : '';
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseCookies(cookieHeader) {
  const map = new Map();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) map.set(k, v);
  }
  return map;
}

function extractRequestToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(request.headers.get('Cookie'));
  return cookies.get(SESSION_COOKIE) || '';
}

async function verifyToken(token, env) {
  if (!env.AUTH_HASH) return true; // unprotected mode if AUTH_HASH is unset
  if (!token) return false;
  const hashed = await sha256Hex(token);
  return timingSafeEqual(hashed, String(env.AUTH_HASH).trim().toLowerCase());
}

async function requireAuth(request, env) {
  const token = extractRequestToken(request);
  const ok = await verifyToken(token, env);
  if (!ok) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }
  return null;
}

function sanitizeFilename(raw) {
  const base = String(raw || '')
    .replace(/\\/g, '/')
    .split('/')
    .pop();
  const safe = (base || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return safe || `upload-${Date.now()}.bin`;
}

function nextMediaId(mediaMap) {
  let max = 0;
  for (const key of Object.keys(mediaMap || {})) {
    const n = Number(key.replace(/^\D+/, ''));
    if (!Number.isNaN(n) && n > max) max = n;
  }
  return `M${max + 1}`;
}

async function allocateUniqueFilename(bucket, prefix, rawName) {
  const safeName = sanitizeFilename(rawName);
  const dotIdx = safeName.lastIndexOf('.');
  const stem = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const ext = dotIdx > 0 ? safeName.slice(dotIdx) : '';

  let filename = safeName;
  let counter = 2;
  while (await bucket.head(`${prefix}media/${filename}`)) {
    filename = `${stem}-${counter}${ext}`;
    counter += 1;
  }
  return { filename, ext, stem };
}

function computeMetaStats(tree) {
  return {
    ...tree.meta,
    updatedAt: new Date().toISOString(),
    mediaDir: './media',
    stats: {
      peopleCount: Object.keys(tree.people || {}).length,
      familiesCount: Object.keys(tree.families || {}).length,
      sourcesCount: Object.keys(tree.sources || {}).length,
      repositoriesCount: Object.keys(tree.repositories || {}).length,
      mediaCount: Object.keys(tree.media || {}).length,
      unresolvedMediaRefs: Object.values(tree.media || {}).filter((m) => m && m.missing).length,
    },
  };
}

function normalizeEtag(etag) {
  if (!etag) return '';
  return String(etag).trim().replace(/^W\//i, '').replace(/^"|"$/g, '');
}

async function backupHistorySnapshot(bucket, prefix, previousText) {
  if (!previousText) return;
  try {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const rand = Math.random().toString(36).slice(2, 6);
    await bucket.put(`${prefix}_history/${ts}-${rand}.json`, previousText, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
  } catch {
    // History snapshots are best-effort and must not block a valid save
  }
}

async function registerUploadedMediaInTree(bucket, prefix, filename, title, sizeBytes) {
  const treeKey = `${prefix}tree.json`;
  const dotIdx = filename.lastIndexOf('.');
  const ext = dotIdx > 0 ? filename.slice(dotIdx).toLowerCase() : '';
  const fmt = ext.replace(/^\./, '') || 'bin';
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const type = DOC_EXTS.has(fmt) ? 'DOCUMENT' : VIDEO_EXTS.has(fmt) ? 'VIDEO' : 'PHOTO';

  // Retry up to 4 times in case another family member saves tree.json during upload
  for (let attempt = 0; attempt < 4; attempt++) {
    const currentObj = await bucket.get(treeKey);
    if (!currentObj) {
      throw new Error('tree.json not found in R2');
    }
    const currentText = await currentObj.text();
    const tree = JSON.parse(currentText);
    const id = nextMediaId(tree.media);
    const item = {
      id,
      file: `./media/${filename}`,
      filename,
      format: fmt,
      type,
      title: (title || stem).trim() || stem,
      sizeBytes,
    };
    tree.media = { ...(tree.media || {}), [id]: item };
    tree.meta = computeMetaStats(tree);

    const putRes = await bucket.put(treeKey, JSON.stringify(tree), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      onlyIf: { etagMatches: currentObj.etag },
    });
    if (putRes) {
      await backupHistorySnapshot(bucket, prefix, currentText);
      return { item, meta: tree.meta, etag: putRes.httpEtag || `"${putRes.etag}"` };
    }
  }
  throw new Error('Concurrent modification while registering uploaded media');
}

function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return { invalid: true };
  let start = match[1] ? Number(match[1]) : 0;
  let end = match[2] ? Number(match[2]) : totalSize - 1;
  if (!match[1] && match[2]) {
    // Suffix range: bytes=-500
    const suffix = Number(match[2]);
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  }
  if (
    Number.isNaN(start) ||
    Number.isNaN(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return { invalid: true };
  }
  end = Math.min(end, totalSize - 1);
  return { offset: start, length: end - start + 1, start, end };
}

async function serveR2File(bucket, key, request, cacheControl, contentTypeOverride) {
  if (request.method === 'HEAD') {
    const head = await bucket.head(key);
    if (!head) return new Response('Not found', { status: 404 });
    return new Response(null, {
      status: 200,
      headers: {
        'Content-Type': contentTypeOverride || head.httpMetadata?.contentType || getMimeType(key),
        'Content-Length': String(head.size),
        'Accept-Ranges': 'bytes',
        ETag: head.httpEtag || `"${head.etag}"`,
        'Cache-Control': cacheControl,
      },
    });
  }

  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    const head = await bucket.head(key);
    if (!head) return new Response('Not found', { status: 404 });
    const parsed = parseByteRange(rangeHeader, head.size);
    if (parsed && parsed.invalid) {
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${head.size}` },
      });
    }
    if (parsed) {
      const rangedObj = await bucket.get(key, {
        range: { offset: parsed.offset, length: parsed.length },
      });
      if (!rangedObj) return new Response('Not found', { status: 404 });
      return new Response(rangedObj.body, {
        status: 206,
        headers: {
          'Content-Type':
            contentTypeOverride || rangedObj.httpMetadata?.contentType || getMimeType(key),
          'Content-Length': String(parsed.length),
          'Content-Range': `bytes ${parsed.start}-${parsed.end}/${head.size}`,
          'Accept-Ranges': 'bytes',
          ETag: rangedObj.httpEtag || `"${rangedObj.etag}"`,
          'Cache-Control': cacheControl,
        },
      });
    }
  }

  const obj = await bucket.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const etag = obj.httpEtag || `"${obj.etag}"`;
  const ifNoneMatch = request.headers.get('If-None-Match');
  if (ifNoneMatch && normalizeEtag(ifNoneMatch) === normalizeEtag(etag)) {
    return new Response(null, {
      status: 304,
      headers: { ETag: etag, 'Cache-Control': cacheControl },
    });
  }
  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': contentTypeOverride || obj.httpMetadata?.contentType || getMimeType(key),
      'Content-Length': String(obj.size),
      'Accept-Ranges': 'bytes',
      ETag: etag,
      'Cache-Control': cacheControl,
    },
  });
}

function isSafeRelativeMediaPath(rel) {
  if (!rel || rel.startsWith('/') || rel.includes('\0')) return false;
  const parts = rel.split('/');
  return parts.every((seg) => seg && seg !== '.' && seg !== '..');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const prefix = normalizePrefix(env.SLUG_PREFIX);
    const bucket = env.BUCKET;

    if (!bucket) {
      return jsonResponse({ error: 'R2 BUCKET binding is not configured' }, 500);
    }

    // 1. Public site configuration (unlock screen metadata)
    if (pathname === '/site-config.json' && request.method === 'GET') {
      return jsonResponse({
        protected: Boolean(env.AUTH_HASH),
        editable: true,
        salt: env.AUTH_SALT || undefined,
        iterations: Number(env.AUTH_ITERATIONS || 100_000),
        title: env.SITE_TITLE || 'Johnson Family Tree',
      });
    }

    // 2. Authentication endpoints
    if (pathname === '/api/auth/login' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400);
      }
      const token = typeof body?.token === 'string' ? body.token.trim() : '';
      const ok = await verifyToken(token, env);
      if (!ok) {
        return jsonResponse({ error: 'Incorrect password' }, 401);
      }
      const secureFlag = url.protocol === 'https:' ? '; Secure' : '';
      return jsonResponse(
        { ok: true },
        200,
        {
          'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=2592000`,
        },
      );
    }

    if (pathname === '/api/auth/logout' && request.method === 'POST') {
      const secureFlag = url.protocol === 'https:' ? '; Secure' : '';
      return jsonResponse(
        { ok: true },
        200,
        {
          'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=0`,
        },
      );
    }

    if (pathname === '/api/auth/check' && request.method === 'GET') {
      const ok = await verifyToken(extractRequestToken(request), env);
      return jsonResponse({ authenticated: ok });
    }

    // 3. Public SPA static shell (index.html, JS/CSS assets, favicon)
    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      (pathname === '/' ||
        pathname === '/index.html' ||
        pathname === '/favicon.svg' ||
        pathname.startsWith('/assets/'))
    ) {
      const relKey = pathname === '/' ? 'index.html' : pathname.slice(1);
      if (!isSafeRelativeMediaPath(relKey)) {
        return new Response('Forbidden', { status: 403 });
      }
      const cacheControl = pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';
      return serveR2File(bucket, `${prefix}${relKey}`, request, cacheControl);
    }

    // 4. Everything below requires valid password authentication
    const authErr = await requireAuth(request, env);
    if (authErr) return authErr;

    // GET /api/tree
    if (pathname === '/api/tree' && request.method === 'GET') {
      const obj = await bucket.get(`${prefix}tree.json`);
      if (!obj) return jsonResponse({ error: 'tree.json not found' }, 404);
      const etag = obj.httpEtag || `"${obj.etag}"`;
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          ETag: etag,
          'X-Tree-Etag': etag,
        },
      });
    }

    // PUT /api/tree (with optimistic concurrency via If-Match + _history backup)
    if (pathname === '/api/tree' && request.method === 'PUT') {
      let incoming;
      try {
        incoming = await request.json();
      } catch {
        return jsonResponse({ error: 'Invalid JSON payload' }, 400);
      }
      if (!incoming || !incoming.people || !incoming.families || !incoming.media || !incoming.meta) {
        return jsonResponse({ error: 'Invalid FamilyTreeData payload' }, 400);
      }

      const treeKey = `${prefix}tree.json`;
      const currentObj = await bucket.get(treeKey);
      const currentText = currentObj ? await currentObj.text() : null;
      const ifMatch = request.headers.get('If-Match');

      if (ifMatch && currentObj && normalizeEtag(ifMatch) !== normalizeEtag(currentObj.etag)) {
        return jsonResponse(
          {
            error: 'conflict',
            message: 'Someone else saved changes while you were editing.',
            etag: currentObj.httpEtag || `"${currentObj.etag}"`,
            tree: currentText ? JSON.parse(currentText) : null,
          },
          409,
        );
      }

      const updated = {
        ...incoming,
        meta: computeMetaStats(incoming),
      };

      const putOptions = {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
        ...(ifMatch && currentObj ? { onlyIf: { etagMatches: currentObj.etag } } : {}),
      };
      const putRes = await bucket.put(treeKey, JSON.stringify(updated), putOptions);
      if (!putRes) {
        const latestObj = await bucket.get(treeKey);
        const latestText = latestObj ? await latestObj.text() : null;
        return jsonResponse(
          {
            error: 'conflict',
            message: 'Someone else saved changes while you were editing.',
            etag: latestObj ? latestObj.httpEtag || `"${latestObj.etag}"` : '',
            tree: latestText ? JSON.parse(latestText) : null,
          },
          409,
        );
      }

      if (currentText) {
        await backupHistorySnapshot(bucket, prefix, currentText);
      }

      const nextEtag = putRes.httpEtag || `"${putRes.etag}"`;
      return jsonResponse({ ok: true, meta: updated.meta, etag: nextEtag }, 200, {
        ETag: nextEtag,
        'X-Tree-Etag': nextEtag,
      });
    }

    // POST /api/media/upload (streaming single-request upload, up to ~95 MB)
    if (pathname === '/api/media/upload' && request.method === 'POST') {
      const rawName = url.searchParams.get('filename') || `upload-${Date.now()}.bin`;
      const rawTitle = url.searchParams.get('title') || '';
      const { filename } = await allocateUniqueFilename(bucket, prefix, rawName);
      const key = `${prefix}media/${filename}`;
      const contentType = request.headers.get('Content-Type') || getMimeType(filename);

      if (!request.body) {
        return jsonResponse({ error: 'Empty upload body' }, 400);
      }

      const putRes = await bucket.put(key, request.body, {
        httpMetadata: { contentType },
      });
      if (!putRes) {
        return jsonResponse({ error: 'Failed to store uploaded file' }, 500);
      }

      const registered = await registerUploadedMediaInTree(
        bucket,
        prefix,
        filename,
        rawTitle,
        putRes.size,
      );
      return jsonResponse(registered, 201, {
        ETag: registered.etag,
        'X-Tree-Etag': registered.etag,
      });
    }

    // Chunked multipart upload endpoints for large videos (> 80 MB)
    if (pathname === '/api/media/upload/init' && request.method === 'POST') {
      const rawName = url.searchParams.get('filename') || `upload-${Date.now()}.bin`;
      const rawTitle = url.searchParams.get('title') || '';
      const contentType = url.searchParams.get('contentType') || getMimeType(rawName);
      const { filename, stem } = await allocateUniqueFilename(bucket, prefix, rawName);
      const key = `${prefix}media/${filename}`;
      const upload = await bucket.createMultipartUpload(key, {
        httpMetadata: { contentType },
      });
      return jsonResponse({
        uploadId: upload.uploadId,
        key,
        filename,
        title: rawTitle || stem,
      });
    }

    if (pathname === '/api/media/upload/part' && request.method === 'PUT') {
      const uploadId = url.searchParams.get('uploadId') || '';
      const key = url.searchParams.get('key') || '';
      const partNumber = Number(url.searchParams.get('partNumber'));
      if (!uploadId || !key.startsWith(`${prefix}media/`) || !Number.isInteger(partNumber) || partNumber < 1) {
        return jsonResponse({ error: 'Invalid multipart parameters' }, 400);
      }
      if (!request.body) {
        return jsonResponse({ error: 'Empty part body' }, 400);
      }
      const upload = bucket.resumeMultipartUpload(key, uploadId);
      const uploadedPart = await upload.uploadPart(partNumber, request.body);
      return jsonResponse({ partNumber: uploadedPart.partNumber, etag: uploadedPart.etag });
    }

    if (pathname === '/api/media/upload/complete' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400);
      }
      const { uploadId, key, filename, title, parts } = body || {};
      if (!uploadId || !key || !key.startsWith(`${prefix}media/`) || !filename || !Array.isArray(parts)) {
        return jsonResponse({ error: 'Invalid multipart completion payload' }, 400);
      }
      const upload = bucket.resumeMultipartUpload(key, uploadId);
      const completed = await upload.complete(parts);
      const head = await bucket.head(key);
      const sizeBytes = head ? head.size : completed.size || 0;
      const registered = await registerUploadedMediaInTree(
        bucket,
        prefix,
        filename,
        title || '',
        sizeBytes,
      );
      return jsonResponse(registered, 201, {
        ETag: registered.etag,
        'X-Tree-Etag': registered.etag,
      });
    }

    if (pathname === '/api/media/upload/abort' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400);
      }
      const { uploadId, key } = body || {};
      if (uploadId && key && key.startsWith(`${prefix}media/`)) {
        try {
          const upload = bucket.resumeMultipartUpload(key, uploadId);
          await upload.abort();
        } catch {
          // Ignore abort failures
        }
      }
      return jsonResponse({ ok: true });
    }

    // GET /api/media/document?file=<filename>
    if (pathname === '/api/media/document' && request.method === 'GET') {
      const fileParam = url.searchParams.get('file') || '';
      const rel = fileParam.replace(/^\.\/media\//, '').replace(/^media\//, '');
      if (!isSafeRelativeMediaPath(rel)) {
        return jsonResponse({ error: 'Invalid file parameter' }, 400);
      }
      const obj = await bucket.get(`${prefix}media/${rel}`);
      if (!obj) return jsonResponse({ error: 'Document not found' }, 404);
      const html = await obj.text();
      return jsonResponse({ file: rel, html });
    }

    // GET /api/media/cached/:mediaId
    if (pathname.startsWith('/api/media/cached/') && (request.method === 'GET' || request.method === 'HEAD')) {
      const mediaId = decodeURIComponent(pathname.slice('/api/media/cached/'.length));
      const treeObj = await bucket.get(`${prefix}tree.json`);
      if (!treeObj) return new Response('Not found', { status: 404 });
      const tree = JSON.parse(await treeObj.text());
      const item = tree.media?.[mediaId];
      if (!item) return new Response('Media not found', { status: 404 });

      if (!item.remoteUrl) {
        const rel = String(item.file || '').replace(/^\.\/media\//, '');
        if (!isSafeRelativeMediaPath(rel)) return new Response('Forbidden', { status: 403 });
        return serveR2File(bucket, `${prefix}media/${rel}`, request, 'private, no-cache');
      }

      const ext = String(item.format || 'jpg')
        .replace(/[^a-z0-9]/gi, '')
        .toLowerCase() || 'jpg';
      const cacheKey = `${prefix}cached/${mediaId}.${ext}`;
      const cachedHead = await bucket.head(cacheKey);
      if (cachedHead) {
        return serveR2File(bucket, cacheKey, request, 'private, max-age=86400');
      }

      const upstream = await fetch(item.remoteUrl, {
        headers: { 'User-Agent': 'JohnsonFamilyTree/1.0' },
        redirect: 'follow',
      });
      if (!upstream.ok) {
        return new Response(`Failed to fetch upstream media (HTTP ${upstream.status})`, { status: 502 });
      }
      const buf = await upstream.arrayBuffer();
      const contentType = getMimeType(`.${ext}`);
      await bucket.put(cacheKey, buf, { httpMetadata: { contentType } });
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=86400',
        },
      });
    }

    // GET / HEAD /media/*
    if (pathname.startsWith('/media/') && (request.method === 'GET' || request.method === 'HEAD')) {
      const rel = decodeURIComponent(pathname.slice('/media/'.length));
      if (!isSafeRelativeMediaPath(rel)) {
        return new Response('Forbidden', { status: 403 });
      }
      return serveR2File(bucket, `${prefix}media/${rel}`, request, 'private, no-cache');
    }

    return new Response('Not found', { status: 404 });
  },
};
