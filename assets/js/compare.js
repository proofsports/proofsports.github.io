/* Head-to-Head: compare any two players in the browser.

   The rules come from the page (a JSON spec: the lines, which way each one leads, the verdict
   sentences, the too-close margin), so this file knows nothing about basketball; the NBA section's
   spec is written by nba/views/profile.py compare_spec(), and compareRows() must give what
   nba.views.profile.compare() gives (tests/test_site_js.py checks it under Node).

   <div data-compare data-src="…/data/profiles.json">
     <script type="application/json" data-compare-spec>{…}</script>
     <form data-compare-form hidden> two pickers (inputs data-side="a" / "b") </form>
     <p data-compare-fallback>…</p>
     <div data-compare-result hidden></div>
   </div>

   The pair is in the address (?a=<slug>&b=<slug>), so a comparison can be shared. */
(function (root) {
  "use strict";

  function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }

  /* Excel's ROUND(v, 1) as text ("0.0"): half away from zero, on v's 15-significant-digit view. */
  function round1(v) {
    var x = Number(Math.abs(v).toPrecision(15));
    var s = x.toFixed(20).replace(/0+$/, "");
    var dot = s.indexOf(".");
    var whole = s.slice(0, dot), frac = (s.slice(dot + 1) + "00").slice(0, 2);
    var tenths = Number(whole) * 10 + Number(frac.charAt(0)) + (Number(frac.charAt(1)) >= 5 ? 1 : 0);
    var out = (Math.floor(tenths / 10)) + "." + (tenths % 10);
    return (v < 0 && tenths !== 0 ? "-" : "") + out;
  }

  function fill(text, values) {
    return text.replace(/\{(\w+)\}/g, function (m, k) { return k in values ? String(values[k]) : m; });
  }

  function edge(a, b, rule, marks) {
    a = num(a); b = num(b);
    if (a === null || b === null) return "";
    if (rule === "low") { a = -a; b = -b; }
    return a > b ? marks.left : b > a ? marks.right : marks.level;
  }

  /* a, b: {column: value} rows; spec: the bundle's facts.compare. */
  function compareRows(a, b, spec) {
    var m = spec.marks, t = spec.texts, edges = {}, contractEdges = {}, wonA = 0, wonB = 0;
    spec.lines.forEach(function (l) {
      if (!l.edge) return;
      var e = edge(a[l.column], b[l.column], l.edge, m);
      edges[l.column] = e;
      if (e === m.left) wonA++;
      if (e === m.right) wonB++;
    });
    spec.contract.forEach(function (l) { if (l.edge) contractEdges[l.column] = edge(a[l.column], b[l.column], l.edge, m); });

    var better, valuable = "";
    var ra = num(a["Best Player"]), rb = num(b["Best Player"]);
    if (ra === null || rb === null) better = t.pick_two;
    else {
      var g = ra - rb;
      if (Math.abs(g) < spec.too_close) better = fill(t.better_close, { a: round1(ra), b: round1(rb) });
      else better = fill(t.better, { winner: g > 0 ? a.Player : b.Player, gap: round1(Math.abs(g)),
                                     won: g > 0 ? wonA : wonB, total: wonA + wonB });
    }
    if ((a.Status || "") !== "" || (b.Status || "") !== "") better += t.caution;
    var va = num(a["Most Valuable"]), vb = num(b["Most Valuable"]);
    if (va !== null && vb !== null) {
      var h = va - vb;
      valuable = Math.abs(h) < spec.too_close ? fill(t.valuable_close, { a: round1(va), b: round1(vb) })
        : fill(t.valuable, { winner: h > 0 ? a.Player : b.Player, gap: round1(Math.abs(h)) });
    }
    return { edges: edges, contract_edges: contractEdges, won: [wonA, wonB], better: better, more_valuable: valuable };
  }

  /* The verdict card (spec.headline): which side is better ("a", "b", "even", or null without both ratings),
     a short headline, one detail line and the value line. Same margin and rounding as compareRows. */
  function verdict(a, b, spec, c) {
    var h = spec.headline, out = { side: null, headline: spec.texts.pick_two, detail: "", value: "", caution: false };
    var ra = num(a[h.rating]), rb = num(b[h.rating]);
    out.caution = (a.Status || "") !== "" || (b.Status || "") !== "";
    if (ra === null || rb === null) return out;
    var g = ra - rb;
    if (Math.abs(g) < spec.too_close) {
      out.side = "even";
      out.headline = h.even;
      out.detail = fill(h.even_detail, { margin: String(Number(spec.too_close)), won_a: c.won[0], won_b: c.won[1] });
    } else {
      out.side = g > 0 ? "a" : "b";
      out.headline = fill(h.better, { winner: g > 0 ? a.Player : b.Player });
      out.detail = fill(h.better_detail, { gap: round1(Math.abs(g)), won: g > 0 ? c.won[0] : c.won[1],
                                            total: c.won[0] + c.won[1] });
    }
    var va = num(a[h.value]), vb = num(b[h.value]);
    if (va !== null && vb !== null) {
      var d = va - vb;
      out.value = Math.abs(d) < spec.too_close ? h.value_even
        : fill(h.value_better, { winner: d > 0 ? a.Player : b.Player, gap: round1(Math.abs(d)) });
    }
    return out;
  }

  /* The skill ring's paths, the same as proof/ring.py: the unlit print, then one path per tone. */
  function ring(pcts) {
    var out = ["", "", "", "", ""], n = pcts.length;
    function at(r, deg) {
      var t = deg * Math.PI / 180;
      return (60 + r * Math.sin(t)).toFixed(1) + " " + (60 - r * Math.cos(t)).toFixed(1);
    }
    function arc(r, a, b) { return "M" + at(r, a) + "A" + r.toFixed(1) + " " + r.toFixed(1) + " 0 0 1 " + at(r, b); }
    for (var k = 0; k < 8; k++) {
      var r = 25 + k * 4.4, gap = 2.6 / r * 180 / Math.PI / 2;
      for (var i = 0; i < n; i++) {
        var a = i * 360 / n + gap + k * 2.5, b = (i + 1) * 360 / n - gap + k * 2.5;
        var lit = a + (b - a) * Math.min(1, Math.max(0, pcts[i] / 100 * 8 - k));
        out[0] += arc(r, a, b);
        if (lit - a > 0.5) out[1 + Math.floor(k / 2)] += arc(r, a, lit);
      }
    }
    return out;
  }

  root.ProofCompare = { compareRows: compareRows, round1: round1, verdict: verdict, ring: ring };

  if (typeof document === "undefined") return;

  // ── the page ──────────────────────────────────────────────────────────────────────────────
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function setUp(box) {
    var spec = JSON.parse(box.querySelector("[data-compare-spec]").textContent);
    var form = box.querySelector("[data-compare-form]");
    var result = box.querySelector("[data-compare-result]");
    var fallback = box.querySelector("[data-compare-fallback]");
    var playerBase = box.getAttribute("data-player-base");
    fetch(box.getAttribute("data-src")).then(function (r) { return r.json(); }).then(function (data) {
      var rows = data.rows.map(function (r) {
        var o = {}; data.columns.forEach(function (c, i) { o[c] = r[i]; }); return o;
      });
      var formats = {}; data.columns.forEach(function (c, i) { formats[c] = data.formats[i]; });
      var bySlug = {}; rows.forEach(function (r) { bySlug[r.Slug] = r; });
      var params = new URLSearchParams(window.location.search);
      var pick = { a: bySlug[params.get("a")] || rows[0], b: bySlug[params.get("b")] || rows[1] };   // default: the top two
      if (pick.b === pick.a) pick.b = rows[0] === pick.a ? rows[1] : rows[0];
      var options = rows.map(function (r) { return { name: r.Player, slug: r.Slug, sub: r.Team + " · " + r.Pos, row: r }; });

      ["a", "b"].forEach(function (side) {
        var input = form.querySelector('input[data-side="' + side + '"]');
        input.value = pick[side].Player;
        ProofPicker.attach(input, form.querySelector('ul[data-side="' + side + '"]'), options, function (o) {
          pick[side] = o.row; render();
        });
      });
      form.addEventListener("submit", function (e) { e.preventDefault(); });
      form.hidden = false;
      if (fallback) fallback.hidden = true;
      result.hidden = false;

      function show(row, col) { return ProofFormat.show(row[col], formats[col] || "text"); }

      function nameLink(row) {
        var a = el("a", null, row.Player);
        a.href = playerBase + row.Slug + "/";
        return a;
      }

      var marks = spec.marks;
      function leadsCount(lines, edges) {
        var n = [0, 0];
        lines.forEach(function (l) { if (edges[l.column] === marks.left) n[0]++; if (edges[l.column] === marks.right) n[1]++; });
        return n;
      }

      /* One group of lines: label | first player | ◀ ▶ | second player; the leader's number is lit. */
      function table(caption, lines, edges) {
        var t = el("table", "h2h");
        t.appendChild(el("caption", "sr", caption));
        var head = el("thead"), tr = el("tr");
        [["Stat", "sr-col"], [pick.a.Player, "h2h__a"], ["Edge", "h2h__edge sr-col"], [pick.b.Player, "h2h__b"]].forEach(function (h) {
          var th = el("th", h[1]);
          if (h[1].indexOf("sr-col") >= 0) th.appendChild(el("span", "sr", h[0])); else th.textContent = h[0];
          th.scope = "col"; tr.appendChild(th);
        });
        head.appendChild(tr); t.appendChild(head);
        var body = el("tbody");
        lines.forEach(function (l) {
          var r = el("tr"), th = el("th", null, l.label); th.scope = "row";
          var e = edges[l.column] || "";
          var ca = el("td", "h2h__a" + (e === marks.left ? " h2h--lead" : ""), show(pick.a, l.column));
          var ce = el("td", "h2h__edge", e === marks.level ? "" : e);
          if (e) ce.appendChild(el("span", "sr", e === marks.left ? " " + pick.a.Player + " leads" :
                                             e === marks.right ? " " + pick.b.Player + " leads" : " level"));
          var cb = el("td", "h2h__b" + (e === marks.right ? " h2h--lead" : ""), show(pick.b, l.column));
          r.appendChild(th); r.appendChild(ca); r.appendChild(ce); r.appendChild(cb);
          body.appendChild(r);
        });
        t.appendChild(body);
        var wrap = el("div", "table-scroll"); wrap.appendChild(t);
        return wrap;
      }

      function tierChip(name) {
        var i = spec.tiers.indexOf(name);
        return el("span", "tier t" + (i < 0 ? 0 : i + 1), name);
      }

      /* A player's card: tag, name, team · position · age, tier, big rating and rank, status. */
      function card(row, side, v) {
        var h = spec.headline, profile = spec.lines.filter(function (l) { return l.group === "profile"; });
        var won = v.side === side, even = v.side === "even";
        var c = el("article", "h2h-card" + (won ? " h2h-card--better" : even ? " h2h-card--even" : ""));
        c.appendChild(el("p", "h2h-card__tag", won ? h.better_tag : even ? h.even_tag : "\u00a0"));
        if (!won && !even) c.lastChild.setAttribute("aria-hidden", "true");
        var print = el("div", "h2h-card__ring"), ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
        svg.setAttribute("class", "ring"); svg.setAttribute("viewBox", "0 0 120 120"); svg.setAttribute("aria-hidden", "true");
        ring(spec.percentiles.map(function (l) { return row[l.column] || 0; })).forEach(function (d, i) {
          var path = document.createElementNS(ns, "path"); path.setAttribute("class", "ring__" + i); path.setAttribute("d", d); svg.appendChild(path);
        });
        print.appendChild(svg); c.appendChild(print);
        var name = el("h2", "h2h-card__name"); name.appendChild(nameLink(row)); c.appendChild(name);
        var meta = profile.filter(function (l) { return ["Tier", "Status"].indexOf(l.column) < 0; })
          .map(function (l) { return show(row, l.column); }).filter(function (x) { return x; });
        c.appendChild(el("p", "h2h-card__meta", meta.join(" · ")));
        if (row.Tier) { var tp = el("p", "h2h-card__tier"); tp.appendChild(tierChip(row.Tier)); c.appendChild(tp); }
        var score = el("p", "h2h-card__score");
        score.appendChild(el("span", "h2h-card__num", show(row, h.rating)));
        score.appendChild(el("span", "h2h-card__label", h.rating_label));
        c.appendChild(score);
        if (row["Best Player Rank"] !== null && row["Best Player Rank"] !== undefined)
          c.appendChild(el("p", "h2h-card__rank", "Rank #" + show(row, "Best Player Rank")));
        if (row.Status) c.appendChild(el("p", "status", show(row, "Status")));
        return c;
      }

      /* Percentiles as mirrored bars: first player's bar grows left, the second's right. */
      function percentiles() {
        var box = el("section", "panel");
        box.appendChild(el("h2", "h2h-head", "Percentiles"));
        box.appendChild(el("p", "panel__note", "100 = best in the league"));
        var key = el("p", "h2h-mirror__key");
        key.appendChild(el("span", null, pick.a.Player)); key.appendChild(el("span", null, pick.b.Player));
        box.appendChild(key);
        var ul = el("ul", "h2h-mirror");
        spec.percentiles.forEach(function (l) {
          var x = num(pick.a[l.column]), y = num(pick.b[l.column]);
          var li = el("li", "h2h-mirror__row");
          function side(v, cls, lead) {
            var bar = el("span", "h2h-mirror__bar " + cls), fillEl = el("span");
            fillEl.style.width = (v === null ? 0 : Math.max(0, Math.min(100, v))) + "%";
            bar.appendChild(fillEl);
            var val = el("span", "h2h-mirror__val" + (lead ? " h2h--lead" : ""), v === null ? "–" : show(cls === "a" ? pick.a : pick.b, l.column));
            return [bar, val];
          }
          var A = side(x, "a", x !== null && y !== null && x > y), B = side(y, "b", x !== null && y !== null && y > x);
          li.appendChild(A[1]); li.appendChild(A[0]);
          li.appendChild(el("span", "h2h-mirror__label", l.label));
          li.appendChild(B[0]); li.appendChild(B[1]);
          li.setAttribute("aria-label", l.label + ": " + pick.a.Player + " " + (x === null ? "none" : show(pick.a, l.column)) +
                          ", " + pick.b.Player + " " + (y === null ? "none" : show(pick.b, l.column)));
          ul.appendChild(li);
        });
        box.appendChild(ul);
        return box;
      }

      function render() {
        var c = compareRows(pick.a, pick.b, spec);
        var v = verdict(pick.a, pick.b, spec, c);
        result.innerHTML = "";

        var top = el("section", "panel verdict-panel");
        top.setAttribute("aria-label", "Verdict");
        var board = el("div", "h2h-board");
        board.appendChild(card(pick.a, "a", v));
        var mid = el("div", "h2h-board__mid");
        mid.appendChild(el("span", "h2h-board__vs", "vs"));
        mid.appendChild(el("span", "h2h-board__won", c.won[0] + "–" + c.won[1]));
        mid.appendChild(el("span", "h2h-board__label", "Categories"));
        board.appendChild(mid);
        board.appendChild(card(pick.b, "b", v));
        top.appendChild(board);
        var words = el("div", "h2h-verdict");
        words.appendChild(el("p", "verdict__main", v.headline));
        if (v.detail) words.appendChild(el("p", "verdict__detail", v.detail));
        if (v.value) words.appendChild(el("p", "verdict__sub", v.value));
        if (v.caution) words.appendChild(el("p", "status", spec.texts.caution.replace(/^\W+/, "")));
        top.appendChild(words);
        result.appendChild(top);

        var grid = el("div", "h2h-groups");
        spec.groups.forEach(function (g) {
          var lines = spec.lines.filter(function (l) { return l.group === g.id; });
          if (!lines.length) return;
          var n = leadsCount(lines, c.edges);
          var box = el("section", "panel");
          var head = el("div", "h2h-group__head");
          head.appendChild(el("h2", "h2h-head", g.label));
          head.appendChild(el("span", "h2h-group__score", n[0] + "–" + n[1]));
          box.appendChild(head);
          box.appendChild(table(g.label + ": " + pick.a.Player + " vs " + pick.b.Player, lines, c.edges));
          grid.appendChild(box);
        });
        result.appendChild(grid);
        result.appendChild(percentiles());

        var con = el("details", "panel h2h-more");
        con.appendChild(el("summary", null, "Contract"));
        con.appendChild(table("Contract: " + pick.a.Player + " vs " + pick.b.Player, spec.contract, c.contract_edges));
        result.appendChild(con);

        var q = new URLSearchParams(window.location.search);
        q.set("a", pick.a.Slug); q.set("b", pick.b.Slug);
        if (window.history && history.replaceState) history.replaceState(null, "", "?" + q.toString());
      }
      render();
    }).catch(function () {
      if (fallback) fallback.textContent = "Couldn't load the player data. Each player's own page has his numbers.";
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-compare]").forEach(setUp);
  });
})(typeof window !== "undefined" ? window : globalThis);
