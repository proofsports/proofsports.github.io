/* Player page "Stretch": a player's numbers over any dates, from his game log table on the page.

   <section data-stretch>
     <form data-stretch-form hidden> <input data-stretch-from> <input data-stretch-to> <button data-stretch-days="14"> </form>
     <div data-stretch-result hidden></div>
     <table id="game-log"> one row per game; every cell's exact value in data-value, columns in th[data-col] </table>
   </section>

   stretchOf() must give what nba.views.hot_cold.stretch() gives (tests/test_site_js.py checks it under Node).
   Without scripts the game log still shows; the form stays hidden. */
(function (root) {
  "use strict";

  var AVERAGES = ["MIN", "PTS", "TRB", "AST", "STL", "BLK", "TOV", "GmSc", "+/-"];
  var TS_FTA = 0.44;

  function n(v) { return typeof v === "number" && isFinite(v) ? v : 0; }

  /* rows: [{Date: "2026-12-01", PTS: 31, …}]; first/last: ISO dates (both included) or null. */
  function stretchOf(rows, first, last) {
    var games = rows.filter(function (r) {
      return (first === null || r.Date >= first) && (last === null || r.Date <= last);
    });
    function total(c) { return games.reduce(function (s, r) { return s + n(r[c]); }, 0); }
    var out = { Games: games.length };
    AVERAGES.forEach(function (c) { out[c] = games.length ? total(c) / games.length : null; });
    [["FG%", "FG", "FGA"], ["3P%", "3P", "3PA"], ["FT%", "FT", "FTA"]].forEach(function (p) {
      out[p[0]] = total(p[2]) ? total(p[1]) / total(p[2]) : null;
    });
    var shots = 2 * (total("FGA") + TS_FTA * total("FTA"));
    out["TS%"] = shots ? total("PTS") / shots : null;
    return out;
  }

  root.ProofStretch = { stretchOf: stretchOf };
  if (typeof document === "undefined") return;

  // What the result shows: [key, label, format]
  var SHOWN = [["Games", "Games", "int"], ["MIN", "MIN", "dec1"], ["PTS", "PTS", "dec1"], ["TRB", "REB", "dec1"],
               ["AST", "AST", "dec1"], ["STL", "STL", "dec1"], ["BLK", "BLK", "dec1"], ["TOV", "TOV", "dec1"],
               ["FG%", "FG%", "pct1"], ["3P%", "3P%", "pct1"], ["FT%", "FT%", "pct1"], ["TS%", "TS%", "pct1"],
               ["GmSc", "Game Score", "dec1"], ["+/-", "+/-", "signed1"]];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function readTable(table) {
    var cols = Array.prototype.map.call(table.querySelectorAll("thead th"), function (th) { return th.getAttribute("data-col"); });
    return Array.prototype.map.call(table.querySelectorAll("tbody tr"), function (tr) {
      var o = { _tr: tr };
      Array.prototype.forEach.call(tr.children, function (td, i) {
        var raw = td.getAttribute("data-value"), v = raw;
        if (raw === "" || raw === null) v = null;
        else if (cols[i] !== "Date" && raw.trim() !== "" && !isNaN(Number(raw))) v = Number(raw);
        o[cols[i]] = v;
      });
      return o;
    });
  }

  function shift(iso, days) {
    var d = new Date(iso + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - days);
    return d.toISOString().slice(0, 10);
  }

  function setUp(box) {
    var table = box.querySelector("#game-log"), form = box.querySelector("[data-stretch-form]");
    var result = box.querySelector("[data-stretch-result]");
    if (!table || !form || !result) return;
    var rows = readTable(table);
    if (!rows.length) return;
    var from = form.querySelector("[data-stretch-from]"), to = form.querySelector("[data-stretch-to]");
    var latest = rows[0].Date, earliest = rows[rows.length - 1].Date;
    var season = stretchOf(rows, null, null);

    function render() {
      var a = from.value || earliest, b = to.value || latest;
      if (a > b) { var t = a; a = b; b = t; }
      var s = stretchOf(rows, a, b);
      rows.forEach(function (r) { r._tr.hidden = r.Date < a || r.Date > b; });
      result.innerHTML = "";
      var t = el("table", "stretch__table");
      var cap = el("caption", "sr", "Stretch " + a + " to " + b + " against the season"); t.appendChild(cap);
      var head = el("thead"), hr = el("tr");
      ["", "Stretch", "Season"].forEach(function (h, i) {
        var th = el("th", i ? "n" : null); th.scope = "col";
        if (h) th.textContent = h; else th.appendChild(el("span", "sr", "Stat"));
        hr.appendChild(th);
      });
      head.appendChild(hr); t.appendChild(head);
      var body = el("tbody");
      SHOWN.forEach(function (x) {
        var tr = el("tr"), th = el("th", null, x[1]); th.scope = "row"; tr.appendChild(th);
        [s, season].forEach(function (src) {
          tr.appendChild(el("td", "n", src[x[0]] === null ? "–" : ProofFormat.show(src[x[0]], x[2])));
        });
        body.appendChild(tr);
      });
      t.appendChild(body);
      result.appendChild(el("p", "stretch__range", s.Games ? ProofFormat.show(a, "date") + " – " + ProofFormat.show(b, "date") +
                                                          " · " + s.Games + (s.Games === 1 ? " game" : " games")
                                                        : "No games in these dates."));
      result.appendChild(t);
    }

    function quick(days) {
      from.value = days ? shift(latest, days - 1) : earliest;
      to.value = latest;
      if (from.value < earliest) from.value = earliest;
      render();
    }
    from.addEventListener("change", render);
    to.addEventListener("change", render);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    Array.prototype.forEach.call(form.querySelectorAll("[data-stretch-days]"), function (b) {
      b.addEventListener("click", function () { quick(Number(b.getAttribute("data-stretch-days"))); });
    });
    form.hidden = false;
    result.hidden = false;
    quick(14);
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-stretch]").forEach(setUp);
  });
})(typeof window !== "undefined" ? window : globalThis);
