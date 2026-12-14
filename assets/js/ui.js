/* Tabs. No library; without scripts every panel shows, one after another, each with its own title.

   <div class="tabs" data-tabs>
     <div class="tabs__list" role="tablist" aria-label="…" hidden>
       <button type="button" role="tab" id="t1" aria-controls="p1" aria-selected="true">…</button> …
     </div>
     <div class="tabs__panel" role="tabpanel" id="p1" aria-labelledby="t1"> … </div> …
   </div>

   Selecting a tab shows its panel and hides the others. Keyboard: Left / Right move between tabs,
   Home / End jump to the first / last (the WAI-ARIA tabs pattern, selection follows focus).
   A page address ending in #id of something inside a panel opens that panel. */
(function () {
  "use strict";

  function setUp(box) {
    var list = box.querySelector('[role="tablist"]');
    if (!list) return;
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));

    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(tab, false); });
      tab.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); select(next, true); }
      });
    });

    list.hidden = false;
    box.classList.add("tabs--ready");
    // A link to something inside a panel (#award-dpoy) opens that panel.
    var target = window.location.hash ? document.getElementById(decodeURIComponent(window.location.hash.slice(1))) : null;
    var panel = target && target.closest('[role="tabpanel"]');
    var fromHash = panel && box.contains(panel) ? tabs.filter(function (t) { return t.getAttribute("aria-controls") === panel.id; })[0] : null;
    select(fromHash || tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0] || tabs[0], false);
    if (fromHash && target.scrollIntoView) target.scrollIntoView();
  }

  document.querySelectorAll("[data-tabs]").forEach(setUp);
})();

/* Day picker (Game Predictor). Without scripts every day shows, one after another.

   <div data-days data-start="2026-12-10">
     <div class="days__picker" hidden> <button data-day-step="-1"> <select> <button data-day-step="1"> </div>
     <section data-day="2026-12-10"> … </section> …
   </div>

   Shows one day at a time: the one in the address (#day-2026-12-10), else data-start. */
(function () {
  "use strict";
  document.querySelectorAll("[data-days]").forEach(function (box) {
    var picker = box.querySelector(".days__picker");
    var select = box.querySelector("select");
    var days = Array.prototype.slice.call(box.querySelectorAll("[data-day]"));
    if (!picker || !select || !days.length) return;

    function show(day, push) {
      var found = days.some(function (s) { return s.getAttribute("data-day") === day; });
      if (!found) day = days[0].getAttribute("data-day");
      days.forEach(function (s) { s.hidden = s.getAttribute("data-day") !== day; });
      select.value = day;
      if (push && window.history && history.replaceState) history.replaceState(null, "", "#day-" + day);
    }

    select.addEventListener("change", function () { show(select.value, true); });
    box.querySelectorAll("[data-day-step]").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = select.selectedIndex + Number(b.getAttribute("data-day-step"));
        if (i >= 0 && i < select.options.length) show(select.options[i].value, true);
      });
    });
    var hash = window.location.hash.match(/^#day-(\d{4}-\d{2}-\d{2})$/);
    picker.hidden = false;
    box.classList.add("days--ready");
    show(hash ? hash[1] : box.getAttribute("data-start"), false);
  });
})();

/* Nav menus and the phone menu.

   Menus are <details data-menu> (they open and close without scripts too). With scripts, opening one
   closes the others, and a click elsewhere or Escape closes them.
   On phones the section nav folds behind <button class="menu-toggle" aria-controls="section-nav">;
   without scripts the button stays hidden and the nav shows as a list. */
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("js");
  var menus = Array.prototype.slice.call(document.querySelectorAll("details[data-menu]"));
  var phone = window.matchMedia ? window.matchMedia("(max-width: 760px)") : { matches: false };

  function closeMenus(except) {
    if (phone.matches) return;                          // in the phone menu every group stays open
    menus.forEach(function (m) { if (m !== except) m.open = false; });
  }
  menus.forEach(function (m) {
    m.addEventListener("toggle", function () { if (m.open) closeMenus(m); });
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest || !e.target.closest("details[data-menu]")) closeMenus(null);
  });

  var toggle = document.querySelector(".menu-toggle");
  var nav = toggle && document.getElementById(toggle.getAttribute("aria-controls"));

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    nav.classList.toggle("is-open", open);
    if (open) menus.forEach(function (m) { m.open = true; });
  }
  function layout() {
    if (phone.matches) { menus.forEach(function (m) { m.open = true; }); }
    else { closeMenus(null); if (toggle) setOpen(false); }
  }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var open = menus.filter(function (m) { return m.open; })[0];
    if (!phone.matches && open) { open.open = false; open.querySelector("summary").focus(); }
    else if (toggle && toggle.getAttribute("aria-expanded") === "true") { setOpen(false); toggle.focus(); }
  });
  if (toggle && nav) {
    toggle.hidden = false;
    toggle.addEventListener("click", function () { setOpen(toggle.getAttribute("aria-expanded") !== "true"); });
  }
  if (phone.addEventListener) phone.addEventListener("change", layout);
  layout();
})();
