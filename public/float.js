// Saathi - float.js
// =================
// A small floating window that stays ON TOP of other tabs and apps and shows
// the current step, so the user does not have to keep switching back.
//
// Two ways, depending on what the browser can do:
//
//  1. Laptop (Chrome / Edge 116+): Document Picture-in-Picture.
//     A compact always-on-top card (about 360 x 200): "Step X of Y", the
//     step's short text, and one row of buttons (Done, Repeat, Didn't
//     understand). An expand button shows the full step text.
//
//  2. Phone (Android Chrome, iPhone Safari) and other browsers:
//     Video Picture-in-Picture. A website cannot draw over other apps, but it
//     CAN put a video in a floating window. We draw the step onto a canvas and
//     show it as that "video". The window's ⏭ / ⏮ buttons move to the next /
//     previous step (via the Media Session API) and ⏯ repeats the step.
//     How many buttons appear depends on the phone's browser.
//
// No servers, no keys - all in the browser.

(function (root) {
  'use strict';

  const hasDocPip = 'documentPictureInPicture' in root;
  const canCapture = typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
  const hasVideoPip = !!document.pictureInPictureEnabled && canCapture;

  let mode = null;            // 'doc' | 'video' | null
  let pipWin = null;          // Document PiP window
  let video = null;           // <video> used for video PiP
  let canvas = null;
  let ctx = null;
  let handlers = {};          // { next, back, repeat, simple, mic }
  let onClosed = null;
  let last = null;            // last data shown, so a new window starts filled in
  let redrawTimer = null;     // keeps the video PiP picture fresh

  // Same warm palette as the main app: off-white, deep indigo, one marigold accent.
  const COLORS = {
    bg: '#fbf7f0', ink: '#1e2a4a', ink2: '#44506b', primary: '#1e2a4a',
    soft: '#fcebcb', go: '#e8a33d', warn: '#fcebcb', warnLine: '#e8a33d', line: '#e8dfd0',
  };
  const FONT = '"Hind", "Nirmala UI", "Noto Sans Devanagari", system-ui, sans-serif';
  // The mini window is a separate document: load the font and icons by full address.
  const ORIGIN = root.location.origin;
  const ICON = (name) => `<svg class="ic" aria-hidden="true"><use href="${ORIGIN}/icons/sprite.svg#${name}"></use></svg>`;

  // ---------------------------------------------------------------
  //  1. Laptop: Document Picture-in-Picture
  // ---------------------------------------------------------------

  // A compact card (about 360 x 200): "Step X of Y", the step's short text
  // (2 lines max), and one row of buttons. "⤢" shows the full step text.
  const DOC_W = 380;
  const DOC_H = 250;
  const DOC_H_EXPANDED = 400;

  const DOC_CSS = `
    @font-face { font-family: "Hind"; src: url("${ORIGIN}/fonts/Hind-SemiBold.ttf") format("truetype"); font-weight: 600; }
    @font-face { font-family: "Hind"; src: url("${ORIGIN}/fonts/Hind-Bold.ttf") format("truetype"); font-weight: 700; }
    * { box-sizing: border-box; }
    .ic { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; vertical-align: -3px; }
    html, body { height: 100%; }
    body { margin: 0; font-family: ${FONT}; background: ${COLORS.bg}; color: ${COLORS.ink};
           display: flex; flex-direction: column; padding: 10px 12px; gap: 6px; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .progress { font-size: 20px; font-weight: 800; color: ${COLORS.primary}; }
    .expand { min-height: 56px; min-width: 56px; padding: 0 12px; font-size: 20px; }
    .text { margin: 0; font-size: 22px; font-weight: 700; line-height: 1.3; flex: 1; }
    .text.clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .text.full { overflow-y: auto; font-size: 20px; }
    .lock { font-size: 20px; font-weight: 700; color: ${COLORS.ink}; background: ${COLORS.warn};
            border-radius: 8px; padding: 3px 8px; }
    .row { display: grid; grid-template-columns: 1.3fr 1fr 1fr; gap: 16px; }
    button { font: inherit; font-size: 20px; font-weight: 700; min-height: 56px; padding: 2px 6px; border-radius: 12px;
             border: 2px solid ${COLORS.line}; background: #fff; color: ${COLORS.ink}; cursor: pointer; line-height: 1.15; }
    button:focus-visible { outline: 3px solid #e0a63a; outline-offset: 2px; }
    .go { background: ${COLORS.go}; border-color: ${COLORS.go}; color: ${COLORS.ink}; font-size: 20px; }
    [hidden] { display: none !important; }
  `;

  const DOC_HTML = `
    <div class="head">
      <div class="progress" id="f-progress"></div>
      <button class="expand" id="f-expand" type="button" aria-expanded="false"></button>
    </div>
    <div class="lock" id="f-lock" hidden></div>
    <p class="text clamp" id="f-text"></p>
    <div class="row" id="f-actions">
      <button class="go" id="f-done" type="button"></button>
      <button id="f-repeat" type="button"></button>
      <button id="f-simple" type="button"></button>
    </div>
  `;

  let expanded = false;       // full step text shown in the card?

  async function openDoc() {
    expanded = false;
    pipWin = await root.documentPictureInPicture.requestWindow({ width: DOC_W, height: DOC_H });
    const d = pipWin.document;
    d.title = 'Saathi';
    const style = d.createElement('style');
    style.textContent = DOC_CSS;
    d.head.appendChild(style);
    d.body.innerHTML = DOC_HTML;
    const on = (id, fn) => d.getElementById(id).addEventListener('click', () => fn && fn());
    on('f-done', () => handlers.next());
    on('f-repeat', () => handlers.repeat());
    on('f-simple', () => handlers.simple());
    on('f-expand', toggleExpand);
    // Keyboard inside the card: Enter = Ho gaya, R = Phir se
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); handlers.next(); }
      else if (e.key === 'r' || e.key === 'R') handlers.repeat();
    });
    pipWin.addEventListener('pagehide', closed);
    mode = 'doc';
  }

  // Tap once: show the full step text (window grows). Tap again: shrink back.
  function toggleExpand() {
    expanded = !expanded;
    try { pipWin.resizeTo(DOC_W, expanded ? DOC_H_EXPANDED : DOC_H); } catch (e) { /* browser may refuse; text still scrolls */ }
    if (last) renderDoc(last);
  }

  function renderDoc(data) {
    const d = pipWin && pipWin.document;
    if (!d || !d.getElementById('f-text')) return;
    const labels = data.labels || {};
    d.documentElement.lang = data.lang || 'hi';
    d.getElementById('f-progress').textContent = data.progress || '';
    const lock = d.getElementById('f-lock');
    lock.innerHTML = data.lock ? ICON('lock') : '';
    if (data.lock) lock.appendChild(d.createTextNode(' ' + data.lock));
    lock.hidden = !data.lock;
    const text = d.getElementById('f-text');
    text.textContent = expanded ? (data.full || data.short || '') : (data.short || data.full || '');
    text.className = 'text ' + (expanded ? 'full' : 'clamp');
    const exp = d.getElementById('f-expand');
    exp.innerHTML = ICON(expanded ? 'minimize-2' : 'maximize-2');
    exp.appendChild(d.createTextNode(' ' + (expanded ? labels.shrink || '' : labels.expand || '')));
    exp.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    d.getElementById('f-done').textContent = labels.done || '';
    d.getElementById('f-repeat').textContent = labels.repeat || '';
    d.getElementById('f-simple').textContent = labels.simple || '';
  }

  // ---------------------------------------------------------------
  //  2. Phone / other browsers: Video Picture-in-Picture
  // ---------------------------------------------------------------

  const W = 600;
  const H = 800;

  async function openVideo() {
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    drawCanvas(last || { text: 'Saathi' });

    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none;';
    document.body.appendChild(video);
    video.srcObject = canvas.captureStream(4);
    drawCanvas(last || { text: 'Saathi' });     // make sure a first frame exists
    await video.play();
    if (video.readyState < 1) {
      await new Promise((resolve) => video.addEventListener('loadedmetadata', resolve, { once: true }));
    }
    await video.requestPictureInPicture();
    video.addEventListener('leavepictureinpicture', closed, { once: true });
    setupMediaSession();
    mode = 'video';
    // Redraw regularly: some browsers only send a new frame of the "video"
    // when the canvas is painted again, so the window never gets stuck.
    redrawTimer = setInterval(() => { if (last) drawCanvas(last); }, 1000);
  }

  // ⏭ = next step, ⏮ = previous step, ⏯ = say the step again.
  function setupMediaSession() {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const safe = (action, fn) => { try { ms.setActionHandler(action, fn); } catch (e) { /* not supported here */ } };
    safe('nexttrack', () => handlers.next());
    safe('previoustrack', () => handlers.back());
    const replay = () => { if (video) video.play().catch(() => {}); handlers.repeat(); };
    safe('play', replay);
    safe('pause', replay);
    try { ms.playbackState = 'playing'; } catch (e) { /* ignore */ }
  }

  function clearMediaSession() {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ['nexttrack', 'previoustrack', 'play', 'pause'].forEach((a) => {
      try { ms.setActionHandler(a, null); } catch (e) { /* ignore */ }
    });
  }

  // Break text into lines that fit `maxWidth` at the current font.
  function wrap(text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    words.forEach((w) => {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function drawCanvas(data) {
    if (!ctx) return;
    const pad = 32;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, H);

    // Header band: task name, step number, progress bar
    ctx.fillStyle = COLORS.primary;
    ctx.fillRect(0, 0, W, 150);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'top';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(wrap(data.title || 'Saathi', W - pad * 2)[0] || '', pad, 24);
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(data.progress || '', pad, 72);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(pad, 118, W - pad * 2, 12);
    ctx.fillStyle = COLORS.go;   // marigold progress
    ctx.fillRect(pad, 118, ((W - pad * 2) * (data.pct || 0)) / 100, 12);

    let y = 176;

    // Yellow safety line for money tasks
    if (data.banner) {
      ctx.font = `700 24px ${FONT}`;
      const lines = wrap(data.banner, W - pad * 2 - 24).slice(0, 3);
      const h = lines.length * 32 + 20;
      ctx.fillStyle = COLORS.warn;
      ctx.fillRect(pad, y, W - pad * 2, h);
      ctx.strokeStyle = COLORS.warnLine;
      ctx.lineWidth = 3;
      ctx.strokeRect(pad, y, W - pad * 2, h);
      ctx.fillStyle = COLORS.ink;
      lines.forEach((l, i) => ctx.fillText(l, pad + 12, y + 10 + i * 32));
      y += h + 20;
    }

    // The step itself: as big as fits
    const bottomArea = 110;
    const space = H - y - bottomArea;
    let size = 52;
    let lines = [];
    for (; size >= 26; size -= 2) {
      ctx.font = `700 ${size}px ${FONT}`;
      lines = wrap(data.text, W - pad * 2);
      if (lines.length * size * 1.35 <= space) break;
    }
    ctx.fillStyle = COLORS.ink;
    lines.forEach((l, i) => ctx.fillText(l, pad, y + i * size * 1.35));

    // How to use the floating window
    ctx.fillStyle = COLORS.soft;
    ctx.fillRect(0, H - bottomArea + 10, W, bottomArea);
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 30px ${FONT}`;
    wrap(data.hint || '', W - pad * 2).slice(0, 2).forEach((l, i) => ctx.fillText(l, pad, H - bottomArea + 24 + i * 36));
  }

  // ---------------------------------------------------------------
  //  Public API
  // ---------------------------------------------------------------

  // Which kind of floating window this browser can make: 'doc', 'video' or null.
  function kind() {
    if (hasDocPip) return 'doc';
    if (hasVideoPip) return 'video';
    return null;
  }

  // Open the floating window. Must be called from a tap/click.
  // Resolves to 'doc', 'video', or null if not possible.
  // options.video === false: never use the phone's floating video window
  // (it is a test option, off unless turned on in Settings).
  async function open(h, closedCallback, options) {
    const allowVideo = !options || options.video !== false;
    handlers = h || {};
    onClosed = closedCallback || null;
    if (mode) return mode;
    if (hasDocPip) {
      try { await openDoc(); update(last); return mode; } catch (e) { cleanup(); }
    }
    if (hasVideoPip && allowVideo) {
      try { await openVideo(); update(last); return mode; } catch (e) { cleanup(); }
    }
    return null;
  }

  // Show new content (step text, progress, labels...).
  function update(data) {
    if (!data) return;
    last = data;
    if (mode === 'doc') renderDoc(data);
    else if (mode === 'video') {
      drawCanvas(data);
      try {
        if (root.MediaMetadata) navigator.mediaSession.metadata = new root.MediaMetadata({ title: data.text || '', artist: data.title || 'Saathi' });
      } catch (e) { /* ignore */ }
    }
  }

  function close() {
    if (mode === 'doc' && pipWin) pipWin.close();
    else if (mode === 'video' && document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    closed();
  }

  function cleanup() {
    clearInterval(redrawTimer);
    redrawTimer = null;
    clearMediaSession();
    if (video) {
      try { video.srcObject = null; video.remove(); } catch (e) { /* ignore */ }
    }
    video = null;
    canvas = null;
    ctx = null;
    pipWin = null;
    mode = null;
  }

  function closed() {
    if (!mode) return;
    cleanup();
    if (onClosed) onClosed();
  }

  root.FloatGuide = {
    kind,
    supported: () => !!kind(),
    isOpen: () => !!mode,
    mode: () => mode,
    window: () => pipWin,      // the Document PiP window (for the mic), or null
    open,
    update,
    close,
  };
})(window);
