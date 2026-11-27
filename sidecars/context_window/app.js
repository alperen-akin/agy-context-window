(() => {
  const POLL_MS = 2200;
  const HIDDEN_POLL_MS = 15000;
  const $ = (id) => document.getElementById(id);

  const params = new URLSearchParams(location.search);
  const initialView = params.get('view');
  const startTab = initialView === 'all' ? 'all' : 'detail';
  const state = {
    tab: startTab, // detail | all
    target: null,  // null = active AGY pane conversation; else { source: 'agy', id }
    lastKey: '',
    etag: '',
    data: null,
    agySessions: [],
    search: '',
    sort: 'recent',
    timer: null,
    tickCount: 0,
  };

  // ---------- Theme Sync ----------
  function syncScheme() {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;color:var(--background, #16181d)';
    document.documentElement.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    const nums = (c.match(/[\d.]+/g) || []).map(Number);
    if (nums.length < 3) return;
    const scale = c.startsWith('color(') ? 1 : 255;
    const [r, g, b] = nums.slice(0, 3).map((v) => v / scale);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const theme = lum < 0.5 ? 'dark' : 'light';
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
    }
  }
  syncScheme();
  new MutationObserver(syncScheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style'],
  });

  // ---------- Formatters ----------
  function fmtTokens(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2).replace(/\.00$/, '')}M`;
    if (abs >= 100_000) return `${Math.round(v / 1_000)}K`;
    if (abs >= 10_000) return `${(v / 1_000).toFixed(1)}K`;
    if (abs >= 1_000) return `${(v / 1_000).toFixed(2).replace(/0$/, '').replace(/\.$/, '')}K`;
    return String(Math.round(v));
  }

  function fmtDelta(n) {
    const v = Number(n) || 0;
    return `${v >= 0 ? '+' : ''}${fmtTokens(v)}`;
  }

  function fmtDuration(ms) {
    const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}dk`;
    const h = Math.floor(m / 60);
    return `${h}sa ${m % 60}dk`;
  }

  function fmtAgo(tsOrIso) {
    if (!tsOrIso) return '—';
    const ms = typeof tsOrIso === 'number' ? tsOrIso : Date.parse(tsOrIso);
    const diff = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (!Number.isFinite(diff)) return '—';
    if (diff < 5) return 'az önce';
    if (diff < 60) return `${diff}s önce`;
    if (diff < 3600) return `${Math.floor(diff / 60)}dk önce`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}sa önce`;
    return `${Math.floor(diff / 86400)}g önce`;
  }

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function getJson(path) {
    const f = window.sidecar?.fetch ? window.sidecar.fetch.bind(window.sidecar) : fetch;
    const res = await f(path, { method: 'GET' });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  }

  function hostConvId() {
    return window.sidecar?.conversationId || params.get('conversationId') || '';
  }

  function currentTarget() {
    if (state.target) return state.target;
    return { source: 'agy', id: hostConvId() };
  }

  // ---------- Tab Switching ----------
  function setTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    $('view-detail').classList.toggle('hidden', tab !== 'detail');
    $('view-list').classList.toggle('hidden', tab === 'detail');

    if (tab === 'all') {
      loadSessions();
    } else {
      pollDetail(true);
    }
  }

  // ---------- Detail Renderers ----------
  function renderChart(timeline, limit) {
    const wrap = $('chart-wrap');
    if (!timeline.length) {
      wrap.innerHTML = '<div class="muted" style="padding:28px 0;text-align:center">Veri bekleniyor…</div>';
      return;
    }

    const W = 320;
    const H = 88;
    const padX = 6;
    const padY = 8;
    const maxVal = Math.max(limit * 0.1, ...timeline.map((t) => t.total)) * 1.08;
    const stepX = timeline.length > 1 ? (W - padX * 2) / (timeline.length - 1) : 0;

    const pts = timeline.map((t, i) => {
      const x = timeline.length === 1 ? W / 2 : padX + i * stepX;
      const y = H - padY - (t.total / maxVal) * (H - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), t };
    });

    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
    const areaD = `${lineD} L${pts[pts.length - 1].x},${H - padY} L${pts[0].x},${H - padY} Z`;

    const dots = pts
      .map(
        (p, idx) =>
          `<circle class="chart-dot" cx="${p.x}" cy="${p.y}" r="${pts.length > 30 ? 2.2 : 3}" data-idx="${idx}"></circle>`,
      )
      .join('');

    wrap.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <line class="chart-grid" x1="${padX}" y1="${padY}" x2="${W - padX}" y2="${padY}" />
        <line class="chart-grid" x1="${padX}" y1="${H / 2}" x2="${W - padX}" y2="${H / 2}" />
        <line class="chart-grid" x1="${padX}" y1="${H - padY}" x2="${W - padX}" y2="${H - padY}" />
        <path class="chart-area" d="${areaD}" />
        <path class="chart-line" d="${lineD}" />
        ${dots}
      </svg>
    `;

    wrap.querySelectorAll('.chart-dot').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        const item = timeline[Number(el.dataset.idx)];
        if (!item) return;
        $('chart-hover').textContent = `Tur #${item.turnNumber} · ${fmtTokens(item.total)} (${fmtDelta(item.delta)})`;
      });
    });
  }

  function renderSpikes(spikes) {
    const el = $('spikes-list');
    if (!spikes.length) {
      el.innerHTML = '<div class="muted" style="font-size:11.5px">Henüz belirgin artış yok.</div>';
      return;
    }
    el.innerHTML = spikes
      .map((s) => {
        const extra = s.toolCount > 1 ? `<span class="spike-extra">+${s.toolCount - 1}</span>` : '';
        const hint = s.hint ? `<span class="spike-hint mono">${esc(s.hint)}</span>` : '';
        return `
          <div class="spike-row">
            <div class="spike-left">
              <span class="spike-step mono">#${s.stepIndex}</span>
              <span class="spike-tool mono">${esc(s.primaryTool)}</span>
              ${hint}
              ${extra}
            </div>
            <span class="spike-delta mono">${fmtDelta(s.delta)}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderLedger(timeline) {
    $('ledger-count').textContent = `(${timeline.length})`;
    const rows = [...timeline].reverse();
    $('ledger-body').innerHTML = rows
      .map((t) => {
        const deltaCls = t.delta > 0 ? 'delta-pos' : t.delta < 0 ? 'delta-neg' : 'muted';
        return `
          <tr>
            <td>#${t.stepIndex}</td>
            <td>${fmtTokens(t.total)}</td>
            <td>${fmtTokens(t.cached)}</td>
            <td>${fmtTokens(t.uncached)}</td>
            <td>${t.hitPct.toFixed(0)}%</td>
            <td class="${deltaCls}">${fmtDelta(t.delta)}</td>
            <td>${fmtTokens(t.out)}</td>
          </tr>
        `;
      })
      .join('');
  }

  function renderDetail(data) {
    const isForeign = Boolean(state.target);
    $('back-active-btn').classList.toggle('hidden', !isForeign || !hostConvId());

    if (!data || !data.found || !data.totals?.turns) {
      $('detail-title').textContent = 'Sohbet bekleniyor';
      $('dashboard').classList.add('hidden');
      $('empty-state').classList.remove('hidden');
      $('model-pill').textContent = 'Bekleniyor';
      $('subtitle-sep').classList.add('hidden');
      $('subtitle-pill').classList.add('hidden');
      $('updated-ago').textContent = '—';
      return;
    }

    $('empty-state').classList.add('hidden');
    $('dashboard').classList.remove('hidden');

    const { current, totals, contextLimit } = data;
    $('detail-title').textContent = data.title || data.conversationId;
    $('model-pill').textContent = data.modelLabel || '—';

    if (data.subtitle) {
      $('subtitle-sep').classList.remove('hidden');
      $('subtitle-pill').classList.remove('hidden');
      $('subtitle-pill').textContent = data.subtitle;
    } else {
      $('subtitle-sep').classList.add('hidden');
      $('subtitle-pill').classList.add('hidden');
    }

    $('updated-ago').textContent = fmtAgo(current.lastCreatedAt || data.mtime);

    const pctEl = $('usage-pct');
    pctEl.textContent = `${current.usagePct.toFixed(1)}%`;
    pctEl.classList.remove('warn', 'danger');
    const ringCachedEl = $('ring-cached');
    const ringUncachedEl = $('ring-uncached');
    ringCachedEl.classList.remove('warn', 'danger');
    if (current.usagePct >= 80) {
      pctEl.classList.add('danger');
      ringCachedEl.classList.add('danger');
    } else if (current.usagePct >= 60) {
      pctEl.classList.add('warn');
      ringCachedEl.classList.add('warn');
    }

    $('compact-badge').classList.toggle('hidden', current.usagePct < 75);

    $('usage-total').textContent = fmtTokens(current.total);
    $('usage-limit').textContent = fmtTokens(contextLimit);

    const cachedPct = contextLimit > 0 ? Math.min(100, (current.cached / contextLimit) * 100) : 0;
    const uncachedPct = contextLimit > 0 ? Math.min(100 - cachedPct, (current.uncached / contextLimit) * 100) : 0;
    const totalPct = Math.min(100, cachedPct + uncachedPct);

    const CIRC = 251.33;
    ringUncachedEl.style.strokeDashoffset = (CIRC * (1 - totalPct / 100)).toFixed(2);
    ringCachedEl.style.strokeDashoffset = (CIRC * (1 - cachedPct / 100)).toFixed(2);

    $('bar-cached').style.width = `${cachedPct.toFixed(2)}%`;
    $('bar-uncached').style.width = `${uncachedPct.toFixed(2)}%`;

    $('val-cached').textContent = fmtTokens(current.cached);
    $('val-uncached').textContent = fmtTokens(current.uncached);
    $('val-free').textContent = fmtTokens(current.free);

    $('kpi-hit').textContent = `${current.cacheHitPct.toFixed(1)}%`;
    $('kpi-out').textContent = fmtTokens(totals.outputTokens);
    $('kpi-turns').textContent = `${totals.turns} tur`;
    $('kpi-tools').textContent = `${totals.tools} araç · ${fmtDuration(totals.durationMs)}`;

    renderChart(data.timeline || [], contextLimit);
    renderSpikes(data.topSpikes || []);
    renderLedger(data.timeline || []);
  }

  // ---------- List View Renderer (Tümü) ----------
  function renderSessionList() {
    const rawList = state.agySessions;
    const q = state.search.trim().toLowerCase();

    let list = rawList.filter((s) => {
      if (!q) return true;
      return (
        String(s.title).toLowerCase().includes(q) ||
        String(s.subtitle).toLowerCase().includes(q) ||
        String(s.modelLabel).toLowerCase().includes(q) ||
        String(s.conversationId).toLowerCase().includes(q)
      );
    });

    if (state.sort === 'usage') {
      list = [...list].sort((a, b) => b.usagePct - a.usagePct || b.mtime - a.mtime);
    } else if (state.sort === 'tokens') {
      list = [...list].sort((a, b) => b.total - a.total || b.mtime - a.mtime);
    } else {
      list = [...list].sort((a, b) => b.mtime - a.mtime);
    }

    const highCount = list.filter((s) => s.usagePct >= 75).length;
    $('list-summary').textContent = `${list.length} oturum${highCount ? ` · ${highCount} tanesi %75+ dolu` : ''}`;

    const hostId = hostConvId();
    const wrap = $('sessions-list');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty"><p class="empty-title">Oturum bulunamadı</p><p class="empty-desc">Eşleşen sohbet yok.</p></div>';
      return;
    }

    const MINI_CIRC = 100.53; // 2 * PI * 16
    wrap.innerHTML = list
      .map((s) => {
        const pct = Math.min(100, Math.max(0, s.usagePct));
        const offset = (MINI_CIRC * (1 - pct / 100)).toFixed(2);
        const stroke = pct >= 80 ? 'var(--bad)' : pct >= 60 ? 'var(--warn)' : 'var(--ok)';
        const isCurrent = Boolean(hostId && s.conversationId === hostId);
        const sub = s.subtitle ? `<span>${esc(s.subtitle)}</span><span>·</span>` : '';
        return `
          <button type="button" class="session-card ${isCurrent ? 'is-current' : ''}" data-id="${esc(s.conversationId)}">
            <div class="mini-ring">
              <svg viewBox="0 0 40 40">
                <circle cx="20" cy="20" r="16" fill="none" stroke="var(--track)" stroke-width="4" />
                <circle cx="20" cy="20" r="16" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round"
                  stroke-dasharray="${MINI_CIRC}" stroke-dashoffset="${offset}" />
              </svg>
              <span class="mini-ring-pct mono">${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}%</span>
            </div>
            <div class="session-body">
              <div class="session-title">${isCurrent ? '● ' : ''}${esc(s.title)}</div>
              <div class="session-meta">
                ${sub}
                <span>${esc(s.modelLabel)}</span>
                <span>·</span>
                <span class="mono">${s.turns} tur</span>
                <span>·</span>
                <span class="mono">hit ${s.cacheHitPct.toFixed(0)}%</span>
              </div>
            </div>
            <div class="session-right">
              <div class="session-tok mono">${fmtTokens(s.total)} / ${fmtTokens(s.contextLimit)}</div>
              <div class="session-ago">${fmtAgo(s.lastCreatedAt || s.mtime)}</div>
            </div>
          </button>
        `;
      })
      .join('');

    wrap.querySelectorAll('.session-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.id;
        state.target = id === hostConvId() ? null : { source: 'agy', id };
        state.etag = '';
        setTab('detail');
      });
    });
  }

  // ---------- Network ----------
  async function loadSessions() {
    try {
      const res = await getJson('/api/sessions?source=agy');
      const list = res.sessions || [];
      state.agySessions = list;
      $('badge-all').textContent = list.length ? String(list.length) : '';
      if (state.tab === 'all') {
        renderSessionList();
      }
    } catch {
      // ignore transient error
    }
  }

  async function pollDetail(force = false) {
    const tgt = currentTarget();
    const key = `${tgt.source}:${tgt.id}`;
    if (key !== state.lastKey) {
      state.lastKey = key;
      state.etag = '';
    }
    const qs = new URLSearchParams({ source: tgt.source });
    if (tgt.id) qs.set('conversationId', tgt.id);
    if (!force && state.etag) qs.set('etag', state.etag);

    try {
      const data = await getJson(`/api/context?${qs.toString()}`);
      if (!data.unchanged) {
        state.data = data;
        state.etag = data.etag || '';
        renderDetail(data);
      } else if (state.data) {
        $('updated-ago').textContent = fmtAgo(state.data.current?.lastCreatedAt || state.data.mtime);
      }
    } catch {
      // keep previous UI
    }
  }

  async function tick() {
    if (state.tab === 'detail') {
      await pollDetail(false);
      state.tickCount = (state.tickCount + 1) % 5;
      if (state.tickCount === 0) {
        await loadSessions();
      }
    } else if (state.tab === 'all') {
      await loadSessions();
    }
    clearTimeout(state.timer);
    state.timer = setTimeout(tick, document.hidden ? HIDDEN_POLL_MS : POLL_MS);
  }

  // ---------- Events ----------
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  $('back-active-btn').addEventListener('click', () => {
    state.target = null;
    state.etag = '';
    pollDetail(true);
  });

  $('list-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderSessionList();
  });

  $('list-sort').addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderSessionList();
  });

  $('copy-btn').addEventListener('click', async () => {
    if (!state.data?.found) return;
    const d = state.data;
    const text = [
      `[Antigravity] ${d.title}`,
      `Context: ${d.current.usagePct.toFixed(1)}% (${fmtTokens(d.current.total)} / ${fmtTokens(d.contextLimit)})`,
      `Model: ${d.modelLabel}`,
      `Cache: ${fmtTokens(d.current.cached)} (${d.current.cacheHitPct.toFixed(1)}% hit) | Uncached: ${fmtTokens(d.current.uncached)} | Free: ${fmtTokens(d.current.free)}`,
      `Activity: ${d.totals.turns} turns, ${d.totals.tools} tools, ${fmtTokens(d.totals.outputTokens)} output tokens`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      const btn = $('copy-btn');
      btn.textContent = 'Kopyalandı!';
      setTimeout(() => { btn.textContent = '/context'; }, 1400);
    } catch {}
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });

  // Initial load: honor ?view=all when opened from left sidebar, else active detail
  setTab(state.tab);
  if (state.tab === 'detail') {
    loadSessions();
  }
  clearTimeout(state.timer);
  state.timer = setTimeout(tick, POLL_MS);
})();
