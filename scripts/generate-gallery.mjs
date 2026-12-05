import fs from 'node:fs';
import path from 'node:path';
import {
  MADURAI_SOURASHTRA_RECIPES,
  deduplicateSourashtraRecipes,
} from '../src/lib/sourashtra-recipes.ts';
import { getRecipeImageUrl } from '../src/lib/recipe-images.ts';
import { formatDishTitle } from '../src/lib/translations.ts';

const deduped = deduplicateSourashtraRecipes(MADURAI_SOURASHTRA_RECIPES);

const rows = deduped.map((r, idx) => {
  const imgUrl = getRecipeImageUrl(r);
  const isLocal = imgUrl.startsWith('/');
  const htmlImgSrc = isLocal ? `./public${imgUrl}` : imgUrl;
  const title = r.name || r.title || r.id || '';
  const taTitle = formatDishTitle(title, 'Tamil') || title;
  return {
    idx: idx + 1,
    id: r.id,
    title,
    taTitle,
    category: r.category || 'Other',
    imgUrl,
    htmlImgSrc,
    isLocal,
    sourceAttribution: r.sourceAttribution || '',
  };
});

const categories = ['All', ...Array.from(new Set(rows.map((r) => r.category)))];

const escapeHtml = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sourashtra Chef — All ${rows.length} Dish Images Audit Gallery</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #fffdf6; color: #1f1a17; margin: 0; padding: 20px; }
    header { position: sticky; top: 0; background: #fffdf6; padding: 14px 0; border-bottom: 2px solid #e5dcc8; z-index: 10; }
    h1 { margin: 0 0 10px; font-size: 1.4rem; }
    .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    input[type="search"] { padding: 8px 12px; font-size: 1rem; border: 1px solid #cbd5e1; border-radius: 8px; min-width: 260px; }
    select, button { padding: 8px 12px; font-size: 0.95rem; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; cursor: pointer; }
    button.primary { background: #1e6068; color: #fff; border-color: #1e6068; font-weight: 600; }
    .stats { font-size: 0.9rem; color: #475569; margin-top: 8px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; margin-top: 18px; }
    .card { background: #fff; border: 1.5px solid #e2e8f0; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
    .card.flagged { border-color: #dc2626; box-shadow: 0 0 0 2px rgba(220,38,38,0.2); }
    .card img { width: 100%; height: 180px; object-fit: cover; background: #f1f5f9; }
    .meta { padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
    .num { font-size: 0.75rem; color: #64748b; font-weight: 700; }
    .title { font-weight: 700; font-size: 0.98rem; line-height: 1.25; }
    .tamil { font-size: 0.85rem; color: #0f766e; }
    .path { font-size: 0.72rem; color: #64748b; word-break: break-all; margin-top: 4px; }
    .flag-row { margin-top: auto; padding-top: 8px; display: flex; justify-content: space-between; align-items: center; }
    .badge { font-size: 0.72rem; padding: 2px 7px; border-radius: 999px; background: #f1f5f9; color: #334155; }
    .badge.local { background: #dcfce7; color: #166534; }
    .badge.remote { background: #fef3c7; color: #92400e; }
    .replace-box { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #e2e8f0; display: flex; flex-direction: column; gap: 6px; }
    .rep-input { width: 100%; box-sizing: border-box; padding: 6px 8px; font-size: 0.78rem; border: 1px solid #cbd5e1; border-radius: 6px; }
    .rep-actions { display: flex; gap: 6px; align-items: center; justify-content: space-between; }
    .rep-file-label { font-size: 0.75rem; padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc; cursor: pointer; }
    .rep-reset { font-size: 0.75rem; padding: 4px 8px; border-radius: 6px; }
  </style>
</head>
<body>
  <header>
    <h1>Sourashtra Chef — Dish Image Audit Gallery (${rows.length} Unique Dishes)</h1>
    <div class="controls">
      <input id="q" type="search" placeholder="Filter by dish name, Tamil, or image path..." />
      <select id="cat">
        ${categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
      </select>
      <select id="srcFilter">
        <option value="all">All Sources</option>
        <option value="local">Local Studio Photos (${rows.filter((r) => r.isLocal).length})</option>
        <option value="remote">YouTube / Remote (${rows.filter((r) => !r.isLocal).length})</option>
        <option value="flagged">Flagged Only</option>
      </select>
      <button class="primary" id="copyBtn">Copy Flagged &amp; Replacements (0)</button>
      <button id="clearAllBtn" title="Clear all flags and replacement inputs">Reset All</button>
    </div>
    <div class="stats" id="stats">Showing ${rows.length} of ${rows.length} dishes</div>
  </header>
  <div class="grid" id="grid">
    ${rows
      .map(
        (r) => `<div class="card" data-id="${escapeHtml(r.id)}" data-orig="${escapeHtml(r.htmlImgSrc)}" data-origurl="${escapeHtml(r.imgUrl)}" data-title="${escapeHtml(String(r.title || '').toLowerCase())}" data-ta="${escapeHtml(String(r.taTitle || '').toLowerCase())}" data-cat="${escapeHtml(r.category)}" data-src="${r.isLocal ? 'local' : 'remote'}" data-path="${escapeHtml(String(r.imgUrl || '').toLowerCase())}" data-label="#${r.idx} [${escapeHtml(r.id)}] ${escapeHtml(r.title)}">
      <img class="card-img" src="${escapeHtml(r.htmlImgSrc)}" alt="${escapeHtml(r.title)}" loading="lazy" onerror="this.style.border='3px solid red'" />
      <div class="meta">
        <div class="num">#${r.idx} · ${escapeHtml(r.category)}</div>
        <div class="title">${escapeHtml(r.title)}</div>
        <div class="tamil">${escapeHtml(r.taTitle)}</div>
        <div class="path">${escapeHtml(r.imgUrl)}</div>
        <div class="flag-row">
          <span class="badge ${r.isLocal ? 'local' : 'remote'}">${r.isLocal ? 'Local JPG' : 'Remote'}</span>
          <label style="font-size:0.82rem;cursor:pointer;"><input type="checkbox" class="flag-cb" /> Flag mismatch</label>
        </div>
        <div class="replace-box">
          <input type="text" class="rep-input" placeholder="Paste replacement image URL or file path..." />
          <div class="rep-actions">
            <label class="rep-file-label">📁 Choose Image<input type="file" class="rep-file" accept="image/*" style="display:none;" /></label>
            <button type="button" class="rep-reset">Reset</button>
          </div>
        </div>
      </div>
    </div>`
      )
      .join('\n')}
  </div>
  <script>
    const STORAGE_KEY = 'recipe_gallery_audit_v1';
    const q = document.getElementById('q');
    const cat = document.getElementById('cat');
    const srcFilter = document.getElementById('srcFilter');
    const cards = Array.from(document.querySelectorAll('.card'));
    const stats = document.getElementById('stats');
    const copyBtn = document.getElementById('copyBtn');
    const clearAllBtn = document.getElementById('clearAllBtn');

    function loadState() {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
    }
    function saveState() {
      const state = {};
      cards.forEach((card) => {
        const flagged = card.classList.contains('flagged');
        const rep = card.querySelector('.rep-input').value.trim();
        const fileName = card.dataset.repfile || '';
        if (flagged || rep || fileName) {
          state[card.dataset.id] = { flagged, rep, fileName };
        }
      });
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    }

    function update() {
      const term = q.value.trim().toLowerCase();
      const c = cat.value;
      const s = srcFilter.value;
      let shown = 0;
      let flaggedCount = 0;
      cards.forEach((card) => {
        const isFlagged = card.classList.contains('flagged');
        const hasRep = Boolean(card.querySelector('.rep-input').value.trim() || card.dataset.repfile);
        if (isFlagged || hasRep) flaggedCount++;
        const matchTerm = !term || card.dataset.title.includes(term) || card.dataset.ta.includes(term) || card.dataset.path.includes(term);
        const matchCat = c === 'All' || card.dataset.cat === c;
        const matchSrc = s === 'all' || (s === 'flagged' ? (isFlagged || hasRep) : card.dataset.src === s);
        const visible = matchTerm && matchCat && matchSrc;
        card.style.display = visible ? '' : 'none';
        if (visible) shown++;
      });
      stats.textContent = 'Showing ' + shown + ' of ' + cards.length + ' dishes';
      copyBtn.textContent = 'Copy Flagged & Replacements (' + flaggedCount + ')';
    }

    const saved = loadState();
    cards.forEach((card) => {
      const id = card.dataset.id;
      const img = card.querySelector('.card-img');
      const cb = card.querySelector('.flag-cb');
      const repInput = card.querySelector('.rep-input');
      const repFile = card.querySelector('.rep-file');
      const repReset = card.querySelector('.rep-reset');

      if (saved[id]) {
        if (saved[id].flagged) { cb.checked = true; card.classList.add('flagged'); }
        if (saved[id].rep) { repInput.value = saved[id].rep; img.src = saved[id].rep; }
        if (saved[id].fileName) { card.dataset.repfile = saved[id].fileName; }
      }

      cb.addEventListener('change', (e) => {
        card.classList.toggle('flagged', e.target.checked);
        saveState();
        update();
      });

      repInput.addEventListener('input', () => {
        const val = repInput.value.trim();
        if (val) {
          img.src = val;
          cb.checked = true;
          card.classList.add('flagged');
        } else if (!card.dataset.repfile) {
          img.src = card.dataset.orig;
        }
        saveState();
        update();
      });

      repFile.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        card.dataset.repfile = file.name;
        if (!repInput.value.trim()) repInput.value = file.name;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') img.src = reader.result;
        };
        reader.readAsDataURL(file);
        cb.checked = true;
        card.classList.add('flagged');
        saveState();
        update();
      });

      repReset.addEventListener('click', () => {
        repInput.value = '';
        repFile.value = '';
        delete card.dataset.repfile;
        img.src = card.dataset.orig;
        cb.checked = false;
        card.classList.remove('flagged');
        saveState();
        update();
      });
    });

    q.addEventListener('input', update);
    cat.addEventListener('change', update);
    srcFilter.addEventListener('change', update);
    clearAllBtn.addEventListener('click', () => {
      if (!confirm('Clear all flags and replacement inputs?')) return;
      cards.forEach((card) => {
        card.querySelector('.rep-input').value = '';
        card.querySelector('.rep-file').value = '';
        delete card.dataset.repfile;
        card.querySelector('.card-img').src = card.dataset.orig;
        card.querySelector('.flag-cb').checked = false;
        card.classList.remove('flagged');
      });
      localStorage.removeItem(STORAGE_KEY);
      update();
    });
    copyBtn.addEventListener('click', () => {
      const items = cards
        .filter((c) => c.classList.contains('flagged') || c.querySelector('.rep-input').value.trim() || c.dataset.repfile)
        .map((c) => {
          const rep = c.querySelector('.rep-input').value.trim();
          const fileName = c.dataset.repfile || '';
          const replacement = rep || fileName || '(flagged - needs replacement)';
          return c.dataset.label + ' -> ' + replacement;
        });
      if (items.length === 0) { alert('No dishes flagged or replaced yet.'); return; }
      navigator.clipboard.writeText(items.join('\\n'));
      alert('Copied ' + items.length + ' flagged/replacement item(s) to clipboard!');
    });
    update();
  </script>
</body>
</html>`;

fs.writeFileSync(path.resolve('recipe-gallery.html'), html, 'utf8');
console.log(`Generated recipe-gallery.html with ${rows.length} dishes (${rows.filter((r) => r.isLocal).length} local, ${rows.filter((r) => !r.isLocal).length} remote).`);
