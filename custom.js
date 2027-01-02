;((host)=>{
  'use strict';
  const {id,version,cleanup,style}={
  "id": "agy-search-jump",
  "version": "3.0.1",
  "cleanup": "__ag_search_jump_cleanup",
  "style": "ag-search-jump-style"
};
  const registry=window.__agyPublicPluginsV1 ||= Object.create(null);
  const owner=host && typeof host.onCleanup==='function'?'theme':'native';
  const prev=registry[id];
  if(owner==='native'&&prev?.alive?.()&&prev.owner==='theme')return;
  if (prev?.dispose) prev.dispose();
  if(id==='agy-selection-translate'&&typeof window.__ag_translate_cleanup==='function'){
    window.__ag_translate_cleanup();
    delete window.__ag_translate_cleanup;
  }
  const subscriptions=new Set();
  const scoped=Object.create(host||null);
  Object.defineProperty(scoped,'onCleanup',{value:fn=>{if(typeof fn==='function')subscriptions.add(fn)}});
  let fn,dead=false;
  const entry={owner,version,alive:()=>!dead&&registry[id]===entry&&window[cleanup]===dispose,dispose};
  function dispose(){
    if(dead)return;
    dead=true;
    if(registry[id]!==entry)return;
    try{
      for(const cb of subscriptions)try{cb()}catch{}
      if(fn&&!subscriptions.has(fn))fn();
    }finally{
      subscriptions.clear();
      if(window[cleanup]===dispose)delete window[cleanup];
      if(owner==='native')document.getElementById(style)?.remove();
      if(registry[id]===entry)delete registry[id];
    }
  }
  registry[id]=entry;
  try{
    ((ctx)=>{
/** agy-search-jump 3.0.1 · 会话正文定位与跨会话检索 */
(function () {
  'use strict';
  if (typeof window.__ag_search_jump_cleanup === 'function') window.__ag_search_jump_cleanup();
  let disposed = false;
  const timeouts = new Set();
  const frames = new Set();
  const requests = new Set();

  function defer(fn, delay) {
    const token = setTimeout(() => {
      timeouts.delete(token);
      if (!disposed) fn();
    }, delay);
    timeouts.add(token);
    return token;
  }

  function cancel(token) {
    if (timeouts.delete(token)) clearTimeout(token);
  }

  function frame(fn) {
    const id = requestAnimationFrame(() => {
      frames.delete(id);
      if (!disposed) fn();
    });
    frames.add(id);
  }

  // RPC 客户端不一定接受 AbortSignal。用截止时间和代次阻止过时结果写回。
  function bounded(operation, ms, owner) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const request = { owner, abort: () => finish(reject, new Error('cancelled')) };
      requests.add(request);
      const token = defer(() => finish(reject, new Error('timeout')), ms);
      function finish(done, value) {
        if (settled) return;
        settled = true;
        cancel(token);
        requests.delete(request);
        done(value);
      }
      try {
        Promise.resolve(operation()).then(value => finish(resolve, value), error => finish(reject, error));
      } catch (error) { finish(reject, error); }
    });
  }

  function stopRequests(owner) {
    for (const item of requests) if (item.owner === owner) item.abort();
  }

  function invalidateJump() {
    sjRunSeq++;
    sjPending = null;
    clearInterval(sjRouteTimer);
    sjRouteTimer = 0;
    cancel(sjLocalInputDebounce);
    sjLocalInputDebounce = 0;
    stopRequests('jump');
  }

  let noticeTimer = 0;
  function showToast(state, message, durationMs) {
    const el = document.querySelector('#ag-search-jump-bar .ag-sj-status');
    if (disposed || !el) return;
    cancel(noticeTimer);
    el.textContent = message;
    noticeTimer = defer(() => { el.textContent = ''; }, durationMs);
  }

  const SEARCH_JUMP_BAR_ID = 'ag-search-jump-bar';
  const SEARCH_JUMP_HL_ALL = 'ag-search-jump-all';
  const SEARCH_JUMP_HL_CUR = 'ag-search-jump-cur';
  const SEARCH_JUMP_PULSE_CLS = 'ag-search-jump-pulse';
  const SEARCH_JUMP_UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  let sjPending = null;
  let sjRunSeq = 0;
  let sjMatches = [];
  let sjActiveIdx = -1;
  let sjQuery = '';
  let sjActiveConvId = '';
  let sjJumpedStep = null;
  let sjRouteTimer = 0;
  let sjUserScrolled = false;
  let sjLastHref = location.href;
  let sjLastConvId = sjGetConvIdFromPath();
  let sjPulseEl = null;
  let sjPulseTimer = 0;
  let sjCachedRpc = null;

  function sjGetConvIdFromPath() {
    try {
      const sp = new URLSearchParams(location.search || '');
      const f = String(sp.get('focused') || '').match(SEARCH_JUMP_UUID_RE);
      if (f) return f[0].toLowerCase();
      const m = String(location.pathname || '').match(SEARCH_JUMP_UUID_RE);
      if (m) return m[0].toLowerCase();
      const q = String(sp.get('cascadeId') || '').match(SEARCH_JUMP_UUID_RE);
      if (q) return q[0].toLowerCase();
    } catch {}
    return '';
  }

  function sjGetFiber(el) {
    if (!el) return null;
    try {
      const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
      return k ? el[k] : null;
    } catch (e) {
      return null;
    }
  }

  function sjFindRpcClient() {
    if (sjCachedRpc && typeof sjCachedRpc.searchConversations === 'function') {
      return sjCachedRpc;
    }
    const anchor =
      document.querySelector('[data-testid="sidebar-split"]') ||
      document.querySelector('[data-testid="conversation-view"]') ||
      document.querySelector('#root > div');
    let f = sjGetFiber(anchor);
    for (let up = 0; f && up < 160; up++) {
      let st = f.memoizedState;
      let hIdx = 0;
      while (st && hIdx < 60) {
        const mv = st.memoizedState;
        if (mv && typeof mv === 'object') {
          if (typeof mv.searchConversations === 'function') {
            sjCachedRpc = mv;
            return mv;
          }
          if (Array.isArray(mv) && mv[0] && typeof mv[0] === 'object' && typeof mv[0].searchConversations === 'function') {
            sjCachedRpc = mv[0];
            return mv[0];
          }
        }
        st = st.next;
        hIdx += 1;
      }
      if (f.memoizedProps && f.memoizedProps.value && typeof f.memoizedProps.value.searchConversations === 'function') {
        sjCachedRpc = f.memoizedProps.value;
        return sjCachedRpc;
      }
      f = f.return;
    }
    return null;
  }

  function sjFindPaginationContext(expectedConvId) {
    const anchor =
      document.querySelector('[data-testid="conversation-view"] [data-testid="user-message"]') ||
      document.querySelector('[data-testid="conversation-view"] [data-testid="agent-response"]') ||
      document.querySelector('[data-testid="conversation-view"] [data-step-list]') ||
      document.querySelector('[data-testid="conversation-view"]');
    let f = sjGetFiber(anchor);
    let pagRef = null;
    let stopAutoScroll = null;
    let trajectorySlice = null;
    for (let up = 0; f && up < 65; up++) {
      const p = f.memoizedProps;
      if (p && typeof p === 'object') {
        if (!pagRef && p.paginationRef && p.paginationRef.current && typeof p.paginationRef.current.navigateTo === 'function') {
          pagRef = p.paginationRef;
        }
        if (!stopAutoScroll && typeof p.stopAutoScroll === 'function') {
          stopAutoScroll = p.stopAutoScroll;
        }
        if (!stopAutoScroll && p.autoScrollRef && p.autoScrollRef.current && typeof p.autoScrollRef.current.stopAutoScroll === 'function') {
          stopAutoScroll = p.autoScrollRef.current.stopAutoScroll;
        }
        if (!trajectorySlice && p.trajectorySlice && p.trajectorySlice.stepsSlice) {
          trajectorySlice = p.trajectorySlice;
        }
        if (pagRef && trajectorySlice && stopAutoScroll) break;
      }
      f = f.return;
    }
    if (!pagRef) return null;
    const convId = trajectorySlice && trajectorySlice.conversationId ? String(trajectorySlice.conversationId).toLowerCase() : '';
    if (expectedConvId && (!convId || convId !== expectedConvId.toLowerCase())) {
      return null;
    }
    const s = trajectorySlice && trajectorySlice.stepsSlice ? trajectorySlice.stepsSlice : null;
    const total = trajectorySlice && typeof trajectorySlice.totalStepsLength === 'number' ? trajectorySlice.totalStepsLength : null;
    const startIndex = s && typeof s.startIndex === 'number' ? s.startIndex : null;
    const sliceLen =
      trajectorySlice && Array.isArray(trajectorySlice.stepsInSlice) && trajectorySlice.stepsInSlice.length > 0
        ? trajectorySlice.stepsInSlice.length
        : (s && Array.isArray(s.steps) && s.steps.length > 0 ? s.steps.length : null);
    let endIndexExclusive = null;
    if (s && typeof s.endIndexExclusive === 'number') {
      endIndexExclusive = s.endIndexExclusive;
    } else if (startIndex !== null && sliceLen !== null) {
      endIndexExclusive = startIndex + sliceLen;
    }
    return {
      conversationId: convId,
      pagination: pagRef.current,
      stopAutoScroll,
      startIndex,
      endIndexExclusive,
      sliceLength: sliceLen,
      totalStepsLength: total
    };
  }

  async function sjFetchMatchedStep(query, targetId, hintSnippet) {
    if (!query || !targetId) return null;
    const rpc = sjFindRpcClient();
    if (!rpc) return null;
    const tid = targetId.toLowerCase();
    const tries = [
      { query, limit: 120 },
      { query, limit: 200, filters: { archivedOnly: true } },
      { query, limit: 200, filters: { includeSideQuestions: true } }
    ];
    for (const params of tries) {
      if (disposed) return null;
      try {
        const res = await bounded(() => rpc.searchConversations(params), 1200, 'jump');
        const list = (res && res.results) || [];
        // 优先严格匹配主会话分支（非侧问），避免同一父会话下的侧问顶掉主会话步号
        const primaryHits = list.filter((r) => {
          const cid = String((r && r.cascadeId) || '').toLowerCase();
          const sid = String((r && r.sideQuestionCascadeId) || '').toLowerCase();
          return cid === tid && !sid;
        });
        const sideHits = list.filter((r) => {
          const sid = String((r && r.sideQuestionCascadeId) || '').toLowerCase();
          return sid === tid;
        });
        const hits = primaryHits.length > 0 ? primaryHits : sideHits;
        if (hits.length > 0) {
          let hit = hits[0];
          if (hits.length > 1 && hintSnippet) {
            let bestSc = -1;
            for (let k = 0; k < hits.length; k++) {
              const sc = sjScoreWithSnippet(hits[k].snippet || '', hintSnippet);
              if (sc > bestSc) {
                bestSc = sc;
                hit = hits[k];
              }
            }
          }
          return {
            stepIndex: Number.isInteger(hit.matchedStepIndex) && hit.matchedStepIndex >= 0 ? hit.matchedStepIndex : null,
            snippet: typeof hit.snippet === 'string' ? hit.snippet : '',
            matchSource: Number(hit.matchSource || 0)
          };
        }
      } catch (e) {
        if (disposed || e?.message === 'cancelled') return null;
      }
    }
    return null;
  }

  function sjNormalizeText(str) {
    return String(str || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function sjClearHighlights() {
    try {
      if (window.CSS && CSS.highlights) {
        CSS.highlights.delete(SEARCH_JUMP_HL_ALL);
        CSS.highlights.delete(SEARCH_JUMP_HL_CUR);
      }
    } catch (e) {}
    if (sjPulseTimer) {
      cancel(sjPulseTimer);
      sjPulseTimer = 0;
    }
    if (sjPulseEl) {
      try { sjPulseEl.classList.remove(SEARCH_JUMP_PULSE_CLS); } catch (e) {}
      sjPulseEl = null;
    }
    document.querySelectorAll('.' + SEARCH_JUMP_PULSE_CLS).forEach((el) => {
      el.classList.remove(SEARCH_JUMP_PULSE_CLS);
    });
  }

  let sjConvResizeObs = null;
  let sjConvResizeTarget = null;
  let sjPosSyncTimer = 0;
  let sjLastConvRectSig = '';

  let queuedLayout = false;
  function queueLayout() {
    if (queuedLayout || disposed) return;
    queuedLayout = true;
    frame(() => {
      queuedLayout = false;
      sjSyncBarPositionIfChanged();
    });
  }

  function sjStopLayoutWatch() {
    if (sjConvResizeObs) {
      try { sjConvResizeObs.disconnect(); } catch (e) {}
      sjConvResizeObs = null;
      sjConvResizeTarget = null;
    }
    if (sjPosSyncTimer) {
      clearInterval(sjPosSyncTimer);
      sjPosSyncTimer = 0;
    }
    sjLastConvRectSig = '';
  }

  function sjGetOverviewBottom() {
    const ov = document.querySelector('[data-testid="overview-panel-host-sibling"]');
    if (!ov || !ov.isConnected) return 0;
    const cs = getComputedStyle(ov);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05) return 0;
    const r = ov.getBoundingClientRect();
    if (r.width < 40 || r.height < 20) return 0;
    return Math.round(r.bottom);
  }

  function sjSyncBarPositionIfChanged() {
    const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (!bar || !bar.isConnected) {
      sjStopLayoutWatch();
      return;
    }
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return;
    if (sjConvResizeObs && sjConvResizeTarget !== conv) {
      try { sjConvResizeObs.disconnect(); } catch (e) {}
      try { sjConvResizeObs.observe(conv); sjConvResizeTarget = conv; } catch (e) {}
    }
    const r = conv.getBoundingClientRect();
    const ovBottom = sjGetOverviewBottom();
    const sig = Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.width) + ',' + window.innerWidth + ',' + ovBottom;
    if (sig !== sjLastConvRectSig || (shifted && shifted.conv !== conv)) {
      const prevDock = bar.dataset.dock || '';
      sjLastConvRectSig = sig;
      sjPositionBar(bar);
      if ((bar.dataset.dock || '') !== prevDock) sjRenderMatchList();
    }
  }

  function sjStartLayoutWatch() {
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (typeof ResizeObserver === 'function' && conv) {
      if (!sjConvResizeObs) {
        sjConvResizeObs = new ResizeObserver(() => {
          queueLayout();
        });
      }
      if (sjConvResizeTarget !== conv) {
        try { sjConvResizeObs.disconnect(); } catch (e) {}
        try { sjConvResizeObs.observe(conv); sjConvResizeTarget = conv; } catch (e) {}
      }
    }
    if (!sjPosSyncTimer) {
      sjPosSyncTimer = setInterval(sjSyncBarPositionIfChanged, 180);
    }
  }

  function sjCloseBar(cancelPending) {
    sjStopLayoutWatch();
    cancel(sjLocalInputDebounce);
    sjLocalInputDebounce = 0;
    cancel(noticeTimer);
    if (cancelPending) invalidateJump();
    sjMatches = [];
    sjActiveIdx = -1;
    sjQuery = '';
    sjActiveConvId = '';
    sjJumpedStep = null;
    sjClearHighlights();
    sjClearConvSideShift();
    const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (bar) bar.remove();
  }

  let shifted = null;
  function sjClearConvSideShift() {
    if (shifted) {
      const { conv, previous, applied } = shifted;
      if (conv.style.paddingRight === applied) conv.style.paddingRight = previous;
      conv.removeAttribute('data-ag-sj-shifted');
      shifted = null;
    }
    document.querySelectorAll('[data-testid="conversation-view"][data-ag-sj-shifted="1"]').forEach((c) => {
      c.style.paddingRight = '';
      c.removeAttribute('data-ag-sj-shifted');
    });
  }

  function sjSetConvSideShift(conv, sideW) {
    if (!shifted || shifted.conv !== conv) {
      sjClearConvSideShift();
      shifted = { conv, previous: conv.style.paddingRight, applied: '' };
    }
    shifted.applied = (sideW + 22) + 'px';
    conv.setAttribute('data-ag-sj-shifted', '1');
    conv.style.paddingRight = shifted.applied;
  }

  function sjGetConversationScroller() {
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return null;
    const directAuto = conv.querySelector('[data-testid="autoscroll-viewport"]');
    if (directAuto && directAuto.isConnected) {
      const acs = getComputedStyle(directAuto);
      if ((acs.overflowY === 'auto' || acs.overflowY === 'scroll') && directAuto.scrollHeight > directAuto.clientHeight + 10) {
        return directAuto;
      }
    }
    const nodes = [conv].concat(Array.from(conv.querySelectorAll('div')));
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el || !el.isConnected) continue;
      if (el.closest('#antigravity\\.agentSidePanelInputBox, [data-testid="agent-input-box"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') continue;
      const diff = el.scrollHeight - el.clientHeight;
      if (diff > 10 && el.clientHeight > 120) {
        const hasMsg = !!el.querySelector('[data-testid="user-message"], [data-testid="agent-response"]');
        const score = (hasMsg ? 1000000 : 0) + el.clientHeight;
        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }
    }
    return best;
  }

  function sjPositionBar(bar) {
    if (!bar) return;
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (conv) {
      const r = conv.getBoundingClientRect();
      if (r.width > 200) {
        const rightPx = Math.max(12, Math.round(window.innerWidth - r.right + 12));
        const ovBottom = sjGetOverviewBottom();
        const baseTop = Math.max(50, Math.round(r.top + 12));
        const topPx = ovBottom > 0 ? Math.max(baseTop, Math.min(window.innerHeight - 180, ovBottom + 10)) : baseTop;

        // 只要会话区总宽足够 (>= 820px)，直接像官方侧栏一样把消息往左挤、吃满左侧空白，右侧腾出宽敞侧边搜索栏
        if (r.width >= 820) {
          const sideW = Math.max(310, Math.min(410, Math.round(r.width * 0.31)));
          bar.dataset.dock = 'side';
          bar.style.right = rightPx + 'px';
          bar.style.top = topPx + 'px';
          bar.style.bottom = '18px';
          bar.style.width = sideW + 'px';
          sjSetConvSideShift(conv, sideW);
          return;
        }

        sjClearConvSideShift();
        bar.dataset.dock = 'top';
        const topW = Math.min(600, Math.max(220, Math.min(Math.round(r.width - 24), Math.round(window.innerWidth - rightPx - 12))));
        bar.style.right = Math.max(12, Math.round(window.innerWidth - r.right + 12)) + 'px';
        bar.style.top = topPx + 'px';
        bar.style.bottom = 'auto';
        bar.style.width = topW + 'px';
        return;
      }
    }
    sjClearConvSideShift();
    bar.dataset.dock = 'top';
    bar.style.right = '18px';
    bar.style.top = '52px';
    bar.style.bottom = 'auto';
    bar.style.width = Math.min(580, Math.max(340, window.innerWidth - 36)) + 'px';
  }

  function sjEnsureBar() {
    let bar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (bar && bar.isConnected) {
      sjPositionBar(bar);
      return bar;
    }
    bar = document.createElement('div');
    bar.id = SEARCH_JUMP_BAR_ID;
    bar.setAttribute('data-find-ignore', '1');
    bar.setAttribute('data-ag-token-ui', '1');

    const label = document.createElement('span');
    label.className = 'ag-sj-label';

    const count = document.createElement('span');
    count.className = 'ag-sj-count';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'ag-sj-btn';
    prevBtn.title = '上一条命中 (Shift+F3)';
    prevBtn.textContent = '↑';
    prevBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjStepMatch(-1);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ag-sj-btn';
    nextBtn.title = '下一条命中 (F3)';
    nextBtn.textContent = '↓';
    nextBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjStepMatch(1);
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ag-sj-btn ag-sj-close';
    closeBtn.title = '关闭搜索定位 (Esc)';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjCloseBar(true);
    });

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ag-sj-input';
    input.placeholder = '搜本窗正文 (Ctrl+Shift+F)';
    function scheduleLocalSearch(val, immediate) {
      invalidateJump();
      const origin = sjGetConvIdFromPath();
      const seq = sjRunSeq;
      const run = () => {
        sjLocalInputDebounce = 0;
        if (!disposed && bar.isConnected && sjRunSeq === seq && origin === sjGetConvIdFromPath()) {
          sjRunLocalInSessionSearch(val);
        }
      };
      if (immediate) run();
      else sjLocalInputDebounce = defer(run, 120);
    }
    input.addEventListener('input', () => {
      if (input.dataset.composing === '1') return;
      scheduleLocalSearch(input.value, false);
    });
    input.addEventListener('compositionstart', () => { invalidateJump(); input.dataset.composing = '1'; });
    input.addEventListener('compositionend', () => {
      input.dataset.composing = '0';
      scheduleLocalSearch(input.value, true);
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.isComposing) return;
      if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        if (sjLocalInputDebounce) {
          cancel(sjLocalInputDebounce);
          sjLocalInputDebounce = 0;
          if (!disposed && bar.isConnected) sjRunLocalInSessionSearch(input.value);
          return;
        }
        if (sjMatches.length > 0) {
          if (sjActiveIdx < 0) {
            sjFocusMatch(0, true, false);
          } else {
            sjStepMatch(ev.shiftKey ? -1 : 1);
          }
        } else {
          sjRunLocalInSessionSearch(input.value);
        }
      }
    });

    const filterWrap = document.createElement('div');
    filterWrap.className = 'ag-sj-filters';
    [
      { key: 'all', label: '全' },
      { key: 'user', label: '我' },
      { key: 'agent', label: 'AI' }
    ].forEach((opt) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ag-sj-chip';
      chip.dataset.roleFilter = opt.key;
      chip.dataset.active = sjRoleFilter === opt.key ? '1' : '0';
      chip.textContent = opt.label;
      chip.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        sjRoleFilter = opt.key;
        filterWrap.querySelectorAll('.ag-sj-chip').forEach((c) => {
          c.dataset.active = c.dataset.roleFilter === sjRoleFilter ? '1' : '0';
        });
        if (sjQuery) sjRunLocalInSessionSearch(sjQuery);
      });
      filterWrap.appendChild(chip);
    });

    const listBtn = document.createElement('button');
    listBtn.type = 'button';
    listBtn.className = 'ag-sj-btn ag-sj-list-toggle';
    listBtn.title = '展开/收起命中楼层清单';
    listBtn.textContent = '清单';
    listBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjListExpanded = !sjListExpanded;
      sjRenderMatchList();
    });

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'ag-sj-btn ag-sj-copy';
    copyBtn.title = '复制当前命中正文作引用（并选中文本，可按 Ctrl+L 引用）';
    copyBtn.textContent = '引用';
    copyBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjCopyActiveQuote();
    });

    const globalBtn = document.createElement('button');
    globalBtn.type = 'button';
    globalBtn.className = 'ag-sj-btn ag-sj-global-btn';
    globalBtn.title = '跨会话搜索弹窗 (Ctrl+Alt+F)';
    globalBtn.textContent = '跨窗';
    globalBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjOpenGlobalModal(input.value || sjQuery);
    });

    bar.classList.add('ag-sj-v2');
    const headRow = document.createElement('div');
    headRow.className = 'ag-sj-head-row';
    headRow.appendChild(input);
    headRow.appendChild(globalBtn);
    headRow.appendChild(closeBtn);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'ag-sj-actions';
    actionsWrap.appendChild(count);
    actionsWrap.appendChild(listBtn);
    actionsWrap.appendChild(copyBtn);
    actionsWrap.appendChild(prevBtn);
    actionsWrap.appendChild(nextBtn);

    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'ag-sj-ctrl-row';
    ctrlRow.appendChild(filterWrap);
    ctrlRow.appendChild(actionsWrap);

    const listBox = document.createElement('div');
    listBox.className = 'ag-sj-list';
    listBox.style.display = 'none';

    bar.appendChild(headRow);
    const notice = document.createElement('div');
    notice.className = 'ag-sj-status';
    notice.setAttribute('role', 'status');
    bar.appendChild(notice);
    bar.appendChild(ctrlRow);
    bar.appendChild(listBox);
    document.body.appendChild(bar);
    sjPositionBar(bar);
    sjStartLayoutWatch();
    frame(() => {
      if (bar && bar.isConnected) bar.dataset.sjReady = '1';
    });
    return bar;
  }

  let sjLocalInputDebounce = 0;
  let sjGlobalInputDebounce = 0;
  let sjRoleFilter = 'all';
  let sjListExpanded = true;

  function sjRenderMatchList() {
    const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (!bar) return;
    const listBox = bar.querySelector('.ag-sj-list');
    if (!listBox) return;
    const isSideDock = bar.dataset.dock === 'side';
    if ((!sjListExpanded && !isSideDock) || sjMatches.length === 0) {
      listBox.style.display = 'none';
      listBox.textContent = '';
      return;
    }
    listBox.style.display = 'flex';
    const prevScroll = listBox.scrollTop;
    listBox.textContent = '';
    const maxRender = Math.min(sjMatches.length, 80);
    for (let i = 0; i < maxRender; i++) {
      const m = sjMatches[i];
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ag-sj-list-item';
      item.dataset.active = i === sjActiveIdx ? '1' : '0';

      const roleSpan = document.createElement('span');
      roleSpan.className = 'ag-sj-role';
      roleSpan.dataset.role = m.role || 'agent';
      roleSpan.textContent = m.role === 'user' ? '我' : 'AI';

      const snipSpan = document.createElement('span');
      snipSpan.className = 'ag-sj-snip';
      snipSpan.textContent = m.preview || sjNormalizeText((m.element && m.element.textContent) || '').slice(0, 60);

      item.appendChild(roleSpan);
      item.appendChild(snipSpan);
      if (m.timeLabel) {
        const timeSpan = document.createElement('span');
        timeSpan.className = 'ag-sj-time';
        timeSpan.textContent = m.timeLabel;
        item.appendChild(timeSpan);
      }
      item.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        sjFocusMatch(i, true, false);
        sjRenderMatchList();
      });
      listBox.appendChild(item);
    }
    listBox.scrollTop = prevScroll;
    const actEl = listBox.querySelector('.ag-sj-list-item[data-active="1"]');
    if (actEl) { try { actEl.scrollIntoView({ block: 'nearest' }); } catch {} }
  }

  function sjCopyActiveQuote() {
    if (!sjMatches.length || sjActiveIdx < 0 || !sjMatches[sjActiveIdx]) {
      showToast('error', '当前没有可引用的命中正文', 2200);
      return;
    }
    const m = sjMatches[sjActiveIdx];
    const roleLabel = m.role === 'user' ? '人类' : 'AI';
    const bodyText = sjNormalizeText(m.fullBodyText || (m.msgRoot && m.msgRoot.textContent) || '');
    const snippetText = bodyText.length > 600 ? bodyText.slice(0, 600) + '…' : bodyText;
    const quoteText = '> [' + roleLabel + (sjJumpedStep !== null ? ' #' + sjJumpedStep : '') + '] ' + snippetText;

    // 同步选中命中 Range，便于用户顺手按官方 Ctrl+L / Quote
    if (m.range) {
      try {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(m.range.cloneRange());
        }
      } catch (e) {}
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(quoteText).then(
        () => showToast('done', '已复制该条正文引用（命中已选中，也可按 Ctrl+L）', 2600),
        () => showToast('error', '剪贴板写入失败，已为你选中该处正文', 2600)
      );
    } else {
      showToast('done', '已选中该处正文，可按 Ctrl+C 或 Ctrl+L 引用', 2600);
    }
  }

  function sjRunLocalInSessionSearch(rawQuery) {
    invalidateJump();
    const q = sjNormalizeText(rawQuery);
    sjQuery = q;
    sjJumpedStep = null;
    sjActiveConvId = sjGetConvIdFromPath();
    if (!q) {
      sjMatches = [];
      sjActiveIdx = -1;
      sjClearHighlights();
      sjUpdateBar('输入正文关键词', false);
      sjRenderMatchList();
      return;
    }
    const matches = sjCollectMatches(q, '');
    sjMatches = matches;
    sjActiveIdx = -1;
    if (matches.length > 0) {
      sjListExpanded = true;
      // 敲完字只列出清单与高亮计数，不擅自滚屏，等人类点清单或按回车/上下键再跳
      try {
        sjClearHighlights();
        if (window.CSS && CSS.highlights && typeof window.Highlight === 'function') {
          const allRanges = [];
          for (let i = 0; i < matches.length; i++) {
            if (matches[i].range) allRanges.push(matches[i].range);
          }
          if (allRanges.length) {
            const allHl = new Highlight(...allRanges);
            allHl.priority = 1;
            CSS.highlights.set(SEARCH_JUMP_HL_ALL, allHl);
          }
        }
      } catch (e) {}
      sjUpdateBar('共 ' + matches.length + ' 处', true);
    } else {
      sjClearHighlights();
      sjUpdateBar('当前切片正文 0 命中', false);
    }
    sjRenderMatchList();
  }

  function sjUpdateBar(statusText, showNav) {
    const bar = sjEnsureBar();
    const input = bar.querySelector('.ag-sj-input');
    const count = bar.querySelector('.ag-sj-count');
    const navBtns = bar.querySelectorAll('.ag-sj-btn:not(.ag-sj-close):not(.ag-sj-list-toggle):not(.ag-sj-copy):not(.ag-sj-global-btn)');
    const copyBtn = bar.querySelector('.ag-sj-copy');
    const listBtn = bar.querySelector('.ag-sj-list-toggle');
    if (input && document.activeElement !== input && input.value !== sjQuery) {
      input.value = sjQuery;
    }
    if (count) count.textContent = statusText;
    navBtns.forEach((b) => {
      b.disabled = !showNav || sjMatches.length === 0 || (sjMatches.length === 1 && sjActiveIdx === 0);
      b.style.display = showNav ? '' : 'none';
    });
    if (copyBtn) copyBtn.disabled = sjMatches.length === 0 || sjActiveIdx < 0;
    if (listBtn) listBtn.disabled = sjMatches.length === 0;
    sjRenderMatchList();
    sjPositionBar(bar);
  }

  function sjIsHiddenNode(node, stopRoot) {
    let cur = node && node.nodeType === 3 ? node.parentElement : node;
    while (cur && cur !== stopRoot && cur !== document.body) {
      if (cur.hasAttribute && (cur.hasAttribute('data-find-ignore') || cur.hasAttribute('hidden') || cur.getAttribute('data-ag-compact-hidden') === '1' || cur.getAttribute('data-ag-paste-src-hidden') === '1')) {
        return true;
      }
      const tag = cur.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') return true;
      if (cur.classList && cur.classList.contains('sr-only')) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function sjStripMarkdown(str) {
    return sjNormalizeText(
      String(str || '')
        .replace(/^\.{2,}|^…+|\.{2,}$|…+$/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/[`*_~]/g, '')
    );
  }

  function sjScoreWithSnippet(contextText, snippet) {
    if (!snippet) return 0;
    const cleanSnip = sjStripMarkdown(snippet).toLowerCase();
    if (cleanSnip.length < 3) return 0;
    const ctxLow = sjStripMarkdown(contextText).toLowerCase();
    if (!ctxLow) return 0;
    if (ctxLow.includes(cleanSnip)) return 1000 + cleanSnip.length;
    const segs = cleanSnip.split(/[\s,，。！？!?；;：:、|/()（）[\]{}"'“”‘’]+/).filter((s) => s.length >= 2);
    let score = 0;
    for (let i = 0; i < segs.length; i++) {
      if (ctxLow.includes(segs[i])) score += segs[i].length * 4;
    }
    if (cleanSnip.length >= 8) {
      for (let len = Math.min(20, cleanSnip.length); len >= 6; len -= 4) {
        const midStart = Math.max(0, Math.floor((cleanSnip.length - len) / 2));
        const sub = cleanSnip.slice(midStart, midStart + len);
        if (ctxLow.includes(sub)) {
          score += len * 10;
          break;
        }
      }
    }
    return score;
  }

  function sjIsThinkingOrToolNode(node, stopRoot) {
    let cur = node && node.nodeType === 3 ? node.parentElement : node;
    while (cur && cur !== stopRoot && cur !== document.body) {
      if (cur.hasAttribute) {
        const tid = String(cur.getAttribute('data-testid') || '').toLowerCase();
        if (
          tid.includes('thinking') ||
          tid.includes('worked-for') ||
          tid.includes('tool-call') ||
          tid.includes('tool-output') ||
          tid.includes('thought') ||
          tid.includes('collapsible')
        ) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  /** 建立原文到小写串的逐字符偏移映射，彻底避免 İ 等 Unicode 大小写展开导致 Range 错位 */
  function sjBuildLowercaseMap(str) {
    let lower = '';
    const mapStart = [];
    const mapEnd = [];
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const lowCh = ch.toLowerCase();
      for (let k = 0; k < lowCh.length; k++) {
        lower += lowCh[k];
        mapStart.push(i);
        mapEnd.push(i + 1);
      }
    }
    return { lower, mapStart, mapEnd };
  }

  function sjFindAllMatchesInContainer(container, msgRoot, role, needleLow, snippet) {
    const out = [];
    try {
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      const segments = [];
      let combined = '';
      let tn;
      while ((tn = walker.nextNode())) {
        const val = tn.nodeValue || '';
        if (!val || sjIsHiddenNode(tn, container) || sjIsThinkingOrToolNode(tn, container)) continue;
        const start = combined.length;
        combined += val;
        segments.push({ node: tn, start, end: combined.length });
      }
      if (!combined) return out;

      const { lower, mapStart, mapEnd } = sjBuildLowercaseMap(combined);
      let pos = 0;
      while ((pos = lower.indexOf(needleLow, pos)) !== -1) {
        const origStart = mapStart[pos];
        const origEnd = mapEnd[pos + needleLow.length - 1];
        let startNode = null;
        let startOff = 0;
        let endNode = null;
        let endOff = 0;
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          if (!startNode && origStart >= seg.start && origStart < seg.end) {
            startNode = seg.node;
            startOff = origStart - seg.start;
          }
          if (origEnd > seg.start && origEnd <= seg.end) {
            endNode = seg.node;
            endOff = origEnd - seg.start;
            break;
          }
        }
        if (startNode && endNode) {
          const range = document.createRange();
          range.setStart(startNode, startOff);
          range.setEnd(endNode, endOff);
          const rect = range.getBoundingClientRect();
          if (rect.width > 0 || rect.height > 0) {
            const ctxStart = Math.max(0, origStart - 28);
            const ctxEnd = Math.min(combined.length, origEnd + 42);
            const preview = sjNormalizeText(combined.slice(ctxStart, ctxEnd));
            const score =
              sjScoreWithSnippet(preview, snippet) +
              Math.round(sjScoreWithSnippet(combined, snippet) * 0.35);
            out.push({
              type: 'range',
              range,
              element: startNode.parentElement || container,
              msgRoot,
              role,
              preview,
              fullBodyText: combined,
              score
            });
          }
        }
        pos += Math.max(1, needleLow.length);
      }
    } catch (e) {}
    return out;
  }

  function sjExtractTurnTime(msgRoot) {
    if (!msgRoot) return '';
    const turn =
      (msgRoot.closest && (msgRoot.closest('.flex.items-start') || msgRoot.closest('[data-turn-content]') || msgRoot.closest('[data-testid="user-input-step"]'))) ||
      msgRoot.parentElement ||
      msgRoot;
    if (!turn) return '';
    const candidates = turn.querySelectorAll('time, span, div');
    const timeRe = /^(\d+\s*(秒|分钟|小时|天|周|个月|年)前|\d+\s*[smhdw]\s*ago|刚刚|just\s+now|(今天|昨天)?\s*\d{1,2}:\d{2})$/i;
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.children.length > 0) continue;
      const t = sjNormalizeText(el.textContent || '');
      if (t && t.length <= 16 && timeRe.test(t)) {
        return t;
      }
    }
    return '';
  }

  function sjCollectMatches(query, snippet) {
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return [];
    const msgRoots = Array.from(conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]'));
    // 严格只搜已确认的人类提问和 AI 回复正文，无消息节点时直接返回空，绝不退回整页或折叠思考区
    if (msgRoots.length === 0) return [];
    const cleanQ = sjNormalizeText(query);
    if (!cleanQ) return [];
    const exactNeedle = cleanQ.toLowerCase();

    const results = [];
    for (let rIdx = 0; rIdx < msgRoots.length; rIdx++) {
      const root = msgRoots[rIdx];
      if (!root || !root.isConnected || sjIsHiddenNode(root, conv)) continue;
      const role = root.getAttribute('data-testid') === 'user-message' ? 'user' : 'agent';
      if (sjRoleFilter !== 'all' && sjRoleFilter !== role) continue;

      const timeLabel = sjExtractTurnTime(root);
      // 人类消息仅扫描 [data-testid="user-message-content"] 正文，彻底剥离外侧「2 天前」时间戳节点
      const scanTarget =
        role === 'user'
          ? (root.querySelector('[data-testid="user-message-content"]') || root.querySelector('[data-testid="user-message-bubble"]') || root)
          : root;

      const bodyHits = sjFindAllMatchesInContainer(scanTarget, root, role, exactNeedle, snippet);
      for (let h = 0; h < bodyHits.length; h++) {
        bodyHits[h].timeLabel = timeLabel;
        results.push(bodyHits[h]);
      }

      // 兼容 agy-paste-card 折叠长文本气泡（仅限人类正文气泡内部隐藏源文本）
      if (role === 'user') {
        const hiddenSrcs = Array.from(root.querySelectorAll('[data-ag-paste-src-hidden="1"]'));
        for (let h = 0; h < hiddenSrcs.length; h++) {
          const srcEl = hiddenSrcs[h];
          const rawTxt = srcEl.textContent || '';
          if (!rawTxt.toLowerCase().includes(exactNeedle)) continue;
          const card = root.querySelector('.ag-sent-paste-card') || root;
          results.push({
            type: 'element',
            range: null,
            element: card,
            msgRoot: root,
            role: 'user',
            preview: '[折叠长文本] ' + sjNormalizeText(rawTxt).slice(0, 56),
            fullBodyText: rawTxt,
            timeLabel,
            score: sjScoreWithSnippet(rawTxt, snippet)
          });
        }
      }
    }

    return results;
  }

  function sjPickBestIndex(matches) {
    if (!matches.length) return -1;
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < matches.length; i++) {
      if ((matches[i].score || 0) > bestScore) {
        bestScore = matches[i].score || 0;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function sjApplyHighlights(idx) {
    sjClearHighlights();
    const m = sjMatches[idx];
    if (!m) return;
    try {
      if (window.CSS && CSS.highlights && typeof window.Highlight === 'function') {
        const allRanges = [];
        for (let i = 0; i < sjMatches.length; i++) {
          const r = sjMatches[i].range;
          if (r && r.startContainer && r.startContainer.isConnected && !r.collapsed) allRanges.push(r);
        }
        if (allRanges.length) {
          const allHl = new Highlight(...allRanges);
          allHl.priority = 1;
          CSS.highlights.set(SEARCH_JUMP_HL_ALL, allHl);
        }
        if (m.range) {
          const curHl = new Highlight(m.range);
          curHl.priority = 2;
          CSS.highlights.set(SEARCH_JUMP_HL_CUR, curHl);
        }
      }
    } catch (e) {}

    const pulseTarget =
      (m.element && m.element.closest && m.element.closest('.ag-sent-paste-card, pre, blockquote, li, p, [data-testid="user-message-bubble"], [data-testid="agent-response"]')) ||
      m.msgRoot ||
      m.element;
    if (pulseTarget && pulseTarget.classList) {
      pulseTarget.classList.remove(SEARCH_JUMP_PULSE_CLS);
      void pulseTarget.offsetWidth;
      pulseTarget.classList.add(SEARCH_JUMP_PULSE_CLS);
      sjPulseEl = pulseTarget;
      sjPulseTimer = defer(() => {
        if (sjPulseEl) {
          try { sjPulseEl.classList.remove(SEARCH_JUMP_PULSE_CLS); } catch (e) {}
          sjPulseEl = null;
        }
        sjPulseTimer = 0;
      }, 4800);
    }
  }

  function sjScrollToMatch(match, smooth) {
    if (!match) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) smooth = false;
    const scroller = sjGetConversationScroller();
    let targetRect = null;
    try {
      targetRect = match.range ? match.range.getBoundingClientRect() : match.element.getBoundingClientRect();
    } catch (e) {}

    if (scroller && targetRect && (targetRect.height > 0 || targetRect.width > 0)) {
      const sRect = scroller.getBoundingClientRect();
      const targetTopInScroller = scroller.scrollTop + (targetRect.top - sRect.top);
      const desiredTop = Math.max(0, Math.round(targetTopInScroller - scroller.clientHeight * 0.42));
      try {
        scroller.scrollTo({ top: desiredTop, behavior: smooth ? 'smooth' : 'auto' });
        return;
      } catch (e) {
        scroller.scrollTop = desiredTop;
        return;
      }
    }
    if (match.element && typeof match.element.scrollIntoView === 'function') {
      try {
        match.element.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
      } catch (e) {}
    }
  }

  function sjFocusMatch(idx, smooth, keepVerify) {
    if (!sjMatches.length) return;
    const n = sjMatches.length;
    sjActiveIdx = ((idx % n) + n) % n;
    const m = sjMatches[sjActiveIdx];
    const ctxPre = sjFindPaginationContext(sjActiveConvId);
    if (ctxPre && ctxPre.stopAutoScroll) {
      try { ctxPre.stopAutoScroll(); } catch (e) {}
    }
    sjApplyHighlights(sjActiveIdx);
    sjScrollToMatch(m, smooth);
    const stepPrefix = sjJumpedStep !== null ? ('#' + sjJumpedStep + ' · ') : '';
    sjUpdateBar(stepPrefix + (sjActiveIdx + 1) + ' / ' + n, true);

    if (keepVerify) {
      const seqSnap = sjRunSeq;
      const idxSnap = sjActiveIdx;
      const convSnap = sjActiveConvId;
      sjUserScrolled = false;
      [260, 680, 1350].forEach((delay) => {
        defer(() => {
          if (disposed || sjRunSeq !== seqSnap || sjActiveIdx !== idxSnap || sjUserScrolled) return;
          if (convSnap && sjGetConvIdFromPath() !== convSnap) {
            sjCloseBar(true);
            return;
          }
          const curM = sjMatches[idxSnap];
          if (!curM) return;
          const scroller = sjGetConversationScroller();
          if (!scroller) return;
          let rect = null;
          try { rect = curM.range ? curM.range.getBoundingClientRect() : curM.element.getBoundingClientRect(); } catch (e) {}
          const sRect = scroller.getBoundingClientRect();
          if (!rect || rect.bottom < sRect.top + 20 || rect.top > sRect.bottom - 20) {
            const cNow = sjFindPaginationContext(convSnap);
            if (cNow && cNow.stopAutoScroll) {
              try { cNow.stopAutoScroll(); } catch (e) {}
            }
            sjScrollToMatch(curM, false);
          }
        }, delay);
      });
    }
  }

  function sjStepMatch(delta) {
    if (!sjMatches.length) return;
    if (sjActiveIdx < 0) {
      sjFocusMatch(delta >= 0 ? 0 : sjMatches.length - 1, true, false);
      return;
    }
    // 防 React 局部重绘/图片加载导致旧 Range 节点脱钩，脱钩时自动重扫一次当前切片
    const sample = sjMatches[sjActiveIdx] || sjMatches[0];
    const detached = sample && ((sample.range && !sample.range.startContainer?.isConnected) || (sample.element && !sample.element.isConnected));
    if (detached && sjQuery) {
      const refreshed = sjCollectMatches(sjQuery, '');
      if (refreshed.length) {
        sjMatches = refreshed;
      } else {
        sjCloseBar(true);
        return;
      }
    }
    sjFocusMatch(sjActiveIdx + delta, true, false);
  }

  function sjHasNoMoreOlderBanner(conv) {
    if (!conv) return false;
    const candidates = conv.querySelectorAll('button, [role="status"], span, div');
    for (let i = 0; i < candidates.length && i < 120; i++) {
      const el = candidates[i];
      if (!el || el.children.length > 2) continue;
      const txt = sjNormalizeText(el.textContent || '');
      if (/^no more older messages$|^没有更多更早消息$|^没有更多消息$/i.test(txt)) {
        return true;
      }
    }
    return false;
  }

  function sjFindLoadOlderBtn() {
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return null;
    // 严格仅认官方历史分页专用控件，禁止泛文字匹配（防止误点普通「重试」按钮）
    const directOlder = conv.querySelector('[data-testid="load-older-messages-button"]');
    if (directOlder && !directOlder.disabled) {
      const dTxt = sjNormalizeText(directOlder.textContent || '');
      if (!/no more older|没有更多/i.test(dTxt)) return directOlder;
    }
    const pillBtn = conv.querySelector('[data-testid="load-more-status-pill"] button');
    if (pillBtn && !pillBtn.disabled) {
      const pTxt = sjNormalizeText(pillBtn.textContent || '');
      if (pTxt && !/no more older|没有更多/i.test(pTxt)) return pillBtn;
    }
    return null;
  }

  function sjSleep(ms) {
    return new Promise((resolve) => defer(resolve, ms));
  }

  async function sjTryLoadOlderBatch(seq, lockedConvId) {
    if (disposed || sjRunSeq !== seq) return { loaded: false, noMore: true };
    if (lockedConvId && sjGetConvIdFromPath() !== lockedConvId) return { loaded: false, noMore: true };
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return { loaded: false, noMore: true };
    if (sjHasNoMoreOlderBanner(conv)) return { loaded: false, noMore: true };

    const scroller = sjGetConversationScroller();
    const beforeCount = conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length;
    const beforeHeight = scroller ? scroller.scrollHeight : 0;
    const btn = sjFindLoadOlderBtn();

    if (btn) {
      try { btn.click(); } catch (e) {}
    } else if (scroller) {
      if (scroller.scrollTop <= 4 && scroller.scrollHeight > scroller.clientHeight + 60) {
        scroller.scrollTop = 80;
        await sjSleep(40);
        if (disposed || sjRunSeq !== seq) return { loaded: false, noMore: true };
        if (lockedConvId && sjGetConvIdFromPath() !== lockedConvId) return { loaded: false, noMore: true };
      }
      scroller.scrollTop = 0;
      const btnAfterScroll = sjFindLoadOlderBtn();
      if (btnAfterScroll) {
        try { btnAfterScroll.click(); } catch (e) {}
      }
    } else {
      return { loaded: false, noMore: true };
    }

    const startAt = Date.now();
    let sawSpinner = false;
    while (Date.now() - startAt < 2600) {
      if (disposed || sjRunSeq !== seq) return { loaded: false, noMore: true };
      if (lockedConvId && sjGetConvIdFromPath() !== lockedConvId) return { loaded: false, noMore: true };
      const spinner = conv.querySelector('[data-testid="load-older-messages-spinner"]');
      if (spinner) sawSpinner = true;
      const curCount = conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length;
      const curHeight = scroller ? scroller.scrollHeight : 0;
      if ((curCount > beforeCount || curHeight > beforeHeight + 40) && !spinner) {
        await sjSleep(110);
        return { loaded: true, noMore: false };
      }
      if (sawSpinner && !spinner && Date.now() - startAt > 300) {
        await sjSleep(110);
        const c2 = conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length;
        const h2 = scroller ? scroller.scrollHeight : 0;
        return { loaded: c2 > beforeCount || h2 > beforeHeight + 40, noMore: sjHasNoMoreOlderBanner(conv) };
      }
      if (!spinner && Date.now() - startAt > 550 && sjHasNoMoreOlderBanner(conv)) {
        return { loaded: false, noMore: true };
      }
      await sjSleep(100);
    }
    const endCount = conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length;
    const endHeight = scroller ? scroller.scrollHeight : 0;
    return {
      loaded: endCount > beforeCount || endHeight > beforeHeight + 40,
      noMore: sjHasNoMoreOlderBanner(conv)
    };
  }

  async function sjTeleportToStep(stepIndex, seq, lockedConvId, forceOffset) {
    // 跨会话刚切换时 paginationRef 可能晚挂载，强校验 conversationId 防止误拿旧会话引用
    let ctxInfo = null;
    const waitPagStart = Date.now();
    while (Date.now() - waitPagStart < 3000) {
      if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) return false;
      ctxInfo = sjFindPaginationContext(lockedConvId);
      if (ctxInfo && ctxInfo.pagination && typeof ctxInfo.pagination.navigateTo === 'function') break;
      await sjSleep(80);
    }
    if (!ctxInfo || !ctxInfo.pagination || typeof ctxInfo.pagination.navigateTo !== 'function') {
      return false;
    }
    if (ctxInfo.stopAutoScroll) {
      try { ctxInfo.stopAutoScroll(); } catch (e) {}
    }
    const offset = typeof forceOffset === 'number' ? forceOffset : 6;
    const prevStart = ctxInfo.startIndex;
    const inCurrentSlice =
      typeof forceOffset !== 'number' &&
      typeof ctxInfo.startIndex === 'number' &&
      typeof ctxInfo.endIndexExclusive === 'number' &&
      stepIndex >= ctxInfo.startIndex &&
      stepIndex < ctxInfo.endIndexExclusive;
    if (inCurrentSlice) {
      return true;
    }

    const targetStart = Math.max(0, stepIndex - offset);
    sjUpdateBar('跳转至 #' + stepIndex + '…', false);
    try {
      await bounded(() => ctxInfo.pagination.navigateTo(targetStart), 4500, 'jump');
    } catch (e) {
      return false;
    }

    // 等待切片更新包含 stepIndex 且 DOM 渲染完成
    const startTs = Date.now();
    while (Date.now() - startTs < 5000) {
      if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) return false;
      const cur = sjFindPaginationContext(lockedConvId);
      if (
        cur &&
        typeof cur.startIndex === 'number' &&
        stepIndex >= cur.startIndex &&
        (Number.isInteger(cur.endIndexExclusive) && stepIndex < cur.endIndexExclusive)
      ) {
        if (cur.stopAutoScroll) {
          try { cur.stopAutoScroll(); } catch (e) {}
        }
        const conv = document.querySelector('[data-testid="conversation-view"]');
        const hasMsgs = conv && conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length > 0;
        if (hasMsgs) {
          if (cur.startIndex !== prevStart) {
            await sjSleep(220);
          }
          return true;
        }
      }
      await sjSleep(90);
    }
    return false;
  }

  async function sjExecutePendingJump(pending) {
    if (!pending || !pending.query) return;
    if (disposed) return;
    cancel(sjLocalInputDebounce);
    sjLocalInputDebounce = 0;

    const seq = ++sjRunSeq;
    sjQuery = pending.query;
    sjRoleFilter = 'all';
    const existingBar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (existingBar) existingBar.querySelectorAll('.ag-sj-chip').forEach(el => { el.dataset.active = el.dataset.roleFilter === 'all' ? '1' : '0'; });
    sjMatches = [];
    sjActiveIdx = -1;
    sjJumpedStep = null;
    if (pending.targetId) {
      sjActiveConvId = pending.targetId;
      sjLastConvId = pending.targetId;
    } else {
      sjActiveConvId = sjGetConvIdFromPath();
      sjLastConvId = sjActiveConvId;
    }
    sjLastHref = location.href;
    sjClearHighlights();
    sjUpdateBar('定位中…', false);

    // 1. 复用点击瞬间已预取的步号 Promise（或现场查询），并行等待路由和消息 DOM 就绪
    const stepPromise = pending.stepPromise || sjFetchMatchedStep(pending.query, pending.targetId, pending.snippet);

    const waitStart = Date.now();
    while (Date.now() - waitStart < 5000) {
      if (disposed || sjRunSeq !== seq) return;
      const curId = sjGetConvIdFromPath();
      const conv = document.querySelector('[data-testid="conversation-view"]');
      const msgCount = conv ? conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length : 0;
      const idOk = !pending.targetId || (curId && curId === pending.targetId);
      const fiberOk = !pending.targetId || Boolean(sjFindPaginationContext(pending.targetId));
      if (idOk && fiberOk && conv && msgCount > 0) break;
      await sjSleep(90);
    }

    if (disposed || sjRunSeq !== seq) return;
    const lockedConvId = sjGetConvIdFromPath();
    if (!lockedConvId || (pending.targetId && lockedConvId !== pending.targetId)) {
      sjCloseBar(false);
      return;
    }
    sjActiveConvId = lockedConvId;
    sjLastConvId = lockedConvId;
    sjLastHref = location.href;

    // 拿到后端精确 matchedStepIndex 与完整 snippet
    let rpcHit = null;
    try { rpcHit = await bounded(() => stepPromise, 3800, 'jump'); } catch (e) {}
    if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
      if (sjRunSeq === seq) sjCloseBar(false);
      return;
    }

    const bestSnippet = (rpcHit && rpcHit.snippet) || pending.snippet || '';
    const matchedStep = rpcHit && Number.isInteger(rpcHit.stepIndex) && rpcHit.stepIndex >= 0 ? rpcHit.stepIndex : null;
    if (matchedStep !== null) {
      sjJumpedStep = matchedStep;
    }

    let teleported = false;
    if (matchedStep !== null) {
      teleported = await sjTeleportToStep(matchedStep, seq, lockedConvId);
      if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
        if (sjRunSeq === seq) sjCloseBar(false);
        return;
      }
    } else {
      // 无精确步号时，先等官方切会话滚底动画落稳
      await sjSleep(240);
      if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
        if (sjRunSeq === seq) sjCloseBar(false);
        return;
      }
    }

    let matches = sjCollectMatches(pending.query, bestSnippet);
    if (matches.length === 0) {
      // 冷加载新会话切片时 DOM 可能分帧渲染，最多轮询 1200ms 见词即停
      const settleStart = Date.now();
      while (Date.now() - settleStart < 1200 && matches.length === 0) {
        await sjSleep(150);
        if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
          if (sjRunSeq === seq) sjCloseBar(false);
          return;
        }
        matches = sjCollectMatches(pending.query, bestSnippet);
      }
    }

    // 摘要只用于对精确命中排序。邻近的其他文字不能替代用户查询。
    if (matches.length === 0 && matchedStep !== null && !teleported) {
      await sjSleep(250);
      teleported = await sjTeleportToStep(matchedStep, seq, lockedConvId, 6);
      if (teleported) {
        matches = sjCollectMatches(pending.query, bestSnippet);
      }
    }

    if (matches.length === 0 && matchedStep !== null && teleported) {
      matches = sjCollectMatches(pending.query, bestSnippet);
      if (matches.length === 0) {
        const widened = await sjTeleportToStep(matchedStep, seq, lockedConvId, 28);
        if (widened) {
          matches = sjCollectMatches(pending.query, bestSnippet);
        }
      }
    }
    if (matches.length === 0 && matchedStep === null) {
      const deadline = Date.now() + 12000;
      let emptyStreak = 0;
      let batch = 0;
      while (matches.length === 0 && batch < 8 && Date.now() < deadline) {
        if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
          if (sjRunSeq === seq) sjCloseBar(false);
          return;
        }
        const conv = document.querySelector('[data-testid="conversation-view"]');
        if (!conv || sjHasNoMoreOlderBanner(conv)) break;
        batch += 1;
        sjUpdateBar('翻找更早消息 (第 ' + batch + ' 批)…', false);
        const stepRes = await sjTryLoadOlderBatch(seq, lockedConvId);
        if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
          if (sjRunSeq === seq) sjCloseBar(false);
          return;
        }
        matches = sjCollectMatches(pending.query, bestSnippet);
        if (matches.length > 0 || stepRes.noMore) break;
        if (stepRes.loaded) {
          emptyStreak = 0;
        } else {
          emptyStreak += 1;
          if (emptyStreak >= 2) break;
        }
      }
    }

    if (disposed || sjRunSeq !== seq || sjQuery !== pending.query || sjGetConvIdFromPath() !== lockedConvId) return;
    if (matches.length > 0) {
      sjMatches = matches;
      const bestIdx = sjPickBestIndex(matches);
      sjFocusMatch(bestIdx, true, true);
      if (pending.fromGlobalModal) {
        sjListExpanded = true;
        sjRenderMatchList();
      }
    } else if (teleported && matchedStep !== null) {
      // 严禁把折叠思考/工具块冒充成正文定位结果，诚实报告未确认正文命中
      sjUpdateBar('已到附近 (#' + matchedStep + ')，未确认正文命中', false);
      if (pending.fromGlobalModal) {
        sjListExpanded = true;
        sjRenderMatchList();
      }
    } else {
      sjUpdateBar('未在正文消息中找到该词', false);
      if (pending.fromGlobalModal) {
        sjListExpanded = true;
        sjRenderMatchList();
      } else {
        defer(() => {
          if (sjRunSeq === seq && sjQuery === pending.query && sjMatches.length === 0) {
            sjCloseBar(false);
          }
        }, 3200);
      }
    }
  }

  // ---- v2.1 多会话独立搜索弹窗（选中先跳对应会话，再保持侧栏展开继续本窗搜） ----
  const SJ_GLOBAL_BACKDROP_ID = 'ag-sj-global-backdrop';
  let sjGlobalScope = 'all';
  let sjGlobalResults = [];
  let sjGlobalActiveIdx = -1;
  let sjGlobalSeq = 0;
  let sjGlobalQuery = '';

  function sjCloseGlobalModal() {
    cancel(sjGlobalInputDebounce);
    sjGlobalInputDebounce = 0;
    stopRequests('global');
    const previous = returnFocus;
    returnFocus = null;
    sjGlobalSeq += 1;
    const bd = document.getElementById(SJ_GLOBAL_BACKDROP_ID);
    if (bd) bd.remove();
    if (!disposed && previous && previous.isConnected && previous.focus) previous.focus();
  }

  function sjNavigateToConversation(targetId) {
    if (!validId(targetId)) return false;
    const targetPath = '/c/' + targetId;
    const link = document.querySelector('a[href="' + targetPath + '"]');
    if (link && typeof link.click === 'function') {
      link.click();
      return true;
    }
    try {
      window.history.pushState({}, '', targetPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return true;
    } catch (e) {
      return false;
    }
  }

  function sjAppendHighlightedSnippet(parentEl, text, needle) {
    const clean = sjNormalizeText(sjStripMarkdown(text || ''));
    if (!clean) {
      parentEl.textContent = '暂无正文摘要，可跳转后在侧栏继续搜索';
      return;
    }
    const q = sjNormalizeText(needle).toLowerCase();
    const { lower, mapStart, mapEnd } = sjBuildLowercaseMap(clean);
    const first = q ? lower.indexOf(q) : -1;
    const start = first >= 0 ? Math.max(0, mapStart[first] - 36) : 0;
    const end = Math.min(clean.length, start + 180);
    let cursor = start;
    if (start > 0) parentEl.appendChild(document.createTextNode('…'));
    for (let i = first; i >= 0 && mapStart[i] < end; i = lower.indexOf(q, i + q.length)) {
      const a = mapStart[i], b = mapEnd[i + q.length - 1];
      if (b > end) break;
      if (a < cursor) continue;
      if (a > cursor) parentEl.appendChild(document.createTextNode(clean.slice(cursor, a)));
      const mark = document.createElement('mark');
      mark.textContent = clean.slice(a, b);
      parentEl.appendChild(mark);
      cursor = b;
    }
    if (cursor < end) parentEl.appendChild(document.createTextNode(clean.slice(cursor, end)));
    if (end < clean.length) parentEl.appendChild(document.createTextNode('…'));
  }

  function sjRenderGlobalResults(statusMsg) {
    const bd = document.getElementById(SJ_GLOBAL_BACKDROP_ID);
    if (!bd) return;
    const statusEl = bd.querySelector('.ag-sj-gm-status');
    const listEl = bd.querySelector('.ag-sj-gm-list');
    if (statusEl && typeof statusMsg === 'string') {
      statusEl.textContent = statusMsg;
    }
    if (!listEl) return;
    listEl.textContent = '';

    if (sjGlobalResults.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ag-sj-gm-empty';
      empty.textContent = statusMsg || '输入关键词开始检索';
      listEl.appendChild(empty);
      return;
    }

    const curConvId = sjGetConvIdFromPath();
    for (let i = 0; i < sjGlobalResults.length; i++) {
      const item = sjGlobalResults[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ag-sj-gm-item';
      btn.dataset.idx = String(i);
      btn.dataset.active = i === sjGlobalActiveIdx ? '1' : '0';

      const top = document.createElement('div');
      top.className = 'ag-sj-gm-top';

      const title = document.createElement('span');
      title.className = 'ag-sj-gm-title';
      title.textContent = item.title || ('会话 ' + item.targetId.slice(0, 8));
      top.appendChild(title);

      if (curConvId && item.targetId === curConvId) {
        const curTag = document.createElement('span');
        curTag.className = 'ag-sj-gm-tag';
        curTag.dataset.kind = 'current';
        curTag.textContent = '当前窗';
        top.appendChild(curTag);
      }
      if (item.isArchived) {
        const arcTag = document.createElement('span');
        arcTag.className = 'ag-sj-gm-tag';
        arcTag.dataset.kind = 'archived';
        arcTag.textContent = '归档';
        top.appendChild(arcTag);
      }
      if (item.isSideQuestion) {
        const sideTag = document.createElement('span');
        sideTag.className = 'ag-sj-gm-tag';
        sideTag.dataset.kind = 'side';
        sideTag.textContent = '侧问';
        top.appendChild(sideTag);
      }
      if (typeof item.stepIndex === 'number') {
        const stepTag = document.createElement('span');
        stepTag.className = 'ag-sj-gm-tag';
        stepTag.textContent = '#' + item.stepIndex;
        top.appendChild(stepTag);
      }

      const bodyRow = document.createElement('div');
      bodyRow.className = 'ag-sj-gm-body-row';

      const snip = document.createElement('div');
      snip.className = 'ag-sj-gm-snip';
      sjAppendHighlightedSnippet(snip, item.snippet, sjGlobalQuery);
      bodyRow.appendChild(snip);
      btn.appendChild(top);
      btn.appendChild(bodyRow);
      btn.addEventListener('click', () => sjSetGlobalActiveIdx(i, false));
      btn.addEventListener('dblclick', () => {
        if (sjGlobalResults[i] === item && !sjGlobalInputDebounce) sjSelectGlobalItem(item);
      });
      listEl.appendChild(btn);
    }
  }

  function sjSetGlobalActiveIdx(idx, scroll) {
    if (sjGlobalResults.length === 0) {
      sjGlobalActiveIdx = -1;
      return;
    }
    sjGlobalActiveIdx = ((idx % sjGlobalResults.length) + sjGlobalResults.length) % sjGlobalResults.length;
    const bd = document.getElementById(SJ_GLOBAL_BACKDROP_ID);
    if (!bd) return;
    const items = bd.querySelectorAll('.ag-sj-gm-item');
    for (let i = 0; i < items.length; i++) {
      const isAct = i === sjGlobalActiveIdx;
      items[i].dataset.active = isAct ? '1' : '0';
      if (isAct && scroll) {
        try { items[i].scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }
    }
  }

  function sjSelectGlobalItem(item) {
    if (!item || !item.targetId) return;
    const q = sjGlobalQuery;
    invalidateJump();
    sjCloseGlobalModal();
    const validStep = Number.isInteger(item.stepIndex) && item.stepIndex >= 0 ? item.stepIndex : null;
    const pending = {
      query: q,
      snippet: item.snippet || '',
      targetId: item.targetId,
      stepIndex: validStep,
      stepPromise:
        validStep !== null
          ? Promise.resolve({ stepIndex: validStep, snippet: item.snippet || '' })
          : sjFetchMatchedStep(q, item.targetId, item.snippet || ''),
      createdAt: Date.now(),
      fromGlobalModal: true
    };

    const curConvId = sjGetConvIdFromPath();
    if (curConvId && curConvId === item.targetId) {
      const bar = sjEnsureBar();
      const input = bar.querySelector('.ag-sj-input');
      if (input) input.value = q;
      sjListExpanded = true;
      sjExecutePendingJump(pending);
      return;
    }

    sjSchedulePending(pending);
    if (!sjNavigateToConversation(item.targetId)) {
      invalidateJump();
      sjUpdateBar('无法切换会话，请从侧栏打开后重试', false);
    }
  }

  function validId(value) {
    const match = String(value || '').match(SEARCH_JUMP_UUID_RE);
    return !!match && match[0] === value;
  }

  function sjBuildSidebarTitleMap() {
    const map = new Map();
    const links = document.querySelectorAll('a[href*="/c/"]');
    for (let i = 0; i < links.length; i++) {
      const a = links[i];
      const href = String(a.getAttribute('href') || '');
      const m = href.match(SEARCH_JUMP_UUID_RE);
      if (!m) continue;
      const cid = m[0].toLowerCase();
      const t = sjNormalizeText(a.getAttribute('aria-label') || a.getAttribute('title') || a.textContent || '');
      if (t) {
        map.set(cid, t);
      }
    }
    return map;
  }

  let returnFocus = null;
  let globalStatus = '';
  let globalBusy = false;
  async function sjRunGlobalSearch(rawQuery) {
    cancel(sjGlobalInputDebounce);
    sjGlobalInputDebounce = 0;
    stopRequests('global');
    const seq = ++sjGlobalSeq;
    const q = sjNormalizeText(rawQuery);
    sjGlobalQuery = q;
    sjGlobalResults = [];
    sjGlobalActiveIdx = -1;
    globalBusy = false;
    const report = message => {
      globalStatus = message;
      sjRenderGlobalResults(message);
    };
    if (!q) return report('输入关键词开始检索');
    const rpc = sjFindRpcClient();
    if (!rpc) return report('无法连接会话检索，请稍后重试');
    globalBusy = true;
    report('搜索中…');
    const scopes = sjGlobalScope === 'all' ? [false, true] : [sjGlobalScope === 'archived'];
    const batches = await Promise.allSettled(scopes.map(archived => bounded(async () => {
      const params = { query: q, limit: 150 };
      if (archived) params.filters = { archivedOnly: true };
      const response = await rpc.searchConversations(params);
      if (!response || !Array.isArray(response.results)) throw new Error('invalid response');
      return response.results;
    }, 6000, 'global')));
    if (disposed || seq !== sjGlobalSeq) return;
    globalBusy = false;
    const errors = batches.filter(x => x.status === 'rejected').length;
    if (errors) sjCachedRpc = null;
    if (errors === batches.length) return report('搜索失败，请检查连接后重试');
    const titles = sjBuildSidebarTitleMap();
    const byId = new Map();
    batches.forEach((batch, index) => {
      if (batch.status !== 'fulfilled') return;
      for (const r of batch.value) {
        if (!r) continue;
        const targetId = String(r.sideQuestionCascadeId || r.cascadeId || '').toLowerCase();
        if (!validId(targetId)) continue;
        const step = r.matchedStepIndex;
        const hit = {
          targetId, isArchived: scopes[index], isSideQuestion: !!r.sideQuestionCascadeId,
          title: sjNormalizeText(r.title || r.summary || r.conversationTitle || titles.get(targetId) || ''),
          snippet: String(r.snippet || r.matchedText || '').trim(),
          stepIndex: Number.isInteger(step) && step >= 0 ? step : null
        };
        const old = byId.get(targetId);
        if (!old) byId.set(targetId, hit);
        else {
          if (!old.title) old.title = hit.title;
          if (old.stepIndex === null && hit.stepIndex !== null) {
            old.stepIndex = hit.stepIndex;
            old.snippet = hit.snippet;
          }
          if (!old.snippet) old.snippet = hit.snippet;
        }
      }
    });
    sjGlobalResults = Array.from(byId.values());
    sjGlobalActiveIdx = sjGlobalResults.length ? 0 : -1;
    const count = sjGlobalResults.length;
    report((errors ? '部分搜索失败，可重试 · ' : '') + (count ? '命中 ' + count + ' 个会话' : '未找到匹配的会话'));
  }

  function sjOpenGlobalModal(initialQuery) {
    let bd = document.getElementById(SJ_GLOBAL_BACKDROP_ID);
    if (bd && bd.isConnected) {
      const existingInput = bd.querySelector('.ag-sj-gm-input');
      if (existingInput) {
        if (typeof initialQuery === 'string' && initialQuery.trim() && existingInput.value !== initialQuery.trim()) {
          existingInput.value = initialQuery.trim();
          sjRunGlobalSearch(existingInput.value);
        }
        existingInput.focus();
        existingInput.select();
      }
      return;
    }

    returnFocus = document.activeElement;
    bd = document.createElement('div');
    bd.id = SJ_GLOBAL_BACKDROP_ID;
    bd.setAttribute('data-ag-token-ui', '1');
    bd.setAttribute('data-find-ignore', '1');
    bd.addEventListener('click', (ev) => {
      if (ev.target === bd) sjCloseGlobalModal();
    });

    const modal = document.createElement('div');
    modal.id = 'ag-sj-global-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '跨会话搜索');

    const head = document.createElement('div');
    head.className = 'ag-sj-gm-head';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ag-sj-gm-input';
    input.placeholder = '跨会话搜关键词（不自动跳，选中后跳转并展开侧栏继续精搜）';
    input.value = sjNormalizeText(initialQuery || sjQuery || sjGlobalQuery || '');

    const triggerSearch = (immediate) => {
      sjGlobalSeq++;
      stopRequests('global');
      sjGlobalResults = [];
      sjGlobalActiveIdx = -1;
      globalBusy = false;
      sjRenderGlobalResults('搜索中…');
      if (sjGlobalInputDebounce) {
        cancel(sjGlobalInputDebounce);
        sjGlobalInputDebounce = 0;
      }
      if (immediate) {
        if (!disposed && bd.isConnected) sjRunGlobalSearch(input.value);
        return;
      }
      sjGlobalInputDebounce = defer(() => {
        sjGlobalInputDebounce = 0;
        if (!disposed && bd.isConnected) sjRunGlobalSearch(input.value);
      }, 220);
    };
    input.addEventListener('input', () => {
      if (input.dataset.composing === '1') return;
      triggerSearch(false);
    });
    input.addEventListener('compositionstart', () => {
      input.dataset.composing = '1';
      cancel(sjGlobalInputDebounce);
      sjGlobalInputDebounce = 0;
      sjGlobalSeq++;
      stopRequests('global');
      globalBusy = false;
    });
    input.addEventListener('compositionend', () => {
      input.dataset.composing = '0';
      triggerSearch(true);
    });
    modal.addEventListener('keydown', (ev) => {
      if (ev.isComposing) return;
      if (input.dataset.composing === '1') return;
      if (ev.key === 'Tab') {
        const focusable = Array.from(modal.querySelectorAll('input,button:not(:disabled)'));
        const pos = focusable.indexOf(document.activeElement);
        if (focusable.length && (pos < 0 || (ev.shiftKey ? pos === 0 : pos === focusable.length - 1))) {
          ev.preventDefault();
          focusable[ev.shiftKey ? focusable.length - 1 : 0].focus();
        }
        return;
      }
      const row = ev.target.closest && ev.target.closest('.ag-sj-gm-item');
      if (ev.target !== input && !row) return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        ev.stopPropagation();
        sjSetGlobalActiveIdx(sjGlobalActiveIdx + (ev.key === 'ArrowDown' ? 1 : -1), true);
        if (row) input.focus();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        if (sjGlobalInputDebounce || sjNormalizeText(input.value) !== sjGlobalQuery || (!globalBusy && !sjGlobalResults.length)) {
          sjRunGlobalSearch(input.value);
        } else if (!globalBusy) {
          sjSelectGlobalItem(sjGlobalResults[row ? Number(row.dataset.idx) : sjGlobalActiveIdx]);
        }
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ag-sj-gm-close';
    closeBtn.title = '关闭 (Esc)';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sjCloseGlobalModal();
    });

    head.appendChild(input);
    head.appendChild(closeBtn);

    const toolbar = document.createElement('div');
    toolbar.className = 'ag-sj-gm-toolbar';

    const scopeWrap = document.createElement('div');
    scopeWrap.className = 'ag-sj-filters';
    [
      { key: 'all', label: '全部' },
      { key: 'active', label: '活跃' },
      { key: 'archived', label: '归档' }
    ].forEach((opt) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ag-sj-chip';
      chip.dataset.scope = opt.key;
      chip.dataset.active = sjGlobalScope === opt.key ? '1' : '0';
      chip.textContent = opt.label;
      chip.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        sjGlobalScope = opt.key;
        scopeWrap.querySelectorAll('.ag-sj-chip').forEach((c) => {
          c.dataset.active = c.dataset.scope === sjGlobalScope ? '1' : '0';
        });
        if (input.value.trim()) sjRunGlobalSearch(input.value);
      });
      scopeWrap.appendChild(chip);
    });

    const statusEl = document.createElement('span');
    statusEl.className = 'ag-sj-gm-status';
    statusEl.textContent = '输入关键词开始跨会话检索';

    toolbar.appendChild(scopeWrap);
    toolbar.appendChild(statusEl);

    const listEl = document.createElement('div');
    listEl.className = 'ag-sj-gm-list';

    const foot = document.createElement('div');
    foot.className = 'ag-sj-gm-foot';
    foot.textContent = '↑↓ 或单击选择 · Enter 或双击跳转 · Esc 关闭';

    modal.appendChild(head);
    modal.appendChild(toolbar);
    modal.appendChild(listEl);
    modal.appendChild(foot);
    bd.appendChild(modal);
    document.body.appendChild(bd);

    if (input.value) {
      if (input.value === sjGlobalQuery && sjGlobalResults.length > 0) {
        sjRenderGlobalResults(globalStatus);
      } else {
        sjRunGlobalSearch(input.value);
      }
    } else {
      sjGlobalQuery = '';
      sjGlobalResults = [];
      sjGlobalActiveIdx = -1;
      sjRenderGlobalResults('输入关键词开始跨会话检索');
    }
    defer(() => {
      if (!bd.isConnected) return;
      input.focus();
      input.select();
    }, 0);
  }

  function sjReadFastPickQuery(fastpick) {
    if (!fastpick) return '';
    // 死锁官方搜索框 [data-testid="fastpick-input"]，绝不误读前置分类隐藏 input ("Conversations")
    const exactInput = fastpick.querySelector('[data-testid="fastpick-input"]');
    if (exactInput && typeof exactInput.value === 'string') {
      return sjNormalizeText(exactInput.value);
    }
    return '';
  }

  function sjExtractFastPickPayload(fastpick, itemEl) {
    if (!fastpick || !itemEl) return null;
    const query = sjReadFastPickQuery(fastpick);
    if (!query) return null;

    const itemIdAttr = itemEl.getAttribute('data-item-id') || '';
    if (/^fastpick-show-more:/i.test(itemIdAttr)) return null;
    const um = itemIdAttr.match(SEARCH_JUMP_UUID_RE);
    const targetId = um ? um[0].toLowerCase() : '';
    if (!targetId) return null;

    let snippet = '';
    const bdiEls = Array.from(itemEl.querySelectorAll('bdi[dir="ltr"]'));
    if (bdiEls.length > 0) {
      snippet = sjNormalizeText(bdiEls[bdiEls.length - 1].textContent || '');
    }

    return {
      query,
      snippet,
      targetId,
      createdAt: Date.now()
    };
  }

  function sjSchedulePending(payload) {
    if (!payload || !payload.query || !payload.targetId) return;
    if (disposed || !validId(payload.targetId)) return;
    cancel(sjLocalInputDebounce);
    sjLocalInputDebounce = 0;
    if (!payload.fromGlobalModal) invalidateJump();
    // 点击/回车瞬间立刻提前并行预取 matchedStepIndex，已有有效非负步号或预取 Promise 时绝不覆空
    if (!payload.stepPromise) {
      const presetStep =
        Number.isInteger(payload.stepIndex) && payload.stepIndex >= 0
          ? payload.stepIndex
          : Number.isInteger(payload.matchedStepIndex) && payload.matchedStepIndex >= 0
            ? payload.matchedStepIndex
            : null;
      payload.stepPromise =
        presetStep !== null
          ? Promise.resolve({ stepIndex: presetStep, snippet: payload.snippet || '' })
          : sjFetchMatchedStep(payload.query, payload.targetId, payload.snippet);
    }
    sjPending = payload;
    const prevHref = location.href;
    const prevConvId = sjGetConvIdFromPath();

    if (sjRouteTimer) {
      clearInterval(sjRouteTimer);
      sjRouteTimer = 0;
    }

    const startTs = Date.now();
    sjRouteTimer = setInterval(() => {
      if (disposed || !sjPending) {
        clearInterval(sjRouteTimer);
        sjRouteTimer = 0;
        return;
      }
      const fastpickOpen = !!document.querySelector('[data-testid="fastpick"]');
      const curConvId = sjGetConvIdFromPath();
      const targetMatched = curConvId && curConvId === sjPending.targetId;
      const routeChanged = location.href !== prevHref || (curConvId && curConvId !== prevConvId);
      const readyInTarget = targetMatched && (routeChanged || (!fastpickOpen && Date.now() - startTs >= 180));

      if (readyInTarget) {
        const p = sjPending;
        sjPending = null;
        // 同步更新全局路由基线，防止 sjRouteWatchTimer 随后误判为“手动切换其他会话”而自杀！
        sjLastHref = location.href;
        sjLastConvId = curConvId;
        sjActiveConvId = curConvId;
        clearInterval(sjRouteTimer);
        sjRouteTimer = 0;
        sjExecutePendingJump(p);
        return;
      }
      if (Date.now() - startTs > 4500) {
        sjPending = null;
        clearInterval(sjRouteTimer);
        sjRouteTimer = 0;
      }
    }, 80);
  }

  function onSjPointerDownCapture(ev) {
    if (disposed) return;
    if (typeof ev.button === 'number' && ev.button !== 0) return;
    const t = ev.target;
    if (!t || !t.closest) return;

    const fastpick = t.closest('[data-testid="fastpick"]');
    if (fastpick) {
      if (t.closest('input, textarea, [data-testid="fastpick-prefix-trigger"]')) return;
      const itemEl = t.closest('[data-item-id]');
      if (!itemEl || !fastpick.contains(itemEl)) return;
      const payload = sjExtractFastPickPayload(fastpick, itemEl);
      if (payload) sjSchedulePending(payload);
      return;
    }

    const row = t.closest('[data-testid="conversation-row-sidebar"], a[href*="/c/"]');
    if (row) {
      const sbContainer = row.closest('[data-testid="sidebar-split"] > div:first-child') || row.parentElement?.parentElement;
      const liveSbInput = sbContainer && sbContainer.querySelector('input:not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"])');
      const liveQ = liveSbInput && liveSbInput.offsetParent !== null ? sjNormalizeText(liveSbInput.value) : '';
      if (liveQ) {
        const href = row.getAttribute('href') || '';
        const um = href.match(SEARCH_JUMP_UUID_RE);
        if (um) {
          sjSchedulePending({
            query: liveQ,
            snippet: '',
            targetId: um[0].toLowerCase(),
            createdAt: Date.now()
          });
          return;
        }
      }
      if (sjPending || sjActiveConvId || document.getElementById(SEARCH_JUMP_BAR_ID)) {
        sjCloseBar(true);
      }
    }
  }

  function onSjKeyDownCapture(ev) {
    if (disposed || ev.isComposing) return;
    if (ev.key === 'Escape') {
      const globalBd = document.getElementById(SJ_GLOBAL_BACKDROP_ID);
      if (globalBd) {
        ev.preventDefault();
        ev.stopPropagation();
        sjCloseGlobalModal();
        return;
      }
      if (document.getElementById('ag-paste-preview-modal') || document.querySelector('#ag-translate-popover[data-visible="1"]') || document.querySelector('#ag-compact-ctx-tooltip[data-visible="1"]')) return;
      const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
      if (bar) {
        sjCloseBar(true);
      }
      return;
    }

    if ((ev.ctrlKey || ev.metaKey) && ev.altKey && !ev.shiftKey && !ev.isComposing && String(ev.key || '').toLowerCase() === 'f') {
      ev.preventDefault();
      ev.stopPropagation();
      if (document.getElementById(SJ_GLOBAL_BACKDROP_ID)) {
        sjCloseGlobalModal();
      } else {
        sjOpenGlobalModal(sjQuery);
      }
      return;
    }

    if (document.getElementById(SJ_GLOBAL_BACKDROP_ID) && !((ev.ctrlKey || ev.metaKey) && ev.shiftKey && String(ev.key).toLowerCase() === 'f')) return;
    const fastpick = document.querySelector('[data-testid="fastpick"]');
    if (fastpick && ev.key === 'Enter' && !ev.isComposing) {
      const highlighted = fastpick.querySelector('[data-item-id][data-highlighted]') || fastpick.querySelector('[data-item-id][aria-selected="true"]');
      const payload = sjExtractFastPickPayload(fastpick, highlighted);
      if (payload) sjSchedulePending(payload);
      return;
    }

    if (ev.key === 'F3' && document.getElementById(SEARCH_JUMP_BAR_ID) && sjMatches.length > 0) {
      ev.preventDefault();
      ev.stopPropagation();
      sjStepMatch(ev.shiftKey ? -1 : 1);
      return;
    }

    if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && !ev.altKey && !ev.isComposing && String(ev.key || '').toLowerCase() === 'f') {
      const existingBar = document.getElementById(SEARCH_JUMP_BAR_ID);
      if (existingBar && existingBar.isConnected && !document.getElementById(SJ_GLOBAL_BACKDROP_ID)) {
        ev.preventDefault();
        ev.stopPropagation();
        sjCloseBar(true);
        return;
      }
      const conv = document.querySelector('[data-testid="conversation-view"]');
      if (conv) {
        ev.preventDefault();
        ev.stopPropagation();
        if (document.getElementById(SJ_GLOBAL_BACKDROP_ID)) sjCloseGlobalModal();
        const bar = sjEnsureBar();
        const input = bar.querySelector('.ag-sj-input');
        if (input) {
          input.focus();
          input.select();
        }
      }
    }
  }

  function onSjWheelOrTouch() {
    sjUserScrolled = true;
  }

  const sjRouteWatchTimer = setInterval(() => {
    if (disposed) return;
    const curConvId = sjGetConvIdFromPath();
    if (location.href !== sjLastHref || curConvId !== sjLastConvId) {
      const convChanged = curConvId !== sjLastConvId;
      sjLastHref = location.href;
      sjLastConvId = curConvId;
      if (convChanged) {
        if (sjPending && (!curConvId || sjPending.targetId !== curConvId)) invalidateJump();
        if (!sjPending || (!curConvId || sjPending.targetId !== curConvId)) {
          if (sjActiveConvId && sjActiveConvId !== curConvId) {
            sjCloseBar(true);
          } else if (!sjPending && document.getElementById(SEARCH_JUMP_BAR_ID)) {
            sjCloseBar(true);
          }
        }
      }
    }
  }, 250);

  function onSjWindowResize() {
    const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (bar && bar.isConnected) {
      sjPositionBar(bar);
      sjRenderMatchList();
    }
  }

  document.addEventListener('pointerdown', onSjPointerDownCapture, true);
  document.addEventListener('keydown', onSjKeyDownCapture, true);
  window.addEventListener('wheel', onSjWheelOrTouch, { passive: true });
  window.addEventListener('touchstart', onSjWheelOrTouch, { passive: true });
  window.addEventListener('resize', onSjWindowResize, { passive: true });

  function cleanupAll() {
    if (disposed) return;
    disposed = true;
    document.removeEventListener('pointerdown', onSjPointerDownCapture, true);
    document.removeEventListener('keydown', onSjKeyDownCapture, true);
    window.removeEventListener('wheel', onSjWheelOrTouch);
    window.removeEventListener('touchstart', onSjWheelOrTouch);
    window.removeEventListener('resize', onSjWindowResize);
    if (sjLocalInputDebounce) {
      cancel(sjLocalInputDebounce);
      sjLocalInputDebounce = 0;
    }
    if (sjGlobalInputDebounce) {
      cancel(sjGlobalInputDebounce);
      sjGlobalInputDebounce = 0;
    }
    clearInterval(sjRouteWatchTimer);
    sjCloseGlobalModal();
    sjCloseBar(true);
    sjCachedRpc = null;
    for (const token of timeouts) clearTimeout(token);
    for (const id of frames) cancelAnimationFrame(id);
    timeouts.clear();
    frames.clear();
    if (window.__ag_search_jump_cleanup === cleanupAll) delete window.__ag_search_jump_cleanup;
  }
  window.__ag_search_jump_cleanup = cleanupAll;
  if (typeof ctx !== 'undefined' && ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(cleanupAll);
})();

    })(scoped);
    fn=window[cleanup];
    if(typeof fn!=='function')throw Error('Plugin failed to mount: '+id);
    window[cleanup]=dispose;
    if(owner==='theme')host.onCleanup(dispose);
  }catch(e){dispose();throw e}
})(typeof ctx==='object'&&ctx?ctx:null);
