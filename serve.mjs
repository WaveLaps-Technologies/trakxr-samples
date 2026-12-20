// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// Serves this samples folder for local testing: node serve.mjs [port]. The camera needs https on a phone; for desktop
// checks http://localhost is fine. The npm package must be installed first (npm install) - nothing else is needed.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const root = path.dirname(new URL(import.meta.url).pathname)
const port = +(process.argv[2] || process.env.PORT || 8791)
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary', '.mkt': 'application/octet-stream', '.wasm': 'application/wasm', '.css': 'text/css'}
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  let p = decodeURIComponent(u.pathname)
  if (p.endsWith('/')) p += 'index.html'
  const f = path.join(root, p)
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found') }
  // iPhone Safari only plays video from a server that answers byte-range requests.
  const size = fs.statSync(f).size, type = TYPES[path.extname(f)] || 'application/octet-stream'
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
  if (r && (r[1] || r[2])) {
    const start = r[1] ? +r[1] : Math.max(0, size - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1
    if (start > end) { res.writeHead(416, {'Content-Range': `bytes */${size}`}); return res.end() }
    res.writeHead(206, {'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1})
    return fs.createReadStream(f, {start, end}).pipe(res)
  }
  res.writeHead(200, {'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size})
  fs.createReadStream(f).pipe(res)
}).listen(port, () => console.log(`samples on http://localhost:${port}/`))