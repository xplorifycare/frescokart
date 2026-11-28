/* Runs in <head>, before the page is drawn. Someone coming back from a Meta Instant Form's thank-you button
   (?src=meta-form-...) is already on the list, so join.js shows them a welcome card instead of the sign-up form.
   join.js loads at the end of the page; on a slow connection the form would show until then. This class hides it
   (and gives the hero its short "joined" size) from the first paint. join.js removes the class once it has decided. */
(function () {
  try {
    var q = location.search, lead = JSON.parse(localStorage.getItem("fkj-lead") || "null");
    if (/[?&]src=meta-form/.test(q) && !/[?&]id=/.test(q) && !(lead && lead.id)) document.documentElement.classList.add("from-form");
  } catch (e) {}
})();
