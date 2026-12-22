/**
 * E2E fixtures: a two-image comic page and a fake Gemini API, so tests run offline and cost no quota.
 * The emulator reaches this machine at 10.0.2.2.
 */
import { deflateSync } from 'node:zlib';

const PORT = 4599;
const KEY = 'e2e-key';

function crc32(data: Uint8Array) {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
}

/** Grayscale "page": mid-gray art with one white speech bubble. `tone` makes each page unique. */
function comicPage(width: number, height: number, tone: number) {
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bubble = ((x - width / 2) / (width * 0.3)) ** 2 + ((y - height * 0.3) / (height * 0.15)) ** 2 < 1;
      rows[y * (width + 1) + 1 + x] = bubble ? 255 : tone;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth; color type 0 = grayscale
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', new Uint8Array()),
  ]);
}

const pages = [comicPage(800, 1100, 150), comicPage(800, 1100, 190)];

const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<title>E2E chapter</title><body style="margin:0">
<img src="/page-0.png" style="width:100%" alt="page 1"><img src="/page-1.png" style="width:100%" alt="page 2">`;

// Same pages shown through blob: addresses, as MangaDex-style readers do.
const blobHtml = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<title>E2E blob chapter</title><body style="margin:0"><script>
[0, 1].forEach(async (n) => {
  const img = new Image();
  img.style.width = '100%';
  img.alt = 'page ' + (n + 1);
  document.body.appendChild(img);
  img.src = URL.createObjectURL(await (await fetch('/page-' + n + '.png')).blob());
});
</script>`;

const blocks = [{ box_2d: [220, 250, 380, 750], text: 'Halo dunia', background: '#ffffff', color: '#111111' }];

Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/chapter') return new Response(html, { headers: { 'Content-Type': 'text/html' } });

    if (pathname === '/blob') return new Response(blobHtml, { headers: { 'Content-Type': 'text/html' } });

    const image = pathname.match(/^\/page-(\d)\.png$/);
    if (image && pages[Number(image[1])]) {
      return new Response(pages[Number(image[1])], { headers: { 'Content-Type': 'image/png' } });
    }

    if (pathname.startsWith('/v1beta/models/')) {
      if (request.headers.get('x-goog-api-key') !== KEY) return new Response('bad key', { status: 400 });
      if (request.method === 'GET') return Response.json({});
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(blocks) }] } }] });
    }
    return new Response('not found', { status: 404 });
  },
});

console.log(`E2E server on http://localhost:${PORT}`);
