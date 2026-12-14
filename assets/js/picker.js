/* Type-ahead player picker (the header's search box and Head-to-Head). No library.

   ProofPicker.attach(input, list, options, onChoose)
     input     a text <input> (gets the WAI-ARIA combobox roles)
     list      an empty <ul> under it for suggestions (role="listbox")
     options   [{name, slug, sub}]   sub: a short second line (team, position)
     onChoose  called with the chosen option

   Matching ignores case and accents ("sengun" finds Şengün) and matches the start of any word
   ("emb" finds Joel Embiid). Up/Down move through the suggestions, Enter chooses (the first one
   if none is highlighted), Escape closes. */
(function () {
  "use strict";
  var MAX = 8;

  function fold(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").trim();
  }

  function matches(options, query) {
    var q = fold(query);
    if (!q) return [];
    var starts = [], words = [];
    options.forEach(function (o) {
      var f = o._f || (o._f = fold(o.name));
      if (f.indexOf(q) === 0) starts.push(o);
      else if ((" " + f).indexOf(" " + q) >= 0) words.push(o);
    });
    return starts.concat(words).slice(0, MAX);
  }

  var count = 0;
  function attach(input, list, options, onChoose) {
    var id = list.id || ("picker-" + (++count));
    list.id = id;
    list.setAttribute("role", "listbox");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", id);
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("autocomplete", "off");
    var shown = [], active = -1;

    function close() {
      list.innerHTML = ""; shown = []; active = -1;
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }

    function highlight(i) {
      active = i;
      Array.prototype.forEach.call(list.children, function (li, k) { li.setAttribute("aria-selected", k === i ? "true" : "false"); });
      if (i >= 0) input.setAttribute("aria-activedescendant", id + "-" + i);
      else input.removeAttribute("aria-activedescendant");
    }

    function render() {
      shown = matches(options, input.value);
      list.innerHTML = "";
      shown.forEach(function (o, i) {
        var li = document.createElement("li");
        li.id = id + "-" + i;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        li.className = "picker__option";
        var name = document.createElement("span"); name.className = "picker__name"; name.textContent = o.name;
        li.appendChild(name);
        if (o.sub) { var sub = document.createElement("span"); sub.className = "picker__sub"; sub.textContent = o.sub; li.appendChild(sub); }
        li.addEventListener("mousedown", function (e) { e.preventDefault(); choose(i); });
        list.appendChild(li);
      });
      if (!shown.length && input.value.trim()) {
        var none = document.createElement("li"); none.className = "picker__none"; none.textContent = "No player matches";
        list.appendChild(none);
      }
      list.hidden = !list.children.length;
      input.setAttribute("aria-expanded", shown.length ? "true" : "false");
      highlight(-1);
    }

    function choose(i) {
      var o = shown[i];
      if (!o) return;
      input.value = o.name;
      close();
      onChoose(o);
    }

    input.addEventListener("input", render);
    input.addEventListener("focus", function () { if (input.value) render(); });
    input.addEventListener("blur", function () { setTimeout(close, 100); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" && shown.length) { e.preventDefault(); highlight((active + 1) % shown.length); }
      else if (e.key === "ArrowUp" && shown.length) { e.preventDefault(); highlight((active - 1 + shown.length) % shown.length); }
      else if (e.key === "Enter") { if (!shown.length) render(); if (shown.length) { e.preventDefault(); choose(active >= 0 ? active : 0); } }
      else if (e.key === "Escape") { close(); }
    });
    close();
  }

  window.ProofPicker = { attach: attach, matches: matches, fold: fold };

  /* The header's search box: <form data-search data-src data-base data-name data-slug data-sub>.
     The names load on first use (data-src, a section export); choosing one opens data-base + its slug.
     Without scripts the form opens the section's A-Z list instead. */
  function setUpSearch(form) {
    var input = form.querySelector("input"), list = form.querySelector("ul");
    var options = [], loading = null;
    var subs = (form.getAttribute("data-sub") || "").split("|").filter(Boolean);

    function load() {
      if (loading) return loading;
      loading = fetch(form.getAttribute("data-src")).then(function (r) { return r.json(); }).then(function (data) {
        var col = function (name) { return data.columns.indexOf(name); };
        var iName = col(form.getAttribute("data-name")), iSlug = col(form.getAttribute("data-slug"));
        var iSubs = subs.map(col);
        data.rows.forEach(function (r) {
          options.push({ name: r[iName], href: form.getAttribute("data-base") + r[iSlug] + "/",
                         sub: iSubs.map(function (i) { return r[i]; }).filter(Boolean).join(" · ") });
        });
        if (document.activeElement === input && input.value) input.dispatchEvent(new Event("input"));
      });
      return loading;
    }

    attach(input, list, options, function (o) { window.location.href = o.href; });
    input.addEventListener("focus", load);
    form.addEventListener("submit", function (e) {
      if (!options.length) return;           // names not loaded: let the A-Z page answer
      e.preventDefault();
      var found = matches(options, input.value);
      if (found.length) window.location.href = found[0].href;
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("form[data-search]").forEach(setUpSearch);
  });
})();
