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

  root.ProofCompare = { compareRows: compareRows, round1: round1 };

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

      function table(caption, lines, edges) {
        var t = el("table", "h2h");
        var cap = el("caption", null, caption); t.appendChild(cap);
        var head = el("thead"), tr = el("tr");
        [["", "col"], [pick.a.Player, "col"], ["Edge", "col"], [pick.b.Player, "col"]].forEach(function (h, i) {
          var th = el("th", i === 1 ? "h2h__a" : i === 3 ? "h2h__b" : i === 2 ? "h2h__edge" : null, h[0]);
          th.scope = "col"; tr.appendChild(th);
        });
        head.appendChild(tr); t.appendChild(head);
        var body = el("tbody");
        lines.forEach(function (l) {
          var r = el("tr"), th = el("th", null, l.label); th.scope = "row"; r.appendChild(th);
          var e = edges ? (edges[l.column] || "") : "";
          var ca = el("td", "h2h__a" + (e === spec.marks.left ? " h2h--lead" : ""), show(pick.a, l.column));
          var ce = el("td", "h2h__edge", e);
          if (e) ce.appendChild(el("span", "sr", e === spec.marks.left ? " " + pick.a.Player + " leads" :
                                             e === spec.marks.right ? " " + pick.b.Player + " leads" : " level"));
          var cb = el("td", "h2h__b" + (e === spec.marks.right ? " h2h--lead" : ""), show(pick.b, l.column));
          r.appendChild(ca); r.appendChild(ce); r.appendChild(cb);
          body.appendChild(r);
        });
        t.appendChild(body);
        var wrap = el("div", "table-scroll"); wrap.appendChild(t);
        return wrap;
      }

      function render() {
        var c = compareRows(pick.a, pick.b, spec);
        result.innerHTML = "";
        var verdict = el("section", "panel verdict-panel");
        verdict.setAttribute("aria-label", "Verdict");
        var names = el("p", "h2h-names");
        names.appendChild(nameLink(pick.a)); names.appendChild(el("span", "h2h-vs", " vs ")); names.appendChild(nameLink(pick.b));
        verdict.appendChild(names);
        verdict.appendChild(el("p", "verdict__main", c.better));
        if (c.more_valuable) verdict.appendChild(el("p", "verdict__sub", c.more_valuable));
        verdict.appendChild(el("p", "meta", "Categories won: " + c.won[0] + " – " + c.won[1]));
        result.appendChild(verdict);

        var main = el("section", "panel"); main.appendChild(table("Line by line", spec.lines, c.edges)); result.appendChild(main);
        var pctl = el("section", "panel");
        pctl.appendChild(table("Percentiles (100 = best in the league)", spec.percentiles, (function () {
          var e = {}; spec.percentiles.forEach(function (l) {
            var x = pick.a[l.column], y = pick.b[l.column];
            e[l.column] = (typeof x === "number" && typeof y === "number") ? (x > y ? spec.marks.left : y > x ? spec.marks.right : spec.marks.level) : "";
          }); return e; })()));
        result.appendChild(pctl);
        var con = el("section", "panel"); con.appendChild(table("Contract", spec.contract, c.contract_edges)); result.appendChild(con);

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
