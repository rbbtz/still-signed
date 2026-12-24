/* Reads what a picture file says about itself: signed Content Credentials, rights and credit fields, camera data.
   Everything is parsed from bytes here. No library, no upload. */
(function (root) {
  'use strict';
  const subtle = (root.crypto || globalThis.crypto).subtle;
  const latin = (b, i = 0, n = b.length) => { let s = ''; for (let k = i; k < i + n && k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, Math.min(k + 8192, i + n, b.length))); return s; };
  const utf = (b) => new TextDecoder().decode(b);
  const u16 = (b, i, le) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
  const u32 = (b, i, le) => (le ? b[i] + b[i + 1] * 256 + b[i + 2] * 65536 + b[i + 3] * 16777216 : b[i] * 16777216 + b[i + 1] * 65536 + b[i + 2] * 256 + b[i + 3]);
  const join = (l) => { const o = new Uint8Array(l.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  // ---- containers: find the parts of each file type that carry records ----
  function open(b) {
    const out = { type: '', width: 0, height: 0, c2pa: null, exif: null, xmp: '', iim: null };
    if (b[0] === 0xff && b[1] === 0xd8) {
      out.type = 'JPEG'; const parts = new Map(); let i = 2;
      while (i < b.length - 4 && b[i] === 0xff) {
        const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m === 0xda || m === 0xd9) break;
        const n = u16(b, i + 2), d = b.subarray(i + 4, i + 2 + n);
        if (m === 0xe1 && latin(d, 0, 6) === 'Exif\0\0') out.exif = d.subarray(6);
        else if (m === 0xe1 && latin(d, 0, 28).startsWith('http://ns.adobe.com/xap/1.0/')) out.xmp += utf(d.subarray(29));
        else if (m === 0xed && latin(d, 0, 13) === 'Photoshop 3.0') out.iim = d.subarray(14);
        else if (m === 0xeb && d[0] === 0x4a && d[1] === 0x50) {
          const box = u16(d, 2), seq = u32(d, 4), head = u32(d, 8) === 1 ? 16 : 8;
          if (!parts.has(box)) parts.set(box, []); parts.get(box).push([seq, seq === 1 ? d.subarray(8) : d.subarray(8 + head)]);
        } else if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { out.height = u16(d, 1); out.width = u16(d, 3); }
        i += 2 + n;
      }
      for (const l of parts.values()) { const j = join(l.sort((x, y) => x[0] - y[0]).map((x) => x[1])); if (latin(j, 0, 400).includes('c2pa')) out.c2pa = j; }
    } else if (latin(b, 1, 3) === 'PNG') {
      out.type = 'PNG'; out.width = u32(b, 16); out.height = u32(b, 20);
      for (let i = 8; i < b.length - 8;) {
        const n = u32(b, i), t = latin(b, i + 4, 4), d = b.subarray(i + 8, i + 8 + n);
        if (t === 'caBX') out.c2pa = d; if (t === 'eXIf') out.exif = d;
        if (t === 'iTXt' && latin(d, 0, 17) === 'XML:com.adobe.xmp') out.xmp = utf(d.subarray(22));
        i += 12 + n;
      }
    } else if (latin(b, 0, 4) === 'RIFF' && latin(b, 8, 4) === 'WEBP') {
      out.type = 'WebP';
      for (let i = 12; i < b.length - 8;) {
        const t = latin(b, i, 4), n = u32(b, i + 4, true), d = b.subarray(i + 8, i + 8 + n);
        if (t === 'C2PA') out.c2pa = d; if (t === 'EXIF') out.exif = latin(d, 0, 4) === 'Exif' ? d.subarray(6) : d; if (t === 'XMP ') out.xmp = utf(d);
        if (t === 'VP8X') { out.width = 1 + (d[4] | (d[5] << 8) | (d[6] << 16)); out.height = 1 + (d[7] | (d[8] << 8) | (d[9] << 16)); }
        if (t === 'VP8 ' && !out.width) { out.width = u16(d, 6, true) & 0x3fff; out.height = u16(d, 8, true) & 0x3fff; }
        if (t === 'VP8L' && !out.width) { const v = u32(d, 1, true); out.width = (v & 0x3fff) + 1; out.height = ((v >>> 14) & 0x3fff) + 1; }
        i += 8 + n + (n & 1);
      }
    } else if (latin(b, 4, 4) === 'ftyp') {
      out.type = { avif: 'AVIF', heic: 'HEIC', heix: 'HEIC', mif1: 'HEIF' }[latin(b, 8, 4)] || 'MP4';
      for (let i = 0; i < b.length - 8;) {
        let n = u32(b, i), h = 8; if (n === 1) { n = u32(b, i + 8) * 4294967296 + u32(b, i + 12); h = 16; } if (n === 0) n = b.length - i; if (n < 8) break;
        if (latin(b, i + 4, 4) === 'uuid') {
          const id = [...b.subarray(i + h, i + h + 16)].map((x) => x.toString(16).padStart(2, '0')).join(''), d = b.subarray(i + h + 16, i + n);
          if (id === 'd8fec3d61b0e483c92975828877ec481' && latin(d, 4, 8) === 'manifest') out.c2pa = d.subarray(4 + 9 + 8);
          if (id === 'be7acfcb97a942e89c71999491e3afac') out.xmp = utf(d);
        }
        i += n;
      }
    } else throw new Error('This is not a JPEG, PNG, WebP, AVIF, HEIC or MP4 file.');
    return out;
  }

  // ---- CBOR, the format credentials are written in ----
  function cbor(b) {
    let i = 0; const td = new TextDecoder();
    const len = (a) => { if (a < 24) return a; let n = 0; const k = 1 << (a - 24); for (let j = 0; j < k; j++) n = n * 256 + b[i++]; return n; };
    const read = () => {
      const c = b[i++], t = c >> 5, a = c & 31;
      if (a === 31) {
        if (t === 4) { const l = []; while (b[i] !== 0xff) l.push(read()); i++; return l; }
        if (t === 5) { const o = {}; while (b[i] !== 0xff) { const k = read(); o[k] = read(); } i++; return o; }
        const l = []; while (b[i] !== 0xff) l.push(read()); i++; return t === 3 ? l.join('') : join(l);
      }
      if (t === 7) { if (a === 20) return false; if (a === 21) return true; if (a === 25) { const v = u16(b, i); i += 2; const e = (v >> 10) & 31, m = v & 1023; return (v & 32768 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : (m / 1024) * 2 ** -14); } if (a === 26 || a === 27) { const n = a === 26 ? 4 : 8, v = new DataView(b.buffer, b.byteOffset + i, n); i += n; return n === 4 ? v.getFloat32(0) : v.getFloat64(0); } return null; }
      const n = len(a);
      if (t === 0) return n; if (t === 1) return -1 - n;
      if (t === 2) { const v = b.subarray(i, i + n); i += n; return v; }
      if (t === 3) { const v = td.decode(b.subarray(i, i + n)); i += n; return v; }
      if (t === 4) return Array.from({ length: n }, read);
      if (t === 5) { const o = {}; for (let k = 0; k < n; k++) { const key = read(); o[key] = read(); } return o; }
      return read(); // a tag: keep the value
    };
    return read();
  }
  const bstr = (b) => { const n = b.length, h = n < 24 ? [0x40 | n] : n < 256 ? [0x58, n] : n < 65536 ? [0x59, n >> 8, n & 255] : [0x5a, (n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]; return join([new Uint8Array(h), b]); };

  // ---- JUMBF boxes ----
  function boxes(b) {
    const out = [];
    for (let i = 0; i + 8 <= b.length;) {
      let n = u32(b, i), h = 8; const t = latin(b, i + 4, 4); if (n === 1) { n = u32(b, i + 8) * 4294967296 + u32(b, i + 12); h = 16; } if (n === 0) n = b.length - i; if (n < h || i + n > b.length) break;
      const body = b.subarray(i + h, i + n), x = { type: t, body };
      if (t === 'jumb') { const kids = boxes(body), d = kids[0] && kids[0].type === 'jumd' ? kids[0].body : null; x.kids = kids.slice(1); if (d) { let e = 17; while (e < d.length && d[e]) e++; x.label = utf(d.subarray(17, e)); } }
      out.push(x); i += n;
    }
    return out;
  }

  // ---- certificates: only the name, the dates and the public key are needed ----
  function der(b, i = 0) { let n = b[i + 1], h = 2; if (n & 128) { const k = n & 127; n = 0; for (let j = 0; j < k; j++) n = n * 256 + b[i + 2 + j]; h += k; } return { tag: b[i], body: b.subarray(i + h, i + h + n), all: b.subarray(i, i + h + n), end: i + h + n }; }
  const kids = (b) => { const l = []; for (let i = 0; i < b.length;) { const x = der(b, i); l.push(x); i = x.end; } return l; };
  function certificate(b) {
    const t = kids(kids(der(b).body)[0].body), o = t[0].tag === 0xa0 ? 1 : 0, subject = t[o + 4], spki = t[o + 5], valid = kids(t[o + 3].body).map((x) => latin(x.body));
    const name = {}; for (const set of kids(subject.body)) for (const seq of kids(set.body)) { const [id, v] = kids(seq.body), k = [...id.body].join('.'); if (k === '85.4.3') name.cn = utf(v.body); if (k === '85.4.10') name.o = utf(v.body); }
    const when = (s) => { const y = s.length === 13 ? (+s.slice(0, 2) < 50 ? '20' : '19') + s.slice(0, 2) : s.slice(0, 4), r = s.slice(-11); return Date.UTC(+y, +r.slice(0, 2) - 1, +r.slice(2, 4)); };
    return { name: name.o || name.cn || 'Unnamed signer', cn: name.cn, spki: spki.all, from: when(valid[0]), to: when(valid[1]) };
  }

  const ALG = { '-7': ['ECDSA', 'SHA-256', 'P-256'], '-35': ['ECDSA', 'SHA-384', 'P-384'], '-36': ['ECDSA', 'SHA-512', 'P-521'], '-37': ['RSA-PSS', 'SHA-256', 32], '-38': ['RSA-PSS', 'SHA-384', 48], '-39': ['RSA-PSS', 'SHA-512', 64], '-8': ['Ed25519'] };
  async function signature(box, claim) {
    const s = cbor(box), head = cbor(s[0]), chain = head[33] || head.x5chain || s[1].x5chain || s[1][33], cert = certificate(Array.isArray(chain) ? chain[0] : chain), a = ALG[head[1]];
    const out = { signer: cert.name, cn: cert.cn, from: cert.from, to: cert.to, ok: null };
    if (!a) return out;
    const data = join([new Uint8Array([0x84, 0x6a]), new TextEncoder().encode('Signature1'), bstr(s[0]), new Uint8Array([0x40]), bstr(claim)]);
    try {
      let spki = cert.spki;
      if (a[0] === 'RSA-PSS') { // Some certificates name the padding in the key. Browsers want the plain RSA name.
        const bits = kids(der(spki).body)[1].all, id = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]), n = id.length + bits.length;
        spki = join([new Uint8Array([0x30, 0x82, n >> 8, n & 255]), id, bits]);
      }
      const curve = a[0] === 'ECDSA' ? (latin(spki).includes('\x2a\x86\x48\xce\x3d\x03\x01\x07') ? 'P-256' : latin(spki).includes('\x2b\x81\x04\x00\x22') ? 'P-384' : 'P-521') : null;
      const how = a[0] === 'ECDSA' ? { name: 'ECDSA', namedCurve: curve, hash: a[1] } : a[0] === 'RSA-PSS' ? { name: 'RSA-PSS', hash: a[1], saltLength: a[2] } : { name: 'Ed25519' };
      out.ok = await subtle.verify(how, await subtle.importKey('spki', spki, how, false, ['verify']), s[3], data);
    } catch { out.ok = null; }
    return out;
  }

  const HASH = { sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' };
  const digest = async (alg, b) => new Uint8Array(await subtle.digest(HASH[alg] || 'SHA-256', b));

  async function credentials(raw, file) {
    const store = boxes(raw).find((x) => x.label === 'c2pa'); if (!store) return null;
    const list = store.kids.filter((x) => x.kids), m = list[list.length - 1]; if (!m) return null;
    const get = (l) => m.kids.find((x) => x.label && x.label.startsWith(l)), claimBox = get('c2pa.claim'), claim = cbor(claimBox.kids[0].body), items = (get('c2pa.assertions') || { kids: [] }).kids;
    const value = (x) => { const k = x.kids[0]; try { return k.type === 'cbor' ? cbor(k.body) : k.type === 'json' ? JSON.parse(utf(k.body)) : null; } catch { return null; } };
    const find = (l) => items.filter((x) => x.label.startsWith(l)).map(value).filter(Boolean);
    const out = { problems: [], manifests: list.length, title: claim['dc:title'] || '' };
    const info = claim.claim_generator_info, g = Array.isArray(info) ? info[0] : info;
    out.tool = g && g.name ? `${g.name}${g.version ? ` ${g.version}` : ''}` : String(claim.claim_generator || '').split(/[ (]/)[0].replace(/[/_]/g, ' ');
    out.actions = find('c2pa.actions').flatMap((a) => a.actions || []).map((a) => ({ what: String(a.action).replace(/^c2pa\./, ''), when: a.when, source: a.digitalSourceType || '', tool: typeof a.softwareAgent === 'string' ? a.softwareAgent : a.softwareAgent && a.softwareAgent.name }));
    out.parents = find('c2pa.ingredient').map((x) => x['dc:title'] || x.title || 'Unnamed source');
    out.source = (out.actions.find((a) => a.source) || {}).source || '';
    const author = find('stds.schema-org.CreativeWork')[0]; out.author = author && author.author ? [].concat(author.author).map((a) => a.name).filter(Boolean).join(', ') : '';
    // 1. every recorded statement still matches the claim
    for (const a of [...(claim.assertions || []), ...(claim.created_assertions || []), ...(claim.gathered_assertions || [])]) {
      const label = a.url.split('/').pop(), box = items.find((x) => x.label === label);
      if (!a.url.includes('c2pa.assertions')) continue;
      if (!box) { out.problems.push(`The record "${label}" is missing.`); continue; }
      if (!same(await digest(a.alg || claim.alg, box.body), a.hash)) out.problems.push(`The record "${label}" was changed after signing.`);
    }
    // 2. the signature covers the claim
    try { out.signature = await signature(get('c2pa.signature').kids[0].body, claimBox.kids[0].body); if (out.signature.ok === false) out.problems.push('The signature does not match the claim.'); } catch { out.signature = { signer: 'Unreadable', ok: null }; }
    // 3. the picture itself is unchanged
    const h = find('c2pa.hash.data')[0]; out.pixels = null;
    if (h) {
      const cut = [...(h.exclusions || [])].sort((x, y) => x.start - y.start), keep = []; let at = 0;
      for (const e of cut) { keep.push(file.subarray(at, e.start)); at = e.start + e.length; } keep.push(file.subarray(at));
      out.pixels = same(await digest(h.alg || claim.alg, join(keep)), h.hash); if (!out.pixels) out.problems.push('The picture was changed after it was signed.');
    }
    out.state = out.problems.length ? 'broken' : out.signature.ok && out.pixels ? 'valid' : 'partial';
    return out;
  }

  function exif(b) {
    const out = {}; if (!b || b.length < 8) return out;
    const le = b[0] === 0x49, ifd = (at) => { const n = u16(b, at, le); for (let k = 0; k < n && at + 14 + k * 12 <= b.length; k++) { const e = at + 2 + k * 12, tag = u16(b, e, le), type = u16(b, e + 2, le), c = u32(b, e + 4, le), v = u32(b, e + 8, le); const s = () => utf(b.subarray(c > 4 ? v : e + 8, (c > 4 ? v : e + 8) + c)).replace(/\0.*$/s, '').trim(); if (type === 2) { if (tag === 0x13b) out.artist = s(); if (tag === 0x8298) out.copyright = s(); if (tag === 0x10f) out.make = s(); if (tag === 0x110) out.model = s(); if (tag === 0x131) out.software = s(); if (tag === 0x9003) out.taken = s(); } if (tag === 0x8769) ifd(v); } };
    try { ifd(u32(b, 4, le)); } catch { /* damaged camera data is treated as absent */ } return out;
  }
  function iim(b) {
    const out = {}; if (!b) return out;
    for (let i = 0; i < b.length - 5; i++) if (b[i] === 0x1c && b[i + 1] === 2) { const n = u16(b, i + 3), v = utf(b.subarray(i + 5, i + 5 + n)); if (b[i + 2] === 80) out.creator = v; if (b[i + 2] === 110) out.credit = v; if (b[i + 2] === 116) out.copyright = v; i += 4 + n; }
    return out;
  }
  const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#169;|&#xA9;/gi, '©').replace(/\s+/g, ' ').trim();
  const xmp = (s, name) => { const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(s) || new RegExp(`${name}="([^"]*)"`).exec(s); return m ? plain(m[1]) : ''; };

  const SOURCES = { trainedAlgorithmicMedia: 'Made with AI', compositeWithTrainedAlgorithmicMedia: 'Edited with AI', algorithmicMedia: 'Made by software', digitalCapture: 'Taken with a camera', digitalCreation: 'Drawn on a computer', composite: 'Combined from several sources', negativeFilm: 'Scanned from film', humanEdits: 'Edited by a person', computationalCapture: 'Taken with a phone or camera' };
  const sourceName = (u) => { const k = String(u || '').split('/').pop(); return SOURCES[k] || (k ? k.replace(/([A-Z])/g, ' $1').toLowerCase() : ''); };

  async function read(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), f = open(b), e = exif(f.exif), i = iim(f.iim), x = (n) => xmp(f.xmp, n);
    let c = null; if (f.c2pa) try { c = await credentials(f.c2pa, b); } catch { c = { state: 'broken', problems: ['The credential could not be read.'], actions: [], parents: [], signature: {} }; }
    const source = (c && c.source) || x('Iptc4xmpExt:DigitalSourceType') || x('iptcExt:DigitalSourceType');
    return { type: f.type, width: f.width, height: f.height, bytes: b.length, credentials: c,
      fields: { credential: c ? { valid: `Signed by ${c.signature.signer}`, partial: `Signed by ${c.signature.signer}, not fully checked`, broken: 'Broken' }[c.state] : '', source: sourceName(source), creator: (c && c.author) || x('dc:creator') || i.creator || e.artist || '', credit: x('photoshop:Credit') || i.credit || '', copyright: x('dc:rights') || i.copyright || e.copyright || '', camera: [e.make, e.model].filter(Boolean).join(' '), taken: e.taken || x('exif:DateTimeOriginal') || '' } };
  }

  const FIELDS = [['credential', 'Content Credential'], ['source', 'How it was made'], ['creator', 'Creator'], ['credit', 'Credit line'], ['copyright', 'Copyright'], ['camera', 'Camera'], ['taken', 'Date taken']];
  // Follows each fact from the first file through every later copy and names the copy that lost it.
  function follow(files) {
    const first = files[0].record;
    return FIELDS.filter(([k]) => files.some((f) => f.record.fields[k])).map(([k, name]) => {
      const start = first.fields[k];
      const cells = files.map((f, i) => { const v = f.record.fields[k]; return { value: v, state: !i ? (v ? (k === 'credential' && first.credentials.state === 'broken' ? 'changed' : 'kept') : 'never') : !start ? (v ? 'added' : 'never') : !v ? 'lost' : v === start ? 'kept' : 'changed' }; });
      const at = cells.findIndex((c, i) => i && (c.state === 'lost' || c.state === 'changed')); return { key: k, name, cells, at };
    });
  }

  const api = { read, open, cbor, boxes, follow, sourceName, FIELDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Still = api;
})(typeof window === 'undefined' ? globalThis : window);
