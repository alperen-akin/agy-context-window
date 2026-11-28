(() => {
  const POLL_MS = 2200;
  const HIDDEN_POLL_MS = 15000;
  const LANG_KEY = 'cw_lang';
  const THEME_KEY = 'cw_theme';
  const PRESET_KEY = 'cw_preset';
  const MOTION_KEY = 'cw_motion';
  const $ = (id) => document.getElementById(id);

  // ---------- i18n Dictionary (EN default / TR) ----------
  const I18N = {
    en: {
      navAria: 'View selection',
      tabActive: 'Active',
      tabAll: 'All',
      settingsTitle: 'Appearance & Settings',
      settingsBack: '← Back',
      settingsHeading: 'Appearance',
      presetSection: 'Style Preset',
      presetModernTag: 'Crisp dark & lime',
      presetMinimalTag: 'Mono Swiss grid',
      presetKawaiiTag: 'Pastel plum & pink',
      presetGoofyTag: 'Bold comic pop',
      settingTheme: 'Theme',
      settingMotion: 'Motion',
      settingLanguage: 'Language',
      themeAuto: 'Auto',
      themeDark: 'Dark',
      themeLight: 'Light',
      motionLively: 'Lively',
      motionOff: 'Off',
      liveTitle: 'Auto-refreshes live',
      liveLabel: 'Live',
      loading: 'Loading…',
      waitingTitle: 'Waiting for conversation',
      waitingModel: 'Waiting',
      backActive: 'Active',
      backActiveTitle: 'Return to active conversation',
      copyContext: '/context',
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
      breakdownAria: 'Token distribution',
      legendCached: 'Cached',
      legendUncached: 'Uncached',
      legendFree: 'Free',
      legendOutput: 'Output',
      legendThinking: 'Thinking',
      cacheSavedShort: (pct, tok) => `⚡ ${pct}% saved (${tok})`,
      compactionBadge: (n, tok) => `✂️ ${n} ${n === 1 ? 'compact' : 'compacts'} · -${tok}`,
      multiModelBadge: (n) => `${n} models`,
      kpiHitLabel: 'Cache Hit',
      kpiHitSub: 'last turn',
      kpiOutLabel: 'Output',
      kpiOutSub: 'total tokens',
      kpiActLabel: 'Activity',
      timelineTitle: 'Timeline',
      chartHoverHint: 'Hover or click a turn',
      chartWaiting: 'Waiting for data…',
      threshold85Label: '85%',
      inspectorTurn: (n, step) => `Turn #${n} · step #${step}`,
      inspectorPinned: 'Pinned',
      inspectorCompaction: '✂️ Compaction',
      inspectorUnpin: 'Clear',
      inspectorTotal: 'Total',
      inspectorCache: 'Cache',
      inspectorDelta: 'Delta',
      inspectorOut: 'Out',
      inspectorThink: 'Think',
      inspectorNoTools: 'No tool calls on this turn',
      spikesTitle: 'Spikes',
      toolImpactTitle: 'Tools',
      ledgerTitle: 'Turns',
      spikesSub: 'Top 5',
      toolImpactSub: 'Top 6',
      turnsSub: 'Chronological',
      spikesEmpty: 'No notable context spikes yet.',
      toolImpactEmpty: 'No attributed tool growth yet.',
      toolCallsCount: (n) => `${n} ${n === 1 ? 'call' : 'calls'}`,
      spikeExtraTitle: (n) => `+${n} more ${n === 1 ? 'tool' : 'tools'}`,
      colTotal: 'Total',
      colCache: 'Cache',
      colUncached: 'Uncached',
      colHit: 'Hit',
      colDelta: 'Delta',
      colOut: 'Out',
      ovConversations: 'Conversations',
      ovTotalTokens: 'Total Context',
      ovAvgCache: 'Avg Cache Hit',
      filterAll: 'All',
      filterHigh: '⚠️ 75%+',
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
      copyLines: (d, f) => {
        const lines = [
          `[Antigravity] ${d.title}`,
          `Context: ${d.current.usagePct.toFixed(1)}% (${f.tok(d.current.total)} / ${f.tok(d.contextLimit)})`,
          `Model: ${d.modelLabel}`,
          `Cache: ${f.tok(d.current.cached)} (${d.current.cacheHitPct.toFixed(1)}% hit) | Uncached: ${f.tok(d.current.uncached)} | Free: ${f.tok(d.current.free)}`,
          `Activity: ${d.totals.turns} turns, ${d.totals.tools} tools, ${f.tok(d.totals.outputTokens)} output tokens`,
        ];
        if (d.totals?.cacheSavingsPct > 0) {
          lines.push(`Cache Savings: ${d.totals.cacheSavingsPct.toFixed(1)}% (${f.tok(d.totals.totalCachedRead)} reused)`);
        }
        if (d.totals?.compactionCount > 0) {
          lines.push(`Compactions: ${d.totals.compactionCount} (-${f.tok(d.totals.totalFreedTokens)} freed)`);
        }
        return lines;
      },
    },
    tr: {
      navAria: 'Görünüm seçimi',
      tabActive: 'Aktif',
      tabAll: 'Tümü',
      settingsTitle: 'Görünüm ve Ayarlar',
      settingsBack: '← Geri',
      settingsHeading: 'Görünüm',
      presetSection: 'Stil Teması',
      presetModernTag: 'Keskin koyu ve yeşil',
      presetMinimalTag: 'Tek renk İsviçre',
      presetKawaiiTag: 'Pastel mürdüm ve pembe',
      presetGoofyTag: 'Cesur çizgi roman',
      settingTheme: 'Tema',
      settingMotion: 'Hareket',
      settingLanguage: 'Dil',
      themeAuto: 'Oto',
      themeDark: 'Koyu',
      themeLight: 'Açık',
      motionLively: 'Canlı',
      motionOff: 'Kapalı',
      liveTitle: 'Otomatik güncellenir',
      liveLabel: 'Canlı',
      loading: 'Yükleniyor…',
      waitingTitle: 'Sohbet bekleniyor',
      waitingModel: 'Bekleniyor',
      backActive: 'Aktif sohbet',
      backActiveTitle: 'Aktif sohbete dön',
      copyContext: '/context',
      copyContextTitle: 'Bağlam özetini kopyala',
      copied: 'Kopyalandı!',
      emptyTitle: 'Henüz bağlam verisi yok',
      emptyDesc: 'Bu sohbette bir model yanıtı oluştuğunda token kullanımı burada canlı görünecek.',
      copyCompact: '/compact kopyala',
      copyCompactTitle: '/compact komutunu kopyala',
      alertWarn: 'Yüksek bağlam kullanımı — /compact önerilir',
      alertCritical: 'Bağlam neredeyse dolu — şimdi /compact çalıştırın',
      ringAria: 'Bağlam doluluk halkası',
      ringFull: 'dolu',
      breakdownAria: 'Token dağılımı',
      legendCached: 'Önbellek',
      legendUncached: 'Önbelleksiz',
      legendFree: 'Boş alan',
      legendOutput: 'Çıktı',
      legendThinking: 'Düşünme',
      cacheSavedShort: (pct, tok) => `⚡ %${pct} tasarruf (${tok})`,
      compactionBadge: (n, tok) => `✂️ ${n} sıkıştırma · -${tok}`,
      multiModelBadge: (n) => `${n} model`,
      kpiHitLabel: 'Önbellek İsabeti',
      kpiHitSub: 'son tur',
      kpiOutLabel: 'Çıktı',
      kpiOutSub: 'toplam token',
      kpiActLabel: 'Aktivite',
      timelineTitle: 'Zaman Çizelgesi',
      chartHoverHint: 'Tur üzerine gel veya tıkla',
      chartWaiting: 'Veri bekleniyor…',
      threshold85Label: '%85',
      inspectorTurn: (n, step) => `Tur #${n} · adım #${step}`,
      inspectorPinned: 'Sabit',
      inspectorCompaction: '✂️ Sıkıştırma',
      inspectorUnpin: 'Temizle',
      inspectorTotal: 'Toplam',
      inspectorCache: 'Önbellek',
      inspectorDelta: 'Artış',
      inspectorOut: 'Çıktı',
      inspectorThink: 'Düşünme',
      inspectorNoTools: 'Bu turda araç çağrısı yok',
      spikesTitle: 'Sıçramalar',
      toolImpactTitle: 'Araçlar',
      ledgerTitle: 'Turlar',
      spikesSub: 'İlk 5',
      toolImpactSub: 'İlk 6',
      turnsSub: 'Kronolojik',
      spikesEmpty: 'Henüz belirgin artış yok.',
      toolImpactEmpty: 'Henüz araç bazlı büyüme verisi yok.',
      toolCallsCount: (n) => `${n} çağrı`,
      spikeExtraTitle: (n) => `+${n} ek araç`,
      colTotal: 'Toplam',
      colCache: 'Önbellek',
      colUncached: 'Önbelleksiz',
      colHit: 'İsabet',
      colDelta: 'Artış',
      colOut: 'Çıktı',
      ovConversations: 'Sohbet',
      ovTotalTokens: 'Toplam Bağlam',
      ovAvgCache: 'Ort. İsabet',
      filterAll: 'Tümü',
      filterHigh: '⚠️ %75+',
      searchPlaceholder: 'Sohbet veya model ara…',
      sortAria: 'Sıralama',
      sortRecent: 'Son aktif',
      sortUsage: 'Doluluk %',
      sortTokens: 'Token',
      noSessionsTitle: 'Sohbet bulunamadı',
      noSessionsDesc: 'Eşleşen sohbet yok.',
      turnWord: () => 'tur',
      toolWord: () => 'araç',
      turnHover: (num, total, delta) => `Tur #${num} · ${total} (${delta})`,
      runwayTurns: (n, avg) => `%85 eşiğine ~${n} tur · +${avg}/tur`,
      runwayReached: (avg) => (avg ? `%85 eşiği aşıldı · +${avg}/tur` : '%85 eşiği aşıldı'),
      runwayCalc: 'Kalan tur hesaplanıyor…',
      listSummary: (count, high) => `${count} sohbet${high ? ` · ${high} tanesi %75+ dolu` : ''}`,
      hitShort: (pct) => `isabet %${pct}`,
      justNow: 'az önce',
      agoSec: (n) => `${n}sn önce`,
      agoMin: (n) => `${n}dk önce`,
      agoHour: (n) => `${n}sa önce`,
      agoDay: (n) => `${n}g önce`,
      durSec: (n) => `${n}sn`,
      durMin: (n) => `${n}dk`,
      durHourMin: (h, m) => `${h}sa ${m}dk`,
      copyLines: (d, f) => {
        const lines = [
          `[Antigravity] ${d.title}`,
          `Bağlam: %${d.current.usagePct.toFixed(1)} (${f.tok(d.current.total)} / ${f.tok(d.contextLimit)})`,
          `Model: ${d.modelLabel}`,
          `Önbellek: ${f.tok(d.current.cached)} (%${d.current.cacheHitPct.toFixed(1)} isabet) | Önbelleksiz: ${f.tok(d.current.uncached)} | Boş alan: ${f.tok(d.current.free)}`,
          `Aktivite: ${d.totals.turns} tur, ${d.totals.tools} araç, ${f.tok(d.totals.outputTokens)} çıktı tokeni`,
        ];
        if (d.totals?.cacheSavingsPct > 0) {
          lines.push(`Önbellek Tasarrufu: %${d.totals.cacheSavingsPct.toFixed(1)} (${f.tok(d.totals.totalCachedRead)} yeniden kullanım)`);
        }
        if (d.totals?.compactionCount > 0) {
          lines.push(`Sıkıştırma: ${d.totals.compactionCount} (-${f.tok(d.totals.totalFreedTokens)} kazanıldı)`);
        }
        return lines;
      },
    },
  };

  function readSaved(key, allowed, fallback) {
    try {
      const saved = localStorage.getItem(key);
      if (allowed.includes(saved)) return saved;
    } catch {}
    return fallback;
  }

  function saveSetting(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {}
  }

  const params = new URLSearchParams(location.search);
  const initialView = params.get('view');
  const startTab = initialView === 'all' ? 'all' : 'detail';

  const state = {
    lang: readSaved(LANG_KEY, ['en', 'tr'], 'en'),
    themeMode: readSaved(THEME_KEY, ['auto', 'dark', 'light'], 'auto'),
    preset: readSaved(PRESET_KEY, ['modern', 'minimal', 'kawaii', 'goofy'], 'modern'),
    motion: readSaved(MOTION_KEY, ['lively', 'off'], 'lively'),
    settingsOpen: false,
    tab: startTab, // detail | all
    detailTab: 'spikes', // spikes | tools | turns
    pinnedTurn: null,
    listFilter: 'all', // all | high | family:<name>
    target: null, // null = active AGY pane conversation; else { source: 'agy', id }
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

  function applyAppearance() {
    document.documentElement.dataset.preset = state.preset;
    document.documentElement.dataset.motion = state.motion;

    document.querySelectorAll('.preset-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.preset === state.preset);
    });

    const syncGroup = (setting, val) => {
      const group = document.querySelector(`.seg-control[data-setting="${setting}"]`);
      if (!group) return;
      group.querySelectorAll('.seg-opt').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.val === val);
      });
    };

    syncGroup('theme', state.themeMode);
    syncGroup('motion', state.motion);
    syncGroup('lang', state.lang);
  }

  function updateDetailsSub() {
    const dict = t();
    const subMap = {
      spikes: dict.spikesSub,
      tools: dict.toolImpactSub,
      turns: dict.turnsSub,
    };
    $('details-sub').textContent = subMap[state.detailTab] || dict.spikesSub;
  }

  function applyStaticI18n() {
    const dict = t();
    document.documentElement.lang = state.lang;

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

    updateDetailsSub();
    applyAppearance();
  }

  function setLang(lang) {
    state.lang = lang === 'tr' ? 'tr' : 'en';
    saveSetting(LANG_KEY, state.lang);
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

  // ---------- Bulletproof Theme Sync (Auto / Dark / Light) ----------
  let colorCanvasCtx = null;

  function resolveColorToRgb(raw) {
    let s = String(raw || '').trim();
    if (!s || s === 'transparent' || s === 'none' || s === 'inherit') return null;

    if (/^\d+(?:\.\d+)?(?:deg|rad|turn)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%(?:\s*\/\s*[\d.%]+)?$/i.test(s)) {
      s = `hsl(${s})`;
    }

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

    const rgb = s.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*([\d.]+))?/i);
    if (rgb) {
      if (rgb[4] !== undefined && Number(rgb[4]) === 0) return null;
      return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
    }

    try {
      if (!colorCanvasCtx) {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        colorCanvasCtx = c.getContext('2d', { willReadFrequently: true });
      }
      if (colorCanvasCtx) {
        colorCanvasCtx.clearRect(0, 0, 1, 1);
        colorCanvasCtx.fillStyle = '#000000';
        colorCanvasCtx.fillStyle = s;
        const normalized = colorCanvasCtx.fillStyle;
        if (normalized && normalized !== s) {
          const parsedNorm = resolveColorToRgb(normalized);
          if (parsedNorm) return parsedNorm;
        }
        colorCanvasCtx.fillRect(0, 0, 1, 1);
        const px = colorCanvasCtx.getImageData(0, 0, 1, 1).data;
        if (px[3] > 0) return [px[0] / 255, px[1] / 255, px[2] / 255];
      }
    } catch {}

    return null;
  }

  function applyTheme(theme) {
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
    }
  }

  function detectHostTheme() {
    const targets = [document.documentElement, document.body].filter(Boolean);
    const varNames = ['--background', '--vscode-editor-background', '--color-background'];

    for (const el of targets) {
      const style = getComputedStyle(el);
      for (const name of varNames) {
        const val = style.getPropertyValue(name).trim();
        if (!val) continue;
        const rgb = resolveColorToRgb(val);
        if (rgb && rgb.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
          const [r, g, b] = rgb;
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          return lum < 0.5 ? 'dark' : 'light';
        }
      }
    }

    for (const el of targets) {
      const cls = el.classList;
      const schemeAttr = (el.getAttribute('data-color-scheme') || '').toLowerCase();
      if (cls.contains('vscode-light') || cls.contains('light') || schemeAttr === 'light') return 'light';
      if (cls.contains('vscode-dark') || cls.contains('dark') || schemeAttr === 'dark') return 'dark';
    }

    const prefersLight = Boolean(window.matchMedia?.('(prefers-color-scheme: light)').matches);
    return prefersLight ? 'light' : 'dark';
  }

  function syncScheme() {
    const forced = (params.get('theme') || '').toLowerCase();
    if (forced === 'light' || forced === 'dark') {
      applyTheme(forced);
      return;
    }

    if (state.themeMode === 'dark' || state.themeMode === 'light') {
      applyTheme(state.themeMode);
      return;
    }

    applyTheme(detectHostTheme());
  }

  syncScheme();
  applyAppearance();

  const schemeObserver = new MutationObserver(syncScheme);
  schemeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style', 'class', 'data-color-scheme'],
  });
  if (document.body) {
    schemeObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class', 'data-color-scheme'],
    });
  }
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

  // ---------- View & Tab Switching ----------
  function syncVisibleView() {
    $('view-settings').classList.toggle('hidden', !state.settingsOpen);
    $('view-detail').classList.toggle('hidden', state.settingsOpen || state.tab !== 'detail');
    $('view-list').classList.toggle('hidden', state.settingsOpen || state.tab !== 'all');
    const gear = $('settings-toggle');
    if (gear) {
      gear.classList.toggle('is-open', state.settingsOpen);
      gear.setAttribute('aria-expanded', String(state.settingsOpen));
    }
  }

  function setTab(tab) {
    state.tab = tab;
    state.settingsOpen = false;
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    syncVisibleView();

    if (tab === 'all') {
      loadSessions();
    } else {
      pollDetail(true);
    }
  }

  function setDetailTab(tab) {
    state.detailTab = tab === 'tools' || tab === 'turns' ? tab : 'spikes';
    document.querySelectorAll('.mini-tab').forEach((btn) => {
      const on = btn.dataset.detailTab === state.detailTab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    $('spikes-list').classList.toggle('hidden', state.detailTab !== 'spikes');
    $('tools-impact-list').classList.toggle('hidden', state.detailTab !== 'tools');
    $('ledger-panel').classList.toggle('hidden', state.detailTab !== 'turns');
    updateDetailsSub();
  }

  // ---------- Detail Renderers ----------
  function renderHeroBreakdown(data) {
    const dict = t();
    const { current, breakdown } = data;
    const barEl = $('breakdown-bar');
    const legendEl = $('hero-legend');

    if (breakdown && breakdown.total > 0) {
      const segs = [
        { label: dict.legendCached, value: breakdown.cached, pct: breakdown.cachedPct, cls: 'bd-cached' },
        { label: dict.legendUncached, value: breakdown.freshInput, pct: breakdown.freshInputPct, cls: 'bd-fresh' },
        { label: dict.legendOutput, value: breakdown.output, pct: breakdown.outputPct, cls: 'bd-output' },
        { label: dict.legendThinking, value: breakdown.thinking, pct: breakdown.thinkingPct, cls: 'bd-thinking' },
      ].filter((x) => x.value > 0);

      barEl.innerHTML = segs
        .map(
          (item) =>
            `<div class="breakdown-seg ${item.cls}" style="width:${item.pct.toFixed(2)}%" title="${esc(item.label)}: ${fmtTokens(item.value)} (${item.pct.toFixed(1)}%)"></div>`,
        )
        .join('');
    } else {
      const lim = data.contextLimit || 1;
      const cPct = Math.min(100, (current.cached / lim) * 100);
      const uPct = Math.min(100 - cPct, (current.uncached / lim) * 100);
      barEl.innerHTML = `
        <div class="breakdown-seg bd-cached" style="width:${cPct.toFixed(2)}%"></div>
        <div class="breakdown-seg bd-fresh" style="width:${uPct.toFixed(2)}%"></div>
      `;
    }

    const legendItems = [
      { cls: 'swatch-cached', label: dict.legendCached, value: fmtTokens(current.cached) },
      { cls: 'swatch-uncached', label: dict.legendUncached, value: fmtTokens(current.uncached) },
      { cls: 'swatch-free', label: dict.legendFree, value: fmtTokens(current.free) },
    ];
    if (current.lastOut > 0) {
      legendItems.push({ cls: 'swatch-output', label: dict.legendOutput, value: fmtTokens(current.lastOut) });
    }
    if (current.lastThinking > 0) {
      legendItems.push({ cls: 'swatch-thinking', label: dict.legendThinking, value: fmtTokens(current.lastThinking) });
    }

    legendEl.innerHTML = legendItems
      .map(
        (item) => `
          <div class="hero-leg-item">
            <span class="hero-leg-left"><i class="swatch ${item.cls}"></i><span class="hero-leg-label">${esc(item.label)}</span></span>
            <strong class="mono">${esc(item.value)}</strong>
          </div>
        `,
      )
      .join('');
  }

  function renderHeroBadges(data) {
    const wrap = $('hero-badges');
    const dict = t();
    const badges = [];

    if (data.totals?.compactionCount > 0) {
      badges.push(
        `<span class="hero-badge compact-pill">${esc(
          dict.compactionBadge(data.totals.compactionCount, fmtTokens(data.totals.totalFreedTokens)),
        )}</span>`,
      );
    }

    if (Array.isArray(data.modelsUsed) && data.modelsUsed.length > 1) {
      badges.push(`<span class="hero-badge">${esc(dict.multiModelBadge(data.modelsUsed.length))}</span>`);
    }

    if (!badges.length) {
      wrap.classList.add('hidden');
      wrap.innerHTML = '';
      return false;
    }

    wrap.classList.remove('hidden');
    wrap.innerHTML = badges.join('');
    return true;
  }

  function renderRunwayAndAlert(data) {
    const runway = data.runway;
    const banner = $('alert-banner');
    const footer = $('hero-footer');
    const runwayRow = $('runway-row');
    const dict = t();

    if (!runway) {
      banner.classList.add('hidden');
      runwayRow.classList.add('hidden');
      const hasBadges = renderHeroBadges(data);
      footer.classList.toggle('hidden', !hasBadges);
      return;
    }

    const level = runway.alertLevel || 'ok';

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

    renderHeroBadges(data);
    footer.classList.remove('hidden');
  }

  function renderTurnInspector(item, isPinned) {
    const box = $('turn-inspector');
    if (!item) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const dict = t();
    const toolsList = (item.causedBy?.length ? item.causedBy : item.tools) || [];
    const toolsHtml = toolsList.length
      ? `<div class="inspector-tools">${toolsList
          .map((x) => `<span class="inspector-tool-chip">${esc(x.name)}${x.hint ? ` · ${esc(x.hint)}` : ''}</span>`)
          .join('')}</div>`
      : `<div class="muted" style="font-size:11.5px">${esc(dict.inspectorNoTools)}</div>`;

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-title">
          <span class="mono">${esc(dict.inspectorTurn(item.turnNumber, item.stepIndex))}</span>
          ${item.isCompaction ? `<span class="inspector-badge">${esc(dict.inspectorCompaction)}</span>` : ''}
          ${isPinned ? `<span class="inspector-badge">${esc(dict.inspectorPinned)}</span>` : ''}
        </div>
        ${isPinned ? `<button type="button" class="inspector-close" id="inspector-unpin">${esc(dict.inspectorUnpin)}</button>` : ''}
      </div>
      <div class="inspector-stats mono">
        <span>${esc(dict.inspectorTotal)}: <strong>${fmtTokens(item.total)}</strong></span>
        <span>${esc(dict.inspectorDelta)}: <strong>${fmtDelta(item.delta)}</strong></span>
        <span>${esc(dict.inspectorCache)}: <strong>${item.hitPct.toFixed(0)}%</strong></span>
        <span>${esc(dict.inspectorOut)}: <strong>${fmtTokens(item.out)}</strong></span>
        ${item.thinking > 0 ? `<span>${esc(dict.inspectorThink)}: <strong>${fmtTokens(item.thinking)}</strong></span>` : ''}
      </div>
      ${toolsHtml}
    `;

    const unpinBtn = $('inspector-unpin');
    if (unpinBtn) {
      unpinBtn.addEventListener('click', () => {
        state.pinnedTurn = null;
        if (state.lastDetail) {
          renderChart(state.lastDetail.timeline || [], state.lastDetail.contextLimit);
        }
      });
    }
  }

  function buildSmoothPath(pts, minY, maxY) {
    if (!pts.length) return '';
    if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
    if (pts.length === 2) return `M${pts[0].x},${pts[0].y} L${pts[1].x},${pts[1].y}`;

    const clampY = (y) => Number(Math.max(minY, Math.min(maxY, y)).toFixed(1));
    let d = `M${pts[0].x},${pts[0].y}`;

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];

      const cp1x = Number((p1.x + (p2.x - p0.x) / 6).toFixed(1));
      const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
      const cp2x = Number((p2.x - (p3.x - p1.x) / 6).toFixed(1));
      const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

      d += ` C${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    return d;
  }

  function renderChart(timeline, limit) {
    const wrap = $('chart-wrap');
    const dict = t();

    if (!timeline.length) {
      $('chart-hover').textContent = dict.chartHoverHint;
      wrap.innerHTML = `<div class="chart-empty">${esc(dict.chartWaiting)}</div>`;
      renderTurnInspector(null, false);
      return;
    }

    if (state.pinnedTurn !== null && !timeline.some((x) => x.turnNumber === state.pinnedTurn)) {
      state.pinnedTurn = null;
    }

    const W = 320;
    const H = 90;
    const padX = 6;
    const padY = 8;
    const peakTotal = Math.max(...timeline.map((item) => item.total));
    const threshold85 = limit > 0 ? limit * 0.85 : 0;
    const showThreshold = threshold85 > 0 && peakTotal >= limit * 0.55;
    const maxVal = Math.max(limit * 0.1, peakTotal, showThreshold ? threshold85 : 0) * 1.08;
    const stepX = timeline.length > 1 ? (W - padX * 2) / (timeline.length - 1) : 0;

    const pts = timeline.map((item, i) => {
      const x = timeline.length === 1 ? W / 2 : padX + i * stepX;
      const y = H - padY - (item.total / maxVal) * (H - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), item };
    });

    const lineD = buildSmoothPath(pts, padY, H - padY);
    const areaD = `${lineD} L${pts[pts.length - 1].x},${H - padY} L${pts[0].x},${H - padY} Z`;

    let thresholdSvg = '';
    if (showThreshold) {
      const ty = Number((H - padY - (threshold85 / maxVal) * (H - padY * 2)).toFixed(1));
      thresholdSvg = `
        <line class="chart-threshold" x1="${padX}" y1="${ty}" x2="${W - padX}" y2="${ty}" />
        <text class="chart-threshold-label" x="${W - padX}" y="${Math.max(9, ty - 2)}" text-anchor="end">${esc(dict.threshold85Label)}</text>
      `;
    }

    const compactionLines = pts
      .filter((p) => p.item.isCompaction)
      .map((p) => `<line class="chart-compact-line" x1="${p.x}" y1="${padY}" x2="${p.x}" y2="${H - padY}" />`)
      .join('');

    const dots = pts
      .map((p, idx) => {
        const label = dict.turnHover(p.item.turnNumber, fmtTokens(p.item.total), fmtDelta(p.item.delta));
        const classes = ['chart-dot'];
        if (p.item.isCompaction) classes.push('is-compaction');
        if (idx === pts.length - 1) classes.push('is-latest');
        if (state.pinnedTurn === p.item.turnNumber) classes.push('is-selected');
        const r = p.item.isCompaction ? 3.8 : pts.length > 30 ? 2.4 : 3.1;
        return `<circle class="${classes.join(' ')}" cx="${p.x}" cy="${p.y}" r="${r}" data-idx="${idx}" tabindex="0" role="button" aria-label="${esc(label)}"></circle>`;
      })
      .join('');

    const yTop = fmtTokens(Math.round(maxVal));
    const yMid = fmtTokens(Math.round(maxVal / 2));
    const firstTurn = timeline[0].turnNumber;
    const lastTurn = timeline[timeline.length - 1].turnNumber;
    const xAxisHtml =
      timeline.length > 1
        ? `<div class="chart-x-axis" aria-hidden="true"><span>#${firstTurn}</span><span>#${lastTurn}</span></div>`
        : `<div class="chart-x-axis is-single" aria-hidden="true"><span>#${firstTurn}</span></div>`;

    wrap.innerHTML = `
      <div class="chart-layout">
        <div class="chart-y-axis" aria-hidden="true">
          <span>${esc(yTop)}</span>
          <span>${esc(yMid)}</span>
          <span>0</span>
        </div>
        <div class="chart-plot">
          <svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
            <defs>
              <linearGradient id="cw-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--cw-chart-accent)" stop-opacity="0.28" />
                <stop offset="100%" stop-color="var(--cw-chart-accent)" stop-opacity="0.01" />
              </linearGradient>
            </defs>
            <line class="chart-grid" x1="${padX}" y1="${padY}" x2="${W - padX}" y2="${padY}" />
            <line class="chart-grid" x1="${padX}" y1="${H / 2}" x2="${W - padX}" y2="${H / 2}" />
            <line class="chart-grid" x1="${padX}" y1="${H - padY}" x2="${W - padX}" y2="${H - padY}" />
            ${thresholdSvg}
            ${compactionLines}
            <path d="${areaD}" fill="url(#cw-area-grad)" />
            <path class="chart-line" d="${lineD}" />
            ${dots}
          </svg>
        </div>
        ${xAxisHtml}
      </div>
    `;

    const pinnedItem =
      state.pinnedTurn !== null ? timeline.find((x) => x.turnNumber === state.pinnedTurn) || null : null;

    const applyHeaderAndInspector = (item, pinned) => {
      if (item) {
        $('chart-hover').textContent = t().turnHover(item.turnNumber, fmtTokens(item.total), fmtDelta(item.delta));
        renderTurnInspector(item, pinned);
      } else {
        $('chart-hover').textContent = t().chartHoverHint;
        renderTurnInspector(null, false);
      }
    };

    applyHeaderAndInspector(pinnedItem, Boolean(pinnedItem));

    const resetHover = () => {
      const currentPinned =
        state.pinnedTurn !== null ? timeline.find((x) => x.turnNumber === state.pinnedTurn) || null : null;
      applyHeaderAndInspector(currentPinned, Boolean(currentPinned));
    };

    const showHover = (idx) => {
      const item = timeline[idx];
      if (!item) return;
      applyHeaderAndInspector(item, state.pinnedTurn === item.turnNumber);
    };

    const svgEl = wrap.querySelector('.chart-svg');
    if (svgEl) {
      svgEl.addEventListener('mouseleave', resetHover);
    }

    wrap.querySelectorAll('.chart-dot').forEach((el) => {
      const idx = Number(el.dataset.idx);
      const item = timeline[idx];
      el.addEventListener('mouseenter', () => showHover(idx));
      el.addEventListener('focus', () => showHover(idx));
      el.addEventListener('blur', resetHover);
      el.addEventListener('click', () => {
        if (!item) return;
        state.pinnedTurn = state.pinnedTurn === item.turnNumber ? null : item.turnNumber;
        renderChart(timeline, limit);
      });
    });
  }

  function renderSpikes(spikes) {
    const el = $('spikes-list');
    const dict = t();
    if (!spikes.length) {
      el.innerHTML = `<div class="spikes-empty">${esc(dict.spikesEmpty)}</div>`;
      return;
    }
    el.innerHTML = spikes
      .map((s) => {
        const extraCount = s.toolCount - 1;
        const extra =
          extraCount > 0
            ? `<span class="spike-extra" title="${esc(dict.spikeExtraTitle(extraCount))}">+${extraCount}</span>`
            : '';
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

  function renderToolImpact(toolImpact) {
    const el = $('tools-impact-list');
    const dict = t();
    if (!Array.isArray(toolImpact) || !toolImpact.length) {
      el.innerHTML = `<div class="spikes-empty">${esc(dict.toolImpactEmpty)}</div>`;
      return;
    }
    const maxTokens = Math.max(1, ...toolImpact.map((x) => x.tokens));
    el.innerHTML = toolImpact
      .map((item) => {
        const barW = Math.max(4, Math.round((item.tokens / maxTokens) * 100));
        return `
          <div class="tool-impact-row">
            <div class="tool-bar-fill" style="width:${barW}%"></div>
            <div class="tool-impact-left">
              <span class="tool-impact-name">${esc(item.tool)}</span>
              <span class="tool-impact-calls">${esc(dict.toolCallsCount(item.calls))}</span>
            </div>
            <div class="tool-impact-right">
              <span class="tool-impact-val">+${fmtTokens(item.tokens)}</span>
              <span class="tool-impact-pct mono">${item.pct.toFixed(0)}%</span>
            </div>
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
        const marker = row.isCompaction ? ' ✂️' : '';
        return `
          <tr>
            <td>#${row.stepIndex}${marker}</td>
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

    const titleEl = $('detail-title');
    if (!data || !data.found || !data.totals?.turns) {
      titleEl.textContent = dict.waitingTitle;
      $('dashboard').classList.add('hidden');
      $('empty-state').classList.remove('hidden');
      $('model-pill').textContent = dict.waitingModel;
      $('updated-ago').textContent = '—';
      return;
    }

    $('empty-state').classList.add('hidden');
    $('dashboard').classList.remove('hidden');

    const { current, totals, contextLimit } = data;
    const level = data.runway?.alertLevel || 'ok';
    titleEl.textContent = data.title || data.conversationId;
    $('model-pill').textContent = data.modelLabel || '—';
    $('updated-ago').textContent = fmtAgo(current.lastCreatedAt || data.mtime);

    const heroCard = $('hero-card');
    if (heroCard) heroCard.dataset.level = level;
    const ringWrap = $('ring-wrap');
    if (ringWrap) ringWrap.dataset.level = level;
    const timelineCard = $('timeline-card');
    if (timelineCard) timelineCard.dataset.level = level;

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

    // Liquid wave fill level inside r=34 circle (y=84 empty -> y=16 full)
    const liquidLevelEl = $('ring-liquid-level');
    if (liquidLevelEl) {
      const clamped = Math.max(0, Math.min(100, current.usagePct));
      const visualPct = clamped > 0 ? Math.max(8, clamped) : 0;
      const yPos = Number((84 - (visualPct / 100) * 68).toFixed(1));
      liquidLevelEl.setAttribute('transform', `translate(0, ${yPos})`);
    }

    renderHeroBreakdown(data);

    $('kpi-hit').textContent = `${current.cacheHitPct.toFixed(1)}%`;
    $('kpi-hit-sub').textContent =
      totals.totalCachedRead > 0 && totals.cacheSavingsPct > 0
        ? dict.cacheSavedShort(totals.cacheSavingsPct.toFixed(0), fmtTokens(totals.totalCachedRead))
        : dict.kpiHitSub;
    $('kpi-out').textContent = fmtTokens(totals.outputTokens);
    $('kpi-out-sub').textContent = dict.kpiOutSub;
    $('kpi-turns').textContent = `${totals.turns} ${dict.turnWord(totals.turns)}`;
    $('kpi-tools').textContent = `${totals.tools} ${dict.toolWord(totals.tools)} · ${fmtDuration(totals.durationMs)}`;

    renderRunwayAndAlert(data);
    renderChart(data.timeline || [], contextLimit);
    renderSpikes(data.topSpikes || []);
    renderToolImpact(data.toolImpact || []);
    renderLedger(data.timeline || []);
    setDetailTab(state.detailTab);
  }

  // ---------- List View Renderer (All) ----------
  function renderAllOverviewAndFilters(rawList) {
    const dict = t();
    const overviewEl = $('all-overview');
    const chipsEl = $('filter-chips');

    if (!rawList.length) {
      overviewEl.classList.add('hidden');
      chipsEl.classList.add('hidden');
      return;
    }

    const totalTok = rawList.reduce((acc, s) => acc + (s.total || 0), 0);
    const avgHit = rawList.reduce((acc, s) => acc + (s.cacheHitPct || 0), 0) / rawList.length;

    overviewEl.classList.remove('hidden');
    overviewEl.innerHTML = `
      <div class="overview-stat">
        <div class="overview-label">${esc(dict.ovConversations)}</div>
        <div class="overview-val mono">${rawList.length}</div>
      </div>
      <div class="overview-stat">
        <div class="overview-label">${esc(dict.ovTotalTokens)}</div>
        <div class="overview-val mono">${fmtTokens(totalTok)}</div>
      </div>
      <div class="overview-stat">
        <div class="overview-label">${esc(dict.ovAvgCache)}</div>
        <div class="overview-val mono ok-text">${avgHit.toFixed(0)}%</div>
      </div>
    `;

    const families = [...new Set(rawList.map((s) => s.modelFamily).filter((f) => f && f !== 'Other'))];
    const highCount = rawList.filter((s) => s.usagePct >= 75).length;

    const chips = [{ id: 'all', label: dict.filterAll }];
    if (highCount > 0) chips.push({ id: 'high', label: `${dict.filterHigh} (${highCount})` });
    for (const fam of families) {
      chips.push({ id: `family:${fam}`, label: fam });
    }

    if (!chips.some((c) => c.id === state.listFilter)) {
      state.listFilter = 'all';
    }

    chipsEl.classList.remove('hidden');
    chipsEl.innerHTML = chips
      .map(
        (c) =>
          `<button type="button" class="filter-chip ${state.listFilter === c.id ? 'active' : ''}" data-filter="${esc(c.id)}">${esc(c.label)}</button>`,
      )
      .join('');

    chipsEl.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.listFilter = btn.dataset.filter || 'all';
        renderSessionList();
      });
    });
  }

  function renderSessionList() {
    const dict = t();
    const rawList = state.agySessions;
    renderAllOverviewAndFilters(rawList);

    const q = state.search.trim().toLowerCase();

    let list = rawList.filter((s) => {
      if (state.listFilter === 'high' && s.usagePct < 75) return false;
      if (state.listFilter.startsWith('family:') && s.modelFamily !== state.listFilter.slice(7)) return false;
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
        const stroke = pct >= 90 ? 'var(--cw-bad)' : pct >= 75 ? 'var(--cw-warn)' : 'var(--cw-ok)';
        const isCurrent = Boolean(activeId && s.conversationId === activeId);
        return `
          <button type="button" class="session-card ${isCurrent ? 'is-current' : ''}" data-id="${esc(s.conversationId)}">
            <div class="mini-ring">
              <svg viewBox="0 0 40 40">
                <circle cx="20" cy="20" r="16" fill="none" stroke="var(--cw-track)" stroke-width="4" />
                <circle cx="20" cy="20" r="16" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round"
                  stroke-dasharray="${MINI_CIRC}" stroke-dashoffset="${offset}" />
              </svg>
              <span class="mini-ring-pct mono">${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}%</span>
            </div>
            <div class="session-body">
              <div class="session-title">${isCurrent ? '<span class="active-dot" aria-hidden="true"></span>' : ''}<span class="session-title-text">${esc(s.title)}</span></div>
              <div class="session-meta">
                <span>${esc(s.modelLabel)}</span>
                <span>·</span>
                <span class="tabular">${s.turns} ${esc(dict.turnWord(s.turns))}</span>
                <span>·</span>
                <span class="tabular">${esc(dict.hitShort(s.cacheHitPct.toFixed(0)))}</span>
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
        state.pinnedTurn = null;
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
      state.pinnedTurn = null;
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

  document.querySelectorAll('.mini-tab').forEach((btn) => {
    btn.addEventListener('click', () => setDetailTab(btn.dataset.detailTab));
  });

  $('settings-toggle').addEventListener('click', () => {
    state.settingsOpen = !state.settingsOpen;
    syncVisibleView();
  });

  $('settings-back').addEventListener('click', () => {
    state.settingsOpen = false;
    syncVisibleView();
  });

  document.querySelectorAll('.preset-card').forEach((card) => {
    card.addEventListener('click', () => {
      const val = card.dataset.preset;
      if (!['modern', 'minimal', 'kawaii', 'goofy'].includes(val)) return;
      state.preset = val;
      saveSetting(PRESET_KEY, val);
      applyAppearance();
    });
  });

  document.querySelectorAll('.seg-control').forEach((group) => {
    const setting = group.dataset.setting;
    group.querySelectorAll('.seg-opt').forEach((opt) => {
      opt.addEventListener('click', () => {
        const val = opt.dataset.val;
        if (setting === 'theme' && ['auto', 'dark', 'light'].includes(val)) {
          state.themeMode = val;
          saveSetting(THEME_KEY, val);
          applyAppearance();
          syncScheme();
        } else if (setting === 'motion' && ['lively', 'off'].includes(val)) {
          state.motion = val;
          saveSetting(MOTION_KEY, val);
          applyAppearance();
        } else if (setting === 'lang' && ['en', 'tr'].includes(val)) {
          setLang(val);
        }
      });
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.settingsOpen) {
      state.settingsOpen = false;
      syncVisibleView();
    }
  });

  $('back-active-btn').addEventListener('click', () => {
    state.target = null;
    state.pinnedTurn = null;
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
        btn.textContent = t().copyContext;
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
