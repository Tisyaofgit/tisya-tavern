// One passive listener set per document. Composed pointer events cover the
// controls of open shadow roots without observing or walking chat transcripts.
export const TAP_CONTROLS = 'button,a[href],input,select,textarea,label,summary,[role=button],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=option],[tabindex="0"],[data-tisya-action],[data-action]';
const owned = ':is([id^="tisya-"],[class^="tisya-"],[class*=" tisya-"],[data-tisya-action]):not(body,html,.mes,.mes_block,.mes_text,#chat,#sheld,#top-settings-holder)';
const surfaces = new WeakMap();
const pages = new Set(['phone.html','worldbook/console.html','character-group/console.html','assets/fate/index.html'].map(path => new URL(path, import.meta.url).href));

function pageKey(url) {
  try {
    const parsed = new URL(url);
    parsed.search = ''; parsed.hash = '';
    return parsed.href;
  } catch { return ''; }
}

function loadedFrame(event) {
  const frame = event.target;
  if (frame?.localName !== 'iframe' || !pages.has(pageKey(frame.src))) return;
  const host = surfaces.get(frame.ownerDocument);
  if (!host) return;
  const child = frame.contentDocument;
  if (!child?.body || !pages.has(pageKey(child.URL)) || surfaces.has(child)) return;
  const dispose = mountSurface(child, host.enabled, true);
  function release() {
    child.defaultView.removeEventListener('pagehide', leaving);
    host.children.delete(release);
    dispose();
  }
  function leaving(event) { if (!event.persisted) release(); }
  host.children.add(release);
  child.defaultView.addEventListener('pagehide', leaving);
}

// Load is not composed; the phone snapshots inside message shadows register
// directly on their iframe. Native card/srcdoc and third-party pages stay out.
export function registerTapFrame(frame) {
  frame.addEventListener('load', loadedFrame);
}

function mountSurface(doc, enabled, embedded) {
  const children = new Set();
  const win = doc.defaultView;
  const media = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const style = doc.createElement('style');
  // This CSS property inherits into shadow roots. Do not reset native focus.
  const scope = embedded ? ':root' : owned;
  style.textContent = scope+'{-webkit-tap-highlight-color:transparent;}';
  (doc.head || doc.documentElement).append(style);
  const events = new win.AbortController();
  const options = {capture:true, passive:true, signal:events.signal};
  let pointer, spot, timer;
  function cancel() { pointer = null; }
  function clearSpot() { win.clearTimeout(timer); spot?.remove(); spot = null; }
  doc.addEventListener('pointerdown', event => {
    cancel();
    if (event.button !== 0 || event.isPrimary === false) return;
    const path = event.composedPath();
    const control = path.find(node => node.matches?.(TAP_CONTROLS));
    if (!control || (!embedded && !path.some(node => node.matches?.(owned))) ||
        path.some(node => node.matches?.(':disabled,[aria-disabled=true],[inert]'))) return;
    pointer = {id:event.pointerId, x:event.clientX, y:event.clientY, control};
  }, options);
  doc.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId && Math.hypot(event.clientX - pointer.x,event.clientY - pointer.y) > 8) cancel();
  }, options);
  doc.addEventListener('pointercancel', cancel, options);
  doc.addEventListener('scroll', cancel, options);
  doc.addEventListener('contextmenu', cancel, options);
  doc.addEventListener('click', event => {
    const start = pointer;
    cancel();
    if (!start || !event.detail || event.button !== 0 || media?.matches || !enabled() ||
        Math.hypot(event.clientX-start.x,event.clientY-start.y) > 8) return;
    const path = event.composedPath();
    if (!path.includes(start.control)) return;
    clearSpot();
    const layer = path.find(node => node.matches?.('dialog[open]')) || doc.body;
    spot = doc.createElement('span');
    spot.className = 'tisya-tap-glint';
    spot.setAttribute('aria-hidden','true');
    // Inline paint also works inside a top-layer dialog hosted in a shadow tree.
    Object.assign(spot.style,{
      position:'fixed',zIndex:'2147483647',width:'18px',height:'18px',margin:'-9px 0 0 -9px',
      borderRadius:'50%',pointerEvents:'none',left:event.clientX+'px',top:event.clientY+'px',
      background:'radial-gradient(circle,#fff3cb55,#d7bd7940 25%,#c4a36518 52%,transparent 74%)'
    });
    layer.append(spot);
    spot.animate?.([{opacity:.82,transform:'scale(.65)'},{opacity:0,transform:'scale(1.15)'}],
      {duration:180,easing:'ease-out',fill:'forwards'});
    timer = win.setTimeout(clearSpot, 200);
  }, options);
  doc.addEventListener('load', loadedFrame, options);
  function dispose() {
    events.abort();
    clearSpot(); style.remove(); cancel();
    for (const child of children) child();
    children.clear(); surfaces.delete(doc);
  }
  surfaces.set(doc, {enabled, children});
  for (const frame of doc.querySelectorAll('iframe[src]')) loadedFrame({target:frame});
  return dispose;
}

export function mountControlTapFeedback(doc, enabled) {
  return mountSurface(doc,enabled,false);
}
