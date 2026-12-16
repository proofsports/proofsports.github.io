/* Sort and filter tables in the browser. No library; pages work without it (the tables are
   complete HTML, in their default order, and the filter forms stay hidden).

   <table data-sortable>        each header holds a <button>; selecting it sorts by that column
                                (numbers high to low first, text A to Z and ranks 1 up first;
                                again to reverse).
                                Cells are compared by data-sort if they have one (moves: ▲3 → 3),
                                else data-value; blanks always sort last.
   <th data-renumber>           that column is renumbered 1..n after each sort or filter.
   <form data-filters-for=id>   <select data-filter-key=k> keeps rows whose data-f-k equals the
                                choice ("" = all); <input type=checkbox data-filter-key=k value=v>
                                keeps rows whose data-f-k is v when ticked; <input data-filter-search=k>
                                keeps rows whose data-f-k contains the text (case and accents ignored).
   <p data-count-for=id>        updated to "Showing n of m <noun>".
   <div data-sort-for=id>       view buttons: <button data-sort-col=column> sorts that column high to
                                low; the button for the current sort has aria-pressed="true".
   <table data-url-sort>        ?sort=<column> in the page address sorts by that column on load
                                (so a link can open a view), and sorting updates the address.
   <th class="lead" data-label data-lead-label>
                                a column that can lead: sorting by it swaps it into the place of the
                                leading column (the one with class c-score: the big number with its bar),
                                which takes its place; sorting by any other column brings the first
                                leader back. The leader's header reads data-lead-label, the others data-label.
   <button data-columns-for=id> shows or hides the table's priority-3 columns (.p3): they start
                                hidden once scripts run, so the table opens with its key columns. */
(function () {
  "use strict";

  var NUMERIC = { int: 1, dec1: 1, dec2: 1, dec3: 1, pct1: 1, score: 1, signed1: 1, pct0: 1, money: 1, move: 1 };

  function fold(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  function cellValue(row, index) {
    var cell = row.cells[index];
    if (!cell) return "";
    return cell.hasAttribute("data-sort") ? cell.getAttribute("data-sort") : cell.getAttribute("data-value");
  }

  function renumber(table) {
    var head = table.tHead.rows[0].cells;
    for (var i = 0; i < head.length; i++) {
      if (!head[i].hasAttribute("data-renumber")) continue;
      var n = 0;
      Array.prototype.forEach.call(table.tBodies[0].rows, function (row) {
        if (row.hidden) return;
        n += 1;
        row.cells[i].textContent = String(n);
      });
    }
  }

  function headerIndex(table, column) {
    var cells = table.tHead.rows[0].cells;
    for (var i = 0; i < cells.length; i++) if (cells[i].getAttribute("data-col") === column) return i;
    return -1;
  }

  function showSort(table) {
    var sorted = "";
    Array.prototype.forEach.call(table.tHead.rows[0].cells, function (cell) {
      if (cell.getAttribute("aria-sort") === "descending") sorted = cell.getAttribute("data-col");
    });
    document.querySelectorAll('[data-sort-for="' + table.id + '"] button[data-sort-col]').forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-sort-col") === sorted ? "true" : "false");
    });
    return sorted;
  }

  // Lead columns: the lead slot takes `column`, the other lead slots the rest in their first order. Each
  // slot keeps its classes (the lead slot's c-score look, the others' priorities).
  function setLead(table, column) {
    var head = table.tHead.rows[0].cells, slots = [], now = [];
    for (var i = 0; i < head.length; i++) {
      if (head[i].classList.contains("lead")) { slots.push(i); now.push(head[i].getAttribute("data-col")); }
    }
    if (now.indexOf(column) < 0) return;
    var want = [column].concat(table._leadOrder.filter(function (c) { return c !== column; }));
    if (want.join("\n") === now.join("\n")) return;
    var from = want.map(function (c) { return slots[now.indexOf(c)]; });
    Array.prototype.forEach.call(table.rows, function (row) {
      var at = slots.map(function (i) { return row.cells[i]; });
      var moving = from.map(function (i) { return row.cells[i]; });
      var classes = at.map(function (cell) { return cell.className; });
      var marks = at.map(function (cell) { var m = document.createTextNode(""); row.replaceChild(m, cell); return m; });
      marks.forEach(function (m, k) { row.replaceChild(moving[k], m); moving[k].className = classes[k]; });
    });
    Array.prototype.forEach.call(head, function (th) {
      if (!th.classList.contains("lead")) return;
      var button = th.querySelector("button");
      if (button) button.textContent = th.getAttribute(th.classList.contains("c-score") ? "data-lead-label" : "data-label");
    });
  }

  function updateLead(table, th) {
    if (!table._defaultLead) return;
    setLead(table, th.classList.contains("lead") ? th.getAttribute("data-col") : table._defaultLead);
  }

  function sortBy(table, index, forced) {
    var th = table.tHead.rows[0].cells[index];
    var numeric = NUMERIC[th.getAttribute("data-format")] === 1;
    var current = th.getAttribute("aria-sort");
    var dir;
    if (forced) dir = forced;
    else if (current === "descending") dir = "ascending";
    else if (current === "ascending") dir = "descending";
    // A rank column (data-renumber) starts low to high: back to the table's default order.
    else dir = numeric && !th.hasAttribute("data-renumber") ? "descending" : "ascending";
    var sign = dir === "ascending" ? 1 : -1;

    var body = table.tBodies[0];
    var rows = Array.prototype.slice.call(body.rows);
    rows.forEach(function (row, i) { row._order = i; });
    rows.sort(function (a, b) {
      var x = cellValue(a, index), y = cellValue(b, index);
      if (x === "" || y === "") {
        if (x === "" && y === "") return a._order - b._order;
        return x === "" ? 1 : -1;                         // blanks last either way
      }
      var c;
      if (numeric) {
        var nx = parseFloat(x), ny = parseFloat(y);
        c = isNaN(nx) || isNaN(ny) ? x.localeCompare(y) : nx - ny;
      } else {
        c = fold(x).localeCompare(fold(y));
      }
      return c !== 0 ? c * sign : a._order - b._order;     // stable
    });
    rows.forEach(function (row) { body.appendChild(row); });

    Array.prototype.forEach.call(table.tHead.rows[0].cells, function (cell) {
      cell.setAttribute("aria-sort", cell === th ? dir : "none");
    });
    updateLead(table, th);
    renumber(table);
    showSort(table);
    if (table.hasAttribute("data-url-sort") && window.history && history.replaceState) {
      var url = new URL(window.location.href);
      if (dir === "descending" && !th.hasAttribute("data-default-sort")) url.searchParams.set("sort", th.getAttribute("data-col"));
      else url.searchParams.delete("sort");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }

  function setUpSorting(table) {
    var leader = table.tHead.querySelector("th.lead.c-score");
    table._defaultLead = leader ? leader.getAttribute("data-col") : "";
    table._leadOrder = Array.prototype.map.call(table.tHead.querySelectorAll("th.lead"),
                                                function (th) { return th.getAttribute("data-col"); });
    Array.prototype.forEach.call(table.tHead.rows[0].cells, function (th) {
      var button = th.querySelector("button");
      // cellIndex, not the index at set-up: lead columns move
      if (button) button.addEventListener("click", function () { sortBy(table, th.cellIndex); });
    });
    document.querySelectorAll('[data-sort-for="' + table.id + '"]').forEach(function (bar) {
      bar.querySelectorAll("button[data-sort-col]").forEach(function (b) {
        b.addEventListener("click", function () {
          var i = headerIndex(table, b.getAttribute("data-sort-col"));
          if (i >= 0) sortBy(table, i, "descending");
        });
      });
      bar.hidden = false;
    });
    if (table.hasAttribute("data-url-sort")) {
      var wanted = new URLSearchParams(window.location.search).get("sort");
      var i = wanted ? headerIndex(table, wanted) : -1;
      if (i >= 0 && table.tHead.rows[0].cells[i].getAttribute("aria-sort") !== "descending") sortBy(table, i, "descending");
    }
    showSort(table);
  }

  function setUpFilters(form) {
    var table = document.getElementById(form.getAttribute("data-filters-for"));
    if (!table) return;
    var count = document.querySelector('[data-count-for="' + table.id + '"]');
    var rows = table.tBodies[0].rows;

    function apply() {
      var tests = [];
      form.querySelectorAll("select[data-filter-key]").forEach(function (el) {
        if (el.value) tests.push(function (row) { return row.getAttribute("data-f-" + el.getAttribute("data-filter-key")) === el.value; });
      });
      form.querySelectorAll("input[type=checkbox][data-filter-key]").forEach(function (el) {
        if (el.checked) tests.push(function (row) { return row.getAttribute("data-f-" + el.getAttribute("data-filter-key")) === el.value; });
      });
      form.querySelectorAll("input[data-filter-search]").forEach(function (el) {
        var text = fold(el.value.trim());
        if (text) tests.push(function (row) { return fold(row.getAttribute("data-f-" + el.getAttribute("data-filter-search"))).indexOf(text) !== -1; });
      });
      var shown = 0;
      Array.prototype.forEach.call(rows, function (row) {
        var keep = tests.every(function (test) { return test(row); });
        row.hidden = !keep;
        if (keep) shown += 1;
      });
      if (count) {
        var noun = count.getAttribute("data-noun") || "rows";
        count.textContent = shown === rows.length ? "Showing " + rows.length + " " + noun
                                                  : "Showing " + shown + " of " + rows.length + " " + noun;
      }
      renumber(table);
    }

    form.addEventListener("input", apply);
    form.addEventListener("change", apply);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.hidden = false;
  }

  function setUpColumns(button) {
    var table = document.getElementById(button.getAttribute("data-columns-for"));
    if (!table) return;
    function show(all) {
      table.classList.toggle("cols-compact", !all);
      table.classList.toggle("cols-all", all);
      button.setAttribute("aria-pressed", all ? "true" : "false");
    }
    button.addEventListener("click", function () { show(table.classList.contains("cols-compact")); });
    show(false);
    button.hidden = false;
  }

  /* Every other table that hides columns on phones gets its own "All stats" button there. */
  function addPhoneToggle(table) {
    if (!table.querySelector("th.p2, th.p3") || document.querySelector('button[data-columns-for="' + table.id + '"]')) return;
    var button = document.createElement("button"), box = table.closest(".table-scroll") || table;
    button.type = "button"; button.className = "columns-toggle columns-toggle--phone"; button.textContent = "All stats";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", function () {
      button.setAttribute("aria-pressed", table.classList.toggle("cols-all") ? "true" : "false");
    });
    box.parentNode.insertBefore(button, box);
  }

  document.querySelectorAll("button[data-columns-for]").forEach(setUpColumns);
  document.querySelectorAll("table.data-table").forEach(addPhoneToggle);
  document.querySelectorAll("table[data-sortable]").forEach(setUpSorting);
  document.querySelectorAll("form[data-filters-for]").forEach(setUpFilters);
})();
