/* How a bundle value is shown: the same rules as proof/format.py, for pages that fill numbers in the
   browser (Head-to-Head). tests/test_site_js.py runs this file under Node against format.py.

   Python formats a float with correct rounding of its exact binary value, and an exact tie (2.5,
   0.125) goes to the even digit; JavaScript's toFixed sends ties away from zero, so fixed() fixes
   those up from the exact decimal expansion. */
(function (root) {
  "use strict";
  var NUMERIC = { int: 1, dec1: 1, dec2: 1, dec3: 1, pct1: 1, score: 1, signed1: 1, pct0: 1, money: 1 };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function fixed(v, places) {
    var s = v.toFixed(places);
    var exact = Math.abs(v).toFixed(Math.min(100, places + 70));
    var frac = exact.split(".")[1] || "";
    if (frac.charAt(places) === "5" && /^0*$/.test(frac.slice(places + 1))) {      // an exact tie
      var cut = exact.slice(0, exact.indexOf(".") + (places ? places + 1 : 0));
      var last = Number(cut.charAt(cut.length - 1));
      if (last % 2 === 0) s = (v < 0 ? "-" : "") + cut;                            // half to even: keep it
    }
    if (s.charAt(0) === "-" && Number(s) === 0) s = s.slice(1);                    // no "-0.0"
    return s;
  }

  function commas(digits) { return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  function day(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
    return m ? MONTHS[Number(m[2]) - 1] + " " + Number(m[3]) + ", " + m[1] : String(value);
  }

  function show(value, fmt) {
    if (value === null || value === undefined) return "";
    if (NUMERIC[fmt]) {
      if (typeof value !== "number" || !isFinite(value)) return String(value);
      if (fmt === "int") return fixed(value, 0);
      if (fmt === "dec2") return fixed(value, 2);
      if (fmt === "dec3") return fixed(value, 3);
      if (fmt === "pct1") return fixed(value * 100, 1) + "%";
      if (fmt === "pct0") return fixed(value * 100, 0) + "%";
      if (fmt === "money") {
        var whole = fixed(Math.abs(value), 0);
        return whole === "0" ? "-" : value > 0 ? "$" + commas(whole) : "($" + commas(whole) + ")";
      }
      if (fmt === "signed1") { var s = fixed(value, 1); return Number(s) > 0 ? "+" + s : s; }
      return fixed(value, 1);
    }
    if (fmt === "date") return day(value);
    return String(value);
  }

  root.ProofFormat = { show: show, fixed: fixed, day: day };
})(typeof window !== "undefined" ? window : globalThis);
