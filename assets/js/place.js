/* Back returns to the same place. Browsers handle this unevenly on pages whose tables are sorted and
   filtered by scripts: a ticked filter comes back without its effect, and the scroll lands on another row.

   On leaving a page with a sortable table, tabs or a day picker, its filters, sort, columns, tabs and the
   link that was followed (with where it stood on the screen) are kept in sessionStorage: this tab only,
   gone when it closes. Coming back with Back, or reloading, puts them all back. Any other visit starts fresh.
   Loads after tables.js and ui.js, which do the actual sorting, filtering and tab switching. */
(function () {
  "use strict";
  if (!document.querySelector("table[data-sortable], [data-tabs], [data-days]")) return;
  var KEY = "place:" + window.location.pathname, followed = null, touched = false;

  function all(selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); }
  function controls() { return all("form[data-filters-for] select, form[data-filters-for] input"); }

  function save() {
    var place = {
      y: window.scrollY, link: followed,
      filters: controls().map(function (el) { return el.type === "checkbox" ? el.checked : el.value; }),
      sorts: all("table[data-sortable]").map(function (table) {
        var th = table.querySelector('th[aria-sort="ascending"], th[aria-sort="descending"]');
        return th ? [th.getAttribute("data-col"), th.getAttribute("aria-sort")] : null;
      }),
      columns: all(".columns-toggle").map(function (b) { return b.getAttribute("aria-pressed"); }),
      tabs: all('[data-tabs] [role="tab"][aria-selected="true"]').map(function (t) { return t.id; })
    };
    try { sessionStorage.setItem(KEY, JSON.stringify(place)); } catch (e) { /* storage off: plain Back */ }
  }

  function read() {
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    if (!nav || (nav.type !== "back_forward" && nav.type !== "reload")) return null;
    try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; }
  }

  function restoreView(place) {
    place.tabs.forEach(function (id) {
      var tab = document.getElementById(id);
      if (tab && tab.getAttribute("aria-selected") !== "true") tab.click();
    });
    all(".columns-toggle").forEach(function (b, i) {
      if (place.columns[i] && b.getAttribute("aria-pressed") !== place.columns[i]) b.click();
    });
    all("table[data-sortable]").forEach(function (table, i) {
      var want = place.sorts[i];
      if (!want) return;
      var th = Array.prototype.filter.call(table.tHead.rows[0].cells, function (c) { return c.getAttribute("data-col") === want[0]; })[0];
      var button = th && th.querySelector("button");
      // a header's first click sorts one way, its second the other
      for (var n = 0; button && n < 2 && th.getAttribute("aria-sort") !== want[1]; n++) button.click();
    });
    controls().forEach(function (el, i) {
      if (place.filters[i] === undefined) return;
      if (el.type === "checkbox") el.checked = place.filters[i]; else el.value = place.filters[i];
    });
    all("form[data-filters-for]").forEach(function (form) { form.dispatchEvent(new Event("change")); });
  }

  // The followed link goes back to the height it had on the screen; without one, the page's own scroll.
  function restoreScroll(place) {
    var y = place.y;
    if (place.link) {
      var spots = all("main a[href]").filter(function (a) {
        return a.getAttribute("href") === place.link.href && a.getClientRects().length;
      }).map(function (a) { return window.scrollY + a.getBoundingClientRect().top - place.link.top; });
      spots.sort(function (a, b) { return Math.abs(a - place.y) - Math.abs(b - place.y); });
      if (spots.length) y = spots[0];
    }
    window.scrollTo(0, y);
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("main a[href]") : null;
    followed = a ? { href: a.getAttribute("href"), top: a.getBoundingClientRect().top, y: window.scrollY } : null;
    if (a) save();
  });
  window.addEventListener("scroll", function () { if (followed && Math.abs(window.scrollY - followed.y) > 4) followed = null; }, { passive: true });
  window.addEventListener("pagehide", save);
  // A page the browser kept whole needs only its scroll checked.
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && followed) restoreScroll({ y: followed.y, link: followed });
  });
  ["touchstart", "wheel", "keydown", "mousedown"].forEach(function (type) {
    window.addEventListener(type, function () { touched = true; }, { passive: true });
  });

  var place = read();
  if (!place) return;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  restoreView(place);
  restoreScroll(place);
  // Again once everything has loaded, unless the reader has already moved on.
  window.addEventListener("load", function () {
    requestAnimationFrame(function () { if (!touched) restoreScroll(place); });
  });
})();
