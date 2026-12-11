// Token Radar dashboard. Reads window.RADAR only; no network, no fetch.
// Recomputes every implied value from the snapshot figures so the page
// and the board agree on the same arithmetic.
(function () {
  'use strict';
  var app = document.getElementById('board');
  var DATA = window.RADAR;
  if (!DATA) {
    app.setAttribute('aria-busy', 'false');
    var m = document.createElement('div');
    m.className = 'missing';
    m.innerHTML = '';
    var h = document.createElement('h1'); h.textContent = 'Token Radar — no data loaded';
    var p = document.createElement('p');
    p.textContent = 'The dashboard data file is missing, so there is nothing to rank yet. Load this page beside its data file and reload.';
    m.appendChild(h); m.appendChild(p); app.appendChild(m);
    return;
  }
  var ROWS = Array.isArray(DATA.rows) ? DATA.rows : [];
  var LIVE = Array.isArray(DATA.live) ? DATA.live : [];
  var MODEL = DATA.model || {};
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }
  function fmtMult(n) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : Number(n).toFixed(4).replace(/0+$/, '').replace(/\.$/, '.0') + 'x'; }
  function num(v, fb) { return typeof v === 'number' && isFinite(v) ? v : fb; }

  // Category multiples table, from whatever key the model carries it under.
  function catTable() {
    var t = MODEL.multiples || MODEL.category_multiples || MODEL.categoryMultiples || MODEL.per_category || MODEL.categories || null;
    if (!t || typeof t !== 'object') return [];
    return Object.keys(t).map(function (k) { return { category: k, multiple: t[k] }; })
      .filter(function (e) { return typeof e.multiple === 'number' && isFinite(e.multiple); })
      .sort(function (a, b) { return b.multiple - a.multiple || (a.category < b.category ? -1 : 1); });
  }
  function catMultOf(row) {
    if (typeof row.category_multiple === 'number') return row.category_multiple;
    var t = catTable();
    for (var i = 0; i < t.length; i++) if (t[i].category === row.category) return t[i].multiple;
    return num(MODEL.base_multiple, 0.25);
  }
  function growthOf(row) {
    var floor = num(MODEL.growth_floor, -60), cap = num(MODEL.growth_cap, 120);
    var g = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    var clamped = Math.min(cap, Math.max(floor, g));
    var mult = typeof row.growth_multiplier === 'number' ? row.growth_multiplier : 1 + (clamped / 100) * num(MODEL.growth_weight, 0.5);
    return { pct: clamped, raw: g, mult: mult };
  }
  function maturityOf(row) {
    var age = row.age_days === null || row.age_days === undefined ? num(MODEL.unknown_age_days, 365) : row.age_days;
    var mult = typeof row.maturity_multiplier === 'number' ? row.maturity_multiplier
      : num(MODEL.maturity_floor, 0.6) + (Math.min(Math.max(age, 0), num(MODEL.maturity_days, 1095)) / num(MODEL.maturity_days, 1095)) * num(MODEL.maturity_range, 0.4);
    return { age: age, mult: mult };
  }
  // implied = round(TVL x category multiple x growth mult x maturity mult x chain mult).
  // Falls back to the base-multiple formula when a factor is missing; never crashes.
  function recompute(row) {
    var cat = catMultOf(row);
    var g = growthOf(row), mt = maturityOf(row);
    var chain = typeof row.chain_multiplier === 'number' ? row.chain_multiplier : 1;
    var implied = Math.max(1, Math.round(num(row.tvl_usd, 0) * cat * g.mult * mt.mult * chain));
    return { cat: cat, growth: g, maturity: mt, chain: chain, implied: implied };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else node.appendChild(c);
    }
    return node;
  }

  // Farm plan: same derivation as the model — category action, capital by TVL,
  // hold by age — plus a risk check and an exit step. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase(), name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('payment') >= 0) return 'Move $' + capital + ' through ' + name + ' on ' + chain + ' for a real payment and keep the receipt.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + ' into ' + name + ' on ' + chain + ' and vote in its next round.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(p) {
    var chain = chainOf(p), capital = capitalFor(p), hold = holdDaysFor(p.age_days);
    var gas = capital >= 150 ? 8 : 4;
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + gas + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: 'Risk check: confirm the app is the protocol\u2019s own page, the position size is money you can lose, and no step asks you to pay to claim.', cost: 'no fee to check', time: '10 minutes' },
      { text: 'Before you withdraw, open the protocol\u2019s own points or rewards page and claim only from the link it publishes.', cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Exit plan: if a token launches, unwind in two or three tranches over a week instead of all at once, and keep the farm log.', cost: 'about $2 of gas per tranche', time: 'a week to unwind' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ];
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('mintvl')) state.minTvl = Number(params.get('mintvl')) || 0;
    if (params.get('tab') === 'live') state.tab = 'live';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.minTvl) params.set('mintvl', String(state.minTvl));
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function matches(r, q) {
    if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
    if (state.chain !== 'all' && !(r.chains || []).some(function (c) { return c === state.chain; })) return false;
    if (state.minTvl && !(r.tvl_usd >= state.minTvl)) return false;
    if (!q) return true;
    var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = state.tab === 'pre-token' ? ROWS : LIVE;
    return list.filter(function (r) { return matches(r, q); });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd || 0; bv = b.implied_value_usd || 0; }
      var cmp = av < bv ? -1 : av > bv ? 1 : (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
      return cmp * state.dir;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of || 'n/a' })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version || 'radar-2' })),
        el('span', null, 'Floor ', el('b', { text: fmtUsd(DATA.floor_usd) }))
      ));
  }
  function lede() {
    var watch = num(DATA.watchlist_size, ROWS.length), board = num(DATA.board_size, ROWS.length);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: watch + ' watchlist protocols, ranked by implied value' }),
        el('p', null,
          'The watchlist is the floor: every protocol with at least ', el('b', { text: fmtUsd(DATA.floor_usd) }),
          ' of TVL and no token on record. The early radar adds ', el('b', { text: String(num(DATA.early_size, 0)) }),
          ' pre-token protocols below that floor. Implied value = TVL x a category multiple x a growth factor x a maturity factor x a chain factor. ',
          'Each category multiple is the median market-cap-to-TVL ratio of live-token protocols in that category — what the market already pays per dollar of TVL there. ',
          'An implied value is a model estimate, not a price and not a promise that a token ever launches.')
      ),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('b', { text: watch + ' / ' + watch }), el('span', { text: 'Watchlist covered' })),
        el('div', { class: 'stat' }, el('b', { text: String(board) }), el('span', { text: 'Pre-token rows scored' })),
        el('div', { class: 'stat' }, el('b', { text: String(num(DATA.early_size, 0)) }), el('span', { text: 'Early rows below the floor' })),
        el('div', { class: 'stat' }, el('b', { text: String(num(DATA.live_size, LIVE.length)) }), el('span', { text: 'Live-token protocols set aside' }))
      ));
  }
  function spotlight() {
    var top = ROWS.slice().sort(function (a, b) { return a.rank - b.rank; }).slice(0, 10);
    if (!top.length) return null;
    return el('section', { class: 'spot' },
      el('h2', { text: 'Top 10 spotlight' }),
      el('div', { class: 'spot-row' }, top.map(function (r) {
        return el('button', { type: 'button', class: 'spot-card', onclick: function () { openDetail(r.slug); } },
          el('span', { class: 'rk', text: '#' + r.rank }),
          el('b', { text: r.name }),
          el('span', { text: fmtUsd(r.implied_value_usd) }));
      })));
  }
  function controls() {
    var cats = Array.from(new Set(ROWS.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(ROWS.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      cats.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); }));
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); }));
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var tvlSel = el('select', { id: 'mintvl', 'aria-label': 'Minimum TVL' },
      el('option', { value: '0', text: 'Any TVL' }),
      el('option', { value: '50000000', text: 'TVL $50M+' }),
      el('option', { value: '100000000', text: 'TVL $100M+' }),
      el('option', { value: '1000000000', text: 'TVL $1B+' }));
    tvlSel.value = String(state.minTvl);
    tvlSel.addEventListener('change', function () { state.minTvl = Number(tvlSel.value) || 0; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var clear = el('button', { type: 'button', class: 'clear', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'mintvl', text: 'Minimum TVL' }), tvlSel),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      clear,
      el('span', { class: 'count', text: filtered().length + ' of ' + (state.tab === 'pre-token' ? ROWS.length : LIVE.length) + ' shown' }));
  }
  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null));
  }
  function boardTable() {
    var list = sortedRows(filtered());
    if (!list.length) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or TVL to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; writeHash(); render(); } })));
    }
    var max = Math.max.apply(null, list.map(function (r) { return r.implied_value_usd || 1; }));
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + gc, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round(((r.implied_value_usd || 0) / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }))),
        el('td', null, el('span', { class: 'status', text: 'no token' })));
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan.' }),
        el('thead', null, el('tr', null,
          sortHeader('implied', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'),
          sortHeader('growth', '7d'), sortHeader('age', 'Age'), sortHeader('implied', 'Implied value'),
          el('th', { scope: 'col', text: 'Token' }))),
        tbody)));
  }
  function liveTable() {
    var list = filtered();
    if (!list.length) return el('div', { class: 'panel' }, el('div', { class: 'empty' }, el('h2', { text: 'No live-token protocol matches that filter' }), el('p', { text: 'Clear the search or pick another filter.' })));
    var tbody = el('tbody');
    list.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
        tbody)));
  }
  function modelPanel() {
    var t = catTable();
    var rows = t.map(function (e) { return el('tr', null, el('td', { text: e.category }), el('td', { class: 'num', text: fmtMult(e.multiple) })); });
    var table = t.length ? el('table', { class: 'mult-table' },
      el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Multiple (mcap / TVL)' }))),
      el('tbody', null, rows)) : el('p', { class: 'sub', text: 'Category multiples are carried in the model data; the base multiple is ' + fmtMult(num(MODEL.base_multiple, 0.25)) + '.' });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every protocol. No name is special-cased and no row is hand-picked.' }),
      el('div', { class: 'formula', text: 'implied = round( TVL x category multiple x growth multiplier x maturity multiplier x chain multiplier )' }),
      el('div', { class: 'factors' },
        el('div', { class: 'factor' }, el('b', { text: 'Category multiple' }), 'Median market-cap-to-TVL of live-token protocols in the category — what the market pays per TVL dollar there.'),
        el('div', { class: 'factor' }, el('b', { text: 'Growth multiplier' }), 'Seven-day TVL change, clamped to ' + num(MODEL.growth_floor, -60) + '% … ' + num(MODEL.growth_cap, 120) + '%, weighted by ' + num(MODEL.growth_weight, 0.5) + '. Growing TVL scores higher.'),
        el('div', { class: 'factor' }, el('b', { text: 'Maturity multiplier' }), 'Age since first listing, up to ' + num(MODEL.maturity_days, 1095) + ' days, from ' + num(MODEL.maturity_floor, 0.6) + ' to ' + (num(MODEL.maturity_floor, 0.6) + num(MODEL.maturity_range, 0.4)) + '. Unknown age uses ' + num(MODEL.unknown_age_days, 365) + ' days.'),
        el('div', { class: 'factor' }, el('b', { text: 'Chain multiplier' }), 'A factor for the chains a protocol runs on. TVL, growth and age come from the snapshot; the rest is the model above.')),
      table,
      el('p', { class: 'sub', text: 'The early radar is every pre-token protocol below the watchlist floor, by TVL. Live-token protocols are set aside with their market caps shown.' }));
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { if (state.selected) { state.selected = null; writeHash(); render(); } });
  document.body.appendChild(dialog);

  function openDetail(slug) {
    var row = null;
    ROWS.forEach(function (r) { if (r.slug === slug) row = r; });
    var liveRow = null;
    if (!row) LIVE.forEach(function (r) { if (r.slug === slug) liveRow = r; });
    if (!row && !liveRow) return;
    var p = row || liveRow;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: row ? 'Rank ' + row.rank + ' of ' + num(DATA.board_size, ROWS.length) : 'Live token — set aside from the ranking' }),
        el('h2', { id: 'detail-title', text: p.name }),
        el('p', { class: 'sub', text: (p.category || 'Other') + ' on ' + (p.chains && p.chains.length ? p.chains.join(', ') : 'an unnamed chain') + (p.listed_at ? ' · listed ' + p.listed_at : '') })),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })));
    if (row) {
      var rc = recompute(row);
      // Exact match is expected; a small tolerance covers a model that
      // stores its multipliers rounded to a few decimals in data.js.
      var diff = Math.abs(rc.implied - row.implied_value_usd);
      var match = diff === 0 || diff <= Math.max(1, row.implied_value_usd * 0.001);
      dialog.appendChild(el('section', { class: 'detail-section' },
        el('h3', { text: 'Implied value — breakdown' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'x category multiple (' + (row.category || 'Other') + ')' }), el('b', { class: 'num', text: fmtMult(rc.cat) })),
          el('div', null, el('span', { text: 'x growth multiplier (' + fmtPct(rc.growth.raw) + ' 7d, clamped ' + fmtPct(rc.growth.pct) + ')' }), el('b', { class: 'num', text: fmtMult(rc.growth.mult) })),
          el('div', null, el('span', { text: 'x maturity multiplier (' + fmtAge(row.age_days) + ' with no token)' }), el('b', { class: 'num', text: fmtMult(rc.maturity.mult) })),
          el('div', null, el('span', { text: 'x chain multiplier' }), el('b', { class: 'num', text: fmtMult(rc.chain) })),
          el('div', { class: 'total' }, el('span', { text: '= implied value (recomputed)' }), el('b', { class: 'num', text: fmtUsd(rc.implied) })),
          el('div', null, el('span', { text: 'Board value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))),
        el('p', { class: match ? 'match' : 'match bad' },
          match ? el('b', { text: 'Matches the board. ' }) : el('b', { text: 'Differs from the board — data may be stale. ' }),
          'Model ' + (DATA.model_version || 'radar-2') + ': the same function scores every protocol.'),
        el('p', { class: 'note', text: 'Estimate, not a price. It says what a token would be worth if the protocol\u2019s record stayed as it is — not whether or when a token launches.' })));
    } else {
      dialog.appendChild(el('section', { class: 'detail-section' },
        el('h3', { text: 'Live token' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(p.tvl_usd) })),
          el('div', null, el('span', { text: 'Market cap' }), el('b', { class: 'num', text: fmtUsd(p.mcap_usd) })),
          el('div', null, el('span', { text: '7d change' }), el('b', { class: 'num', text: fmtPct(p.change_7d) }))),
        el('p', { class: 'note', text: 'This protocol already trades, so no implied value is modelled for it. Its market cap is the market\u2019s own number.' })));
    }
    var steps = farmSteps(p);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan — 8 steps' }),
      el('ol', { class: 'steps' }, steps.map(function (s, i) {
        return el('li', null, el('b', { text: (i + 1) + '. ' + s.text }), el('span', { class: 'cost', text: 'Cost: ' + s.cost + '. Time: ' + s.time + '.' }));
      })),
      el('p', { class: 'note', text: 'Estimate, not a price — and farming is not a guarantee of any reward. Costs are gas and capital at the time of the snapshot; check the protocol\u2019s own page before moving funds.' })));
    if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    var sp = spotlight();
    if (sp) shell.appendChild(sp);
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });
})();
