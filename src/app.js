(() => {
  const { read, follow } = Still;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const size = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1000)} KB`);
  const base = (n) => n.replace(/\.[^.]+$/, '').replace(/^\d+[-_ ]/, '').replace(/[-_]+/g, ' ').trim();
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const TYPE = { JPEG: 'image/jpeg', PNG: 'image/png', WebP: 'image/webp', AVIF: 'image/avif', HEIC: 'image/heic', HEIF: 'image/heif' };
  let files = [], rows = [], sel = 0;

  async function load(list, mine) {
    const next = [], bad = [];
    for (const f of list) try { const record = await read(f.bytes); next.push({ name: f.name, record, url: TYPE[record.type] ? URL.createObjectURL(new Blob([f.bytes], { type: TYPE[record.type] })) : '' }); } catch (e) { bad.push(`${f.name}: ${e.message}`); }
    $('error').textContent = bad.join(' '); if (!next.length) return;
    files.forEach((f) => f.url && URL.revokeObjectURL(f.url)); files = next; rows = follow(files); $('reset').hidden = !mine;
    sel = Math.max(0, files.findIndex((f) => f.record.credentials && f.record.credentials.state === 'broken')); draw(); if (mine) scrollTo({ top: 0 });
  }

  const LOW = { credential: 'the signature', source: 'the label for how it was made', creator: 'the creator', credit: 'the credit line', copyright: 'the copyright notice', camera: 'the camera', taken: 'the date' };
  const join = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  function draw() {
    const n = files.length, last = rows.filter((r) => ['lost', 'changed'].includes(r.cells[n - 1].state)), had = rows.filter((r) => r.cells[0].value), sig = rows.find((r) => r.key === 'credential');
    const first = files[0].record.credentials;
    $('headline').textContent = n === 1 ? (first ? { valid: 'Signed, and unchanged since.', partial: 'Signed, but not fully checked.', broken: 'The signature no longer fits this picture.' }[first.state] : had.length ? 'Not signed. It still says who made it.' : 'This file says nothing about itself.')
      : last.length === had.length && had.length ? `The last copy has lost everything.` : last.length ? `The last copy has lost ${last.length} of ${had.length} facts.` : had.length ? 'Every copy kept its record.' : 'The original carries no record to follow.';
    const step = (r) => `${base(files[r.at].name)}`;
    $('sub').textContent = n === 1 ? 'Add later copies to see where facts are lost.' : [sig && sig.at > 0 ? `The signature ${sig.cells[sig.at].state === 'changed' ? 'broke' : 'disappeared'} at “${step(sig)}”.` : '', ...[...new Set(rows.filter((r) => r.key !== 'credential' && r.at > 0).map((r) => r.at))].map((at) => `${cap(join(rows.filter((r) => r.at === at && r.key !== 'credential').map((r) => LOW[r.key])))} went at “${base(files[at].name)}”.`)].filter(Boolean).join(' ');
    $('film').style.setProperty('--n', n);
    $('film').innerHTML = files.map((f, i) => `<article class="frame${i === sel ? ' on' : ''}"><button type="button" data-f="${i}" aria-pressed="${i === sel}"><span class="edge"><b>${i + 1}</b>${esc(cap(base(f.name)))}</span><span class="pic">${f.url ? `<img src="${f.url}" alt="${esc(cap(base(f.name)))}">` : `<span>${f.record.type}</span>`}${marks(i)}</span><span class="edge">${f.record.type}, ${f.record.width ? `${f.record.width} × ${f.record.height}, ` : ''}${size(f.record.bytes)}</span></button><ul>${rows.map((r) => { const c = r.cells[i]; return `<li class="${c.state}"><i></i><span><b>${r.name}</b>${esc({ lost: 'Gone', never: 'None', kept: c.value, changed: c.value, added: c.value }[c.state])}</span></li>`; }).join('')}</ul></article>`).join('');
    one(); note();
  }
  // An editor marks a contact sheet by hand: a ring for "look here", a cross for "no".
  function marks(i) {
    const s = rows.find((r) => r.key === 'credential'), st = s ? s.cells[i].state : 'never', gone = rows.length && rows.every((r) => ['lost', 'never'].includes(r.cells[i].state)) && i > 0;
    if (gone) return '<svg viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true"><path d="M8 9C34 30 61 49 93 72M91 7C66 27 37 52 7 74"/></svg>';
    if (st === 'changed') return '<svg class="ring" viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true"><path d="M58 8C28 4 6 20 7 42c1 22 26 32 50 30 26-2 39-18 36-38C90 14 66 5 40 11"/></svg>';
    return '';
  }

  const ACT = { created: 'Created', edited: 'Edited', opened: 'Opened', placed: 'Placed in a layout', cropped: 'Cropped', resized: 'Resized', color_adjustments: 'Colors adjusted', converted: 'Converted', published: 'Published', drawing: 'Drawn on', filtered: 'Filtered', transcoded: 'Converted', repackaged: 'Repackaged' };
  const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  function one() {
    const f = files[sel], c = f.record.credentials;
    $('onehead').textContent = cap(base(f.name));
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
    $('one').innerHTML = c ? `<p class="big">${{ valid: 'The signature holds.', partial: 'Part of this record could not be checked.', broken: esc(c.problems.join(' ')) }[c.state]}</p><dl>${row('Signed by', `${esc(c.signature.signer)}${c.signature.from ? `, with a certificate for ${day(c.signature.from)} to ${day(c.signature.to)}` : ''}`)}${row('Made with', esc(c.tool))}${row('Steps recorded', esc(c.actions.map((a) => (ACT[a.what] || a.what.replace(/_/g, ' ')) + (a.source ? `: ${Still.sourceName(a.source).toLowerCase()}` : '')).join(', ')))}${row('Built from', esc(c.parents.join(', ')))}${row('Statements', c.problems.some((p) => p.includes('record "')) ? 'At least one was changed' : 'All match their fingerprints')}${row('Signature', { true: 'Covers the statements', false: 'Does not match', null: 'Uses a method this browser cannot check' }[c.signature.ok])}${row('Picture', { true: 'The one that was signed', false: 'Not the one that was signed', null: 'This file type is not checked here' }[c.pixels])}</dl>`
      : `<p class="big">No Content Credential.</p><p>${sel && files[0].record.credentials ? 'The original had one. Rebuilding or converting a file drops it unless the software is set to carry it over and sign again.' : 'This file was never signed, or the record was removed before it reached you.'}</p>`;
  }

  function note() {
    const by = new Map(); for (const r of rows) if (r.at > 0) { if (!by.has(r.at)) by.set(r.at, []); by.get(r.at).push(r); }
    if (!by.size) { $('note').textContent = files.length > 1 ? 'Nothing was lost, so there is nothing to ask for.' : 'Add a later copy to compare.'; return; }
    const at = by.has(sel) ? sel : Math.min(...by.keys()), l = by.get(at), sig = l.find((r) => r.key === 'credential'), rest = l.filter((r) => r.key !== 'credential');
    $('note').textContent = [`Our picture lost information at the step that produced “${files[at].name}”.`, '',
      ...(sig ? [sig.cells[at].state === 'changed' ? 'The file still carries the old Content Credential, but the picture was edited afterward, so the signature now fails. Please sign the edited version again, with the earlier file listed as its source.' : 'The Content Credential was removed. Please keep it when you resize or convert, and sign the new version.', ''] : []),
      ...(rest.length ? [`These fields were ${rest.every((r) => r.cells[at].state === 'lost') ? 'removed' : 'removed or changed'}:`, ...rest.map((r) => `${r.name}: ${r.cells[0].value}`), '', 'Please turn on the setting that keeps embedded metadata, then send us one new file to check.'] : [])].join('\n').trim();
  }

  $('film').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; sel = +b.dataset.f; draw(); document.querySelector(`[data-f="${sel}"]`).focus({ preventScroll: true }); };
  const take = async (l) => load(await Promise.all([...l].map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))), true);
  $('file').onchange = (e) => e.target.files.length && take(e.target.files);
  document.ondragover = (e) => e.preventDefault(); document.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files.length) take(e.dataTransfer.files); };
  const sample = () => load(SAMPLE.map((s) => ({ name: s.name, bytes: Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0)) })), false);
  $('reset').onclick = () => { $('file').value = ''; sample(); };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('note').textContent); $('copied').textContent = 'Copied.'; } catch { getSelection().selectAllChildren($('note')); $('copied').textContent = 'Selected. Press copy.'; } };
  if (!crypto.subtle) $('error').textContent = 'This browser only checks signatures on a secure page. Open the live demo instead.';
  sample();
})();
