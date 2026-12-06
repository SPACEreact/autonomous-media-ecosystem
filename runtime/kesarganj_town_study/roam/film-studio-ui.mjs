// Studio section of the ⚙ Settings drawer: one row of buttons that the studio modules register
// (write a scene, auto-film, village life, record, phone camera, splat backdrop), one floating panel
// for longer UI, and a toast line. Plain script module (no import/export), packed first of the studio.

const kgStudio = (() => {
  const items = [];
  let section = null, panel = null, toastEl = null, toastT = 0;
  function css() {
    if (document.getElementById('kg-studio-css')) return;
    const st = document.createElement('style'); st.id = 'kg-studio-css';
    st.textContent = `
      #kg-studio{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0 10px;margin-bottom:10px;border-bottom:1px solid #f1e4c929}
      #kg-studio .kg-h{width:100%;font:600 11px system-ui;letter-spacing:.06em;text-transform:uppercase;opacity:.7}
      #kg-studio button{min-height:32px;padding:5px 9px;font-size:12px;background:#20382fd9;border-color:#f1e4c944}
      #kg-studio button[aria-pressed=true]{background:#d6ad6c;color:#182920;border-color:#f3d298}
      #kg-panel{position:fixed;z-index:9;left:clamp(10px,3vw,24px);top:max(12px,env(safe-area-inset-top));width:min(460px,calc(100vw - 20px));max-height:calc(100dvh - 24px);
        overflow:auto;background:#172a25f2;color:#f1e4c9;border:1px solid #a6a28a88;border-radius:10px;padding:12px;box-shadow:0 8px 28px #0008;font:500 13px system-ui}
      #kg-panel h3{margin:0 0 8px;font:600 14px Georgia,serif;display:flex;justify-content:space-between;align-items:center}
      #kg-panel textarea{width:100%;min-height:210px;background:#0f1d19;color:#f1e4c9;border:1px solid #a6a28a66;border-radius:6px;padding:8px;font:12px ui-monospace,monospace}
      #kg-panel .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
      #kg-panel pre{white-space:pre-wrap;font:11px ui-monospace,monospace;opacity:.85;max-height:180px;overflow:auto;margin:8px 0 0}
      #kg-toast{position:fixed;z-index:9;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);background:#172a25e6;color:#ffe2a5;
        border:1px solid #a6a28a88;border-radius:8px;padding:6px 12px;font:600 12px system-ui;pointer-events:none;opacity:0;transition:opacity .25s;max-width:90vw;text-align:center}
      #kg-toast.on{opacity:1}
      .filming #kg-toast.quiet{visibility:hidden}`;
    document.head.appendChild(st);
  }
  function mount() {
    if (section && document.body.contains(section)) return true;
    const dr = document.getElementById('dream-drawer'); if (!dr) return false;
    css();
    section = document.createElement('div'); section.id = 'kg-studio';
    const h = document.createElement('div'); h.className = 'kg-h'; h.textContent = 'Studio'; section.appendChild(h);
    dr.insertBefore(section, dr.firstChild.nextSibling || null);
    for (const it of items) render(it);
    return true;
  }
  function render(it) {
    if (!section) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'kg-' + it.id; b.textContent = it.label; b.title = it.title || '';
    if (it.toggle) b.setAttribute('aria-pressed', String(Boolean(it.state)));
    b.onclick = async () => {
      try {
        const r = await it.onClick(it);
        if (it.toggle) { it.state = r === undefined ? !it.state : Boolean(r); b.setAttribute('aria-pressed', String(it.state)); }
      } catch (e) { console.error(e); toast(String(e.message || e)); }
    };
    it.el = b; section.appendChild(b);
  }
  function add(it) { items.push(it); if (section) render(it); else { const tick = () => { if (!mount()) setTimeout(tick, 500); }; tick(); } return it; }
  function setState(id, on) { const it = items.find((x) => x.id === id); if (!it) return; it.state = Boolean(on); it.el?.setAttribute('aria-pressed', String(it.state)); }
  function openPanel(title, build) {
    css();
    if (!panel) { panel = document.createElement('div'); panel.id = 'kg-panel'; panel.setAttribute('role', 'dialog'); document.body.appendChild(panel); }
    panel.innerHTML = '';
    const h = document.createElement('h3'); h.textContent = title;
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close'); x.onclick = closePanel; h.appendChild(x);
    panel.appendChild(h); build(panel); panel.hidden = false;
    return panel;
  }
  function closePanel() { if (panel) panel.hidden = true; }
  function toast(msg, sec = 3.5, quiet = false) {
    css();
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'kg-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on'); toastEl.classList.toggle('quiet', quiet);
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), sec * 1000);
  }
  if (typeof window !== 'undefined') window.__kesarganjStudio = { add, setState, openPanel, closePanel, toast, items };
  return { add, setState, openPanel, closePanel, toast, items };
})();
