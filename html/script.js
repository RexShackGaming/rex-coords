const $ = (id) => document.getElementById(id);
const app = $('app');
const panel = app.querySelector('.panel');
const rowsEl = $('rows');
const toastsEl = $('toasts');
const clipEl = $('clip');
const nameInput = $('nameInput');
const tpInput = $('tpInput');
const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'rex-coords';
const MAX_TOASTS = 3;
const POS_KEY = 'rex-coords:pos';
const POINTS_KEY = 'rex-coords:points';
const ZOFF_KEY = 'rex-coords:zoffset';

let L = {};
let settings = { formats: [], zOffset: 0, maxPoints: 100, canTeleport: false, liveKey: '' };
let mode = 'closed'; // closed | panel | live | aim
let tab = 'position';
let source = 'self'; // self | aim
let useOrigin = false;
let selfData = null;
let aimData = null;
let entries = [];
let refreshing = false;
let pendingPoint = null;
let clearArmed = null;

// ---- storage (can be unavailable or hold bad data) ----
function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v === null ? fallback : v;
  } catch (e) { return fallback; }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

const storedPoints = load(POINTS_KEY, []);
let points = Array.isArray(storedPoints)
  ? storedPoints.filter((p) => p && typeof p.name === 'string' && typeof p.value === 'string')
  : [];
let zOn = load(ZOFF_KEY, false) === true;

// ---- helpers ----
function post(name, data = {}) {
  return fetch(`https://${RES}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    .then((r) => r.json());
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const show = (node, visible) => node.classList.toggle('hidden', !visible);
const fill = (str, value) => String(str).replace('%s', () => value);

function formatter(decimals) {
  // toFixed can return "-0.00", which is just noise in a copied coordinate
  return (n) => {
    const s = Number(n).toFixed(decimals);
    return Number(s) === 0 ? s.replace('-', '') : s;
  };
}

function toast(label, msg, type) {
  const t = el('div', type === 'error' ? 'toast error' : 'toast');
  t.append(el('div', 'tl', label), el('div', 'tm', msg));
  toastsEl.appendChild(t);
  while (toastsEl.children.length > MAX_TOASTS) toastsEl.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, 1800);
}

function copyText(text, row, preview) {
  clipEl.value = text;
  clipEl.select();
  const ok = document.execCommand('copy');
  clipEl.blur();

  const shown = preview || (text.length > 120 ? `${text.slice(0, 117)}...` : text);
  if (!ok) return toast(L.cl_copy_failed, shown, 'error');
  if (row) {
    row.classList.add('copied');
    setTimeout(() => row.classList.remove('copied'), 600);
  }
  toast(L.cl_copied, shown);
}

// ---- data and formats ----
// The values the rows are built from: your own position, or the aim result (hit point or object origin)
function resolve(base, fromAim) {
  const d = { ...base, model: null };
  if (fromAim) {
    const ent = base.entity;
    if (ent) {
      d.model = ent.hash;
      if (useOrigin) {
        for (const k of ['x', 'y', 'z', 'h', 'rx', 'ry', 'rz', 'groundZ']) d[k] = ent[k];
      }
    }
  } else if (zOn) {
    d.z = base.z - settings.zOffset;
  }
  return d;
}

const activeData = () => (source === 'aim' ? resolve(aimData, true) : resolve(selfData, false));

function tokensFor(d) {
  const f = formatter(d.decimals);
  const num = (v) => (v === null || v === undefined ? null : f(v));
  return {
    x: num(d.x), y: num(d.y), z: num(d.z), h: num(d.h), groundz: num(d.groundZ),
    rx: num(d.rx), ry: num(d.ry), rz: num(d.rz), model: d.model,
  };
}

function applyTemplate(template, tokens) {
  let missing = false;
  const out = String(template).replace(/\{(\w+)\}/g, (match, name) => {
    const key = name.toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(tokens, key)) return match;
    if (tokens[key] === null) missing = true;
    return tokens[key];
  });
  return missing ? null : out;
}

// The built-in order is fixed so each number key always copies the same format
function buildEntries(d) {
  const t = tokensFor(d);
  const builtIn = [
    ['v3', 'vector3', 'vector3({x}, {y}, {z})', 'Lua'],
    ['v4', 'vector4', 'vector4({x}, {y}, {z}, {h})', 'Lua'],
    ['ground', L.cl_lbl_ground, 'vector3({x}, {y}, {groundz})', 'Lua'],
    ['xyz', L.cl_lbl_xyz, '{x}, {y}, {z}', L.cl_badge_raw],
    ['xyzw', L.cl_lbl_xyzh, '{x}, {y}, {z}, {h}', L.cl_badge_raw],
    ['table', L.cl_lbl_table, '{ x = {x}, y = {y}, z = {z}, w = {h} }', 'Lua'],
    ['json', 'JSON', '{"x":{x},"y":{y},"z":{z},"heading":{h}}', 'JSON'],
    ['heading', L.cl_lbl_heading, '{h}', L.cl_badge_float],
    ['rot', L.cl_lbl_rotation, 'vector3({rx}, {ry}, {rz})', 'Lua'],
  ];
  // an empty Lua table can arrive as {} rather than []
  const custom = Object.values(settings.formats || {})
    .filter((c) => c && c.id && c.template)
    .map((c) => [String(c.id).toLowerCase(), c.label || c.id, c.template, L.cl_badge_custom]);

  return builtIn.concat(custom).map(([id, label, template, badge]) => ({ id, label, badge, value: applyTemplate(template, t) }));
}

// ---- rendering ----
function setRowValue(row, value) {
  const text = value === null ? L.cl_unavailable : value;
  row.querySelector('.value').textContent = text;
  row.title = text;
  row.classList.toggle('disabled', value === null);
}

function makeRow(icon, label, value, badge, onClick) {
  const row = el('div', 'row');
  const info = el('div', 'info');
  info.append(el('div', 'label', label), el('div', 'value'));
  row.append(el('div', 'icon', icon), info);
  if (badge) row.append(el('div', 'badge', badge));
  setRowValue(row, value);
  row.addEventListener('click', () => onClick(row));
  return row;
}

// Rows are updated in place when possible so live mode does not flicker or lose the scroll position
function renderRows(rebuild) {
  const next = buildEntries(activeData());
  const same = !rebuild && next.length === entries.length && next.every((e, i) => e.id === entries[i].id);

  next.forEach((entry, i) => {
    if (same) {
      entry.row = entries[i].row;
      setRowValue(entry.row, entry.value);
    } else {
      // copyEntry reads the value at click time, because live mode changes it
      entry.row = makeRow(i < 9 ? i + 1 : '\u2022', entry.label, entry.value, entry.badge, () => copyEntry(i));
    }
  });
  entries = next;
  if (!same) rowsEl.replaceChildren(...entries.map((e) => e.row));
}

function renderEntity() {
  show($('aimInfo'), source === 'aim');
  const ent = source === 'aim' ? aimData.entity : null;
  show($('originBtn'), !!ent);
  show($('entityCard'), !!ent);
  if (!ent) return;

  $('originBtn').textContent = useOrigin ? L.cl_use_hit : L.cl_use_origin;
  const f = formatter(aimData.decimals);
  const net = ent.networked ? L.cl_ent_networked : L.cl_ent_local;
  const fields = [
    [L.cl_ent_model, ent.hash],
    [`${L.cl_ent_model} (int)`, ent.hashSigned],
    [L.cl_ent_position, `vector3(${f(ent.x)}, ${f(ent.y)}, ${f(ent.z)})`],
    [L.cl_ent_rotation, `vector3(${f(ent.rx)}, ${f(ent.ry)}, ${f(ent.rz)})`],
    [L.cl_ent_heading, f(ent.h)],
  ];
  $('entityCard').replaceChildren(
    el('div', 'ent-title', `${L[`cl_ent_${ent.type}`]} \u00b7 ${net}`),
    ...fields.map(([label, value]) => {
      const line = el('div', 'ent-line');
      line.append(el('span', 'label', label), el('span', 'value', value));
      line.addEventListener('click', () => copyText(value, line));
      return line;
    }),
  );
}

function renderStatus() {
  $('zLabel').textContent = fill(L.cl_btn_zoffset, formatter(2)(-settings.zOffset));
  $('zBtn').classList.toggle('on', zOn);
  $('zBtn').disabled = source !== 'self';

  const riding = source === 'self' ? selfData.riding : null;
  const warning = riding === 'mount' ? L.cl_warn_mount : riding === 'vehicle' ? L.cl_warn_vehicle : '';
  $('warning').textContent = warning;
  show($('warning'), !!warning);

  $('liveBar').textContent = fill(L.cl_live_hint, settings.liveKey);
  show($('liveBar'), mode === 'live');
  panel.classList.toggle('live', mode === 'live');
}

function renderPosition(rebuild) {
  renderStatus();
  renderEntity();
  renderRows(rebuild);
}

function renderSaved() {
  $('savedCount').textContent = points.length ? `(${points.length})` : '';
  const list = $('savedList');
  if (!points.length) {
    list.replaceChildren(el('div', 'empty', L.cl_saved_empty));
  } else {
    list.replaceChildren(...points.map((point, i) => {
      const row = makeRow(i + 1, point.name, point.value, null, (r) => copyText(point.value, r));
      const del = el('button', 'circle-btn small', '\u2715');
      del.type = 'button';
      del.title = L.cl_delete;
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        del.blur();
        setPoints(points.filter((_, n) => n !== i));
      });
      row.append(del);
      return row;
    }));
  }
  $('copyAllBtn').disabled = !points.length;
  $('clearBtn').disabled = !points.length;
}

function disarmClear() {
  clearTimeout(clearArmed);
  clearArmed = null;
  $('clearBtn').textContent = L.cl_clear_all;
  $('clearBtn').classList.remove('warn');
}

function setTab(name) {
  tab = name;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  show($('positionView'), name === 'position');
  show($('savedView'), name === 'saved');
}

function applyLocale(loc) {
  L = loc || {};
  document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = L[n.dataset.i18n]; });
  $('refreshBtn').title = L.cl_refresh;
  $('closeBtn').title = L.cl_close;
  nameInput.placeholder = L.cl_name_placeholder;
  tpInput.placeholder = L.cl_tp_placeholder;
}

// ---- saved points ----
function setPoints(nextPoints) {
  points = nextPoints;
  if (!store(POINTS_KEY, points)) toast(L.cl_save_failed, '', 'error');
  disarmClear();
  renderSaved();
}

function defaultName() {
  let n = points.length + 1;
  while (points.some((p) => p.name === `point_${n}`)) n += 1;
  return `point_${n}`;
}

function startSave() {
  if (points.length >= settings.maxPoints) return toast(L.cl_points_full, String(settings.maxPoints), 'error');
  // taken now, so it is the spot you were on when you pressed save
  pendingPoint = buildEntries(activeData()).find((e) => e.id === 'v4').value;
  nameInput.value = defaultName();
  show($('nameBar'), true);
  nameInput.focus();
  nameInput.select();
}

function endSave() {
  pendingPoint = null;
  show($('nameBar'), false);
  nameInput.blur();
}

function confirmSave() {
  if (pendingPoint === null) return;
  const name = nameInput.value.trim() || defaultName();
  const value = pendingPoint;
  endSave();
  setPoints(points.concat({ name, value }));
  toast(L.cl_point_saved, name);
}

const luaString = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]+/g, ' ')}'`;

function exportPoints() {
  const lines = points.map((p) => `    { name = ${luaString(p.name)}, coords = ${p.value} },`);
  return `Config.Points = {\n${lines.join('\n')}\n}`;
}

// ---- teleport ----
// Accepts vector3/vector4, "x, y, z(, h)", Lua tables and JSON
function parseCoords(text) {
  const cleaned = String(text).replace(/vec(tor)?[234]/gi, ' ');
  const nums = (cleaned.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  if (nums.length < 3 || nums.length > 4) return null;
  const [x, y, z, h] = nums;
  return { x, y, z, h: h === undefined ? null : h };
}

function teleport() {
  if (!settings.canTeleport) return;
  const coords = parseCoords(tpInput.value);
  if (!coords) return toast(L.cl_tp_invalid, tpInput.value, 'error');
  tpInput.blur();
  post('teleport', coords).catch(() => {});
}

// ---- actions ----
function refresh() {
  if (refreshing) return;
  refreshing = true;
  post('refresh')
    .then((d) => {
      selfData = d;
      source = 'self';
      renderPosition();
      toast(L.cl_refreshed, L.cl_position_updated);
    })
    .catch(() => toast(L.cl_refresh_failed, '', 'error'))
    .finally(() => { refreshing = false; });
}

function copyEntry(i) {
  const entry = entries[i];
  if (entry && entry.value !== null) copyText(entry.value, entry.row);
}

function startMode(name) {
  endSave();
  tpInput.blur();
  if (name === 'live') {
    source = 'self';
    setTab('position');
  }
  post(name).catch(() => {});
}

function toggleZ() {
  if (source !== 'self') return;
  zOn = !zOn;
  store(ZOFF_KEY, zOn);
  renderPosition();
}

// does not touch the window's mode or source, so it also works during live mode
function quickCopy(format, data) {
  const list = buildEntries(resolve(data, false));
  const entry = list.find((e) => e.id === format);
  if (!entry) return toast(L.cl_unknown_format, list.map((e) => e.id).join(', '), 'error');
  if (entry.value === null) return toast(L.cl_unavailable, entry.label, 'error');
  copyText(entry.value);
}

const close = () => post('close').catch(() => {});

// ---- draggable panel (drag by header, position remembered) ----
const handle = panel.querySelector('.header');
let drag = null;

function place(x, y) {
  panel.classList.add('positioned');
  // measure after switching to fixed positioning so the clamp uses the final size
  panel.style.left = `${Math.max(0, Math.min(x, window.innerWidth - panel.offsetWidth))}px`;
  panel.style.top = `${Math.max(0, Math.min(y, window.innerHeight - panel.offsetHeight))}px`;
}

function restorePosition() {
  const p = load(POS_KEY, null);
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) place(p.x, p.y);
}

// the panel grows and shrinks between views, so keep a moved panel on screen
function keepOnScreen() {
  if (!drag && panel.offsetWidth && panel.classList.contains('positioned')) {
    place(parseFloat(panel.style.left), parseFloat(panel.style.top));
  }
}

function endDrag() {
  if (!drag) return;
  const moved = drag.moved;
  drag = null;
  panel.classList.remove('dragging');
  if (moved) store(POS_KEY, { x: parseFloat(panel.style.left), y: parseFloat(panel.style.top) });
}

handle.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || e.target.closest('button')) return;
  const r = panel.getBoundingClientRect();
  drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
  panel.classList.add('dragging');
  e.preventDefault();
});
document.addEventListener('mousemove', (e) => {
  if (!drag) return;
  drag.moved = true;
  place(e.clientX - drag.dx, e.clientY - drag.dy);
});
document.addEventListener('mouseup', endDrag);

// Double-click the header to reset to centre
handle.addEventListener('dblclick', (e) => {
  if (e.target.closest('button')) return;
  panel.classList.remove('positioned');
  panel.style.left = panel.style.top = '';
  try { localStorage.removeItem(POS_KEY); } catch (err) { /* ignore */ }
});

window.addEventListener('resize', keepOnScreen);
new ResizeObserver(keepOnScreen).observe(panel);

// ---- messages from the client script ----
const handlers = {
  open(msg) {
    applyLocale(msg.locale);
    settings = msg.settings;
    mode = 'panel';
    source = 'self';
    selfData = msg.data;
    endSave();
    tpInput.value = '';
    disarmClear();
    setTab('position');
    show($('teleportBar'), settings.canTeleport);
    renderSaved();
    renderPosition(true);
    show($('aimHud'), false);
    show(app, true); // must be visible before the panel can be measured
    restorePosition();
  },
  mode(msg) {
    mode = msg.mode;
    endDrag();
    endSave();
    show(app, mode !== 'aim');
    show($('aimHud'), mode === 'aim');
    if (mode === 'aim') {
      $('aimPoint').textContent = L.cl_aim_none;
      $('aimEntity').textContent = '';
    } else {
      renderPosition();
    }
  },
  update(msg) {
    if (mode !== 'live') return;
    selfData = msg.data;
    renderPosition();
  },
  aimhud(msg) {
    if (mode !== 'aim') return;
    const f = formatter(msg.decimals);
    const p = msg.point;
    $('aimPoint').textContent = p ? `${f(p.x)}, ${f(p.y)}, ${f(p.z)}` : L.cl_aim_none;
    $('aimEntity').textContent = msg.entity ? `${L[`cl_ent_${msg.entity.type}`]} \u00b7 ${msg.entity.hash}` : '';
  },
  aimresult(msg) {
    aimData = msg.data;
    source = 'aim';
    useOrigin = false;
    setTab('position');
  },
  quick(msg) {
    applyLocale(msg.locale);
    // an open window keeps its own settings (teleport permission)
    if (mode === 'closed') settings = msg.settings;
    quickCopy(msg.format, msg.data);
  },
  close() {
    mode = 'closed';
    endDrag();
    endSave();
    tpInput.blur();
    disarmClear();
    toastsEl.replaceChildren();
    show($('aimHud'), false);
    show(app, false);
  },
};

window.addEventListener('message', (e) => {
  const handler = e.data && handlers[e.data.action];
  if (handler) handler(e.data);
});

// ---- input ----
$('closeBtn').addEventListener('click', close);
$('refreshBtn').addEventListener('click', refresh);
$('liveBtn').addEventListener('click', () => startMode('live'));
$('aimBtn').addEventListener('click', () => startMode('aim'));
$('saveBtn').addEventListener('click', startSave);
$('zBtn').addEventListener('click', toggleZ);
$('nameOk').addEventListener('click', confirmSave);
$('nameCancel').addEventListener('click', endSave);
$('tpBtn').addEventListener('click', teleport);
$('selfBtn').addEventListener('click', () => { source = 'self'; refresh(); });
$('originBtn').addEventListener('click', () => { useOrigin = !useOrigin; renderPosition(); });
$('copyAllBtn').addEventListener('click', () => { if (points.length) copyText(exportPoints(), null, `Config.Points (${points.length})`); });
$('clearBtn').addEventListener('click', () => {
  if (clearArmed) return setPoints([]);
  $('clearBtn').textContent = L.cl_clear_confirm;
  $('clearBtn').classList.add('warn');
  clearArmed = setTimeout(disarmClear, 3000);
});
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

// Buttons never take focus, so Enter or Space cannot re-press one by accident
document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmSave(); });
tpInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') teleport(); });

const hotkeys = {
  r: refresh,
  l: () => startMode('live'),
  a: () => startMode('aim'),
  s: startSave,
  z: toggleZ,
  t: () => { if (settings.canTeleport) tpInput.focus(); },
};

document.addEventListener('keydown', (e) => {
  if (mode !== 'panel' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.target === nameInput || e.target === tpInput) return;
  const key = e.key.toLowerCase();
  if (/^[1-9]$/.test(key)) {
    if (tab === 'position') copyEntry(Number(key) - 1);
  } else if (Object.prototype.hasOwnProperty.call(hotkeys, key)) {
    e.preventDefault(); // stops the key being typed into a box we are about to focus
    hotkeys[key]();
  }
});

// ESC acts on release so the game does not see it after focus is dropped
document.addEventListener('keyup', (e) => {
  if (mode !== 'panel' || e.key !== 'Escape') return;
  if (pendingPoint !== null) endSave();
  else if (e.target === tpInput) tpInput.blur();
  else close();
});
