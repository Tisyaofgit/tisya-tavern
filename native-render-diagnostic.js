// Read-only, message-local evidence. Never read message text, iframe documents,
// URLs, arbitrary DOM attributes, or user variables; never mount a runtime.
const boolean = value => typeof value === 'boolean' ? value : null;
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const versionNumber = value => typeof value === 'string' && value.length <= 80 && /^v?\d+(?:\.\d+){1,3}(?:[-+][A-Za-z0-9._-]+)?$/.test(value) ? value : null;
const publicStates = new Set(['pending', 'waiting', 'ready', 'mounted', 'missing', 'hidden', 'partial', 'unavailable', 'unknown']);
const panel = value => value && typeof value === 'object' ? {
 expected: count(value.expected), mounted: count(value.mounted), status: publicStates.has(value.status) ? value.status : null,
} : null;
const recoveryStates = new Set(['render-requested', 'source-not-prepared', 'changed-before-request', 'failed']);
const errorTypes = new Set(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'EvalError', 'AggregateError', 'AbortError', 'TimeoutError']);
const preparation = value => value && typeof value === 'object' ? {
 installed: boolean(value.installed), pending: count(value.pending), repairing: boolean(value.repairing),
 envelopeReuses: count(value.envelopeReuses), stageReuses: count(value.stageReuses), repairAttempts: count(value.repairAttempts), sourcePrepared: count(value.sourcePrepared), renderRequests: count(value.renderRequests), failures: count(value.failures),
 lastRecovery: value.lastRecovery && typeof value.lastRecovery === 'object' ? {
  messageId: count(value.lastRecovery.messageId), status: recoveryStates.has(value.lastRecovery.status) ? value.lastRecovery.status : null,
  errorType: value.lastRecovery.errorType == null ? null : errorTypes.has(value.lastRecovery.errorType) ? value.lastRecovery.errorType : 'OtherError',
 } : null,
} : null;
const displayValues = new Set(['none', 'contents', 'block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'flow-root', 'table', 'inline-table', 'table-row', 'table-cell', 'table-row-group', 'table-header-group', 'table-footer-group', 'table-column', 'table-column-group', 'table-caption', 'tisya-list-item']);
const visibilityValues = new Set(['visible', 'hidden', 'collapse']);
const markers = ['tisya-source-concealed', 'tisya-native-pruned', 'tisya-native-extra-collapsed', 'tisya-native-collapsed', 'tisya-native-panels'];

function role(element) {
 for (const [selector, name] of [
  ['iframe[id^="TH-message--"]', 'helper-frame'], ['.TH-render', 'helper-wrapper'], ['.mes_text', 'tisya-native-source'],
  ['.tisya-message-visual', 'projection'], ['.tisya-message-actions-tail', 'tisya-action-tail'],
  ['.mes_block', 'message-block'], ['.mes', 'message'], ['body', 'body'], ['html', 'html'],
 ]) if (element.matches(selector)) return name;
 return 'element';
}

/**
 * Options are already-known public facts, not source objects. Boolean flags may
 * be unknown. panelStatus accepts {expected,mounted,status?} or {body,extra}.
 * "iframe-present" means a connected TH iframe node, not successful loading.
 * Toolbar order is DOM/flex flow order, not a screenshot or a pixel-layout test.
 */
export function inspectJourneyFrame(host){
 const shadow=host?.shadowRoot,frame=shadow?.querySelector('.journey-orbs');
 if(!frame)return {status:shadow?'empty':'unavailable'};
 const group=selector=>Array.from(frame.querySelectorAll(selector+' [data-orb]')).filter(b=>!b.hidden);
 const primary=group('.tisya-journey-tabs'),secondary=group('.tisya-journey-satellites');
 const active=[...primary,...secondary].filter(b=>b.getAttribute('aria-current')==='true').length;
 const code=frame.querySelector('.tisya-journey-panel')?.dataset.issue?'JOURNEY_PANEL_LOAD':
  active!==1||!primary.some(b=>b.dataset.orb==='extensions')?'JOURNEY_NAVIGATION':null;
 return {status:code?'error':'available',code,primary:primary.length,secondary:secondary.length,active,
  expanded:shadow.querySelector('#journey-toggle')?.getAttribute('aria-expanded')==='true',
  more:frame.querySelector('.tisya-journey-more')?.getAttribute('aria-expanded')==='true'};
}

export function inspectNativeRender(document, node, {version, structured, projection, panelStatus, managed, sourcePreparation} = {}) {
 const message = node?.matches?.('.mes') ? node : node?.closest?.('.mes');
 const base = {schema: 'tisya.native-render-diagnostic/1', version: versionNumber(version), available: !!message};
 if (!message || !document?.defaultView?.getComputedStyle) return {...base, available: false};
 const select = selector => [...message.querySelectorAll(selector)].filter(element => element.closest('.mes') === message);
 const styles = new WeakMap();
 function style(element) {
  if (styles.has(element)) return styles.get(element);
  let value;
  try {
   const css = document.defaultView.getComputedStyle(element), order = Number(css.order);
   value = {available: true, display: displayValues.has(css.display) ? css.display : 'other',
    visibility: visibilityValues.has(css.visibility) ? css.visibility : 'unknown',
    order: Number.isSafeInteger(order) ? order : 0,
    direction: ['row', 'row-reverse', 'column', 'column-reverse'].includes(css.flexDirection) ? css.flexDirection : 'unknown'};
  } catch { value = {available: false, display: 'unknown', visibility: 'unknown', order: 0, direction: 'unknown'}; }
  styles.set(element, value); return value;
 }
 function visibility(element) {
  if (!element) return null;
  const ancestors = [], reasons = []; let current = element;
  for (let depth = 0; current && depth < 64; depth++, current = current.parentElement) {
   const css = style(current), hiddenAttribute = current.hasAttribute('hidden');
   ancestors.push({depth, role: role(current), display: css.display, visibility: css.visibility, hiddenAttribute,
    markers: markers.filter(name => current.classList.contains(name))});
   if (css.display === 'none') reasons.push({depth, reason: 'display:none'});
   if (hiddenAttribute) reasons.push({depth, reason: 'hidden-attribute'});
   if (depth === 0 && ['hidden', 'collapse'].includes(css.visibility)) reasons.push({depth, reason: 'visibility:' + css.visibility});
  }
  // A hidden attribute can be overridden by CSS; report it without treating the
  // attribute alone as proof that the current element is visually concealed.
  const own = style(element), hidden = ancestors.some(item => item.display === 'none') || ['hidden', 'collapse'].includes(own.visibility);
  return {connected: element.isConnected, display: own.display, visibility: own.visibility,
   hiddenAttribute: element.hasAttribute('hidden'), hiddenByStyles: hidden ? true : own.visibility === 'unknown' || ancestors.some(item => item.display === 'unknown') ? null : false,
   reasons, ancestors, ancestorsTruncated: !!current};
 }
 const source = select('.mes_text')[0] ?? null, frames = select('iframe[id^="TH-message--"]');
 const wrappers = select('.TH-render'), codeBlocks = select('pre'), toggles = select('.TH-collapse-code-block-button');
 const placeholders = select('.tt-runtime-placeholder'), ghosts = select('.tt-runtime-ghost');
 const projections = select('.tisya-message-visual'), tails = select('.tisya-message-actions-tail');
 const toolbars = select('.tisya-actions,.mes_buttons,.mes_edit_buttons'), block = select('.mes_block')[0] ?? message;
 function directChild(element) {
  while (element && element.parentElement !== block) element = element.parentElement;
  return element;
 }
 const content = [...new Set([source, ...projections, ...tails].filter(Boolean).map(directChild).filter(Boolean))];
 const tools = [...new Set(toolbars.map(directChild).filter(Boolean))];
 const mixed = content.some(element => tools.includes(element));
 const later = (contentNodes, toolNodes, ordered) => contentNodes.filter(element => toolNodes.some(toolbar => ordered.indexOf(toolbar) < ordered.indexOf(element))).length;
 const children = [...block.children], domLater = tools.length && !mixed ? later(content, tools, children) : null;
 // Check the actual toolbar/content before lifting it to a layout child. A
 // hidden toolbar inside a visible header does not participate in visible flow.
 const visibleChildren = nodes => [...new Set(nodes.filter(Boolean).filter(element => visibility(element).hiddenByStyles !== true).map(directChild).filter(Boolean))];
 const blockStyle = style(block), visibleContent = visibleChildren([source, ...projections, ...tails]), visibleTools = visibleChildren(toolbars);
 const visibleMixed = visibleContent.some(element => visibleTools.includes(element));
 let orderBasis = 'unavailable', flowLater = null;
 if (visibleTools.length && !visibleMixed && blockStyle.available) {
  let ordered = children;
  if (['flex', 'inline-flex'].includes(blockStyle.display) && ['column', 'column-reverse'].includes(blockStyle.direction)) {
   ordered = children.map((element, index) => ({element, index, order: style(element).order})).sort((a, b) => a.order - b.order || a.index - b.index).map(item => item.element);
   if (blockStyle.direction === 'column-reverse') ordered.reverse();
   orderBasis = 'flex-' + blockStyle.direction;
  } else if (!['flex', 'inline-flex', 'grid', 'inline-grid'].includes(blockStyle.display)) orderBasis = 'dom-flow';
  if (orderBasis !== 'unavailable') flowLater = later(visibleContent, visibleTools, ordered);
 }
 const activeFrames = frames.filter(frame => frame.isConnected).length;
 const runtimeState = activeFrames ? 'iframe-present' : frames.length ? 'detached-iframe' : placeholders.length && ghosts.length ? 'placeholder-and-ghost' : placeholders.length ? 'placeholder' : ghosts.length ? 'ghost' : toggles.length || wrappers.length || codeBlocks.length ? 'code-only' : 'absent';
 const projected = message.classList.contains('tisya-projected') || projections.length > 0;
 const nativeBeauty = !!source?.classList.contains('tisya-native-beauty');
 const storySections=projections.flatMap(node=>[...(node.shadowRoot?.querySelectorAll('.tisya-story-block[data-paragraph]')??[])]);
 const failures={format:0,media:0,effect:0,audio:0};
 let affected=0;
 for(const section of storySections){
  const {storyFormatFault,storyMediaFault,storyEffectFault,storyAudioFault}=section.dataset;
  if(storyFormatFault!==undefined)failures.format++;
  if(storyMediaFault!==undefined)failures.media++;
  if(storyEffectFault!==undefined)failures.effect++;
  if(storyAudioFault!==undefined)failures.audio++;
  if(storyFormatFault!==undefined||storyMediaFault!==undefined||storyEffectFault!==undefined||storyAudioFault!==undefined)affected++;
 }
 const unknown=storySections.filter(node=>node.dataset.storyLiteral==='STORY_BLOCK_UNKNOWN').length;
 const invalidEffect=storySections.filter(node=>node.dataset.storyLiteral==='STORY_BLOCK_EFFECT').length;
 return {...base,
  state: {connected: message.isConnected, structured: boolean(structured), managed: boolean(managed), projectionReported: boolean(projection),
   projectionPresent: projected, nativeBeauty, presentation: nativeBeauty ? 'tisya-native-beauty' : projected ? 'projected' : 'tisya-host-content',
   sourcePresent: !!source, sourceConcealed: !!source?.classList.contains('tisya-source-concealed')},
  counts: {helperWrappers: wrappers.length, pre: codeBlocks.length, codeToggles: toggles.length, helperFrames: frames.length, hostPlaceholders: placeholders.length, ghosts: ghosts.length},
  storyBlockFallback:{status:affected?'available':'empty',code:affected?'STORY_BLOCK_PARTIAL':null,affected,...failures},
  storyHeaderFallback:{status:unknown||invalidEffect?'available':'empty',
   code:invalidEffect?'STORY_BLOCK_EFFECT':unknown?'STORY_BLOCK_UNKNOWN':null,unknown,invalidEffect},
  storyBlocks:{mounted:storySections.length,withHeader:storySections.filter(node=>node.hasAttribute('data-story-header')).length,
   withRemark:storySections.filter(node=>node.querySelector('.tisya-sb-remark')).length,
   dialogue:storySections.filter(node=>node.dataset.block==='dialogue').length,thought:storySections.filter(node=>node.dataset.block==='heart').length,
   translation:storySections.filter(node=>node.dataset.block==='translation').length},
  runtime: {state: runtimeState, activeIframeCount: activeFrames,
   note: activeFrames ? '检测到已连接 TH iframe；尚未据此核验页面加载或交互成功。' : '尚无活跃页面；代码开关仅切换源码显示，不能据此推断启用设置或渲染深度。'},
  source: visibility(source), frames: frames.map((frame, index) => ({index, ...visibility(frame)})),
  toolbar: {count: toolbars.length, domLast: domLater === null ? null : domLater === 0,
   last: flowLater === null ? null : flowLater === 0, orderBasis, laterContentCount: flowLater},
  publicPanels: panelStatus && typeof panelStatus === 'object' && ('body' in panelStatus || 'extra' in panelStatus) ? {body: panel(panelStatus.body), extra: panel(panelStatus.extra)} : panel(panelStatus),
  journey:inspectJourneyFrame(projections[0]),
  sourcePreparation: preparation(sourcePreparation),
 };
}
