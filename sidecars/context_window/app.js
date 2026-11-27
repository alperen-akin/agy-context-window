(() => {
  const POLL_MS = 2200;
  const HIDDEN_POLL_MS = 15000;
  const LANG_KEY = 'cw_lang';
  const $ = (id) => document.getElementById(id);

  // ---------- i18n Dictionary (EN default / TR) ----------
  const I18N = {
    en: {
      navAria: 'View selection',
      tabActive: 'Active',
      tabAll: 'All',
      langToggleTitle: 'Switch language (EN / TR)',
      liveTitle: 'Auto-refreshes live',
      liveLabel: 'Live',
      loading: 'Loading…',
      waitingTitle: 'Waiting for conversation',
      waitingModel: 'Waiting',
      backActive: 'Active',
      backActiveTitle: 'Return to active conversation',
      copyContextTitle: 'Copy context summary',
      copied: 'Copied!',
      emptyTitle: 'No context data yet',
      emptyDesc: 'Token usage will appear here live once this session receives a model response.',
      copyCompact: 'Copy /compact',
      copyCompactTitle: 'Copy /compact command',
      alertWarn: 'High context usage — consider running /compact',
      alertCritical: 'Context nearly full — run /compact now',
      ringAria: 'Context fill ring',
      ringFull: 'full',
      barAria: 'Cached and uncached distribution',
      legendCached: 'Cached',
      legendUncached: 'Uncached',
      legendFree: 'Free',
      kpiHitLabel: 'Cache Hit',
      kpiHitSub: 'last turn',
      kpiOutLabel: 'Output',
      kpiOutSub: 'total tokens',
      kpiActLabel: 'Activity',
      breakdownTitle: 'Token Breakdown',
      breakdownAria: 'Token breakdown',
      bdCached: 'Cached',
      bdFresh: 'New Input',
      bdOutput: 'Output',
      bdThinking: 'Thinking',
      timelineTitle: 'Timeline',
      chartHoverHint: 'Hover a turn',
      chartWaiting: 'Waiting for data…',
      spikesTitle: 'Top Spikes',
      spikesSub: '(Top 5)',
      spikesEmpty: 'No notable context spikes yet.',
      ledgerTitle: 'Turn Ledger',
      colTotal: 'Total',
      colCache: 'Cache',
      colUncached: 'Uncached',
      colHit: 'Hit',
      colDelta: 'Delta',
      colOut: 'Out',
      searchPlaceholder: 'Search conversations or models…',
      sortAria: 'Sort order',
      sortRecent: 'Most recent',
      sortUsage: 'Usage %',
      sortTokens: 'Tokens',
      noSessionsTitle: 'No conversations found',
      noSessionsDesc: 'No matching conversations.',
      turnWord: (n) => (n === 1 ? 'turn' : 'turns'),
      toolWord: (n) => (n === 1 ? 'tool' : 'tools'),
      turnHover: (num, total, delta) => `Turn #${num} · ${total} (${delta})`,
      runwayTurns: (n, avg) => `~${n} ${n === 1 ? 'turn' : 'turns'} to 85% · +${avg}/turn`,
      runwayReached: (avg) => (avg ? `85% threshold reached · +${avg}/turn` : '85% threshold reached'),
      runwayCalc: 'Calculating runway…',
      listSummary: (count, high) =>
        `${count} ${count === 1 ? 'conversation' : 'conversations'}${high ? ` · ${high} at 75%+` : ''}`,
      hitShort: (pct) => `hit ${pct}%`,
      justNow: 'just now',
      agoSec: (n) => `${n}s ago`,
      agoMin: (n) => `${n}m ago`,
      agoHour: (n) => `${n}h ago`,
      agoDay: (n) => `${n}d ago`,
      durSec: (n) => `${n}s`,
      durMin: (n) => `${n}m`,
      durHourMin: (h, m) => `${h}h ${m}m`,
      copyLines: (d, f) => [
        `[Antigravity] ${d.title}`,
        `Context: ${d.current.usagePct.toFixed(1)}% (${f.tok(d.current.total)} / ${f.tok(d.contextLimit)})`,
        `Model: ${d.modelLabel}`,
        `Cache: ${f.tok(d.current.cached)} (${d.current.cacheHitPct.toFixed(1)}% hit) | Uncached: ${f.tok(d.current.uncached)} | Free: ${f.tok(d.current.free)}`,
        `Activity: ${d.totals.turns} turns, ${d.totals.tools} tools, ${f.tok(d.totals.outputTokens)} output tokens`,
      ],
    },
    tr: {
      navAria: 'Görünüm seçimi',
      tabActive: 'Aktif',
      tabAll: 'Tümü',
      langToggleTitle: 'Dili değiştir (EN / TR)',
      liveTitle: 'Otomatik güncellenir',
      liveLabel: 'Canlı',
      loading: 'Yükleniyor…',
      waitingTitle: 'Sohbet bekleniyor',
      waitingModel: 'Bekleniyor',
      backActive: "Aktif'e dön",
      backActiveTitle: 'Açık sohbete dön',
      copyContextTitle: 'Bağlam özetini kopyala',
      copied: 'Kopyalandı!',
      emptyTitle: 'Henüz bağlam verisi yok',
      emptyDesc: 'Bu oturumda bir model yanıtı oluştuğunda token kullanımı burada canlı görünecek.',
      copyCompact: '/compact kopyala',
      copyCompactTitle: '/compact komutunu kopyala',
      alertWarn: 'Yüksek bağlam kullanımı — /compact önerilir',
      alertCritical: 'Bağlam neredeyse dolu — şimdi /compact çalıştırın',
      ringAria: 'Bağlam doluluk halkası',
      ringFull: 'dolu',
      barAria: 'Cache ve Uncached dağılımı',
      legendCached: 'Önbellek',
      legendUncached: 'Yeni Girdi',
      legendFree: 'Boş alan',
      kpiHitLabel: 'Cache Hit',
      kpiHitSub: 'son tur',
      kpiOutLabel: 'Çıktı',
      kpiOutSub: 'toplam token',
      kpiActLabel: 'Aktivite',
      breakdownTitle: 'Token Dağılımı',
      breakdownAria: 'Token dağılımı',
      bdCached: 'Önbellek',
      bdFresh: 'Yeni Girdi',
      bdOutput: 'Çıktı',
      bdThinking: 'Düşünme',
      timelineTitle: 'Zaman Çizelgesi',
      chartHoverHint: 'Tur üzerine gel',
      chartWaiting: 'Veri bekleniyor…',
      spikesTitle: 'En Büyük Sıçramalar',
      spikesSub: '(İlk 5)',
      spikesEmpty: 'Henüz belirgin artış yok.',
      ledgerTitle: 'Tur Dökümü',
      colTotal: 'Toplam',
      colCache: 'Önbellek',
      colUncached: 'Yeni',
      colHit: 'Hit',
      colDelta: 'Artış',
      colOut: 'Çıktı',
      searchPlaceholder: 'Sohbet veya model ara…',
      sortAria: 'Sıralama',
      sortRecent: 'Son aktif',
      sortUsage: 'Doluluk %',
      sortTokens: 'Token',
      noSessionsTitle: 'Oturum bulunamadı',
      noSessionsDesc: 'Eşleşen sohbet yok.',
      turnWord: () => 'tur',
      toolWord: () => 'araç',
      turnHover: (num, total, delta) => `Tur #${num} · ${total} (${delta})`,
      runwayTurns: (n, avg) => `%85 eşiğine ~${n} tur · +${avg}/tur`,
      runwayReached: (avg) => (avg ? `%85 eşiği aşıldı · +${avg}/tur` : '%85 eşiği aşıldı'),
      runwayCalc: 'Kalan tur hesaplanıyor…',
      listSummary: (count, high) => `${count} oturum${high ? ` · ${high} tanesi %75+ dolu` : ''}`,
      hitShort: (pct) => `hit %${pct}`,
      justNow: 'az önce',
      agoSec: (n) => `${n}s önce`,
      agoMin: (n) => `${n}dk önce`,
      agoHour: (n) => `${n}sa önce`,
      agoDay: (n) => `${n}g önce`,
      durSec: (n) => `${n}s`,
      durMin: (n) => `${n}dk`,
      durHourMin: (h, m) => `${h}sa ${m}dk`,
      copyLines: (d, f) => [
        `[Antigravity] ${d.title}`,
        `Bağlam: %${d.current.usagePct.toFixed(1)} (${f.tok(d.current.total)} / ${f.tok(d.contextLimit)})`,
        `Model: ${d.modelLabel}`,
        `Önbellek: ${f.tok(d.current.cached)} (%${d.current.cacheHitPct.toFixed(1)} hit) | Yeni: ${f.tok(d.current.uncached)} | Boş: ${f.tok(d.current.free)}`,
        `Aktivite: ${d.totals.turns} tur, ${d.totals.tools} araç, ${f.tok(d.totals.outputTokens)} çıktı token`,
      ],
    },
  };

  function readSavedLang() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'tr') return saved;
    } catch {}
    return 'en';
  }

  function saveLang(lang) {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {}
  }

  const params = new URLSearchParams(location.search);
  const initialView = params.get('view');
  const startTab = initialView === 'all' ? 'all' : 'detail';

  const state = {
    lang: readSavedLang(),
    tab: startTab, // detail | all
    target: null,  // null = active AGY pane conversation; else { source: 'agy', id }
    lastKey: '',
    etag: '',
    detailSeq: 0,
    lastDetail: null,
    fallbackConvId: '',
    agySessions: [],
    search: '',
    sort: 'recent',
    timer: null,
    tickCount: 0,
  };

  const t = () => I18N[state.lang] || I18N.en;

  function applyStaticI18n() {
    const dict = t();
    document.documentElement.lang = state.lang;
    $('lang-toggle').textContent = state.lang.toUpperCase();

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (typeof dict[key] === 'string') el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.dataset.i18nPlaceholder;
      if (typeof dict[key] === 'string') el.setAttribute('placeholder', dict[key]);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.dataset.i18nTitle;
      if (typeof dict[key] === 'string') el.setAttribute('title', dict[key]);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.dataset.i18nAria;
      if (typeof dict[key] === 'string') el.setAttribute('aria-label', dict[key]);
    });
  }

  function setLang(lang) {
    state.lang = lang === 'tr' ? 'tr' : 'en';
    saveLang(state.lang);
    applyStaticI18n();
    if (state.lastDetail) {
      renderDetail(state.lastDetail);
    } else if (!$('empty-state').classList.contains('hidden')) {
      $('detail-title').textContent = t().waitingTitle;
      $('model-pill').textContent = t().waitingModel;
    }
    if (state.tab === 'all' || state.agySessions.length) {
      renderSessionList();
    }
  }

  // ---------- Theme Sync ----------
  function parseRgbColor(raw) {
    const s = String(raw || '').trim();
    const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
      const h = hex[1];
      if (h.length === 3) {
        return [
          parseInt(h[0] + h[0], 16) / 255,
          parseInt(h[1] + h[1], 16) / 255,
          parseInt(h[2] + h[2], 16) / 255,
        ];
      }
      return [
        parseInt(h.slice(0, 2), 16) / 255,
        parseInt(h.slice(2, 4), 16) / 255,
        parseInt(h.slice(4, 6), 16) / 255,
      ];
    }
    const rgb = s.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)/i);
    if (rgb) {
      return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
    }
    return null;
  }

  function applyTheme(theme) {
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
    }
  }

  function syncScheme() {
    const forced = (params.get('theme') || '').toLowerCase();
    if (forced === 'light' || forced === 'dark') {
      applyTheme(forced);
      return;
    }

    const hostBg = getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
    if (hostBg) {
      let rgb = parseRgbColor(hostBg);
      if (!rgb) {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;color:var(--background)';
        document.documentElement.appendChild(probe);
        const computed = getComputedStyle(probe).color;
        probe.remove();
        rgb = parseRgbColor(computed);
      }
      if (rgb && rgb.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
        const [r, g, b] = rgb;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        applyTheme(lum < 0.5 ? 'dark' : 'light');
        return;
      }
    }

    const prefersLight = Boolean(window.matchMedia?.('(prefers-color-scheme: light)').matches);
    applyTheme(prefersLight ? 'light' : 'dark');
  }
  syncScheme();
  new MutationObserver(syncScheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style'],
  });
  try {
    window.matchMedia?.('(prefers-color-scheme: light)')?.addEventListener?.('change', syncScheme);
  } catch {}

  // ---------- Formatters ----------
  function fmtTokens(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    if (abs >= 1_000_000) {
      const decimals = abs >= 10_000_000 ? 1 : 2;
      return `${(v / 1_000_000).toFixed(decimals).replace(/\.?0+$/, '')}M`;
    }
    if (abs >= 100_000) return `${Math.round(v / 1_000)}K`;
    if (abs >= 10_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    if (abs >= 1_000) return `${(v / 1_000).toFixed(2).replace(/\.?0+$/, '')}K`;
    return String(Math.round(v));
  }

  function fmtDelta(n) {
    const v = Number(n) || 0;
    return `${v >= 0 ? '+' : ''}${fmtTokens(v)}`;
  }

  function fmtDuration(ms) {
    const dict = t();
    const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (s < 60) return dict.durSec(s);
    const m = Math.floor(s / 60);
    if (m < 60) return dict.durMin(m);
    const h = Math.floor(m / 60);
    return dict.durHourMin(h, m % 60);
  }

  function fmtAgo(tsOrIso) {
    if (!tsOrIso) return '—';
    const dict = t();
    const ms = typeof tsOrIso === 'number' ? tsOrIso : Date.parse(tsOrIso);
    const diff = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (!Number.isFinite(diff)) return '—';
    if (diff < 5) return dict.justNow;
    if (diff < 60) return dict.agoSec(diff);
    if (diff < 3600) return dict.agoMin(Math.floor(diff / 60));
    if (diff < 86400) return dict.agoHour(Math.floor(diff / 3600));
    return dict.agoDay(Math.floor(diff / 86400));
  }

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function getJson(path) {
    const f = window.sidecar?.fetch ? window.sidecar.fetch.bind(window.sidecar) : fetch;
    const res = await f(path, { method: 'GET' });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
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
  function renderBreakdown(breakdown) {
    const card = $('breakdown-card');
    if (!breakdown || !breakdown.total) {
      card.classList.add('hidden');
      return;
    }
    const dict = t();
    card.classList.remove('hidden');
    $('breakdown-total').textContent = fmtTokens(breakdown.total);

    const items = [
      { key: 'cached', label: dict.bdCached, value: breakdown.cached, pct: breakdown.cachedPct, cls: 'bd-cached' },
      { key: 'freshInput', label: dict.bdFresh, value: breakdown.freshInput, pct: breakdown.freshInputPct, cls: 'bd-fresh' },
      { key: 'output', label: dict.bdOutput, value: breakdown.output, pct: breakdown.outputPct, cls: 'bd-output' },
      { key: 'thinking', label: dict.bdThinking, value: breakdown.thinking, pct: breakdown.thinkingPct, cls: 'bd-thinking' },
    ].filter((item) => item.value > 0);

    $('breakdown-bar').innerHTML = items
      .map(
        (item) =>
          `<div class="breakdown-seg ${item.cls}" style="width:${item.pct.toFixed(2)}%" title="${esc(item.label)}: ${fmtTokens(item.value)} (${item.pct.toFixed(1)}%)"></div>`,
      )
      .join('');

    $('breakdown-legend').innerHTML = items
      .map(
        (item) => `
          <div class="bd-chip">
            <span class="bd-left"><i class="swatch ${item.cls}"></i><span>${esc(item.label)}</span></span>
            <span class="bd-val mono">${fmtTokens(item.value)} <span class="muted">${item.pct.toFixed(0)}%</span></span>
          </div>
        `,
      )
      .join('');
  }

  function renderRunwayAndAlert(runway) {
    const banner = $('alert-banner');
    const runwayRow = $('runway-row');
    const dict = t();

    if (!runway) {
      banner.classList.add('hidden');
      runwayRow.classList.add('hidden');
      return;
    }

    const level = runway.alertLevel || 'ok';

    // Threshold alert banner (warn at 75%+, critical at 90%+)
    banner.classList.remove('alert-warn', 'alert-critical');
    if (level === 'critical') {
      banner.classList.remove('hidden');
      banner.classList.add('alert-critical');
      $('alert-message').textContent = dict.alertCritical;
    } else if (level === 'warn') {
      banner.classList.remove('hidden');
      banner.classList.add('alert-warn');
      $('alert-message').textContent = dict.alertWarn;
    } else {
      banner.classList.add('hidden');
    }

    // Runway indicator inside Hero Card
    const dot = $('runway-dot');
    const txt = $('runway-text');
    dot.className = `runway-dot level-${level}`;
    runwayRow.classList.remove('hidden');

    if (runway.turnsTo85 === 0) {
      const avg = runway.avgDeltaPerTurn > 0 ? fmtTokens(runway.avgDeltaPerTurn) : '';
      txt.textContent = dict.runwayReached(avg);
    } else if (typeof runway.turnsTo85 === 'number') {
      txt.textContent = dict.runwayTurns(runway.turnsTo85, fmtTokens(runway.avgDeltaPerTurn));
    } else {
      txt.textContent = dict.runwayCalc;
    }
  }

  function renderChart(timeline, limit) {
    const wrap = $('chart-wrap');
    const dict = t();
    $('chart-hover').textContent = dict.chartHoverHint;

    if (!timeline.length) {
      wrap.innerHTML = `<div class="muted" style="padding:28px 0;text-align:center">${esc(dict.chartWaiting)}</div>`;
      return;
    }

    const W = 320;
    const H = 88;
    const padX = 6;
    const padY = 8;
    const maxVal = Math.max(limit * 0.1, ...timeline.map((item) => item.total)) * 1.08;
    const stepX = timeline.length > 1 ? (W - padX * 2) / (timeline.length - 1) : 0;

    const pts = timeline.map((item, i) => {
      const x = timeline.length === 1 ? W / 2 : padX + i * stepX;
      const y = H - padY - (item.total / maxVal) * (H - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), item };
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
        $('chart-hover').textContent = t().turnHover(item.turnNumber, fmtTokens(item.total), fmtDelta(item.delta));
      });
    });
  }

  function renderSpikes(spikes) {
    const el = $('spikes-list');
    if (!spikes.length) {
      el.innerHTML = `<div class="muted" style="font-size:11.5px">${esc(t().spikesEmpty)}</div>`;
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
      .map((row) => {
        const deltaCls = row.delta > 0 ? 'delta-pos' : row.delta < 0 ? 'delta-neg' : 'muted';
        return `
          <tr>
            <td>#${row.stepIndex}</td>
            <td>${fmtTokens(row.total)}</td>
            <td>${fmtTokens(row.cached)}</td>
            <td>${fmtTokens(row.uncached)}</td>
            <td>${row.hitPct.toFixed(0)}%</td>
            <td class="${deltaCls}">${fmtDelta(row.delta)}</td>
            <td>${fmtTokens(row.out)}</td>
          </tr>
        `;
      })
      .join('');
  }

  function renderDetail(data) {
    const dict = t();
    const isForeign = Boolean(state.target);
    const canGoBack = Boolean(hostConvId() || state.fallbackConvId);
    $('back-active-btn').classList.toggle('hidden', !isForeign || !canGoBack);

    if (!data || !data.found || !data.totals?.turns) {
      $('detail-title').textContent = dict.waitingTitle;
      $('dashboard').classList.add('hidden');
      $('empty-state').classList.remove('hidden');
      $('model-pill').textContent = dict.waitingModel;
      $('updated-ago').textContent = '—';
      return;
    }

    $('empty-state').classList.add('hidden');
    $('dashboard').classList.remove('hidden');

    const { current, totals, contextLimit } = data;
    $('detail-title').textContent = data.title || data.conversationId;
    $('model-pill').textContent = data.modelLabel || '—';
    $('updated-ago').textContent = fmtAgo(current.lastCreatedAt || data.mtime);

    const pctEl = $('usage-pct');
    pctEl.textContent = `${current.usagePct.toFixed(1)}%`;
    pctEl.classList.remove('warn', 'danger');
    const ringCachedEl = $('ring-cached');
    const ringUncachedEl = $('ring-uncached');
    ringCachedEl.classList.remove('warn', 'danger');
    if (current.usagePct >= 90) {
      pctEl.classList.add('danger');
      ringCachedEl.classList.add('danger');
    } else if (current.usagePct >= 75) {
      pctEl.classList.add('warn');
      ringCachedEl.classList.add('warn');
    }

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
    $('kpi-turns').textContent = `${totals.turns} ${dict.turnWord(totals.turns)}`;
    $('kpi-tools').textContent = `${totals.tools} ${dict.toolWord(totals.tools)} · ${fmtDuration(totals.durationMs)}`;

    renderRunwayAndAlert(data.runway);
    renderBreakdown(data.breakdown);
    renderChart(data.timeline || [], contextLimit);
    renderSpikes(data.topSpikes || []);
    renderLedger(data.timeline || []);
  }

  // ---------- List View Renderer (All) ----------
  function renderSessionList() {
    const dict = t();
    const rawList = state.agySessions;
    const q = state.search.trim().toLowerCase();

    let list = rawList.filter((s) => {
      if (!q) return true;
      return (
        String(s.title).toLowerCase().includes(q) ||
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
    $('list-summary').textContent = dict.listSummary(list.length, highCount);

    const hostId = hostConvId();
    const activeId =
      hostId ||
      (state.lastDetail?.isFallbackLatest ? state.lastDetail.conversationId : '') ||
      state.fallbackConvId ||
      '';

    const wrap = $('sessions-list');
    if (!list.length) {
      wrap.innerHTML = `<div class="empty"><p class="empty-title">${esc(dict.noSessionsTitle)}</p><p class="empty-desc">${esc(dict.noSessionsDesc)}</p></div>`;
      return;
    }

    const MINI_CIRC = 100.53; // 2 * PI * 16
    wrap.innerHTML = list
      .map((s) => {
        const pct = Math.min(100, Math.max(0, s.usagePct));
        const offset = (MINI_CIRC * (1 - pct / 100)).toFixed(2);
        const stroke = pct >= 90 ? 'var(--bad)' : pct >= 75 ? 'var(--warn)' : 'var(--ok)';
        const isCurrent = Boolean(activeId && s.conversationId === activeId);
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
                <span>${esc(s.modelLabel)}</span>
                <span>·</span>
                <span class="mono">${s.turns} ${esc(dict.turnWord(s.turns))}</span>
                <span>·</span>
                <span class="mono">${esc(dict.hitShort(s.cacheHitPct.toFixed(0)))}</span>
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
        const primaryId = hostConvId() || state.fallbackConvId;
        state.target = id === primaryId ? null : { source: 'agy', id };
        state.etag = '';
        state.detailSeq += 1;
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
      if (!hostConvId() && !state.fallbackConvId && list.length) {
        state.fallbackConvId = list[0].conversationId;
      }
      $('badge-all').textContent = list.length ? String(list.length) : '';
      if (state.tab === 'all') {
        renderSessionList();
      }
    } catch {
      // ignore transient error
    }
  }

  async function pollDetail(force = false) {
    const reqSeq = ++state.detailSeq;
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
      if (reqSeq !== state.detailSeq) return;

      if (data.isFallbackLatest && data.conversationId) {
        state.fallbackConvId = data.conversationId;
      }

      if (!data.unchanged) {
        state.lastDetail = data;
        state.etag = data.etag || '';
        renderDetail(data);
      } else if (state.lastDetail) {
        $('updated-ago').textContent = fmtAgo(state.lastDetail.current?.lastCreatedAt || state.lastDetail.mtime);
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

  $('lang-toggle').addEventListener('click', () => {
    setLang(state.lang === 'en' ? 'tr' : 'en');
  });

  $('back-active-btn').addEventListener('click', () => {
    state.target = null;
    state.etag = '';
    state.lastKey = '';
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
    if (!state.lastDetail?.found) return;
    const text = t().copyLines(state.lastDetail, { tok: fmtTokens }).join('\n');
    try {
      await copyToClipboard(text);
      const btn = $('copy-btn');
      btn.textContent = t().copied;
      setTimeout(() => {
        btn.textContent = '/context';
      }, 1400);
    } catch {}
  });

  $('copy-compact-btn').addEventListener('click', async () => {
    try {
      await copyToClipboard('/compact');
      const btn = $('copy-compact-btn');
      btn.textContent = t().copied;
      setTimeout(() => {
        btn.textContent = t().copyCompact;
      }, 1400);
    } catch {}
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });

  // Initial load: apply language, honor ?view=all when opened from sidebar, else active detail
  applyStaticI18n();
  setTab(state.tab);
  if (state.tab === 'detail') {
    loadSessions();
  }
  clearTimeout(state.timer);
  state.timer = setTimeout(tick, POLL_MS);
})();
