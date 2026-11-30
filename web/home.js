/* FrescoKart home page: English / Malayalam, the live "which place goes first" race from /api/d/board, and tracked
   links to the waiting list. Every [data-join] link goes to /join/ with a src tag, so the admin page shows which
   button (or which incoming link, when the home page itself was opened with ?src=) brought each sign-up.
   The language choice is shared with /join/ (localStorage "fkj-lang"). */
(function () {
  "use strict";

  var T = {
    en: {
      title: "FrescoKart: your nearby shops, in your phone",
      cta_short: "Join the list", board_tag: "FROM YOUR NEARBY SHOPS", pill: "Coming soon across Kerala",
      h1: "Your nearby shops, in your phone.",
      lede: "Fish, meat, vegetables and groceries from the shops you already trust. Many shops, one order, one delivery to your door.",
      cta: "Join the list for your area", trust1: "20 seconds", trust2: "No app", trust3: "No OTP",
      many_t: "Many shops. One order. One delivery.",
      many_s: "Pick from the shops near you that you already know. Fish from one, meat from another, vegetables and groceries from others. Pay once, and one rider brings it all together.",
      s_fish: "Fish stall", s_meat: "Butcher", s_veg: "Vegetable shop", s_grocery: "Grocery",
      one_tag: "1 ORDER · 1 DELIVERY", one_t: "Everything comes together, in one delivery.",
      one_s: "A local rider picks up from each shop and brings it to your door.",
      how_t: "How it works",
      how1: "Join the list for your place.", how1s: "Takes 20 seconds on your phone.",
      how2: "Tell us the shops you trust.", how2s: "We bring your fish stall, butcher and vegetable shop on.",
      how3: "Your place reaches its goal, we start.", how3s: "You hear first on WhatsApp.",
      race_t: "Which place gets FrescoKart first?", race_s: "The places with the most homes on the list go first.",
      race_empty: "No place on the board yet. Yours could be the first.", race_cta: "Add your place",
      work_t: "Shop owners and riders",
      shop_t: "Own a shop nearby?", shop_s: "Get orders from the homes around your shop. We bring the customers and the delivery. Registering is free.",
      shop_cta: "Register my shop",
      rider_t: "Deliver in your own area", rider_s: "Short local trips, and you pick your hours. Register now and we'll call you before we start.",
      rider_cta: "Register as a rider",
      later_t: "Coming later, in the same app", later_s: "After the shops: our own ready-to-cook kits and more.",
      l_kits: "Ready-to-cook kits", l_meals: "Healthy meals", l_fruit: "Cut fruit boxes", l_days: "Order by the day", l_diet: "Diet planner", l_soon: "Later",
      faq_t: "Questions",
      q1: "When will FrescoKart start in my area?",
      a1: "We start place by place. When enough homes in a PIN area join the list, we start there and tell you first on WhatsApp.",
      q2: "Does joining cost anything?",
      a2: "No. Joining is free, with no app and no OTP. We only message you about FrescoKart, and you can stop anytime.",
      q3: "Which shops will be on it?",
      a3: "The ones you already buy from. Tell us their names when you join, and we invite them first.",
      q4: "Can I still order fish kits?",
      a4: "Not right now. We're starting with your nearby shops; our ready-to-cook kits come back later in the same app.",
      last_t: "Be the first in your area.", last_s: "The more homes join, the sooner we start there.",
      f_app: "Get the app", f_wa: "WhatsApp us", f_privacy: "Privacy", made: "Made in Kerala"
    },
    ml: {
      title: "FrescoKart: അടുത്തുള്ള കടകൾ, ഇനി നിങ്ങളുടെ ഫോണിൽ",
      cta_short: "ലിസ്റ്റിൽ ചേരൂ", board_tag: "അടുത്തുള്ള കടകളിൽ നിന്ന്", pill: "കേരളത്തിൽ ഉടൻ",
      h1: "അടുത്തുള്ള കടകൾ, ഇനി നിങ്ങളുടെ ഫോണിൽ.",
      lede: "നിങ്ങൾക്ക് വിശ്വാസമുള്ള അടുത്തുള്ള കടകളിലെ മീൻ, ഇറച്ചി, പച്ചക്കറി, പലചരക്ക്. പല കടകൾ, ഒറ്റ ഓർഡർ, ഒരൊറ്റ ഡെലിവറി — നേരെ വീട്ടുപടിക്കൽ.",
      cta: "നിങ്ങളുടെ സ്ഥലത്തിന്റെ ലിസ്റ്റിൽ ചേരൂ", trust1: "20 സെക്കൻഡ്", trust2: "ആപ്പ് വേണ്ട", trust3: "OTP വേണ്ട",
      many_t: "പല കടകൾ. ഒറ്റ ഓർഡർ. ഒരൊറ്റ ഡെലിവറി.",
      many_s: "നിങ്ങൾക്ക് അറിയാവുന്ന അടുത്തുള്ള കടകളിൽ നിന്ന് തിരഞ്ഞെടുക്കൂ. മീൻ ഒരു കടയിൽ നിന്ന്, ഇറച്ചി മറ്റൊന്നിൽ നിന്ന്, പച്ചക്കറിയും പലചരക്കും വേറെ കടകളിൽ നിന്ന്. ഒറ്റ തവണ പണം നൽകൂ, എല്ലാം ഒരാൾ ഒരുമിച്ച് എത്തിക്കും.",
      s_fish: "മീൻകട", s_meat: "ഇറച്ചിക്കട", s_veg: "പച്ചക്കറിക്കട", s_grocery: "പലചരക്ക് കട",
      one_tag: "1 ഓർഡർ · 1 ഡെലിവറി", one_t: "എല്ലാം ഒരുമിച്ച്, ഒരൊറ്റ ഡെലിവറിയിൽ.",
      one_s: "നാട്ടിലെ ഒരു റൈഡർ ഓരോ കടയിൽ നിന്നും എടുത്ത് നിങ്ങളുടെ വീട്ടിലെത്തിക്കും.",
      how_t: "എങ്ങനെ പ്രവർത്തിക്കുന്നു",
      how1: "നിങ്ങളുടെ സ്ഥലത്തിന്റെ ലിസ്റ്റിൽ ചേരൂ.", how1s: "ഫോണിൽ 20 സെക്കൻഡ് മതി.",
      how2: "നിങ്ങൾക്ക് വിശ്വാസമുള്ള കടകൾ പറയൂ.", how2s: "നിങ്ങളുടെ മീൻകട, ഇറച്ചിക്കട, പച്ചക്കറിക്കട — അവരെ ഞങ്ങൾ കൊണ്ടുവരാം.",
      how3: "ലക്ഷ്യം എത്തിയാൽ ഞങ്ങൾ തുടങ്ങും.", how3s: "ആദ്യം വാട്സ്ആപ്പിൽ അറിയിക്കും.",
      race_t: "FrescoKart ആദ്യം എവിടെ?", race_s: "കൂടുതൽ വീടുകൾ ചേരുന്ന സ്ഥലത്ത് ആദ്യം.",
      race_empty: "ബോർഡിൽ ഇതുവരെ ഒരു സ്ഥലവുമില്ല. ആദ്യം നിങ്ങളുടേതാകട്ടെ.", race_cta: "നിങ്ങളുടെ സ്ഥലം ചേർക്കൂ",
      work_t: "കടയുടമകൾക്കും റൈഡർമാർക്കും",
      shop_t: "നിങ്ങൾക്ക് ഒരു കടയുണ്ടോ?", shop_s: "നിങ്ങളുടെ കടയ്ക്ക് ചുറ്റുമുള്ള വീടുകളിൽ നിന്ന് ഓർഡറുകൾ. കസ്റ്റമറെയും ഡെലിവറിയും ഞങ്ങൾ എത്തിക്കാം. രജിസ്റ്റർ ചെയ്യാൻ ഫീസില്ല.",
      shop_cta: "കട രജിസ്റ്റർ ചെയ്യൂ",
      rider_t: "സ്വന്തം ഏരിയയിൽ ഡെലിവറി", rider_s: "ചെറിയ ലോക്കൽ ട്രിപ്പുകൾ, സമയം നിങ്ങളുടേത്. ഇപ്പോൾ രജിസ്റ്റർ ചെയ്യൂ, തുടങ്ങും മുൻപ് ഞങ്ങൾ വിളിക്കാം.",
      rider_cta: "റൈഡറായി രജിസ്റ്റർ ചെയ്യൂ",
      later_t: "പിന്നാലെ, ഇതേ ആപ്പിൽ", later_s: "കടകൾക്ക് ശേഷം: ഞങ്ങളുടെ സ്വന്തം റെഡി-ടു-കുക്ക് കിറ്റുകളും മറ്റും.",
      l_kits: "റെഡി-ടു-കുക്ക് കിറ്റുകൾ", l_meals: "ഹെൽത്തി മീൽസ്", l_fruit: "കട്ട് ഫ്രൂട്ട് ബോക്സുകൾ", l_days: "ദിവസം തിരിച്ചുള്ള ഓർഡർ", l_diet: "ഡയറ്റ് പ്ലാനർ", l_soon: "പിന്നീട്",
      faq_t: "സംശയങ്ങൾ",
      q1: "എന്റെ സ്ഥലത്ത് എപ്പോൾ തുടങ്ങും?",
      a1: "ഓരോ സ്ഥലത്തായാണ് ഞങ്ങൾ തുടങ്ങുന്നത്. ഒരു പിൻ ഏരിയയിൽ ആവശ്യത്തിന് വീടുകൾ ലിസ്റ്റിൽ ചേർന്നാൽ അവിടെ തുടങ്ങും, ആദ്യം വാട്സ്ആപ്പിൽ അറിയിക്കും.",
      q2: "ലിസ്റ്റിൽ ചേരാൻ പണം വേണോ?",
      a2: "വേണ്ട. ചേരുന്നത് സൗജന്യമാണ്, ആപ്പും OTP-യും വേണ്ട. FrescoKart വിവരങ്ങൾ മാത്രമേ അയക്കൂ, എപ്പോൾ വേണമെങ്കിലും നിർത്താം.",
      q3: "ഏതൊക്കെ കടകൾ ഉണ്ടാകും?",
      a3: "നിങ്ങൾ ഇപ്പോൾ വാങ്ങുന്ന കടകൾ തന്നെ. ചേരുമ്പോൾ അവയുടെ പേര് പറയൂ, അവരെ ആദ്യം ക്ഷണിക്കാം.",
      q4: "ഫിഷ് കിറ്റുകൾ ഇപ്പോൾ ഓർഡർ ചെയ്യാമോ?",
      a4: "ഇപ്പോൾ ഇല്ല. ആദ്യം അടുത്തുള്ള കടകളുമായാണ് തുടങ്ങുന്നത്; ഞങ്ങളുടെ റെഡി-ടു-കുക്ക് കിറ്റുകൾ പിന്നീട് ഇതേ ആപ്പിൽ തിരിച്ചുവരും.",
      last_t: "നിങ്ങളുടെ ഏരിയയിൽ ആദ്യം ചേരൂ.", last_s: "കൂടുതൽ വീടുകൾ ചേർന്നാൽ അവിടെ വേഗം തുടങ്ങും.",
      f_app: "ആപ്പ്", f_wa: "വാട്സ്ആപ്പ്", f_privacy: "സ്വകാര്യത", made: "കേരളത്തിൽ നിർമ്മിച്ചത്"
    }
  };
  // district ids as /api/d/board sends them, with the names from the join page's place list
  var D = {
    thiruvananthapuram: ["Thiruvananthapuram", "തിരുവനന്തപുരം"], kollam: ["Kollam", "കൊല്ലം"], pathanamthitta: ["Pathanamthitta", "പത്തനംതിട്ട"],
    alappuzha: ["Alappuzha", "ആലപ്പുഴ"], kottayam: ["Kottayam", "കോട്ടയം"], idukki: ["Idukki", "ഇടുക്കി"], ernakulam: ["Ernakulam", "എറണാകുളം"],
    thrissur: ["Thrissur", "തൃശ്ശൂർ"], palakkad: ["Palakkad", "പാലക്കാട്"], malappuram: ["Malappuram", "മലപ്പുറം"], kozhikode: ["Kozhikode", "കോഴിക്കോട്"],
    wayanad: ["Wayanad", "വയനാട്"], kannur: ["Kannur", "കണ്ണൂർ"], kasaragod: ["Kasaragod", "കാസർഗോഡ്"]
  };

  var $ = function (id) { return document.getElementById(id); };
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
  var qs = new URLSearchParams(location.search);
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  var langQ = qs.get("lang");
  var lang = (langQ === "ml" || langQ === "en") ? langQ : (lsGet("fkj-lang") || (/^ml\b/i.test(navigator.language || "") ? "ml" : "en"));
  if (lang !== "ml" && lang !== "en") lang = "en";
  // a tagged link to this page (a QR poster, a bio link) keeps its tag on the way to the join page
  var inSrc = (qs.get("src") || "").toLowerCase().replace(/[^a-z0-9._:-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  var board = null;

  function t(k) { var s = T[lang][k]; return s == null ? T.en[k] : s; }

  function joinHref(a) {
    var p = [], role = a.getAttribute("data-role");
    if (role) p.push("role=" + role);
    p.push("src=" + encodeURIComponent(inSrc || a.getAttribute("data-join")));
    if (lang === "ml") p.push("lang=ml");
    return "/join/?" + p.join("&");
  }

  function renderRace() {
    if (!board) return;
    var top = board.zones.filter(function (z) { return z[3] > 0; }).slice(0, 5);  // [pin, name, district, homes, shops, riders]
    var list = $("raceList");
    list.hidden = !top.length;
    $("raceEmpty").hidden = !!top.length;
    list.innerHTML = top.map(function (z, i) {
      var target = (board.targets && board.targets[z[0]]) || board.default_target;
      var pct = Math.max(3, Math.min(100, Math.round(z[3] / target * 100)));
      var dn = D[z[2]] ? D[z[2]][lang === "ml" ? 1 : 0] : z[2];
      if (D[z[2]] && D[z[2]][0] === z[1]) dn = "";  // the area is the district's main town: "Kollam · 691001", not "Kollam Kollam"
      return '<li><span class="rk">' + (i + 1) + '</span><span class="nm">' + esc(z[1]) + " <small>" + (dn ? esc(dn) + " · " : "") + z[0] +
        '</small></span><span class="ct">' + z[3] + " / " + target + '</span><span class="bar"><i style="width:' + pct + '%"></i></span></li>';
    }).join("");
  }

  function apply() {
    document.documentElement.lang = lang;
    document.body.classList.toggle("is-ml", lang === "ml");
    each("[data-lang]", function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
    each("[data-t]", function (el) { el.textContent = t(el.getAttribute("data-t")); });
    each("[data-join]", function (a) { a.href = joinHref(a); });
    document.title = t("title");
    renderRace();
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-lang]");
    if (!b) return;
    lang = b.getAttribute("data-lang");
    lsSet("fkj-lang", lang);
    apply();
  });

  // phones: a bottom button once the hero's button has scrolled away; hidden again from the last call down to the footer
  var stick = $("stick"), watch = [$("heroCta"), document.querySelector(".last"), document.querySelector(".foot")], seen = [true, false, false];
  if (stick && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { seen[watch.indexOf(e.target)] = e.isIntersecting; });
      var on = !seen[0] && !seen[1] && !seen[2];
      stick.classList.toggle("on", on);
      stick.setAttribute("aria-hidden", String(!on));
      stick.querySelector("a").tabIndex = on ? 0 : -1;
    });
    watch.forEach(function (el) { if (el) io.observe(el); });
  }

  apply();
  fetch("/api/d/board").then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.ok) { board = j; renderRace(); }
  }).catch(function () {});
})();
