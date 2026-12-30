/* lifttracker.ca · free tools
   Plain JavaScript, no libraries. Everything is worked out in the browser and
   nothing is sent anywhere. The maths sits at the top so it can be tested. */
(function () {
  'use strict';

  var KG = 0.45359237;
  var PLATES = { lb: [55, 45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
  var BARS = { lb: [45, 35, 15], kg: [20, 15, 10] };
  var MAX = { lb: 1200, kg: 550 };

  // Plates for one side. Works in quarter units so every plate is a whole number.
  // Finds the fewest plates for an exact load, or the nearest loads either side.
  function load(total, bar, plates) {
    var sizes = plates.slice().sort(function (a, b) { return b - a; }).map(function (p) { return Math.round(p * 4); });
    var want = Math.max(0, (total - bar) * 2);
    var top = Math.ceil(want) + (sizes.length ? sizes[sizes.length - 1] : 0) + 240;
    var best = [0], pick = [0], n;
    for (n = 1; n <= top; n++) {
      best[n] = Infinity;
      for (var i = 0; i < sizes.length; i++) {
        var from = n - sizes[i];
        if (from >= 0 && best[from] + 1 < best[n]) { best[n] = best[from] + 1; pick[n] = sizes[i]; }
      }
    }
    var build = function (at) {
      var out = [];
      for (var k = at; k > 0; k -= pick[k]) out.push(pick[k] / 4);
      out.sort(function (a, b) { return b - a; });
      return { total: bar + at / 2, side: out };
    };
    var low = Math.floor(want + 1e-6), high = Math.ceil(want - 1e-6);
    while (low > 0 && best[low] === Infinity) low--;
    while (high <= top && best[high] === Infinity) high++;
    return { exact: low === high, below: build(low), above: high <= top ? build(high) : null };
  }

  // Epley, the same formula the app uses
  function oneRepMax(weight, reps) { return reps <= 1 ? weight : weight * (1 + reps / 30); }
  function repsAt(pct) { return Math.max(1, Math.round(30 * (100 / pct - 1))); }
  function roundTo(v, step) { return Math.round(v / step) * step; }
  function show(v) { return String(Math.round(v * 100) / 100); }
  function convert(v, to) { return to === 'kg' ? v * KG : v / KG; }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { load: load, oneRepMax: oneRepMax, repsAt: repsAt, PLATES: PLATES };
    return;
  }

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var params = new URLSearchParams(location.search);
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var num = function (v, max) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
  var remember = function (obj) {
    try { history.replaceState(null, '', location.pathname + '?' + new URLSearchParams(obj).toString() + location.hash); } catch (e) { /* previews can block this */ }
  };
  var unitOf = function (box) { return $('input[name="unit"]:checked', box).value; };

  /* ---------- Copy buttons ---------- */
  var copy = function (btn, text) {
    var label = btn.dataset.label || (btn.dataset.label = btn.textContent);
    var say = function (t) { btn.textContent = t; clearTimeout(btn._t); btn._t = setTimeout(function () { btn.textContent = label; }, 2200); };
    var old = function () {
      var t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* handled below */ }
      t.remove(); btn.focus(); say(ok ? 'Copied' : 'Copy failed');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { say('Copied'); }, old);
    else old();
  };
  $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { copy(b, $(b.dataset.copy).textContent.trim()); }); });
  $$('[data-print]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });

  /* ---------- Plus and minus buttons ---------- */
  $$('[data-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      var input = $(b.dataset.for), by = +b.dataset.step;
      if (input.id === 'w') by *= unitOf(input.closest('form')) === 'kg' ? 2.5 : 5;
      input.value = show(Math.min(+input.max, Math.max(+input.min, num(input.value, +input.max) + by)));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  /* ---------- Plate calculator ---------- */
  var plate = $('#plate-tool');
  if (plate) {
    var w = $('#w', plate), barBox = $('[data-bars]', plate), plateBox = $('[data-plates]', plate);
    var unit = 'lb';
    var chip = function (type, name, value, label, on) {
      var l = el('label', 'opt'), i = el('input'); i.type = type; i.name = name; i.value = value; i.checked = on;
      l.appendChild(i); l.appendChild(el('span', '', label)); return l;
    };
    var fill = function (bar, off) {
      barBox.replaceChildren.apply(barBox, BARS[unit].map(function (b) { return chip('radio', 'bar', b, b + ' ' + unit, b === bar); }));
      plateBox.replaceChildren.apply(plateBox, PLATES[unit].map(function (p) { return chip('checkbox', 'plate', p, String(p), off.indexOf(p) === -1); }));
      w.max = MAX[unit]; $('[data-unit]', plate).textContent = unit;
    };
    var words = function (side) {
      var out = [];
      side.forEach(function (p) { var last = out[out.length - 1]; if (last && last[0] === p) last[1]++; else out.push([p, 1]); });
      return out.map(function (x) { return x[1] + ' × ' + x[0]; }).join(', ');
    };
    var summary = '';
    var draw = function () {
      var total = num(w.value, MAX[unit]), bar = +$('input[name="bar"]:checked', plate).value;
      var on = $$('input[name="plate"]:checked', plate).map(function (i) { return +i.value; });
      var off = PLATES[unit].filter(function (p) { return on.indexOf(p) === -1; });
      var r = load(total, bar, on), got = r.below, other = unit === 'lb' ? 'kg' : 'lb';
      var stack = $('[data-stack]', plate);
      stack.replaceChildren.apply(stack, got.side.map(function (p) {
        var d = el('i', 'pl', p); d.dataset.k = unit + String(p).replace('.', '_'); return d;
      }));
      stack.classList.toggle('stack--tight', got.side.length > 9);
      $('[data-total]', plate).textContent = show(got.total) + ' ' + unit;
      $('[data-other]', plate).textContent = (Math.round(convert(got.total, other) * 10) / 10) + ' ' + other;
      $('[data-side]', plate).textContent = got.side.length ? words(got.side) : 'Just the bar';
      var note = '';
      if (total && total < bar) note = 'That is lighter than the bar. Pick a lighter bar, or start with the empty one.';
      else if (total && !r.exact) note = show(total) + ' ' + unit + " can't be loaded with these plates. This is the closest below it" + (r.above ? ', and the next one up is ' + show(r.above.total) + ' ' + unit + '.' : '.');
      $('[data-note]', plate).textContent = note;
      summary = show(got.total) + ' ' + unit + ' on a ' + bar + ' ' + unit + ' bar. Each side: ' + (got.side.length ? words(got.side) : 'no plates') + '.';
      return { w: show(total), u: unit, bar: bar, off: off };
    };
    var update = function () {
      var s = draw(), q = { w: s.w, u: s.u, bar: s.bar };
      if (s.off.length) q.off = s.off.join('_');
      remember(q);
    };
    var setUnit = function (u) { unit = u; $('input[name="unit"][value="' + u + '"]', plate).checked = true; };
    if (params.get('u') === 'kg') setUnit('kg');
    var startBar = +params.get('bar'), startOff = params.has('off') ? params.get('off').split('_').map(Number) : (unit === 'lb' ? [55] : []);
    fill(BARS[unit].indexOf(startBar) > -1 ? startBar : BARS[unit][0], startOff);
    if (num(params.get('w'), MAX[unit])) w.value = show(num(params.get('w'), MAX[unit])); else if (unit === 'kg') w.value = 100;
    draw();
    plate.addEventListener('input', function (e) {
      if (e.target.name === 'unit') {
        var next = unitOf(plate), step = next === 'kg' ? 2.5 : 5;
        var v = roundTo(convert(num(w.value, MAX[unit]), next), step);
        unit = next; fill(BARS[unit][0], unit === 'lb' ? [55] : []); w.value = show(Math.min(v, MAX[unit]));
      }
      update();
    });
    plate.addEventListener('submit', function (e) { e.preventDefault(); w.blur(); });
    $('[data-share]', plate).addEventListener('click', function (e) { update(); copy(e.currentTarget, summary + ' ' + location.href); });
    $$('[data-try]').forEach(function (b) {
      b.addEventListener('click', function () {
        var u = b.dataset.unit;
        setUnit(u); unit = u; fill(BARS[u][0], u === 'lb' ? [55] : []); w.value = b.dataset.try; update();
        plate.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
    });
  }

  /* ---------- One rep max calculator ---------- */
  var orm = $('#orm-tool');
  if (orm) {
    var ow = $('#w', orm), or = $('#r', orm), ormUnit = 'lb', ormSummary = '';
    var LINES = [100, 95, 90, 85, 80, 75, 70, 65, 60];
    var drawOrm = function () {
      var weight = num(ow.value, MAX[ormUnit]), reps = Math.round(num(or.value, 12)) || 1;
      var max = oneRepMax(weight, reps), step = ormUnit === 'kg' ? 2.5 : 5, other = ormUnit === 'lb' ? 'kg' : 'lb';
      $('[data-unit]', orm).textContent = ormUnit; ow.max = MAX[ormUnit];
      $('[data-max]', orm).textContent = Math.round(max) + ' ' + ormUnit;
      $('[data-other]', orm).textContent = Math.round(convert(max, other)) + ' ' + other;
      var body = $('[data-pct]');
      body.replaceChildren.apply(body, LINES.map(function (p) {
        var tr = el('tr'), v = roundTo(max * p / 100, step), th = el('th', '', p + '%'); th.scope = 'row';
        var td = el('td'), a = el('a', '', show(v) + ' ' + ormUnit);
        a.href = '/plate-calculator/?w=' + show(v) + '&u=' + ormUnit;
        td.appendChild(a); tr.appendChild(th); tr.appendChild(td); tr.appendChild(el('td', '', p === 100 ? '1' : String(repsAt(p)))); return tr;
      }));
      ormSummary = show(weight) + ' ' + ormUnit + ' for ' + reps + (reps === 1 ? ' rep' : ' reps') + ' is an estimated one rep max of ' + Math.round(max) + ' ' + ormUnit + '.';
      return { w: show(weight), r: reps, u: ormUnit };
    };
    if (params.get('u') === 'kg') { ormUnit = 'kg'; $('input[value="kg"]', orm).checked = true; ow.value = 80; }
    if (num(params.get('w'), MAX[ormUnit])) ow.value = show(num(params.get('w'), MAX[ormUnit]));
    if (num(params.get('r'), 12)) or.value = Math.round(num(params.get('r'), 12)) || 1;
    drawOrm();
    orm.addEventListener('input', function (e) {
      if (e.target.name === 'unit') {
        var next = unitOf(orm);
        ow.value = show(roundTo(convert(num(ow.value, MAX[ormUnit]), next), next === 'kg' ? 2.5 : 5)); ormUnit = next;
      }
      remember(drawOrm());
    });
    orm.addEventListener('submit', function (e) { e.preventDefault(); document.activeElement.blur(); });
    $('[data-share]', orm).addEventListener('click', function (e) { remember(drawOrm()); copy(e.currentTarget, ormSummary + ' ' + location.href); });
  }
})();
