/**
 * agy-search-jump — Antigravity 搜索对话直达定位扩展（独立版 v1.0.1）
 *
 * 原理：
 * 1. 监听 FastPick 搜索窗（[data-testid="fastpick-input"] + [data-item-id]）左键点击或回车选中的搜索项。
 * 2. 通过页面 React Fiber 读取内置 RPC 客户端并查询精确 matchedStepIndex 与命中摘要 snippet。
 * 3. 进入目标会话后直接驱动会话组件内置的 paginationRef.current.navigateTo(matchedStepIndex - 6)
 *    直达对应历史切片（千轮以上长对话零翻页、无上限），再居中滚动并用 CSS.highlights 双色高亮。
 * 4. 零第三方依赖，不依赖 theme-patch，亦兼容放入 theme-patch/user/ 挂载。
 */
(function () {
  if (typeof window.__ag_search_jump_cleanup === 'function') {
    try {
      window.__ag_search_jump_cleanup();
    } catch (e) {}
  }

  const SEARCH_JUMP_BAR_ID = 'ag-search-jump-bar';
  const SEARCH_JUMP_HL_ALL = 'ag-search-jump-all';
  const SEARCH_JUMP_HL_CUR = 'ag-search-jump-cur';
  const SEARCH_JUMP_PULSE_CLS = 'ag-search-jump-pulse';
  const SEARCH_JUMP_UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  let disposed = false;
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
  let sjLastConvId = (location.pathname.match(SEARCH_JUMP_UUID_RE) || [])[0] || '';
  let sjPulseEl = null;
  let sjPulseTimer = 0;
  let sjCachedRpc = null;

  function sjGetConvIdFromPath() {
    const m = String(location.pathname || '').match(SEARCH_JUMP_UUID_RE);
    return m ? m[0].toLowerCase() : '';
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
        if (pagRef && trajectorySlice) break;
      }
      f = f.return;
    }
    if (!pagRef) return null;
    const convId = trajectorySlice && trajectorySlice.conversationId ? String(trajectorySlice.conversationId).toLowerCase() : '';
    if (expectedConvId && convId && convId !== expectedConvId.toLowerCase()) {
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
    } else {
      endIndexExclusive = total;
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
    for (let i = 0; i < tries.length; i++) {
      try {
        const res = await rpc.searchConversations(tries[i]);
        const list = (res && res.results) || [];
        const hits = list.filter((r) => {
          const cid = String((r && r.cascadeId) || '').toLowerCase();
          const sid = String((r && r.sideQuestionCascadeId) || '').toLowerCase();
          return cid === tid || sid === tid;
        });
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
            stepIndex: typeof hit.matchedStepIndex === 'number' && hit.matchedStepIndex >= 0 ? hit.matchedStepIndex : null,
            snippet: typeof hit.snippet === 'string' ? hit.snippet : '',
            matchSource: Number(hit.matchSource || 0)
          };
        }
        if (i === 0 && list.length < 120) {
          continue;
        }
      } catch (e) {}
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
      clearTimeout(sjPulseTimer);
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

  function sjCloseBar(cancelPending) {
    if (cancelPending) {
      sjRunSeq += 1;
      sjPending = null;
      if (sjRouteTimer) {
        clearInterval(sjRouteTimer);
        sjRouteTimer = 0;
      }
    }
    sjMatches = [];
    sjActiveIdx = -1;
    sjQuery = '';
    sjActiveConvId = '';
    sjJumpedStep = null;
    sjClearHighlights();
    const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (bar) bar.remove();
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
        const rightPx = Math.max(18, Math.round(window.innerWidth - r.right + 18));
        const topPx = Math.max(50, Math.round(r.top + 12));
        bar.style.right = rightPx + 'px';
        bar.style.top = topPx + 'px';
        return;
      }
    }
    bar.style.right = '22px';
    bar.style.top = '52px';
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

    bar.appendChild(label);
    bar.appendChild(count);
    bar.appendChild(prevBtn);
    bar.appendChild(nextBtn);
    bar.appendChild(closeBtn);
    document.body.appendChild(bar);
    sjPositionBar(bar);
    return bar;
  }

  function sjUpdateBar(statusText, showNav) {
    const bar = sjEnsureBar();
    const label = bar.querySelector('.ag-sj-label');
    const count = bar.querySelector('.ag-sj-count');
    const navBtns = bar.querySelectorAll('.ag-sj-btn:not(.ag-sj-close)');
    const shortQ = sjQuery.length > 18 ? sjQuery.slice(0, 18) + '…' : sjQuery;
    if (label) label.textContent = shortQ ? '「' + shortQ + '」' : '搜索定位';
    if (count) count.textContent = statusText;
    navBtns.forEach((b) => {
      b.disabled = !showNav || sjMatches.length <= 1;
      b.style.display = showNav ? '' : 'none';
    });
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

  function sjBuildCrossNodeRange(container, needleLow) {
    try {
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      const segments = [];
      let combined = '';
      let tn;
      while ((tn = walker.nextNode())) {
        const val = tn.nodeValue || '';
        if (!val || sjIsHiddenNode(tn, container)) continue;
        const start = combined.length;
        combined += val;
        segments.push({ node: tn, start, end: combined.length });
      }
      const idx = combined.toLowerCase().indexOf(needleLow);
      if (idx === -1) return null;
      const endIdx = idx + needleLow.length;
      let startNode = null;
      let startOff = 0;
      let endNode = null;
      let endOff = 0;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (!startNode && idx >= seg.start && idx < seg.end) {
          startNode = seg.node;
          startOff = idx - seg.start;
        }
        if (endIdx > seg.start && endIdx <= seg.end) {
          endNode = seg.node;
          endOff = endIdx - seg.start;
          break;
        }
      }
      if (!startNode || !endNode) return null;
      const range = document.createRange();
      range.setStart(startNode, startOff);
      range.setEnd(endNode, endOff);
      const rect = range.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) return range;
    } catch (e) {}
    return null;
  }

  function sjCollectMatches(query, snippet, allowMultiTokenFallback) {
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return [];
    const msgRoots = Array.from(conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]'));
    const roots = msgRoots.length ? msgRoots : [conv];
    const cleanQ = sjNormalizeText(query);
    if (!cleanQ) return [];
    const exactNeedle = cleanQ.toLowerCase();

    function scanRootsForNeedle(needle, rootFilterFn) {
      const found = [];
      for (let rIdx = 0; rIdx < roots.length; rIdx++) {
        const root = roots[rIdx];
        if (!root || !root.isConnected || sjIsHiddenNode(root, conv)) continue;
        const rootText = root.textContent || '';
        const rootLow = rootText.toLowerCase();
        if (rootFilterFn && !rootFilterFn(rootLow)) continue;
        if (!rootLow.includes(needle)) continue;

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let tn;
        while ((tn = walker.nextNode())) {
          const val = tn.nodeValue || '';
          if (!val.trim() || sjIsHiddenNode(tn, root)) continue;
          const low = val.toLowerCase();
          let pos = 0;
          while ((pos = low.indexOf(needle, pos)) !== -1) {
            try {
              const range = document.createRange();
              range.setStart(tn, pos);
              range.setEnd(tn, pos + needle.length);
              const rect = range.getBoundingClientRect();
              if (rect.width > 0 || rect.height > 0) {
                const startCtx = Math.max(0, pos - 60);
                const localCtx = val.slice(startCtx, pos + needle.length + 60);
                const score = sjScoreWithSnippet(localCtx, snippet) + Math.round(sjScoreWithSnippet(rootText, snippet) * 0.35);
                found.push({
                  type: 'range',
                  range,
                  element: tn.parentElement || root,
                  msgRoot: root,
                  score
                });
              }
            } catch (e) {}
            pos += Math.max(1, needle.length);
          }
        }
      }
      return found;
    }

    let results = scanRootsForNeedle(exactNeedle, null);

    if (results.length === 0) {
      const blkSel = '[data-testid="planner-response-text"], [data-testid="user-message-content"], [data-testid="step-plan-chip"], p, li, pre, blockquote, h1, h2, h3, h4, h5, h6, tr, td, th, .ag-sent-paste-card';
      for (let rIdx = 0; rIdx < roots.length; rIdx++) {
        const root = roots[rIdx];
        if (!root || !root.isConnected || sjIsHiddenNode(root, conv)) continue;
        const normRoot = sjNormalizeText(root.textContent || '').toLowerCase();
        if (!normRoot.includes(exactNeedle)) continue;
        const blocks = Array.from(root.querySelectorAll(blkSel));
        let hitBlock = null;
        for (let b = 0; b < blocks.length; b++) {
          const blk = blocks[b];
          if (sjIsHiddenNode(blk, root)) continue;
          if (sjNormalizeText(blk.textContent || '').toLowerCase().includes(exactNeedle)) {
            hitBlock = blk;
            break;
          }
        }
        const targetEl = hitBlock || root;
        const crossRange = sjBuildCrossNodeRange(targetEl, exactNeedle);
        results.push({
          type: crossRange ? 'range' : 'element',
          range: crossRange,
          element: targetEl,
          msgRoot: root,
          score: sjScoreWithSnippet(targetEl.textContent || '', snippet) + Math.round(sjScoreWithSnippet(normRoot, snippet) * 0.35)
        });
      }
    }

    // 兼容 agy-paste-card 折叠的历史长文本气泡
    if (results.length === 0) {
      const hiddenSrcs = Array.from(conv.querySelectorAll('[data-ag-paste-src-hidden="1"]'));
      for (let h = 0; h < hiddenSrcs.length; h++) {
        const srcEl = hiddenSrcs[h];
        const rawTxt = srcEl.textContent || '';
        if (!rawTxt.toLowerCase().includes(exactNeedle)) continue;
        const bubble = srcEl.closest('[data-testid="user-message-bubble"], [data-testid="user-message"]') || srcEl.parentElement;
        const card = (bubble && bubble.querySelector('.ag-sent-paste-card')) || bubble;
        if (card) {
          results.push({
            type: 'element',
            range: null,
            element: card,
            msgRoot: card.closest('[data-testid="user-message"]') || card,
            score: sjScoreWithSnippet(rawTxt, snippet)
          });
        }
      }
    }

    if (results.length === 0 && allowMultiTokenFallback) {
      const tokens = exactNeedle.split(/\s+/).filter((t) => t.length >= 2);
      if (tokens.length > 1) {
        const longest = tokens.slice().sort((a, b) => b.length - a.length)[0];
        results = scanRootsForNeedle(longest, (rootLow) => tokens.every((tk) => rootLow.includes(tk)));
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
          if (sjMatches[i].range) allRanges.push(sjMatches[i].range);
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
      sjPulseTimer = setTimeout(() => {
        if (sjPulseEl) {
          try { sjPulseEl.classList.remove(SEARCH_JUMP_PULSE_CLS); } catch (e) {}
          sjPulseEl = null;
        }
        sjPulseTimer = 0;
      }, 2200);
    }
  }

  function sjScrollToMatch(match, smooth) {
    if (!match) return;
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
        setTimeout(() => {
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
    const sample = sjMatches[sjActiveIdx] || sjMatches[0];
    const detached = sample && ((sample.range && !sample.range.startContainer?.isConnected) || (sample.element && !sample.element.isConnected));
    if (detached && sjQuery) {
      const refreshed = sjCollectMatches(sjQuery, '', false);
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
    const btns = Array.from(conv.querySelectorAll('button'));
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (!b || b.disabled) continue;
      if (b.closest('#antigravity\\.agentSidePanelInputBox, [data-testid="agent-input-box"]')) continue;
      const txt = sjNormalizeText(b.textContent || '');
      if (!txt) continue;
      if (/no more older|没有更多/i.test(txt)) continue;
      if (/load older|load more|retry|加载更早|加载更多|更早消息|重试/i.test(txt)) {
        return b;
      }
    }
    return null;
  }

  function sjSleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
      stepIndex >= ctxInfo.startIndex &&
      (ctxInfo.endIndexExclusive === null || stepIndex < ctxInfo.endIndexExclusive);
    if (inCurrentSlice) {
      return true;
    }

    const targetStart = Math.max(0, stepIndex - offset);
    sjUpdateBar('跳转至 #' + stepIndex + '…', false);
    try {
      await ctxInfo.pagination.navigateTo(targetStart);
    } catch (e) {
      return false;
    }

    const startTs = Date.now();
    while (Date.now() - startTs < 5000) {
      if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) return false;
      const cur = sjFindPaginationContext(lockedConvId);
      if (
        cur &&
        typeof cur.startIndex === 'number' &&
        stepIndex >= cur.startIndex &&
        (cur.endIndexExclusive === null || stepIndex < cur.endIndexExclusive)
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

    const seq = ++sjRunSeq;
    sjQuery = pending.query;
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

    const stepPromise = pending.stepPromise || sjFetchMatchedStep(pending.query, pending.targetId, pending.snippet);

    const waitStart = Date.now();
    while (Date.now() - waitStart < 5000) {
      if (disposed || sjRunSeq !== seq) return;
      const curId = sjGetConvIdFromPath();
      const conv = document.querySelector('[data-testid="conversation-view"]');
      const msgCount = conv ? conv.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length : 0;
      const idOk = !pending.targetId || (curId && curId === pending.targetId);
      if (idOk && conv && msgCount > 0) break;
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

    const rpcHit = await Promise.race([stepPromise, sjSleep(3800).then(() => null)]);
    if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
      if (sjRunSeq === seq) sjCloseBar(false);
      return;
    }

    const bestSnippet = (rpcHit && rpcHit.snippet) || pending.snippet || '';
    const matchedStep = rpcHit && typeof rpcHit.stepIndex === 'number' ? rpcHit.stepIndex : null;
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
      await sjSleep(240);
      if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
        if (sjRunSeq === seq) sjCloseBar(false);
        return;
      }
    }

    let matches = sjCollectMatches(pending.query, bestSnippet, false);
    if (matches.length === 0) {
      const settleStart = Date.now();
      while (Date.now() - settleStart < 1200 && matches.length === 0) {
        await sjSleep(150);
        if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
          if (sjRunSeq === seq) sjCloseBar(false);
          return;
        }
        matches = sjCollectMatches(pending.query, bestSnippet, false);
      }
    }

    if (matches.length === 0 && matchedStep !== null && !teleported) {
      await sjSleep(250);
      teleported = await sjTeleportToStep(matchedStep, seq, lockedConvId, 6);
      if (teleported) {
        matches = sjCollectMatches(pending.query, bestSnippet, true);
      }
    }

    if (matches.length === 0 && matchedStep !== null && teleported) {
      matches = sjCollectMatches(pending.query, bestSnippet, true);
      if (matches.length === 0) {
        const widened = await sjTeleportToStep(matchedStep, seq, lockedConvId, 28);
        if (widened) {
          matches = sjCollectMatches(pending.query, bestSnippet, true);
        }
      }
      if (matches.length === 0 && bestSnippet) {
        const cleanSnip = sjStripMarkdown(bestSnippet);
        const segs = cleanSnip
          .split(/[\s,，。！？!?；;：:、|/()（）[\]{}"'“”‘’]+/)
          .filter((s) => s.length >= 6 && s.length <= 24)
          .sort((a, b) => b.length - a.length);
        if (segs.length > 0) {
          matches = sjCollectMatches(segs[0], bestSnippet, false);
        }
      }
    }

    if (matches.length === 0 && matchedStep === null) {
      let emptyStreak = 0;
      let batch = 0;
      while (matches.length === 0) {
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
        matches = sjCollectMatches(pending.query, bestSnippet, false);
        if (matches.length > 0 || stepRes.noMore) break;
        if (stepRes.loaded) {
          emptyStreak = 0;
        } else {
          emptyStreak += 1;
          if (emptyStreak >= 2) break;
        }
      }
    }

    if (disposed || sjRunSeq !== seq || sjGetConvIdFromPath() !== lockedConvId) {
      if (sjRunSeq === seq) sjCloseBar(false);
      return;
    }

    if (matches.length === 0) {
      matches = sjCollectMatches(pending.query, bestSnippet, true);
    }

    if (matches.length > 0) {
      sjMatches = matches;
      const bestIdx = sjPickBestIndex(matches);
      sjFocusMatch(bestIdx, true, true);
    } else if (teleported && matchedStep !== null) {
      const convNow = document.querySelector('[data-testid="conversation-view"]');
      const foldAnchor = convNow && convNow.querySelector('[data-testid="thinking-collapsible-trigger"], [data-testid="worked-for-collapsible"], [data-testid="agent-response"], [data-testid="user-message"]');
      if (foldAnchor) {
        sjScrollToMatch({ type: 'element', range: null, element: foldAnchor }, true);
      }
      sjUpdateBar('已定位至 #' + matchedStep + '（可能在折叠工具/思考块内）', false);
    } else {
      sjUpdateBar('未在正文消息中找到该词', false);
      setTimeout(() => {
        if (sjRunSeq === seq && sjMatches.length === 0) {
          sjCloseBar(false);
        }
      }, 3200);
    }
  }

  function sjReadFastPickQuery(fastpick) {
    if (!fastpick) return '';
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
    sjRunSeq += 1;
    payload.stepPromise = sjFetchMatchedStep(payload.query, payload.targetId, payload.snippet);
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
    if (ev.key === 'Escape') {
      const bar = document.getElementById(SEARCH_JUMP_BAR_ID);
      if (bar) {
        sjCloseBar(true);
      }
      return;
    }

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
    }
  }

  function onSjWheelOrTouch() {
    sjUserScrolled = true;
  }

  function onSjWindowResize() {
    const sjBar = document.getElementById(SEARCH_JUMP_BAR_ID);
    if (sjBar) sjPositionBar(sjBar);
  }

  const sjRouteWatchTimer = setInterval(() => {
    if (disposed) return;
    const curConvId = sjGetConvIdFromPath();
    if (location.href !== sjLastHref || curConvId !== sjLastConvId) {
      const convChanged = curConvId !== sjLastConvId;
      sjLastHref = location.href;
      sjLastConvId = curConvId;
      if (convChanged) {
        if (!sjPending || (curConvId && sjPending.targetId !== curConvId)) {
          if (sjActiveConvId && sjActiveConvId !== curConvId) {
            sjCloseBar(true);
          } else if (!sjPending && document.getElementById(SEARCH_JUMP_BAR_ID)) {
            sjCloseBar(true);
          }
        }
      }
    }
  }, 250);

  document.addEventListener('pointerdown', onSjPointerDownCapture, true);
  document.addEventListener('keydown', onSjKeyDownCapture, true);
  window.addEventListener('wheel', onSjWheelOrTouch, { passive: true });
  window.addEventListener('touchstart', onSjWheelOrTouch, { passive: true });
  window.addEventListener('resize', onSjWindowResize);

  function cleanupAll() {
    if (disposed) return;
    disposed = true;
    document.removeEventListener('pointerdown', onSjPointerDownCapture, true);
    document.removeEventListener('keydown', onSjKeyDownCapture, true);
    window.removeEventListener('wheel', onSjWheelOrTouch);
    window.removeEventListener('touchstart', onSjWheelOrTouch);
    window.removeEventListener('resize', onSjWindowResize);
    clearInterval(sjRouteWatchTimer);
    sjCloseBar(true);
    sjCachedRpc = null;
  }

  window.__ag_search_jump_cleanup = cleanupAll;

  if (typeof ctx !== 'undefined' && ctx && typeof ctx.onCleanup === 'function') {
    ctx.onCleanup(cleanupAll);
  }
})();
