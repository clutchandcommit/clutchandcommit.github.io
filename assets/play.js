/* Clutch & Commit practice playground.
   Each day page sets window.PLAY = { slug, day, mode: 'live' | 'run', console, files: {name: text}, missions: [{t, s, check(S)}], next }
   The viewer's code runs in a sandboxed iframe (no same-origin), which reports console lines, alerts, errors and
   the current DOM back with postMessage. Missions tick themselves when check(S) returns true. */
(() => {
  const P = window.PLAY;
  const $ = (s) => document.querySelector(s);
  const KEY = 'cc-play-' + P.slug;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
  const files = Object.assign({}, P.files, saved.files || {});
  const done = new Set(saved.done || []);
  const seen = { logs: [], alerts: [], errors: [] };
  let dom = null;
  let current = Object.keys(P.files)[0];

  const tabs = $('#tabs'), ed = $('#editor'), frame = $('#preview'), out = $('#console'), stage = $('#stage');

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ files, done: [...done] })); } catch (e) {} };

  // ---------- file tabs ----------
  Object.keys(P.files).forEach((name) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name; b.dataset.file = name;
    b.addEventListener('click', () => select(name));
    tabs.appendChild(b);
  });
  function select(name) {
    current = name;
    ed.value = files[name];
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.file === name));
  }

  // ---------- editor ----------
  ed.addEventListener('input', () => {
    files[current] = ed.value;
    save();
    if (P.mode === 'live') schedule();
    check();
  });
  ed.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ed.setRangeText('  ', ed.selectionStart, ed.selectionEnd, 'end'); ed.dispatchEvent(new Event('input')); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); run(); }
  });

  // ---------- running the page ----------
  const BOOT = '<script>(function(){' +
    'var send=function(m){m.__play=1;parent.postMessage(m,"*")};' +
    'var fmt=function(a){return Array.prototype.map.call(a,function(x){if(x&&typeof x==="object"){try{return JSON.stringify(x)}catch(e){}}return String(x)}).join(" ")};' +
    '["log","info","warn","error"].forEach(function(k){var o=console[k];console[k]=function(){send({t:"log",k:k,msg:fmt(arguments)});o.apply(console,arguments)}});' +
    'var oa=window.alert;window.alert=function(m){send({t:"alert",msg:String(m)});try{oa.call(window,m)}catch(e){}};' +
    'window.addEventListener("error",function(e){send({t:"log",k:"error",msg:e.message||"Error"})});' +
    'var tm;var snap=function(){clearTimeout(tm);tm=setTimeout(function(){send({t:"dom",html:document.documentElement.outerHTML})},60)};' +
    'document.addEventListener("DOMContentLoaded",function(){snap();new MutationObserver(snap).observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true})});' +
    'document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href")||"";e.preventDefault();' +
    'if(h.charAt(0)==="#"){var t=h.length>1&&document.getElementById(h.slice(1));if(t)t.scrollIntoView();return}window.open(a.href,"_blank","noopener")},true);' +
    '})();<\/script>';
  // Relative files (charminar.jpg) load from this day's folder: a sandboxed srcdoc page has no base address of its own.
  const BASE = '<base href="' + document.baseURI.replace(/[#?].*$/, '').replace(/"/g, '%22') + '">';

  function build() {
    let html = files['index.html'] || '';
    if ('style.css' in files) {
      html = html.replace(/<link\b[^>]*href\s*=\s*["']\.?\/?style\.css["'][^>]*>/i, () => '<style>\n' + files['style.css'] + '\n</style>');
    }
    // Photos ship inside the page (data URLs), so they show even where a sandboxed frame can't fetch files.
    for (const [name, url] of Object.entries(P.assets || {})) {
      const re = new RegExp('(["\'])(?:\\./)?' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\1', 'g');
      html = html.replace(re, (m, q) => q + url + q);
    }
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + BASE + BOOT) : BASE + BOOT + html;
  }
  let timer;
  function schedule() { clearTimeout(timer); timer = setTimeout(run, 350); }
  function run() {
    if (out) { out.innerHTML = ''; empty(); }
    dom = null;
    frame.srcdoc = build();
    stage.classList.add('ran');
  }
  function empty() { if (out && !out.children.length) out.innerHTML = '<div class="empty">Console khaali. ▶ Run nokkandi.</div>'; }
  function line(kind, msg) {
    if (!out) return;
    const e = out.querySelector('.empty'); if (e) e.remove();
    const d = document.createElement('div');
    d.className = kind; d.textContent = msg;
    out.appendChild(d); out.scrollTop = out.scrollHeight;
  }
  window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || !e.data || !e.data.__play) return;
    const d = e.data;
    if (d.t === 'log') { seen.logs.push(d.msg); if (d.k === 'error') seen.errors.push(d.msg); line(d.k, (d.k === 'error' ? '✖ ' : '') + d.msg); }
    if (d.t === 'alert') { seen.alerts.push(d.msg); line('alert', '🔔 alert: ' + d.msg); }
    if (d.t === 'dom') { dom = new DOMParser().parseFromString(d.html, 'text/html'); }
    check();
  });

  // ---------- missions ----------
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
  function allCss() {
    const inline = [...(files['index.html'] || '').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
    return strip((files['style.css'] || '') + '\n' + inline);
  }
  function rule(sel, prop) {
    let val = null;
    for (const m of allCss().matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const sels = m[1].split(',').map((s) => s.trim().toLowerCase().replace(/\s+/g, ' '));
      if (!sels.includes(sel)) continue;
      for (const decl of m[2].split(';')) {
        const i = decl.indexOf(':');
        if (i > 0 && decl.slice(0, i).trim().toLowerCase() === prop) val = decl.slice(i + 1).trim().toLowerCase().replace(/\s+/g, ' ');
      }
    }
    return val;
  }
  const S = {
    get html() { return files['index.html'] || ''; },
    get css() { return files['style.css'] || ''; },
    get js() { return [...(files['index.html'] || '').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n'); },
    get dom() { return dom; },
    logs: seen.logs, alerts: seen.alerts, errors: seen.errors,
    rule,
    text(sel) { const el = dom && dom.querySelector(sel); return el ? el.textContent.trim() : null; },
    count(sel) { return dom ? dom.querySelectorAll(sel).length : 0; },
    attr(sel, a) { const el = dom && dom.querySelector(sel); return el ? el.getAttribute(a) : null; },
    logged(re) { return seen.logs.some((l) => re.test(l)); },
  };

  const list = $('#missions');
  P.missions.forEach((m) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="tick"></span><span><b></b><small></small></span>';
    li.querySelector('b').innerHTML = m.t;
    li.querySelector('small').innerHTML = m.s || '';
    list.appendChild(li);
  });
  function check() {
    P.missions.forEach((m, i) => {
      if (done.has(i)) return;
      let ok = false;
      try { ok = !!m.check(S); } catch (e) { ok = false; }
      if (ok) { done.add(i); save(); }
    });
    paint();
  }
  function paint() {
    [...list.children].forEach((li, i) => li.classList.toggle('done', done.has(i)));
    $('#progress').textContent = done.size + ' / ' + P.missions.length + ' done';
    $('#win').classList.toggle('show', done.size === P.missions.length);
  }

  // ---------- buttons ----------
  $('#run').addEventListener('click', run);
  $('#copy').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(ed.value); b.textContent = 'Copied ✓'; }
    catch (err) { ed.select(); b.textContent = 'Select chesam, copy cheyandi'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 1600);
  });
  $('#download').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([files[current]], { type: 'text/plain' }));
    a.download = current;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Mee changes poyi, original code vastundi. Sure aa?')) return;
    Object.assign(files, P.files);
    save(); select(current);
    if (P.mode === 'live') run();
  });

  // ---------- start ----------
  select(current);
  empty();
  paint();
  if (P.mode === 'live') run();
})();
