/* FrescoKart home page: English / Malayalam, the live "which place goes first" race from /api/d/board, tracked links to
   the waiting list, and the motion. Every [data-join] link and PIN box goes to /join/ with a src tag, so the admin page
   shows which button (or which incoming link, when the home page itself was opened with ?src=) brought each sign-up.
   The language choice is shared with /join/ (localStorage "fkj-lang"). */
(function () {
  "use strict";

  var T = {
    en: {
      title: "FrescoKart | Fish, meat & groceries from nearby Kerala shops", skip: "Skip to content",
      n_shops: "Shops", n_how: "How it works", n_race: "Your place", n_work: "Earn with us",
      cta_short: "Join the list", cta_bar: "Join the list for your area", pill: "Coming soon across Kerala",
      h1a: "Your nearby shops,", h1b: "in your phone.",
      lede: "Fish, meat, vegetables and groceries from the shops you already trust.",
      pin_l: "Your PIN code", pin_p: "PIN code", pin_h: "Not sure of your PIN? Just tap Join.", pin_bad: "Kerala PIN codes have 6 digits and start with 67, 68 or 69.",
      trust1: "20 seconds", trust2: "No app", trust3: "No OTP",
      b1a: "Many shops.", b1b: "One order.", b1s: "Fish from one, meat from another, vegetables and groceries from others. Pay once.",
      b2a: "One rider.", b2b: "One delivery.", b2s: "A local rider picks up from each shop and brings it all to your door.",
      s_fish: "Fish stall", s_meat: "Butcher", s_veg: "Vegetable shop", s_grocery: "Grocery",
      r_fish: "Mathi · Chemmeen", r_meat: "Chicken · Mutton", r_veg: "Tomato · Shallots", r_grocery: "Matta rice · Coconut",
      o_to: "Home", o_t: "Your order", o_bar: "1 order", o_bars: "from 4 shops",
      w1: "Mathi", w2: "Ayala", w3: "Chemmeen", w4: "Thakkali", w5: "Ulli", w6: "Nendran", w7: "Matta ari", w8: "Thenga",
      sh_a: "Everything, from shops", sh_b: "you already trust.",
      k_fish: "Fish", k_meat: "Meat", k_veg: "Vegetables", k_groc: "Groceries",
      c_mathi: "Mathi", c_ayala: "Ayala", c_chemmeen: "Chemmeen", c_karimeen: "Karimeen", c_chicken: "Chicken", c_mutton: "Mutton",
      c_rice: "Matta rice", c_coconut: "Coconut", c_tomato: "Tomato", c_shallots: "Shallots", c_curry: "Curry leaves",
      bag_t: "All in one bag", bag_s: "Every shop on your order arrives together.",
      road_t: "Four stops, then your door", road_s: "One local rider, one trip.",
      free_s: "to join the list", time_s: "seconds, on your phone",
      how_a: "Three small steps", how_b: "to get it started.",
      how1: "Join the list for your place.", how1s: "Takes 20 seconds on your phone.",
      how2: "Tell us the shops you trust.", how2s: "We invite them first.",
      how3: "Your place reaches its goal, we start.", how3s: "You hear first on WhatsApp.",
      d_kollam: "Kollam", d_msg: "We're starting in your place!",
      live: "Live now", race_a: "Which place gets", race_b: "FrescoKart first?", race_s: "The places with the most sign-ups go first.",
      race_empty: "No place on the board yet. Yours could be the first.", race_cta: "Add your place",
      home1: "home", homes: "homes", shop1: "shop", shops: "shops", rider1: "rider", riders: "riders", joined: "{n} joined",
      work_a: "Ride or sell", work_b: "in your own area.",
      shop_t: "Own a shop nearby?", shop_s: "Get orders from the homes around your shop. We bring the customers and the delivery. Registering is free.",
      shop_cta: "Register my shop",
      rider_t: "Deliver in your own area", rider_s: "Short local trips, and you pick your hours.", rider_cta: "Register as a rider",
      pay_trip: "Each trip, up to 8 km", pay_shop: "Each extra shop", pay_km: "Each km after 8 km", pay_tips: "Tips you keep",
      pay_bonus: "Bonus for your first 25 trips*", pay_fine: "*When you complete 25 trips. T&C apply.",
      later_a: "Coming later,", later_b: "in the same app.",
      l_kits: "Ready-to-cook kits", l_meals: "Healthy meals", l_fruit: "Cut fruit boxes", l_days: "Order by the day", l_diet: "Diet planner",
      faq_a: "Good to know,", faq_b: "before you join.",
      last_a: "Be the first", last_b: "in your area.", last_s: "The more homes join, the sooner we start there.",
      q1: "When will FrescoKart start in my area?",
      a1: "We start place by place. When enough homes in a PIN area join the list, we start there and tell you first on WhatsApp.",
      q2: "Does joining cost anything?",
      a2: "No. Joining is free, with no app and no OTP. We only message you about FrescoKart, and you can stop anytime.",
      q3: "Which shops will be on it?",
      a3: "The ones you already buy from. Tell us their names when you join, and we invite them first.",
      q4: "Can I still order fish kits?",
      q5: "What is FrescoKart?",
      a5: "FrescoKart is a marketplace of nearby shops in Kerala. You order fish, meat, vegetables and groceries from several shops near you in one order, and one local rider brings it all to your door. We're getting ready to launch, and you can join the list now.",
      q6: "Which places in Kerala will it cover?",
      a6: "You can join from any PIN code in all 14 districts. We start first where the most people join.",
      q7: "Can I deliver or sell with FrescoKart?",
      a7: "Yes, you can register now. Riders will earn ₹40 for each trip up to 8 km and keep 100% of tips. Shops register free, and we bring the customers and the delivery.",
      a4: "Not right now. We're starting with your nearby shops; our ready-to-cook kits come back later in the same app.",
      f_app: "Get the app",
      f_wa: "WhatsApp us",
      f_privacy: "Privacy",
      made: "Made in Kerala"
    },
    ml: {
      title: "FrescoKart | അടുത്തുള്ള കടകളിലെ മീൻ, ഇറച്ചി, പച്ചക്കറി വീട്ടിൽ", skip: "ഉള്ളടക്കത്തിലേക്ക്",
      n_shops: "കടകൾ", n_how: "എങ്ങനെ", n_race: "നിങ്ങളുടെ സ്ഥലം", n_work: "വരുമാനം",
      cta_short: "ലിസ്റ്റിൽ ചേരൂ", cta_bar: "ലിസ്റ്റിൽ ചേരൂ", pill: "കേരളത്തിൽ ഉടൻ",
      h1a: "അടുത്തുള്ള കടകൾ,", h1b: "ഇനി നിങ്ങളുടെ ഫോണിൽ.",
      lede: "നിങ്ങൾക്ക് വിശ്വാസമുള്ള കടകളിലെ മീൻ, ഇറച്ചി, പച്ചക്കറി, പലചരക്ക്.",
      pin_l: "നിങ്ങളുടെ പിൻ കോഡ്", pin_p: "PIN", pin_h: "പിൻ കോഡ് അറിയില്ലേ? നേരെ ചേരാം.", pin_bad: "കേരളത്തിലെ പിൻ കോഡിന് 6 അക്കങ്ങൾ, തുടക്കം 67, 68 അല്ലെങ്കിൽ 69.",
      trust1: "20 സെക്കൻഡ്", trust2: "ആപ്പ് വേണ്ട", trust3: "OTP വേണ്ട",
      b1a: "പല കടകൾ.", b1b: "ഒറ്റ ഓർഡർ.", b1s: "മീൻ ഒരു കടയിൽ നിന്ന്, ഇറച്ചി മറ്റൊന്നിൽ നിന്ന്, പച്ചക്കറിയും പലചരക്കും വേറെ. പണം ഒറ്റത്തവണ.",
      b2a: "ഒരു റൈഡർ.", b2b: "ഒരൊറ്റ ഡെലിവറി.", b2s: "നാട്ടിലെ ഒരു റൈഡർ ഓരോ കടയിൽ നിന്നും എടുത്ത് നിങ്ങളുടെ വീട്ടിലെത്തിക്കും.",
      s_fish: "മീൻകട", s_meat: "ഇറച്ചിക്കട", s_veg: "പച്ചക്കറിക്കട", s_grocery: "പലചരക്ക് കട",
      r_fish: "മത്തി · ചെമ്മീൻ", r_meat: "ചിക്കൻ · മട്ടൻ", r_veg: "തക്കാളി · ഉള്ളി", r_grocery: "മട്ട അരി · തേങ്ങ",
      o_to: "വീട്", o_t: "നിങ്ങളുടെ ഓർഡർ", o_bar: "1 ഓർഡർ", o_bars: "4 കടകളിൽ നിന്ന്",
      w1: "മത്തി", w2: "അയല", w3: "ചെമ്മീൻ", w4: "തക്കാളി", w5: "ഉള്ളി", w6: "നേന്ത്രൻ", w7: "മട്ട അരി", w8: "തേങ്ങ",
      sh_a: "നിങ്ങൾക്ക് വിശ്വാസമുള്ള", sh_b: "കടകളിൽ നിന്ന് എല്ലാം.",
      k_fish: "മീൻ", k_meat: "ഇറച്ചി", k_veg: "പച്ചക്കറി", k_groc: "പലചരക്ക്",
      c_mathi: "മത്തി", c_ayala: "അയല", c_chemmeen: "ചെമ്മീൻ", c_karimeen: "കരിമീൻ", c_chicken: "ചിക്കൻ", c_mutton: "മട്ടൻ",
      c_rice: "മട്ട അരി", c_coconut: "തേങ്ങ", c_tomato: "തക്കാളി", c_shallots: "ചെറിയ ഉള്ളി", c_curry: "കറിവേപ്പില",
      bag_t: "എല്ലാം ഒരു ബാഗിൽ", bag_s: "എല്ലാം ഒരുമിച്ച്, ഒരൊറ്റ ഡെലിവറിയിൽ.",
      road_t: "നാല് കടകൾ, പിന്നെ നിങ്ങളുടെ വീട്", road_s: "ഒരു റൈഡർ, ഒറ്റ ട്രിപ്പ്.",
      free_s: "ലിസ്റ്റിൽ ചേരാൻ", time_s: "സെക്കൻഡ്, ഫോണിൽ തന്നെ",
      how_a: "തുടങ്ങാൻ", how_b: "മൂന്ന് ചെറിയ കാര്യങ്ങൾ.",
      how1: "നിങ്ങളുടെ സ്ഥലത്തിന്റെ ലിസ്റ്റിൽ ചേരൂ.", how1s: "ഫോണിൽ 20 സെക്കൻഡ് മതി.",
      how2: "നിങ്ങൾക്ക് വിശ്വാസമുള്ള കടകൾ പറയൂ.", how2s: "അവരെ ഞങ്ങൾ ആദ്യം ക്ഷണിക്കും.",
      how3: "ലക്ഷ്യം എത്തിയാൽ ഞങ്ങൾ തുടങ്ങും.", how3s: "ആദ്യം വാട്സ്ആപ്പിൽ അറിയിക്കും.",
      d_kollam: "കൊല്ലം", d_msg: "നിങ്ങളുടെ സ്ഥലത്ത് തുടങ്ങുന്നു!",
      live: "ഇപ്പോൾ ലൈവ്", race_a: "FrescoKart", race_b: "ആദ്യം എവിടെ?", race_s: "കൂടുതൽ പേർ ചേരുന്ന സ്ഥലത്ത് ആദ്യം.",
      race_empty: "ബോർഡിൽ ഇതുവരെ ഒരു സ്ഥലവുമില്ല. ആദ്യം നിങ്ങളുടേതാകട്ടെ.", race_cta: "സ്ഥലം ചേർക്കൂ", race_cta_bar: "ലിസ്റ്റിൽ ചേരൂ",
      home1: "വീട്", homes: "വീടുകൾ", shop1: "കട", shops: "കടകൾ", rider1: "റൈഡർ", riders: "റൈഡർമാർ", joined: "{n} പേർ",
      work_a: "റൈഡറോ കടയുടമയോ?", work_b: "സ്വന്തം ഏരിയയിൽ വരുമാനം.",
      shop_t: "നിങ്ങൾക്ക് ഒരു കടയുണ്ടോ?", shop_s: "നിങ്ങളുടെ കടയ്ക്ക് ചുറ്റുമുള്ള വീടുകളിൽ നിന്ന് ഓർഡറുകൾ. കസ്റ്റമറെയും ഡെലിവറിയും ഞങ്ങൾ എത്തിക്കാം. രജിസ്റ്റർ ചെയ്യാൻ ഫീസില്ല.",
      shop_cta: "കട രജിസ്റ്റർ ചെയ്യൂ",
      rider_t: "സ്വന്തം ഏരിയയിൽ ഡെലിവറി", rider_s: "ചെറിയ ലോക്കൽ ട്രിപ്പുകൾ, സമയം നിങ്ങളുടേത്.", rider_cta: "റൈഡറായി രജിസ്റ്റർ ചെയ്യൂ",
      pay_trip: "ഓരോ ട്രിപ്പിനും, 8 കി.മീ. വരെ", pay_shop: "ഓരോ അധിക കടയ്ക്കും", pay_km: "8 കി.മീ. കഴിഞ്ഞാൽ ഓരോ കി.മീ.ക്കും", pay_tips: "ടിപ്പ് മുഴുവൻ നിങ്ങൾക്ക്",
      pay_bonus: "ആദ്യ 25 ട്രിപ്പിന് ബോണസ്*", pay_fine: "*25 ട്രിപ്പ് പൂർത്തിയാക്കിയാൽ. നിബന്ധനകൾ ബാധകം.",
      later_a: "പിന്നാലെ,", later_b: "ഇതേ ആപ്പിൽ.",
      l_kits: "റെഡി-ടു-കുക്ക് കിറ്റുകൾ", l_meals: "ഹെൽത്തി മീൽസ്", l_fruit: "കട്ട് ഫ്രൂട്ട് ബോക്സുകൾ", l_days: "ദിവസം തിരിച്ചുള്ള ഓർഡർ", l_diet: "ഡയറ്റ് പ്ലാനർ",
      faq_a: "ചേരും മുൻപ്", faq_b: "അറിയാൻ.",
      last_a: "നിങ്ങളുടെ ഏരിയയിൽ", last_b: "ആദ്യം ചേരൂ.", last_s: "കൂടുതൽ വീടുകൾ ചേർന്നാൽ അവിടെ വേഗം തുടങ്ങും.",
      q1: "എന്റെ സ്ഥലത്ത് എപ്പോൾ തുടങ്ങും?",
      a1: "ഓരോ സ്ഥലത്തായാണ് ഞങ്ങൾ തുടങ്ങുന്നത്. ഒരു പിൻ ഏരിയയിൽ ആവശ്യത്തിന് വീടുകൾ ലിസ്റ്റിൽ ചേർന്നാൽ അവിടെ തുടങ്ങും, ആദ്യം വാട്സ്ആപ്പിൽ അറിയിക്കും.",
      q2: "ലിസ്റ്റിൽ ചേരാൻ പണം വേണോ?",
      a2: "വേണ്ട. ചേരുന്നത് സൗജന്യമാണ്, ആപ്പും OTP-യും വേണ്ട. FrescoKart വിവരങ്ങൾ മാത്രമേ അയക്കൂ, എപ്പോൾ വേണമെങ്കിലും നിർത്താം.",
      q3: "ഏതൊക്കെ കടകൾ ഉണ്ടാകും?",
      a3: "നിങ്ങൾ ഇപ്പോൾ വാങ്ങുന്ന കടകൾ തന്നെ. ചേരുമ്പോൾ അവയുടെ പേര് പറയൂ, അവരെ ആദ്യം ക്ഷണിക്കാം.",
      q4: "ഫിഷ് കിറ്റുകൾ ഇപ്പോൾ ഓർഡർ ചെയ്യാമോ?",
      q5: "എന്താണ് FrescoKart?",
      a5: "കേരളത്തിലെ അടുത്തുള്ള കടകളെ ഒരുമിച്ചു കൊണ്ടുവരുന്ന ഓൺലൈൻ മാർക്കറ്റാണ് FrescoKart. പല കടകളിലെ മീനും ഇറച്ചിയും പച്ചക്കറിയും പലചരക്കും ഒറ്റ ഓർഡറിൽ വാങ്ങാം, ഒരു റൈഡർ എല്ലാം വീട്ടിലെത്തിക്കും. ഉടൻ തുടങ്ങും, ഇപ്പോൾ ലിസ്റ്റിൽ ചേരാം.",
      q6: "കേരളത്തിൽ എവിടെയൊക്കെ ഉണ്ടാകും?",
      a6: "14 ജില്ലകളിൽ ഏത് പിൻ കോഡിൽ നിന്നും ചേരാം. കൂടുതൽ പേർ ചേരുന്ന സ്ഥലത്ത് ആദ്യം.",
      q7: "റൈഡറായോ കടയുടമയായോ ചേരാമോ?",
      a7: "ചേരാം, ഇപ്പോൾ രജിസ്റ്റർ ചെയ്യാം. റൈഡർമാർക്ക് 8 കി.മീ. വരെ ഓരോ ട്രിപ്പിനും ₹40, ടിപ്പ് മുഴുവൻ സ്വന്തം. കടകൾക്ക് രജിസ്ട്രേഷൻ സൗജന്യം; കസ്റ്റമറെയും ഡെലിവറിയും ഞങ്ങൾ കൊണ്ടുവരും.",
      a4: "ഇപ്പോൾ ഇല്ല. ആദ്യം അടുത്തുള്ള കടകളുമായാണ് തുടങ്ങുന്നത്; ഞങ്ങളുടെ റെഡി-ടു-കുക്ക് കിറ്റുകൾ പിന്നീട് ഇതേ ആപ്പിൽ തിരിച്ചുവരും.",
      f_app: "ആപ്പ്",
      f_wa: "വാട്സ്ആപ്പ്",
      f_privacy: "സ്വകാര്യത",
      made: "കേരളത്തിൽ നിർമ്മിച്ചത്"
    }
  };
  // district ids as /api/d/board sends them, with the names from the join page's place list
  var D = {
    thiruvananthapuram: ["Thiruvananthapuram", "തിരുവനന്തപുരം"], kollam: ["Kollam", "കൊല്ലം"], pathanamthitta: ["Pathanamthitta", "പത്തനംതിട്ട"],
    alappuzha: ["Alappuzha", "ആലപ്പുഴ"], kottayam: ["Kottayam", "കോട്ടയം"], idukki: ["Idukki", "ഇടുക്കി"], ernakulam: ["Ernakulam", "എറണാകുളം"],
    thrissur: ["Thrissur", "തൃശ്ശൂർ"], palakkad: ["Palakkad", "പാലക്കാട്"], malappuram: ["Malappuram", "മലപ്പുറം"], kozhikode: ["Kozhikode", "കോഴിക്കോട്"],
    wayanad: ["Wayanad", "വയനാട്"], kannur: ["Kannur", "കണ്ണൂർ"], kasaragod: ["Kasaragod", "കാസർഗോഡ്"]
  };

  // where each district sits on the dotted map (kerala.svg), in % of its width and height
  var MAP = { thiruvananthapuram: [80.5, 93.4], kollam: [68, 85.4], pathanamthitta: [74.8, 77.3], alappuzha: [58.6, 72.1], kottayam: [65, 70.2], idukki: [81.6, 64.5], ernakulam: [57.1, 61.7],
    thrissur: [53, 49.7], palakkad: [69.5, 44.3], malappuram: [48.1, 38.7], kozhikode: [37.6, 33.9], wayanad: [48.1, 26.3], kannur: [22.6, 20.6], kasaragod: [8.3, 7] };

  var doc = document.documentElement;
  var $ = function (id) { return document.getElementById(id); };
  var all = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var qs = new URLSearchParams(location.search);
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // ---------- language, links, PIN box ----------
  // /ml/ is this same page with the Malayalam words already in it (written by build_search.py), so it can be found in search
  var langQ = qs.get("lang") || (/^\/ml\//.test(location.pathname) ? "ml" : "");
  var lang = (langQ === "ml" || langQ === "en") ? langQ : (lsGet("fkj-lang") || (/^ml\b/i.test(navigator.language || "") ? "ml" : "en"));
  if (lang !== "ml" && lang !== "en") lang = "en";
  // a tagged link to this page (a QR poster, a bio link) keeps its tag on the way to the join page
  var inSrc = (qs.get("src") || "").toLowerCase().replace(/[^a-z0-9._:-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  var board = null;

  function t(k) { var s = T[lang][k]; return s == null ? T.en[k] : s; }

  function joinUrl(src, role, pin) {
    var p = [];
    if (role) p.push("role=" + role);
    p.push("src=" + encodeURIComponent(inSrc || src));
    if (lang === "ml") p.push("lang=ml");
    return "/join/" + (pin || "") + "?" + p.join("&");
  }

  function apply() {
    doc.lang = lang;
    document.body.classList.toggle("is-ml", lang === "ml");
    all("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
    all("[data-t]").forEach(function (el) { el.textContent = t(el.getAttribute("data-t")); });
    all("[data-tp]").forEach(function (el) { el.placeholder = t(el.getAttribute("data-tp")); });
    all("[data-join]").forEach(function (a) { a.href = joinUrl(a.getAttribute("data-join"), a.getAttribute("data-role")); });
    all("a.brand").forEach(function (a) { a.href = lang === "ml" ? "/ml/" : "/"; });
    document.title = t("title");
    renderRace();
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-lang]");
    if (!b) return;
    lang = b.getAttribute("data-lang");
    lsSet("fkj-lang", lang);
    qs.delete("lang");
    if (history.replaceState) history.replaceState(null, "", (lang === "ml" ? "/ml/" : "/") + (qs.toString() ? "?" + qs : "") + location.hash);
    apply();
    measure();
  });

  var PIN = /^6[789]\d{4}$/;
  all("form[data-pin]").forEach(function (f) {
    var inp = f.querySelector("input[type=text]"), hint = f.querySelector(".pin-h");
    function say(bad) { f.classList.toggle("bad", bad); hint.textContent = t(bad ? "pin_bad" : "pin_h"); inp.setAttribute("aria-invalid", String(bad)); }
    inp.addEventListener("input", function () {
      var v = inp.value.replace(/\D/g, "").slice(0, 6);
      if (v !== inp.value) inp.value = v;
      if (f.classList.contains("bad")) say(false);
      f.classList.toggle("good", PIN.test(v));
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      if (v && !PIN.test(v)) { f.classList.remove("bad"); void f.offsetWidth; say(true); inp.focus(); return; }
      location.href = joinUrl(f.getAttribute("data-pin"), "", v);
    });
  });

  // ---------- the live race ----------
  // the race counts everyone: homes, shops and riders, each with its own colour in the bar
  function all3(a) { return (a[0] || 0) + (a[1] || 0) + (a[2] || 0); }
  function mixBar(a, max) {
    return '<span class="bar mix">' + a.map(function (n, i) { return n ? '<i class="m' + i + '" style="width:' + (n / max * 100).toFixed(1) + '%"></i>' : ""; }).join("") + "</span>";
  }
  function renderRace() {
    if (!board) return;
    var top = board.zones.slice(0, 5), most = top[0] ? all3(top[0].slice(3)) : 1;  // [pin, name, district, homes, shops, riders], most sign-ups first
    var list = $("raceList");
    list.hidden = !top.length;
    $("raceEmpty").hidden = !!top.length;
    list.innerHTML = top.map(function (z, i) {
      var dn = D[z[2]] ? D[z[2]][lang === "ml" ? 1 : 0] : z[2];
      if (D[z[2]] && D[z[2]][0] === z[1]) dn = "";  // the area is the district's main town: "Kollam · 691001", not "Kollam Kollam"
      return '<li><span class="rk">' + (i + 1) + '</span><span class="nm">' + esc(z[1]) + " <small>" + (dn ? '<span class="dn">' + esc(dn) + " · </span>" : "") + z[0] +
        '</small></span><span class="ct">' + esc(t("joined").replace("{n}", all3(z.slice(3)))) + "</span>" + mixBar(z.slice(3), most) + "</li>";
    }).join("");
    var sum = [0, 1, 2].map(function (i) { return Object.keys(board.districts).reduce(function (n, d) { return n + board.districts[d][i]; }, 0); });
    $("mixKey").innerHTML = [["home1", "homes"], ["shop1", "shops"], ["rider1", "riders"]].map(function (w, i) { return sum[i] ? '<span><i class="m' + i + '"></i>' + sum[i] + " " + esc(t(w[sum[i] === 1 ? 0 : 1])) + "</span>" : ""; }).join("");
    // the map: one pin for each district with people on the list, the four busiest with a label
    var ds = Object.keys(board.districts).map(function (k) { return { id: k, n: all3(board.districts[k]) }; }).filter(function (d) { return MAP[d.id] && d.n; })
      .sort(function (a, b) { return b.n - a.n; });
    $("mapPins").innerHTML = ds.map(function (d, i) {
      var m = MAP[d.id];
      return '<div class="mp l' + (i ? "" : " top") + '" style="left:' + m[0] + "%;top:" + m[1] + '%"><img src="/img/home/pin.webp" alt="" width="240" height="385">' +
        (i < 4 && D[d.id] ? "<span>" + esc(D[d.id][lang === "ml" ? 1 : 0]) + " · " + d.n + "</span>" : "") + "</div>";
    }).join("");
  }

  // ---------- motion ----------
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window);
  if (still) doc.classList.add("still");
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var mix = function (a, b, k) { return a + (b - a) * k; };
  var seg = function (p, a, b) { var k = clamp((p - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };       // eased 0..1 between a and b
  var back = function (k) { k = clamp(k, 0, 1) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; };              // overshoots, then settles

  var scene = $("scene"), stage = $("stage"), box = document.querySelector(".world-box"), world = $("world"), phone = $("phone"), house = $("house"), rider = $("rider3");
  var beats = all(".beat"), shops = all(".shop3"), shades = all(".gs"), rows = all(".row"), flies = all(".fly"), lineA = document.querySelector(".lines-a");
  var sMap = $("sMap"), sOrder = $("sOrder"), oBar = document.querySelector(".o-bar"), cue = $("cue");
  var V = { w: 0, h: 0, top: 0, len: 1, wide: false, u: 1 };
  var S = { p: 0, tp: 0, mx: 0, my: 0, tmx: 0, tmy: 0, t0: 0, intro: still ? 1 : 0 };

  // The three poses of the phone, in the scene's own units: lying on the table, upright as an order, turned aside for the rider.
  // On phones each pose is centred in the space its own words leave free, so x, y and s are worked out in measure().
  var POSE = [];
  var SPOT = [[-86, 128], [-86, -104], [92, -98], [92, 134]];            // where the shops stand on the lying screen
  var FLY = {                                                          // x, y, depth, tilt, size; then the order row each one drops into
    fish: [-172, -196, 150, -4, 158, 0], coco: [246, -214, 70, 6, 146, 3], tom: [-264, 82, 230, -8, 74, 2], drum: [262, 92, 230, 10, 104, 1],
    chil: [-316, 196, 120, 8, 100, 2], leaf: [-34, -262, 30, 14, 42, 2], leaf2: [-262, -110, 10, -70, 36, 2], slice: [92, -246, 90, 0, 66, 2]
  };
  var FLYM = { fish: [-150, -138, 110, -6, 70, 0], coco: [140, -206, 60, 6, 66, 3], tom: [-160, 18, 170, -8, 46, 2], drum: [152, 56, 150, 10, 58, 1],
    chil: [-150, 84, 120, 8, 0, 2], leaf: [62, -150, 20, 14, 26, 2], leaf2: [-92, -160, 10, -70, 22, 2], slice: [124, 128, 90, 0, 36, 2] };

  function measure() {
    V.w = window.innerWidth; V.h = stage.offsetHeight; V.wide = V.w >= 1000;
    V.top = scene.offsetTop; V.len = Math.max(1, scene.offsetHeight - V.h);
    if (V.wide) {
      V.u = Math.min(box.offsetWidth / 780, V.h / 800);
      POSE = [{ x: 34, y: 74, s: 1.3, rx: 54, ry: 0, rz: 32 }, { x: 0, y: 36, s: 1.05, rx: 4, ry: -14, rz: 0 }, { x: 196, y: 0, s: .92, rx: 5, ry: -30, rz: 2 }];
      POSE.forEach(function (q) { q.u = 1; });
    } else {
      V.u = 1;
      var top = document.querySelector(".copy").offsetTop, H = V.h - 8;
      POSE = beats.map(function (b, i) {
        var y0 = top + b.offsetHeight + (i ? 14 : 6), free = H - y0, u = [Math.min(free / 424, V.w / 376, 1.9), Math.min(free / 640, V.w / 380, 1.5), Math.min(free / 520, V.w / 384, 1.7)][i];
        return { u: u, x: [6, 0, 78][i] * u, y: y0 + free / 2 - V.h / 2 + [54 + Math.max(0, .88 - u) * 230 + Math.max(0, .46 - u) * 1000, 4, -8][i] * u, s: [.94, 1, .84][i] * u, rx: [54, 4, 5][i], ry: [0, -12, -26][i], rz: [32, 0, 2][i], cy: y0 + free / 2 - V.h / 2 };
      });
    }
    V.hot = true; kick();
  }

  function place(el, x, y, z, rx, ry, rz, s) {
    el.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px," + z.toFixed(2) + "px) rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) rotateZ(" + rz.toFixed(2) + "deg) scale(" + s.toFixed(4) + ")";
  }

  function drawScene(p, intro) {
    var P = POSE, up = seg(p, .05, .4), off = seg(p, .6, .86), A = P[0], B = P[1], C = P[2];
    var g = function (k) { return mix(mix(A[k], B[k], up), C[k], off); };
    var rx = g("rx"), ry = g("ry"), rz = g("rz"), rise = back(intro / .55);
    world.style.transform = "scale3d(" + V.u + "," + V.u + "," + V.u + ") rotateX(" + (-S.my * 5).toFixed(2) + "deg) rotateY(" + (S.mx * 8).toFixed(2) + "deg)";
    place(phone, g("x"), g("y") + (1 - rise) * 120, 0, rx + (1 - rise) * 22, ry, rz - (1 - rise) * 26, g("s") * mix(.82, 1, rise));

    var swap = seg(p, .16, .3);
    sOrder.style.opacity = swap; sMap.style.visibility = swap > .99 ? "hidden" : "";
    shops.forEach(function (el, i) {
      var land = seg(p, .13 + i * .035, .33 + i * .035), pop = back((intro - .26 - i * .085) / .34), up0 = 1 - land;
      var x = mix(SPOT[i][0], -83, land), y = mix(SPOT[i][1], -106 + i * 94, land), s = mix(1.02 * Math.max(pop, .001), .4, land);
      // standing up on the lying phone means undoing the phone's own turn; once landed it lies flat on the screen
      el.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px," + (30 * up0 + Math.sin(land * Math.PI) * 130 + 3).toFixed(2) + "px) rotateZ(" + (-rz * up0).toFixed(2) + "deg) rotateY(" + (-ry * up0).toFixed(2) + "deg) rotateX(" + (-rx * up0).toFixed(2) + "deg) scale(" + s.toFixed(4) + ")";
      shades[i].style.transform = "translate3d(" + SPOT[i][0] + "px," + (SPOT[i][1] - 6) + "px,.6px)";
      shades[i].style.opacity = clamp(1 - land * 3, 0, 1) * clamp(pop, 0, 1);
      rows[i].classList.toggle("in", land > .97);
    });
    oBar.classList.toggle("on", p > .46);

    var F = V.wide ? FLY : FLYM;
    flies.forEach(function (el, i) {
      var f = F[el.getAttribute("data-fly")], go = seg(p, .1 + i * .018, .3 + i * .018), out = back((intro - .34 - i * .035) / .4);
      var ex = B.x - 83 * B.s, ey = B.y + (-143 + f[5] * 94) * B.s, fx = f[0] * A.u, fy = V.wide ? f[1] : A.cy + (f[1] + 26) * A.u;
      var x = mix(mix(A.x, fx, out), ex, go), y = mix(mix(A.y, fy, out), ey, go) - Math.sin(go * Math.PI) * 60;
      place(el, x, y, mix(f[2], 30, go), 0, go * 30, f[3] + go * 220, Math.max(.001, f[4] / 160 * A.u * mix(.2, 1, clamp(out, 0, 1.2)) * mix(1, .22, go)));
      el.style.opacity = clamp(out * 2, 0, 1) * (1 - seg(go, .8, 1));
    });

    // the rider: waits on the road below the phone, leaves, then comes back with everything
    var gone = seg(p, .06, .26), inn = seg(p, .6, .9), rin = back((intro - .5) / .5), W = V.wide;
    var r0 = W ? [-172, 262, .44] : [-98 * A.u, A.cy + (132 - Math.max(0, .88 - A.u) * 60) * A.u, .28 * A.u], r1 = W ? [34, 338, 1.12] : [-8 * C.u, C.cy + 226 * C.u, .92 * C.u], far = W ? 620 : 330;
    if (p < .5) place(rider, r0[0] - gone * far + (1 - rin) * 150, r0[1] + gone * 150 - (1 - rin) * 70, W ? 400 : 300, 0, 0, 0, r0[2] * Math.max(rin, .001) * (1 + gone * .5));
    else place(rider, mix(W ? 760 : 380, r1[0], inn), mix(r1[1] - 120, r1[1], inn), W ? 250 : 210, 0, 0, 0, r1[2] * mix(.8, 1, inn));
    rider.style.visibility = (p < .5 ? gone > .99 : inn < .01) ? "hidden" : "";
    var hs = seg(p, .66, .94), h1 = W ? [-164, 196, .9] : [-98 * C.u, C.cy + 84 * C.u, .62 * C.u];
    place(house, h1[0] - (1 - hs) * 90, h1[1] + (1 - hs) * 60, 40, 0, 0, 0, h1[2] * mix(.7, 1, back(hs)));
    house.style.opacity = hs;

    lineA.style.transform = "translate3d(" + (-p * V.w * (V.wide ? .28 : 1.1) - S.mx * 14).toFixed(1) + "px,0,0)";
    var show = [1 - seg(p, .05, .16), seg(p, .15, .27) * (1 - seg(p, .53, .62)), seg(p, .59, .71)], ty = [-70 * seg(p, .05, .2), 60 * (1 - seg(p, .15, .3)) - 60 * seg(p, .53, .65), 60 * (1 - seg(p, .59, .74))];
    beats.forEach(function (b, i) { b.style.opacity = show[i].toFixed(3); b.style.visibility = show[i] < .02 ? "hidden" : "visible"; b.style.transform = "translate3d(0," + ty[i].toFixed(1) + "px,0)"; });
    cue.style.opacity = 1 - seg(p, .01, .08);
  }

  // tiles: pictures lean out towards you, and drift a little as the page scrolls
  var tiles = all("[data-tilt]").map(function (el) { return { el: el, on: false, mx: 0, my: 0, arts: all(".art", el).map(function (a) { return { el: a, z: +a.getAttribute("data-z"), px: +a.getAttribute("data-px"), r: +a.getAttribute("data-rot") }; }) }; });
  function drawTile(q) {
    var b = q.el.getBoundingClientRect(), v = clamp((b.top + b.height / 2 - V.h / 2) / V.h, -1, 1);
    q.arts.forEach(function (a) {
      a.el.style.transform = "translate3d(" + (q.mx * a.z * .22).toFixed(1) + "px," + (q.my * a.z * .18 + v * -a.px * 1.6).toFixed(1) + "px," + (still ? 0 : a.z) + "px) rotate(" + (a.r * v * 1.8 + q.mx * 2).toFixed(2) + "deg)";
    });
  }

  // the road: the rider's place on it follows the scroll
  var road = $("road"), ride = $("ride"), path = $("roadP"), stops = all(".stop"), L = path.getTotalLength(), names = $("names"), map3 = $("map3"), roadOn = false, raceOn = false, roadK = 0;
  function drawRoad(snap) {
    var b = road.getBoundingClientRect(), k = clamp((V.h * .86 - b.top) / (V.h * .72), 0, 1);
    roadK = snap || still ? k : mix(roadK, k, .12);
    var pt = path.getPointAtLength(L * mix(.045, .775, roadK));
    ride.style.left = (pt.x / 760 * 100).toFixed(2) + "%"; ride.style.top = (pt.y / 250 * 100).toFixed(2) + "%";
    stops.forEach(function (s) { s.classList.toggle("hit", Math.abs(pt.x / 7.6 - parseFloat(s.getAttribute("data-x"))) < 7); });
    return Math.abs(k - roadK) > .002;
  }
  [88, 70, 51, 33.5].forEach(function (x, i) { stops[i].setAttribute("data-x", x); });
  names.appendChild(names.firstElementChild.cloneNode(true));

  var raf = 0, last = 0, lastY = -1;
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    var dt = Math.min(50, now - (last || now)); last = now;
    var y = window.pageYOffset, busy = false, ease = 1 - Math.pow(.0009, dt / 1000 * 1.9);
    if (S.intro < 1 && S.t0) { S.intro = clamp((now - S.t0) / 1900, 0, 1); busy = true; }
    S.tp = clamp((y - V.top) / V.len, 0, 1);
    S.p = still ? 0 : mix(S.p, S.tp, ease); if (Math.abs(S.p - S.tp) < .0004) S.p = S.tp; else busy = true;
    S.mx = mix(S.mx, S.tmx, ease * .7); S.my = mix(S.my, S.tmy, ease * .7);
    if (Math.abs(S.mx - S.tmx) + Math.abs(S.my - S.tmy) > .002) busy = true;
    if (y < V.top + V.len + V.h && (busy || V.hot || y !== lastY)) drawScene(S.p, S.intro);
    if (y !== lastY || V.hot) {
      tiles.forEach(function (q) { if (q.on) drawTile(q); });
      if (!still) {
        var nb = names.parentNode.getBoundingClientRect();
        if (nb.bottom > -50 && nb.top < V.h + 50) { var half = names.firstElementChild.offsetWidth; names.style.transform = "translate3d(" + (-((V.h - nb.top) * .55 % half)).toFixed(1) + "px,0,0) skewX(" + clamp((y - lastY) * -.06, -5, 5).toFixed(2) + "deg)"; }
        var lb = $("last").getBoundingClientRect();
        if (lb.top < V.h && lb.bottom > 0) $("lastRide").style.transform = "translate3d(" + (-clamp((V.h - lb.top) / (lb.height * 1.1), 0, 1) * V.w * .62).toFixed(1) + "px,0,0)";
        if (raceOn) { var m = map3.getBoundingClientRect(); map3.style.setProperty("--mz", (mix(-12, 16, clamp((V.h - m.top) / (V.h + m.height), 0, 1))).toFixed(2) + "deg"); }
      }
    }
    if (roadOn && drawRoad(false)) busy = true;
    lastY = y; V.hot = false;
    if (busy) kick(); else last = 0;
  }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", function () { if (window.innerWidth !== V.w || Math.abs(stage.offsetHeight - V.h) > 1) measure(); });
  // the words can change height when their font arrives or the language changes
  if ("ResizeObserver" in window) { var ro = new ResizeObserver(function () { measure(); }); beats.forEach(function (b) { ro.observe(b); }); }

  if (!still && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    stage.addEventListener("pointermove", function (e) { S.tmx = e.clientX / V.w * 2 - 1; S.tmy = e.clientY / V.h * 2 - 1; kick(); });
    stage.addEventListener("pointerleave", function () { S.tmx = S.tmy = 0; kick(); });
    tiles.forEach(function (q) {
      q.el.addEventListener("pointermove", function (e) {
        var b = q.el.getBoundingClientRect(); q.mx = clamp((e.clientX - b.left) / b.width * 2 - 1, -1, 1); q.my = clamp((e.clientY - b.top) / b.height * 2 - 1, -1, 1);
        q.el.classList.add("hot"); q.el.style.setProperty("--ry", (q.mx * 4.5).toFixed(2) + "deg"); q.el.style.setProperty("--rx", (-q.my * 3.5).toFixed(2) + "deg"); drawTile(q);
      });
      q.el.addEventListener("pointerleave", function () { q.mx = q.my = 0; q.el.classList.remove("hot"); q.el.style.setProperty("--ry", "0deg"); q.el.style.setProperty("--rx", "0deg"); drawTile(q); });
    });
  }

  // one-time counts: 20 seconds, and the ₹40
  function count(el, to, ms, done) {
    if (still) { el.textContent = to; return; }
    var a = performance.now();
    (function step(n) { var k = clamp((n - a) / ms, 0, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); else if (done) done(); })(a);
  }

  if (!still) {
    var seen = new IntersectionObserver(function (es) {
      var n = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target; seen.unobserve(el);
        el.style.transitionDelay = (n++ * 70) + "ms"; el.classList.add("seen");
        setTimeout(function () { el.style.transitionDelay = ""; }, 1100);
        if (el.id === "later") all("li", el).forEach(function (li, i) { li.style.transitionDelay = i * 80 + "ms"; li.classList.add("seen"); setTimeout(function () { li.style.transitionDelay = ""; }, 1300); });
        if (el.classList.contains("t-time")) { count($("secs"), 20, 1500); el.querySelector(".r-on").animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 1500, easing: "cubic-bezier(.2,.8,.2,1)" }); }
        if (el.classList.contains("t-rider")) count($("pay40"), 40, 1100);
      });
    }, { threshold: .12, rootMargin: "0px 0px -6% 0px" });
    all(".rise, .bento > .tile, .race, #later").forEach(function (el) { seen.observe(el); });
    var live = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("on", e.isIntersecting); }); }, { threshold: .25 });
    all("[data-play]").forEach(function (el) { live.observe(el); });
  }
  if ("IntersectionObserver" in window) {
    var near = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var q = tiles.filter(function (x) { return x.el === e.target; })[0];
        if (q) { q.on = e.isIntersecting; if (q.on) drawTile(q); }
        else if (e.target === road) { roadOn = e.isIntersecting; if (roadOn) { drawRoad(false); kick(); } }
        else { raceOn = e.isIntersecting; if (raceOn) $("raceList").classList.add("go-on"); }
      });
    }, { rootMargin: "120px 0px" });
    tiles.forEach(function (q) { near.observe(q.el); }); near.observe(road); near.observe(document.querySelector(".race"));
    // the strips that slide sideways: fetch all their pictures a little before they are needed
    var strips = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (!e.isIntersecting) return; strips.unobserve(e.target); all("img", e.target).forEach(function (i) { i.loading = "eager"; }); });
    }, { rootMargin: "900px 0px" });
    strips.observe(names.parentNode); strips.observe($("later"));
    // phones: the floating button once the scene has gone by; hidden again from the last call down to the footer
    var stick = $("stick"), watch = [scene, $("last"), document.querySelector(".foot"), document.querySelector(".t-rider"), document.querySelector(".t-own")], vis = [true, false, false, false, false];
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { vis[watch.indexOf(e.target)] = e.isIntersecting; });
      var on = !vis.some(Boolean);
      stick.classList.toggle("on", on); stick.setAttribute("aria-hidden", String(!on)); stick.querySelector("a").tabIndex = on ? 0 : -1;
    });
    watch.forEach(function (el) { io.observe(el); });
  } else $("raceList").classList.add("go-on");

  // the scene starts once its shops are ready to be seen, or after a moment on a slow line
  function start() { if (S.t0) return; S.t0 = performance.now(); phone.classList.add("lit"); world.classList.add("lit"); measure(); }
  apply(); measure();
  if (still) start();
  else {
    Promise.all(shops.map(function (s) { var i = s.firstElementChild; return i.decode ? i.decode().catch(function () {}) : 0; })).then(start);
    setTimeout(start, 1800);
  }
  fetch("/api/d/board").then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok) { board = j; renderRace(); } }).catch(function () {});
})();
