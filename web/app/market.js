/* FrescoKart customer app for the shops pilot: browse shops near you, one basket from several shops,
   pay the rider on delivery, follow the order live. Talks to /api/m/*. Look: web/ui/fk.css ("Fresh look"). */
(function () {
  "use strict";
  var h = FK.html, icon = FK.icon;
  var $view = document.getElementById("view"), $float = document.getElementById("float"), $tabs = document.getElementById("tabs");

  var S = {
    cat: null, loadErr: false,
    area: FK.load("fkm-area", ""),
    basket: FK.load("fkm-basket", {}),         // {item_id: {q, cut}}
    profile: FK.load("fkm-profile", {}),       // {name, phone, address}
    orders: FK.load("fkm-orders", []),         // [{id, t, ref, code, at, total, shops, status, items: [{item_id, q, cut, name, img, unit}]}]
    kind: "fish", q: "", placing: false, roadAt: null,
    aisle: { kind: "", sec: "", q: "", search: false, f: { low: false, under: false, open: false } },
    size: {},          // {item_id: kg} picked on an aisle card before adding
    ipick: null,       // {id, cut, q} on an item's page, kept across refreshes
    skind: "all", sq: ""
  };
  var byId = {};
  var pollTimer = null, retryTimer = null;
  var trail = [hashOf()];  // screens visited, so Back returns to where you came from (an aisle, a shop, an item)
  function hashOf() { return location.hash.replace(/^#?\/?/, "#/"); }
  function backTo(fallback) { return trail.length > 1 ? trail[trail.length - 2] : fallback; }
  var swapping = false;
  function swap(hash) { if (hashOf() !== hash) { swapping = true; location.replace(hash); } }  // change screen without adding a step to go Back through
  function goBack(hash) { if (trail.length > 1 && trail[trail.length - 2] === hash) history.back(); else swap(hash); }
  function shortName(s) { return bare(s.name).split(" ").slice(0, 2).join(" "); }
  var KINDS = ["fish", "meat", "veg", "grocery"];
  var ART = { fish: "/img/home/shop-fish.webp", meat: "/img/home/shop-meat.webp", veg: "/img/home/shop-veg.webp", grocery: "/img/home/shop-grocery.webp" };
  var CUTOUT = {  // photos that also come cut out, for the big cards and an item's page
    "/img/seer.webp": "/img/home/seer.webp", "/img/mackerel.webp": "/img/home/mackerel.webp", "/img/karimeen.webp": "/img/home/karimeen.webp",
    "/img/prawns.webp": "/img/home/prawns.webp", "/img/tomato.webp": "/img/home/tomatoes.webp", "/img/shallots.webp": "/img/home/shallots.webp",
    "/img/coconut.webp": "/img/home/coconut.webp", "/img/nendran-banana.webp": "/img/home/banana.webp", "/img/green-chilli.webp": "/img/home/chillies.webp",
    "/img/curry-leaves.webp": "/img/home/curry-leaves.webp", "/img/matta-rice.webp": "/img/home/matta-rice.webp", "/img/mutton-curry-cut.webp": "/img/home/mutton.webp" };
  function bare(name) { return name.replace(/\s*\(demo\)$/, ""); }
  function inStock(s) { return s.items.filter(function (i) { return i.in_stock; }); }
  function calm() { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function shake(el) { if (!el) return; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); setTimeout(function () { el.classList.remove("shake"); }, 450); }
  var DISHES = [["/img/dish-mathi.webp", "Mathi fry", "mathi"], ["/img/dish-ayala.webp", "Ayala curry", "ayala"],
    ["/img/dish-chemmeen.webp", "Prawn roast", "prawn"], ["/img/dish-pollichathu.webp", "Pollichathu", "karimeen"],
    ["/img/dish-koonthal.webp", "Squid fry", "squid"]];

  function saveBasket() { FK.save("fkm-basket", S.basket); }
  function shopOf(id) { return S.cat && S.cat.shops.filter(function (s) { return s.id === id; })[0]; }
  function seaOrMeat(kind) { return kind === "fish" || kind === "meat"; }

  /* ---------- data ---------- */
  function loadCatalog() {
    return FK.api("/api/m/catalog").then(function (res) {
      if (!res.ok) {  // a weak signal: say so, and keep trying quietly until the shops arrive
        S.loadErr = true;
        if (!S.cat) { clearTimeout(retryTimer); retryTimer = setTimeout(function () { loadCatalog().then(function () { if (S.cat) render(); }); }, 4000); }
        return;
      }
      S.loadErr = false;
      S.cat = res.data;
      byId = {};
      S.cat.shops.forEach(function (s) { s.items.forEach(function (it) { byId[it.id] = { item: it, shop: s }; }); });
      if (!S.area || S.cat.areas.indexOf(S.area) < 0) S.area = S.cat.areas[0];
      Object.keys(S.basket).forEach(function (k) { if (!byId[k]) delete S.basket[k]; });
      saveBasket();
    });
  }

  function basketLines() {
    var groups = {};
    Object.keys(S.basket).forEach(function (k) {
      var ref = byId[k];
      if (!ref) return;
      var b = S.basket[k], g = groups[ref.shop.id] || (groups[ref.shop.id] = { shop: ref.shop, lines: [], subtotal: 0 });
      var line = Math.round(ref.item.price * b.q);
      g.lines.push({ item: ref.item, q: b.q, cut: b.cut, line: line });
      g.subtotal += line;
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    var subtotal = list.reduce(function (a, g) { return a + g.subtotal; }, 0);
    var count = Object.keys(S.basket).filter(function (k) { return byId[k]; }).length;
    var f = S.cat ? S.cat.fees : { delivery: 30, extra_shop: 10, free_over: 1599 };
    var fee = !list.length || subtotal >= f.free_over ? 0 : f.delivery + f.extra_shop * (list.length - 1);
    return { groups: list, subtotal: subtotal, count: count, fee: fee, total: subtotal + fee, freeOver: f.free_over };
  }

  /* ---------- basket changes ---------- */
  function setQty(id, q, cut) {
    var ref = byId[id];
    if (!ref) return;
    if (q <= 0) delete S.basket[id];
    else S.basket[id] = { q: Math.round(q * 100) / 100, cut: cut != null ? cut : (S.basket[id] && S.basket[id].cut) || "" };
    saveBasket();
  }
  function stepFor(unit) { return unit === "kg" ? 0.25 : 1; }

  /* ---------- pieces ---------- */
  function names(it, kind) {  // fish go by their Malayalam names first; everything else by its English one
    if (kind === "fish" && it.local) return { main: it.local, sub: it.name };
    return { main: it.name, sub: it.local || "" };
  }
  function picture(it, kind, size) {
    return it.img ? h`<img src="${it.img}" alt="" loading="lazy">` : h`<span class="mark">${icon(kind, size || 44)}</span>`;
  }
  function stepper(it, b, cls) {
    return h`<span class="stepper ${cls || ""}" role="group" aria-label="${it.name} amount">
      <button data-act="dec" data-id="${it.id}" aria-label="Less ${it.name}">${icon("minus", 16, ' stroke-width="2.8"')}</button>
      <span aria-live="polite">${FK.qty(it.unit, b.q)}</span>
      <button data-act="inc" data-id="${it.id}" aria-label="More ${it.name}">${icon("plus", 16, ' stroke-width="2.8"')}</button></span>`;
  }
  function control(it, shop) {
    var b = S.basket[it.id];
    if (!it.in_stock) return h`<button class="add txt" disabled>Sold out</button>`;
    if (!shop.open) return h`<button class="add txt" disabled>Closed</button>`;
    if (!b) return h`<button class="add" data-act="add" data-id="${it.id}" aria-label="Add ${it.name}">${icon("plus", 20, ' stroke-width="2.6"')}</button>`;
    return stepper(it, b);
  }
  /* a product card: the photo melts into a light tile, and the add button sits in a white notch */
  function pbox(it, shop, q) {
    var b = S.basket[it.id], off = !it.in_stock || !shop.open, n = names(it, shop.kind);
    return h`<div class="pbox">
      <button class="ph${off ? " out" : ""}" data-act="open" data-id="${it.id}" aria-label="${n.main}${n.sub ? ", " + n.sub : ""}, ${FK.rs(it.price)}${FK.per(it.unit)}" style="width:100%">${picture(it, shop.kind)}</button>
      ${!it.in_stock ? h`<span class="flag">Sold out</span>` : !shop.open ? h`<span class="flag">Closed</span>` : ""}
      ${off ? "" : h`<span class="socket">${b ? stepper(it, b, "green") : h`<button class="add" data-act="add" data-id="${it.id}" ${q ? FK.raw('data-q="' + q + '"') : ""} aria-label="Add ${n.main}">${icon("plus", 21, ' stroke-width="2.6"')}</button>`}</span>`}</div>`;
  }
  function pcard(it, shop, inShop) {
    var b = S.basket[it.id], n = names(it, shop.kind);
    return h`<div class="pcard tn-${shop.kind}">${pbox(it, shop)}
      <div class="price"><span>${FK.rs(it.price)}</span><small>${FK.per(it.unit)}</small></div>
      <div class="nm">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}<span>${n.main}</span></div>
      ${n.sub || (b && b.cut) ? h`<div class="en">${[n.sub, b && b.cut].filter(Boolean).join(", ")}</div>` : ""}
      ${inShop ? "" : h`<div class="sl">${icon("store", 14, ' stroke-width="2.2"')}${shortName(shop)}</div>`}
    </div>`;
  }
  function itemRow(it, shop, showShop) {
    var b = S.basket[it.id], n = names(it, shop.kind);
    var sub = [n.sub, showShop ? shortName(shop) : (b && b.cut) || ""].filter(Boolean).join(", ");
    return h`<div class="row tn-${shop.kind}" style="padding:12px 0">
      <button data-act="open" data-id="${it.id}" aria-label="${n.main}">${FK.thumb(it, shop.kind)}</button>
      <span class="stack" style="gap:5px">
        <span class="h3" style="display:flex;align-items:center;gap:6px">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}${n.main}</span>
        ${sub ? h`<span class="t12 muted">${sub}</span>` : ""}
        <span class="price" style="font-size:16px">${FK.rs(it.price)}<span class="t12 muted" style="font-family:var(--body);font-weight:600">${FK.per(it.unit)}</span></span>
      </span>
      ${control(it, shop)}
    </div>`;
  }
  function faces(list, size) {
    return h`<span style="display:flex;align-items:center">${list.slice(0, 3).map(function (it, i) {
      return h`<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;margin-left:${i ? -12 : 0}px;border-radius:50%;border:2px solid var(--night);background:#fff;overflow:hidden">${it.img ? h`<img src="${it.img}" alt="" style="width:92%;height:92%;object-fit:contain;mix-blend-mode:multiply">` : icon("bag", 18, ' style="color:var(--green)"')}</span>`;
    })}</span>`;
  }

  /* the basket rides along: in the nav on Home and Orders, as a dark bar on a shop's page */
  function floatBar() {
    var B = basketLines(), route = location.hash;
    if (!B.count || !$tabs.hidden || /^#\/(basket|checkout|order|item)/.test(route)) { $float.innerHTML = ""; return; }
    var items = [];
    B.groups.forEach(function (g) { g.lines.forEach(function (l) { items.push(l.item); }); });
    FK.put($float, h`<a href="#/basket" class="dock tide night rise" style="--at:52px" aria-label="Basket, ${B.count} items, ${FK.rs(B.subtotal)}">${FK.swell}
      <span class="in"><span style="display:flex;align-items:center;gap:10px">${faces(items, 40)}
        <span class="stack"><b>${FK.rs(B.subtotal)}</b><small>${B.count} ${B.count === 1 ? "item" : "items"} · ${B.groups.length} ${B.groups.length === 1 ? "shop" : "shops"}</small></span></span>
        <span class="btn lime sm" style="height:50px">Basket${icon("arrow", 18, ' stroke-width="2.4"')}</span></span></a>`);
  }
  function tabs(active) {
    var live = S.orders.filter(function (o) { return ["delivered", "cancelled"].indexOf(o.status) < 0; }).length;
    var B = basketLines();
    $tabs.hidden = false;
    function link(href, ic, label, on, badge) {
      return h`<a href="${href}" ${on ? FK.raw('aria-current="page"') : ""} ${badge ? FK.raw('aria-label="' + label + ", " + badge + ' in progress"') : ""}><span class="ic">${icon(ic, 21)}${badge ? h`<b class="badge" aria-hidden="true">${badge}</b>` : ""}</span><span class="l">${label}</span></a>`;
    }
    FK.put($tabs, h`<div class="pillnav icons">
        ${link("#/", "home", "Home", active === "home")}${link("#/aisle/" + S.kind, "grid", "Browse", active === "aisle")}
        ${link("#/shops", "store", "Shops", active === "shops")}${link("#/orders", "receipt", "Orders", active === "orders", live)}</div>
      ${B.count ? h`<a class="cart" href="#/basket" aria-label="Basket, ${B.count} items, ${FK.rs(B.subtotal)}">${icon("bag", 22, ' stroke-width="2.2"')}<span>${FK.rs(B.subtotal)}</span><b>${B.count}</b></a>` : ""}`);
  }

  /* ---------- home ---------- */
  function header() {
    return h`<header class="hm"><img class="lines" src="/img/home/line-top.webp" alt="" width="1448" height="255">
      <div class="between"><button data-act="area" class="areab" aria-label="Delivery area ${S.area}, change">
          <span class="ad">${icon("pin", 20, ' stroke-width="2.2"')}</span>
          <span class="stack"><span class="a2">Deliver to</span><span class="a1">${S.area}${icon("down", 17, ' stroke-width="2.4"')}</span></span></button>
        <span class="mk"><img src="/img/symbol-colour.svg" alt="FrescoKart" width="25" height="24"></span></div>
      <h1 class="ttl xl"><i>Fresh from shops near you,</i>what’s cooking?</h1>
      <label class="srch">${icon("search", 21, ' stroke-width="2.2" style="color:var(--green)"')}<span class="sr">Search items and shops</span>
        <input id="q" type="search" value="${S.q}" placeholder="Try ‘mathi’ or ‘chicken’" autocomplete="off" enterkeyhint="search">
        <button type="button" class="sx" data-act="clear" aria-label="Clear the search" ${S.q ? "" : FK.raw("hidden")}>${icon("close", 18, ' stroke-width="2.4"')}</button></label>
    </header>`;
  }
  /* the four kinds of shop, each with its stall; the count is what open shops have today */
  function kinds() {
    return h`<nav class="kinds" aria-label="What you can order">${KINDS.map(function (k) {
      var shops = S.cat.shops.filter(function (s) { return s.kind === k; }), open = shops.filter(function (s) { return s.open; });
      var n = open.reduce(function (a, s) { return a + inStock(s).length; }, 0);
      var line = !shops.length ? "Coming soon" : !open.length ? "Closed now" : !n ? "Sold out today" : n + (n === 1 ? " item" : " items");
      var inner = h`<span class="kt"><b>${FK.kindShort[k]}</b><small>${line}</small></span><img src="${ART[k]}" alt="">`;
      return shops.length ? h`<a class="ktile kt-${k} tn-${k}" href="#/aisle/${k}">${inner}</a>` : h`<div class="ktile kt-${k} tn-${k} soon">${inner}</div>`;
    })}</nav>`;
  }
  /* today's picks: one item of each kind that is in stock and has a cut-out photo; a different one each day */
  function picks() {
    var d = new Date(), day = Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5), out = [];
    ["fish", "veg", "meat", "grocery"].forEach(function (k) {
      var all = [];
      S.cat.shops.forEach(function (s) { if (s.kind === k && s.open) inStock(s).forEach(function (it) { if (CUTOUT[it.img]) all.push([it, s]); }); });
      if (all.length) out.push(all[day % all.length]);
    });
    if (!out.length) return "";
    return h`<div class="picks" role="group" aria-label="Today’s picks">${out.map(function (x, i) {
      var it = x[0], s = x[1], n = names(it, s.kind);
      return h`<a class="pick tn-${s.kind}${i ? "" : " first"}" href="#/item/${it.id}" aria-label="Today’s pick: ${n.main}, ${FK.rs(it.price)}${FK.per(it.unit)}, from ${bare(s.name)}">
        <span class="pk">${i ? FK.kindName[s.kind] : "Today’s pick"}</span>
        <span class="pr"><b>${FK.rs(it.price)}</b><small>${FK.per(it.unit).replace("/", "per ").trim()}</small></span>
        <h2 class="${n.main.length > 11 ? "long" : ""}">${n.main}</h2><p>${n.sub ? n.sub + " from " : "From "}${bare(s.name)}</p>
        <img class="pa" src="${CUTOUT[it.img]}" alt=""><span class="pg">Get it<span>${icon("arrow", 18, ' stroke-width="2.4"')}</span></span></a>`;
    })}</div>`;
  }
  function lastOrder() {
    for (var i = 0; i < S.orders.length; i++) {
      var o = S.orders[i];
      if (o.items && o.items.length && o.status !== "cancelled") return o;
    }
    return null;
  }
  function reorderCard() {
    var o = lastOrder();
    if (!o || !o.items.some(function (l) { return byId[l.item_id]; })) return "";
    var who = (S.profile.name || "").trim().split(" ")[0];
    return h`<section class="again" aria-label="Your last order">
        <div class="ah"><div><h2><i>${who ? who + ", the" : "The"}</i> same again?</h2>
          <div class="t13 muted">${new Date(o.at).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}, ${o.shops.length} ${o.shops.length === 1 ? "shop" : "shops"}</div></div><span class="price" style="padding-top:5px">${FK.rs(o.total)}</span></div>
        <div class="ro">${o.items.slice(0, 6).map(function (l) {
          return h`<span class="rc"><span class="rp">${l.img ? h`<img src="${l.img}" alt="">` : icon("bag", 26, ' style="color:var(--green)"')}</span><b>${l.name}</b><small>${FK.qty(l.unit, l.q)}</small></span>`;
        })}</div>
        <button class="btn dark split" data-act="reorder" data-id="${o.id}" style="margin-top:16px"><span>Order again in one tap</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>
      </section>`;
  }
  function dishes() {
    var list = DISHES.filter(function (d) { return hits(d[2]).length; });
    if (list.length < 2) return "";
    return h`<div class="sechead"><h2><i>On your</i> mind</h2></div>
      <div class="rail dish">${list.map(function (d) { return h`<button data-act="dish" data-q="${d[2]}"><span><img src="${d[0]}" alt="" loading="lazy"></span>${d[1]}</button>`; })}</div>`;
  }
  function freshRail(kind) {
    var list = [];
    S.cat.shops.forEach(function (s) { if (s.kind === kind && s.open) inStock(s).forEach(function (it) { list.push([it, s]); }); });
    if (list.length < 2) return "";
    if (kind === "fish") list.sort(function (a, b) { return a[0].price - b[0].price; });
    var title = { fish: ["Fresh", "fish today", "Lowest price first"], meat: ["Fresh", "meat today", ""], veg: ["Today’s", "vegetables", ""], grocery: ["Kitchen", "basics", ""] }[kind];
    return h`<div class="sechead"><h2 style="flex-wrap:wrap"><i>${title[0]}</i> ${title[1]}</h2><a class="link" href="#/aisle/${kind}" aria-label="See all ${FK.kindName[kind].toLowerCase()}">See all${icon("next", 16)}</a></div>
      <div class="prail">${list.slice(0, 12).map(function (x) { return pcard(x[0], x[1]); })}</div>`;
  }
  /* a shop as a tile with its stall; "items" adds a row of what it has today */
  function shopTile(s, items) {
    var stock = inStock(s);
    return h`<a href="#/shop/${s.id}" class="shopt tn-${s.kind}${s.open ? "" : " off"}" aria-label="${bare(s.name)}, ${s.open ? "open" : "closed now"}">
      <span class="st${s.open ? "" : " off"}"><i></i>${s.open ? "Open, " + stock.length + (stock.length === 1 ? " item" : " items") : "Closed now"}</span>
      <b class="nmx">${bare(s.name)}</b><span class="wh">${s.address || s.area}${s.min_order ? ". Orders from " + FK.rs(s.min_order) : ""}</span>
      <img class="sa" src="${ART[s.kind]}" alt="" loading="lazy">
      ${items && s.open && stock.length ? h`<span class="its">${stock.slice(0, 5).map(function (it) {
        return h`<span><i>${it.img ? h`<img src="${it.img}" alt="" loading="lazy">` : icon(s.kind, 22)}</i><span><b>${names(it, s.kind).main}</b><small>${FK.rs(it.price)}${FK.per(it.unit)}</small></span></span>`;
      })}</span>` : ""}</a>`;
  }
  function closing() {
    return h`<section class="close"><b>Weighed fair,<i>brought home.</i></b>
      <p>Fish is weighed before cleaning. You pay for what the shop weighs and packs.</p><img src="/img/home/bag.webp" alt="" loading="lazy"></section>`;
  }

  /* ---------- search: English, Manglish and Malayalam words, and one wrong letter ---------- */
  var ALSO = {  // a word in the item's own name: other words people type for it
    "sardine": "mathi chala chaala മത്തി ചാള", "mackerel": "ayala aila അയല", "seer": "neymeen neimeen നെയ്മീൻ", "pomfret": "avoli aavoli ആവോലി",
    "pearl spot": "karimeen കരിമീൻ", "tuna": "choora chura kera ചൂര", "prawn": "chemmeen konju konchu shrimp ചെമ്മീൻ കൊഞ്ച്", "squid": "koonthal kanava kanavai കൂന്തൾ കണവ",
    "crab": "njandu njand ഞണ്ട്", "chicken": "kozhi ചിക്കൻ കോഴി", "mutton": "aadu ആട് മട്ടൻ", "beef": "beef ബീഫ് പോത്ത്", "egg": "mutta mutta മുട്ട",
    "tomato": "thakkali takkali തക്കാളി", "shallot": "ulli cheriya ulli small onion ഉള്ളി ചെറിയ ഉള്ളി", "onion": "savala sabola ulli സവാള ഉള്ളി", "green chilli": "pachamulaku mulaku chili പച്ചമുളക് മുളക്",
    "ginger": "inji ഇഞ്ചി", "coriander": "malli mallichappu cilantro മല്ലിയില", "curry lea": "kariveppila veppila കറിവേപ്പില", "coconut": "thenga nalikeram തേങ്ങ നാളികേരം",
    "banana": "ethakka pazham nenthrapazham ഏത്തപ്പഴം നേന്ത്രപ്പഴം പഴം", "rice": "ari kuthari matta അരി മട്ട", "coconut oil": "velichenna വെളിച്ചെണ്ണ എണ്ണ", "chilli powder": "mulakupodi chili മുളകുപൊടി",
    "turmeric": "manjalpodi haldi മഞ്ഞൾപ്പൊടി മഞ്ഞൾ", "tea": "chaya chai ചായപ്പൊടി ചായ", "masala": "മസാല"
  };
  var KIND_WORDS = { fish: "fish meen seafood മീൻ", meat: "meat irachi ഇറച്ചി", veg: "vegetables veg pachakkari പച്ചക്കറി", grocery: "grocery palacharakku പലചരക്ക്" };
  function wordsOf(it, s) {
    var own = (it.name + " " + it.local).toLowerCase(), more = "";
    Object.keys(ALSO).forEach(function (k) { if (own.indexOf(k) >= 0) more += " " + ALSO[k]; });
    return own + more + " " + s.name.toLowerCase() + " " + KIND_WORDS[s.kind];
  }
  function near(a, b) {  // the same word with one letter added, missing, swapped or wrong
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    var x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  function match(words, q, loose) {
    return q.split(/\s+/).every(function (t) {
      return words.indexOf(t) >= 0 || (loose && t.length > 3 && words.split(/[\s,]+/).some(function (w) { return w.length > 3 && near(t, w); }));
    });
  }
  function find(list, q) {
    q = (q || "").trim().toLowerCase();
    if (!q) return [];
    var all = list.map(function (x) { return [x, wordsOf(x[0], x[1])]; });
    var out = all.filter(function (y) { return match(y[1], q); });
    if (!out.length) out = all.filter(function (y) { return match(y[1], q, true); });
    return out.map(function (y) { return y[0]; });
  }
  function hits(q) {
    var list = [];
    if (S.cat) S.cat.shops.forEach(function (s) { s.items.forEach(function (it) { list.push([it, s]); }); });
    return find(list, q);
  }
  function results() {
    var found = hits(S.q);
    if (!found.length) return h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>No shop has</i> that yet</h2>
      <p>Nobody near you sells “${S.q.trim()}”. Try one of these.</p></div>
      <div class="gap8" style="justify-content:center;padding:0 16px">${[["mathi", "Mathi"], ["chicken", "Chicken"], ["tomato", "Tomato"], ["rice", "Rice"]].filter(function (w) { return hits(w[0]).length; }).map(function (w) { return h`<button class="chip" data-act="dish" data-q="${w[0]}">${w[1]}</button>`; })}</div>`;
    return h`<div class="sechead"><h2>${found.length} <i>found</i></h2></div>
      <div class="pad">${found.slice(0, 40).map(function (x) { return itemRow(x[0], x[1], true); })}</div>`;
  }
  function homeBody() {
    var open = S.cat.shops.filter(function (s) { return s.open; }), shops = open.concat(S.cat.shops.filter(function (s) { return !s.open; }));
    return h`${kinds()}${reorderCard()}${picks()}
      ${FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Get the FrescoKart app", text: "Add it to your home screen. Free, opens in one tap.", days: 14 })}
      ${dishes()}${freshRail("fish")}
      <div class="sechead" style="padding-bottom:18px"><h2><i>Shops</i> near you</h2><a class="link" href="#/shops">${open.length} open${icon("next", 16)}</a></div>
      ${shops.slice(0, 6).map(function (s) { return shopTile(s); })}
      ${freshRail("veg")}${freshRail("meat")}${closing()}`;
  }

  function home() {
    if (!S.cat) {
      tabs("home");
      FK.put($view, h`<div class="scroll under"><header class="hm" style="height:262px"><span class="shim" style="display:block;width:150px;height:44px;border-radius:22px;background-color:#fff"></span><span class="shim" style="display:block;height:74px;width:82%;margin:26px 8px 0"></span></header>
        ${S.loadErr ? h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Could not</i> load the shops</h2><p>Check your internet, then try again.</p><button class="btn dark" data-act="reload">Try again</button></div>`
          : h`<div class="kinds">${KINDS.map(function (k) { return h`<span class="ktile kt-${k} shim" style="border-radius:28px"></span>`; })}</div>`}</div>`);
      return;
    }
    if (!S.cat.shops.length) { prelaunch(); return; }
    tabs("home");
    var on = !!S.q.trim();
    FK.put($view, h`<div class="scroll under${on ? " searching" : " haswave"}">${header()}<div id="hbody">${on ? results() : homeBody()}</div></div>`);
    var input = document.getElementById("q");
    input.oninput = function () {  // only what is under the search box changes, so typing stays smooth
      S.q = input.value;
      var now = !!S.q.trim(), sc = $view.querySelector(".scroll");
      sc.classList.toggle("searching", now); sc.classList.toggle("haswave", !now);
      $view.querySelector(".sx").hidden = !S.q;
      FK.put(document.getElementById("hbody"), now ? results() : homeBody());
      if (now) sc.scrollTop = 0;
    };
    input.onkeydown = function (e) { if (e.key === "Enter") input.blur(); };
    floatBar();
  }

  // Before launch the live site has no shops yet. The app says so and sends people to the waiting list; once shops
  // are added on /admin/market the normal home appears by itself, in the app people have already installed.
  function prelaunch() {
    if (S.orders.length) tabs("home"); else $tabs.hidden = true;  // the other tabs have nothing to show yet
    var typed = document.querySelector("#pinf input");
    if (typed && (typed.value || document.activeElement === typed)) return;  // do not wipe a PIN code being typed
    FK.put($view, h`<div class="scroll pre">
      <section class="stage"><img class="lines" src="/img/home/line-top.webp" alt="" width="1448" height="255">
        <div class="between"><span class="brand"><img src="/img/symbol-colour.svg" alt="">Fresco<span class="k" style="margin-left:-8px">Kart</span></span>
          <span class="soonp"><i class="dot live"></i>Coming soon</span></div>
        <h1 class="ttl xl"><i>Your nearby shops,</i>in your phone.</h1>
        <p>Fish, meat, vegetables and groceries from the shops you already trust. We start where the most homes join.</p>
        <form class="pinform" id="pinf" novalidate>${icon("pin", 22, ' stroke-width="2.2" style="flex:none;color:var(--green)"')}
          <input name="pin" type="text" inputmode="numeric" maxlength="6" autocomplete="postal-code" placeholder="PIN code" aria-label="Your PIN code" aria-describedby="pin-h">
          <button class="btn dark">Join the list<span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></form>
        <span class="pin-h" id="pin-h" role="status">Not sure of your PIN? Just tap Join.</span>
        <div class="town" aria-hidden="true">
          <svg viewBox="0 0 374 389" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M-20 214L394 96M-20 344L394 214M96 -20L260 420" stroke="#fff" stroke-width="26"/>
            <path d="M56 336C120 330 128 250 178 214S292 186 300 150 220 92 196 88" stroke="#0B5A36" stroke-width="13"/><path d="M56 336C120 330 128 250 178 214S292 186 300 150 220 92 196 88" stroke="#A8E63D" stroke-width="7"/></svg>
          <img class="g1" src="${ART.meat}" alt=""><img class="g2" src="${ART.fish}" alt=""><img class="g3" src="${ART.veg}" alt=""><img class="g4" src="${ART.grocery}" alt="">
          <img class="f1 nudge" src="/img/home/fly-coconut.webp" alt=""><img class="f2 nudge" src="/img/home/fly-fish.webp" alt=""><img class="f3 nudge" src="/img/home/fly-slice.webp" alt="">
          <img class="rd" src="/img/home/rider.webp" alt=""></div>
      </section>
      <div class="join2"><a class="tw tn-fish" href="/join/?role=shop&amp;src=app-prelaunch"><b>Own a shop?</b><small>Get orders from homes near you</small><img src="${ART.fish}" alt="" loading="lazy"></a>
        <a class="tw tr tn-grocery" href="/join/?role=rider&amp;src=app-prelaunch"><b>Want to ride?</b><small>Deliver in your own area</small><img src="/img/home/rider.webp" alt="" loading="lazy"></a></div>
      ${FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Keep FrescoKart on your phone", text: "Your shops appear here the day we start.", days: 14 })}
    </div>`);
    var f = document.getElementById("pinf"), inp = f.elements.namedItem("pin"), hint = document.getElementById("pin-h");
    function say(bad) { hint.textContent = bad ? "Kerala PIN codes have 6 digits and start with 67, 68 or 69." : "Not sure of your PIN? Just tap Join."; hint.classList.toggle("bad", bad); inp.setAttribute("aria-invalid", String(bad)); }
    inp.oninput = function () { var v = inp.value.replace(/\D/g, "").slice(0, 6); if (v !== inp.value) inp.value = v; if (hint.classList.contains("bad")) say(false); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      if (v && !/^6[789]\d{4}$/.test(v)) { say(true); shake(f); inp.focus(); return; }
      location.href = "/join/" + v + "?src=app-prelaunch";
    };
  }

  /* ---------- a shop's page ---------- */
  function shopScreen(id) {
    $tabs.hidden = true;
    var s = shopOf(id);
    if (!s) { swap("#/"); return; }
    var sections = [], nm = bare(s.name);
    s.items.forEach(function (it) { var sec = secOf(it); if (sections.indexOf(sec) < 0) sections.push(sec); });
    FK.put($view, h`<div class="scroll under tn-${s.kind}" id="shop-scroll">
        <header class="shd"><div class="between"><a class="icon-btn" href="${backTo("#/")}" aria-label="Back">${icon("back", 22)}</a><span class="st${s.open ? "" : " off"}"><i></i>${s.open ? "Open now" : "Closed now"}</span></div>
          <h1 class="${nm.length > 22 ? "long" : ""}">${nm}</h1>
          <p class="wh">${icon("pin", 16, ' style="flex:none;margin-top:1px;color:var(--green)"')}<span>${s.address || s.area}${s.min_order ? h`<br>Orders from ${FK.rs(s.min_order)}` : ""}</span></p>
          <img class="sa" src="${ART[s.kind]}" alt=""></header>
        ${sections.length > 1 ? h`<div class="rail jump">${sections.map(function (sec, i) { return h`<button class="chip" aria-pressed="${i === 0}" data-act="jump" data-sec="${i}">${sec}</button>`; })}</div>` : ""}
        ${s.open ? "" : h`<div class="note a" style="margin:12px 8px 0">${icon("clock", 20)}<span>This shop is closed now. You can look, and order when it opens.</span></div>`}
        ${sections.map(function (sec, i) {
          return h`<section id="sec-${i}"><div class="sechead" style="${i ? "" : "padding-top:12px"}"><h2>${sec}</h2></div><div class="pgrid">${s.items.filter(function (it) { return secOf(it) === sec; }).map(function (it) { return pcard(it, s, true); })}</div></section>`;
        })}
      </div>`);
    var sc = document.getElementById("shop-scroll"), chips = $view.querySelectorAll("[data-act=jump]");
    if (chips.length) sc.onscroll = function () {  // the chip follows the section being read
      var on = 0, end = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
      sections.forEach(function (x, i) { if (document.getElementById("sec-" + i).getBoundingClientRect().top - sc.getBoundingClientRect().top < 120) on = i; });
      if (end && S.jumped != null) on = S.jumped;
      chips.forEach(function (c, i) { c.setAttribute("aria-pressed", String(i === on)); });
    };
    floatBar();
  }

  /* ---------- one item: cut and weight ---------- */
  function defSize(it) { return it.unit === "kg" ? (it.price > 600 ? 0.5 : 1) : 1; }
  function addSheet(id, q0) {
    var ref = byId[id];
    if (!ref) return;
    var it = ref.item, shop = ref.shop, cur = S.basket[id] || {}, n = names(it, shop.kind);
    var pick = { cut: cur.cut || it.cuts[0] || "", q: cur.q || q0 || defSize(it) };
    function draw() {
      var weights = it.unit === "kg" ? [0.25, 0.5, 1, 1.5] : [1, 2, 3, 4];
      if (weights.indexOf(pick.q) < 0) weights = weights.concat([pick.q]).sort(function (a, b) { return a - b; }).slice(-4);
      FK.sheet(h`<div class="sph tn-${shop.kind}">${it.img ? h`<img src="${it.img}" alt="">` : icon(shop.kind, 64)}</div>
        <div class="between" style="align-items:flex-start;margin-top:14px">
          <span class="stack" style="gap:8px"><span class="ttl" style="font-size:34px;line-height:34px;letter-spacing:-.035em">${n.main}</span>
            <span style="display:flex;align-items:center;gap:8px">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}<span style="font:italic 300 17px/1.2 var(--body)">${n.sub ? n.sub + ", " : ""}${bare(shop.name)}</span></span></span>
          <span class="stack" style="align-items:flex-end;gap:6px;padding-top:4px"><span class="big" style="font-size:26px">${FK.rs(it.price)}</span><span class="t12 muted">${FK.per(it.unit).replace("/", "per ")}</span></span></div>
        ${it.cuts.length ? h`<div class="sechead" style="padding:14px 4px 4px"><h2 id="cut-l"><i>How should they</i> cut it?</h2></div>
          <div class="grid3" role="radiogroup" aria-labelledby="cut-l">${it.cuts.map(function (c) { return h`<button class="cutopt" role="radio" aria-checked="${pick.cut === c}" data-cut="${c}"><span class="tk">${icon("check", 13, ' stroke-width="3"')}</span>${cutArt(c)}${c}</button>`; })}</div>` : ""}
        <div class="sechead" style="padding:14px 4px 4px"><h2 id="w-l"><i>How</i> ${it.unit === "kg" ? "much?" : "many?"}</h2></div>
        <div class="seg" role="radiogroup" aria-labelledby="w-l">${weights.map(function (w) { return h`<button role="radio" aria-checked="${pick.q === w}" data-w="${w}" style="flex-direction:column;gap:0;min-height:58px">${FK.qty(it.unit, w)}<small>${FK.rs(Math.round(it.price * w))}</small></button>`; })}</div>
        ${it.unit === "kg" ? h`<div class="note a" style="margin:12px 0 0">${icon("scale", 20)}<span>${shop.kind === "fish" ? h`<b>Weighed before cleaning.</b> The cleaned fish weighs less. ` : ""}If the shop packs a little less, you pay less.</span></div>` : ""}
        <button class="btn lime split" data-ok style="margin-top:16px;height:64px;border-radius:32px"><span class="two">${cur.q ? "Update basket" : "Add to basket"}<small>${FK.rs(Math.round(it.price * pick.q))} · ${FK.qty(it.unit, pick.q)}${pick.cut ? " · " + pick.cut : ""}</small></span><span class="go">${icon("arrow", 20, ' stroke-width="2.4"')}</span></button>`);
      var layer = document.getElementById("layer");
      layer.querySelectorAll("[data-cut]").forEach(function (b) { b.onclick = function () { pick.cut = b.dataset.cut; draw(); }; });
      layer.querySelectorAll("[data-w]").forEach(function (b) { b.onclick = function () { pick.q = Number(b.dataset.w); draw(); }; });
      layer.querySelector("[data-ok]").onclick = function () { var from = layer.querySelector(".sph img"); from = from && from.getBoundingClientRect();
        setQty(id, pick.q, pick.cut); delete S.size[id]; FK.closeSheet(); keepPlace(render); FK.toast(n.main + (cur.q ? " updated" : " added")); fly(it.img, from); };
    }
    draw();
  }

  /* ---------- an aisle: one kind from every shop, a rail of sections, filters ---------- */
  var AISLE = { fish: ["Fish &", "seafood", "All fish", 300], meat: ["Meat &", "chicken", "All meat", 300],
    veg: ["Fresh", "vegetables", "All veg", 50], grocery: ["Kitchen", "groceries", "All items", 100] };
  function aisleAll(kind) {
    var list = [];
    S.cat.shops.forEach(function (s) { if (s.kind === kind) s.items.forEach(function (it) { list.push([it, s]); }); });
    return list;
  }
  function secOf(it) { return it.section || "More"; }
  function aisleItems(kind) {
    var A = S.aisle, q = A.q.trim().toLowerCase(), cap = AISLE[kind][3];
    var base = aisleAll(kind), list = (q ? find(base, q) : base).filter(function (x) {
      var it = x[0], s = x[1];
      if (A.sec && secOf(it) !== A.sec) return false;
      if (A.f.under && it.price > cap) return false;
      if (A.f.open && (!s.open || !it.in_stock)) return false;
      return true;
    });
    var gone = function (x) { return x[0].in_stock && x[1].open ? 0 : 1; };  // what you can order comes first
    return list.map(function (x, i) { return [x, i]; }).sort(function (a, b) {
      return gone(a[0]) - gone(b[0]) || (A.f.low ? a[0][0].price - b[0][0].price : 0) || a[1] - b[1];
    }).map(function (p) { return p[0]; });
  }
  function acard(it, shop) {
    var b = S.basket[it.id], off = !it.in_stock || !shop.open, n = names(it, shop.kind), kg = it.unit === "kg";
    var on = b ? b.q : (S.size[it.id] || defSize(it));
    return h`<div class="pcard">${pbox(it, shop, kg ? on : 0)}
      ${kg && !off ? h`<div class="wch" role="group" aria-label="${n.main}, how much">${[0.5, 1].map(function (w) {
        return h`<button data-act="size" data-id="${it.id}" data-w="${w}" aria-pressed="${on === w}">${FK.qty("kg", w)}</button>`;
      })}</div>` : ""}
      <div class="price"><span>${FK.rs(kg ? Math.round(it.price * on) : it.price)}</span><small>${kg ? FK.rs(it.price) + "/kg" : FK.per(it.unit)}</small></div>
      <div class="nm">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}<span>${n.main}</span></div>
      ${n.sub || (b && b.cut) ? h`<div class="en">${[n.sub, b && b.cut].filter(Boolean).join(", ")}</div>` : ""}
      <div class="sl">${icon("store", 14, ' stroke-width="2.2"')}${shortName(shop)}</div></div>`;
  }
  function aisleGrid(kind) {
    var list = aisleItems(kind);
    if (!list.length) return h`<div class="zero" style="padding:20px 8px 0"><img src="${ART[kind]}" alt=""><h2 style="font-size:24px"><i style="font-size:23px">Nothing here</i> right now</h2>
      ${aisleAll(kind).length ? h`<p>Try another section, or clear the filters.</p><button class="btn sm dark" data-act="aclear">Clear filters</button>` : h`<p>We are signing up these shops now.</p>`}</div>`;
    return h`<div class="pgrid">${list.map(function (x) { return acard(x[0], x[1]); })}</div>`;
  }
  function aisleScreen(kind) {
    if (!AISLE[kind]) kind = "fish";
    S.kind = kind;
    tabs("aisle");
    var A = S.aisle, T = AISLE[kind];
    if (A.kind !== kind) { A.kind = kind; A.sec = ""; A.q = ""; A.search = false; }
    var all = aisleAll(kind), secs = [];
    all.forEach(function (x) { if (secs.indexOf(secOf(x[0])) < 0) secs.push(secOf(x[0])); });
    if (A.sec && secs.indexOf(A.sec) < 0) A.sec = "";
    var shops = S.cat.shops.filter(function (s) { return s.kind === kind; }), open = shops.filter(function (s) { return s.open; }).length;
    function pic(sec) {
      if (!sec) return h`<img class="cover" src="${ART[kind]}" alt="">`;
      var x = all.filter(function (y) { return secOf(y[0]) === sec && y[0].img; })[0];
      return x ? h`<img src="${x[0].img}" alt="">` : icon(kind, 28);
    }
    var oldRail = $view.querySelector(".arail"), railY = oldRail ? oldRail.scrollTop : 0;
    var chip = function (key, label) { return h`<button class="chip" data-act="afilter" data-k="${key}" aria-pressed="${!!A.f[key]}">${label}</button>`; };
    FK.put($view, h`<div class="bhead tn-${kind}"><div class="bar">
          <h1><i>${T[0]}</i> ${T[1]}<small>${!shops.length ? "No shops yet" : shops.length === 1 ? (open ? "1 shop, open now" : "1 shop, closed now") : shops.length + " shops, " + open + " open now"}</small></h1>
          <button class="icon-btn" data-act="asearch" aria-expanded="${A.search}" aria-label="${A.search ? "Close the search" : "Search " + T[1]}">${icon(A.search ? "close" : "search", 20)}</button></div>
        ${A.search ? h`<label class="srch">${icon("search", 19, ' stroke-width="2.2" style="color:var(--green)"')}<span class="sr">Search</span>
          <input id="aq" type="search" value="${A.q}" placeholder="Search ${T[1]}" autocomplete="off" enterkeyhint="search"></label>` : ""}
        <nav class="ftabs" aria-label="Kinds of shop">${KINDS.map(function (k) { return h`<a class="ftab" href="#/aisle/${k}" data-act="tab" ${k === kind ? FK.raw('aria-current="true"') : ""}><img src="${ART[k]}" alt="">${FK.kindShort[k]}</a>`; })}</nav></div>
      <div class="rail achips" role="group" aria-label="Filters">${chip("low", "Lowest price")}${chip("under", "Under " + FK.rs(T[3]))}${chip("open", "Open now")}</div>
      <div class="aisle tn-${kind}">
        ${secs.length > 1 ? h`<nav class="arail" aria-label="Sections">${[""].concat(secs).map(function (sec) {
          return h`<button data-act="asec" data-sec="${sec}" aria-pressed="${A.sec === sec}"><span class="ap">${pic(sec)}</span>${sec || T[2]}</button>`;
        })}</nav>` : ""}
        <div class="scroll agrid" id="agrid">${aisleGrid(kind)}</div>
      </div>`);
    var rail = $view.querySelector(".arail");
    if (rail) rail.scrollTop = railY;
    var input = document.getElementById("aq");
    if (input) input.oninput = function () { A.q = input.value; FK.put(document.getElementById("agrid"), aisleGrid(kind)); };
    floatBar();
  }

  /* ---------- one item, full screen ---------- */
  function cutArt(c) {
    var k = /curry|piece|cube|steak|chunk/i.test(c) ? "curry" : /fry|slice|strip|ring|scored|fillet/i.test(c) ? "fry" : "whole";
    var p = k === "curry" ? '<ellipse cx="14" cy="17" rx="8" ry="12"/><ellipse cx="29" cy="17" rx="8" ry="12"/><ellipse cx="44" cy="17" rx="8" ry="12"/><path d="M14 12v10M29 12v10M44 12v10"/>'
      : k === "fry" ? '<path d="M8 10c8-5 32-5 40 0-8 5-32 5-40 0zM8 24c8-5 32-5 40 0-8 5-32 5-40 0z"/><circle cx="28" cy="10" r="1.4"/><circle cx="28" cy="24" r="1.4"/>'
      : '<path d="M4 17c7-10 24-12 37-3l11-8v22l-11-8c-13 9-30 7-37-3z"/><circle cx="13" cy="14.5" r="1.5"/><path d="M21 10c3 4 3 10 0 14"/>';
    return FK.raw('<svg class="art" aria-hidden="true" width="56" height="34" viewBox="0 0 56 34" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + p + "</svg>");
  }
  function itemScreen(id) {
    $tabs.hidden = true;
    var ref = byId[id];
    if (!ref) { swap("#/"); return; }
    var it = ref.item, shop = ref.shop, cur = S.basket[id] || {}, n = names(it, shop.kind), off = !it.in_stock || !shop.open;
    if (!S.ipick || S.ipick.id !== id) S.ipick = { id: id, cut: cur.cut || it.cuts[0] || "", q: cur.q || S.size[id] || defSize(it) };
    var pick = S.ipick, step = stepFor(it.unit), max = it.unit === "kg" ? 10 : 20, kg = it.unit === "kg";
    var weights = kg ? [0.25, 0.5, 1, 1.5] : [1, 2, 3, 4];
    if (weights.indexOf(pick.q) < 0) weights = weights.concat([pick.q]).sort(function (a, b) { return a - b; }).slice(-4);
    var cut = CUTOUT[it.img], back = backTo("#/aisle/" + shop.kind);
    FK.put($view, h`<div class="scroll tn-${shop.kind}" style="padding-bottom:calc(124px + var(--safe-b))">
        <div class="ihero">
          <svg class="bg" aria-hidden="true" viewBox="0 0 390 372" preserveAspectRatio="none"><path d="M0 0H390V318C390 340 372 356 350 356H286C246 356 238 334 195 334C152 334 142 372 100 372H40C18 372 0 356 0 334Z"/></svg>
          <span class="halo" aria-hidden="true"></span>
          <div class="itop"><a class="icon-btn" href="${back}" aria-label="Back">${icon("back", 22)}</a>
            <button class="icon-btn" data-act="share" data-id="${id}" aria-label="Share ${n.main}">${icon("share", 20)}</button></div>
          ${cut ? h`<span class="shade" aria-hidden="true"></span><img class="icut nudge${it.img === "/img/seer.webp" ? "" : " mid"}" src="${cut}" alt="${n.main}">`
            : h`<span class="iph">${it.img ? h`<img src="${it.img}" alt="${n.main}">` : icon(shop.kind, 96, ' stroke-width="1.2"')}</span>`}
        </div>
        <div class="ititle"><span class="stack" style="gap:0"><h1 class="${n.main.length > 10 ? "long" : ""}">${n.main}</h1>
            <span class="en">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}${n.sub || FK.kindName[shop.kind]}</span></span>
          <span class="ip"><b>${FK.rs(it.price)}</b><small>${FK.per(it.unit).replace("/", "per ")}</small></span></div>
        <a class="ishop" href="#/shop/${shop.id}"><img src="${ART[shop.kind]}" alt="">
          <span class="stack" style="flex:1;gap:6px"><b>${bare(shop.name)}</b><small>${shop.open ? "Open now" : "Closed now"}, ${shop.address || shop.area}</small></span>${icon("next", 20)}</a>
        ${off ? h`<div class="note a">${icon("clock", 20)}<span>${!it.in_stock ? "Sold out at this shop today." : "This shop is closed now. Order when it opens."}</span></div>` : ""}
        ${it.cuts.length ? h`<div class="sechead"><h2 id="cut-l"><i>How should they</i> cut it?</h2></div>
          <div class="grid3 pad" role="radiogroup" aria-labelledby="cut-l">${it.cuts.map(function (c) {
            return h`<button class="cutopt" role="radio" aria-checked="${pick.cut === c}" data-cut="${c}"><span class="tk">${icon("check", 13, ' stroke-width="3"')}</span>${cutArt(c)}${c}</button>`;
          })}</div>` : ""}
        <div class="sechead"><h2 id="w-l"><i>How</i> ${kg ? "much?" : "many?"}</h2></div>
        <div class="seg" role="radiogroup" aria-labelledby="w-l" style="margin:0 16px">${weights.map(function (w) {
          return h`<button role="radio" aria-checked="${pick.q === w}" data-w="${w}" style="flex-direction:column;gap:0;min-height:58px">${FK.qty(it.unit, w)}<small>${FK.rs(Math.round(it.price * w))}</small></button>`;
        })}</div>
        ${kg ? h`<div class="note a">${icon("scale", 20)}<span>${shop.kind === "fish" ? h`<b>Weighed before cleaning.</b> The cleaned fish weighs less. ` : ""}You pay for the weight on the shop’s scale. If they pack a little less, you pay less.</span></div>` : ""}
        ${cur.q ? h`<button class="link" data-rm style="width:100%;justify-content:center;margin-top:8px;color:var(--red)">${icon("close", 16)}Remove from basket</button>` : ""}
      </div>
      <div class="dock idock">
        <span class="qs" role="group" aria-label="Amount"><button data-iq="-1" aria-label="Less" ${pick.q - step < step - 0.001 ? FK.raw("disabled") : ""}>${icon("minus", 19, ' stroke-width="2.4"')}</button>
          <span aria-live="polite">${FK.qty(it.unit, pick.q)}</span><button data-iq="1" aria-label="More" ${pick.q + step > max + 0.001 ? FK.raw("disabled") : ""}>${icon("plus", 19, ' stroke-width="2.4"')}</button></span>
        <button class="btn lime split" data-ok ${off ? FK.raw("disabled") : ""}><span class="two">${off ? (it.in_stock ? "Shop closed" : "Sold out") : cur.q ? "Update basket" : "Add to basket"}<small>${FK.rs(Math.round(it.price * pick.q))} · ${FK.qty(it.unit, pick.q)}</small></span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>
      </div>`);
    floatBar();  // clears the basket bar: this page has its own
    var redraw = function () { keepPlace(function () { itemScreen(id); }); };
    $view.querySelectorAll("[data-cut]").forEach(function (b) { b.onclick = function () { pick.cut = b.dataset.cut; redraw(); }; });
    $view.querySelectorAll("[data-w]").forEach(function (b) { b.onclick = function () { pick.q = Number(b.dataset.w); redraw(); }; });
    $view.querySelectorAll("[data-iq]").forEach(function (b) {
      b.onclick = function () { pick.q = Math.min(max, Math.max(step, Math.round((pick.q + step * Number(b.dataset.iq)) * 100) / 100)); redraw(); };
    });
    var rm = $view.querySelector("[data-rm]");
    if (rm) rm.onclick = function () { setQty(id, 0); S.ipick = null; FK.toast(n.main + " removed"); redraw(); };
    $view.querySelector("[data-ok]").onclick = function () {
      setQty(id, pick.q, pick.cut); delete S.size[id]; S.ipick = null;
      FK.toast(n.main + (cur.q ? " updated" : " added"));
      var im = $view.querySelector(".ihero img"), from = im && im.getBoundingClientRect();
      flyNext = im ? [im.getAttribute("src"), from] : null;
      goBack(back);
    };
  }

  /* ---------- every shop ---------- */
  function shopList() {
    var q = S.sq.trim().toLowerCase();
    var list = S.cat.shops.filter(function (s) {
      return (S.skind === "all" || s.kind === S.skind) && (!q || match((s.name + " " + s.area + " " + s.address + " " + FK.kindName[s.kind] + " " + KIND_WORDS[s.kind]).toLowerCase(), q, true));
    }).sort(function (a, b) { return (b.open ? 1 : 0) - (a.open ? 1 : 0); });
    return list.length ? list.map(function (s) { return shopTile(s, true); }) : h`<div class="zero" style="padding-top:0"><img src="${ART.veg}" alt=""><h2><i>No shops</i> match</h2><p>Try another word or another kind of shop.</p></div>`;
  }
  function shopsScreen() {
    tabs("shops");
    var open = S.cat.shops.filter(function (s) { return s.open; }).length;
    FK.put($view, h`<div class="scroll under"><div class="bar" style="padding-left:20px"><h1 class="ttl" style="font-size:34px"><i style="font-size:30px">Shops</i> near you<small>${open} of ${S.cat.shops.length} open now</small></h1></div>
        <div class="pad" style="padding-top:8px"><label class="srch">${icon("search", 21, ' stroke-width="2.2" style="color:var(--green)"')}<span class="sr">Search shops</span>
          <input id="sq" type="search" value="${S.sq}" placeholder="Shop or place" autocomplete="off" enterkeyhint="search"></label></div>
        <div class="rail" role="group" aria-label="Show" style="padding-top:14px">${["all"].concat(KINDS).map(function (k) {
          return h`<button class="chip" data-act="skind" data-k="${k}" aria-pressed="${S.skind === k}">${k === "all" ? "All" : FK.kindShort[k]}</button>`;
        })}</div>
        <div id="shoplist" style="padding-top:32px">${shopList()}</div>
      </div>`);
    var input = document.getElementById("sq");
    input.oninput = function () { S.sq = input.value; FK.put(document.getElementById("shoplist"), shopList()); };
    floatBar();
  }

  /* ---------- basket and checkout ---------- */
  function meter(B) {
    var gap = B.freeOver - B.subtotal, pct = Math.max(3, Math.min(100, Math.round(B.subtotal / B.freeOver * 100)));
    var wave = "M4 18C30 4 54 4 80 18S130 32 160 18 214 4 242 18 292 32 318 18";
    return h`<section class="card lime" aria-label="Free delivery">
      <div class="between" style="align-items:baseline"><b class="t14" style="font-weight:800">${gap > 0 ? FK.rs(gap) + " more and delivery is free" : "Delivery is free"}</b><span class="t13" style="font-weight:700">${FK.rs(Math.min(B.subtotal, B.freeOver))} of ${FK.rs(B.freeOver)}</span></div>
      <svg role="img" aria-label="${pct}% of the way to free delivery" viewBox="0 0 322 30" preserveAspectRatio="none" style="display:block;width:100%;height:30px;margin-top:10px;overflow:visible">
        <path d="${wave}" pathLength="100" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
        <path d="${wave}" pathLength="100" fill="none" stroke="#0F2319" stroke-width="8" stroke-linecap="round" stroke-dasharray="${pct} 100" vector-effect="non-scaling-stroke"/></svg></section>`;
  }
  /* the road from the shops to the door; "at" is how far the rider has come (0 to 100), or null for the looping one */
  function way(list, at, waiting, rider) {
    var kindsOf = list.map(function (s) { return s.kind; }).slice(0, 3), w = kindsOf.length > 2 ? 62 : 72;
    return h`<div class="way${at == null ? " loop" : ""}" aria-hidden="true"><svg viewBox="0 0 340 44" preserveAspectRatio="none" fill="none" stroke-linecap="round">
        <path d="M14 30C70 30 90 18 150 20s90 16 176 8" stroke="#fff" stroke-width="16"/><path d="M14 30C70 30 90 18 150 20s90 16 176 8" stroke="#A8E63D" stroke-width="6" pathLength="100" stroke-dasharray="${at == null ? "100 100" : Math.min(100, at + 2) + " 200"}"/></svg>
      ${kindsOf.map(function (k, i) { return h`<img class="ws${waiting ? " wait" : ""}" src="${ART[k]}" alt="" style="width:${w}px;left:${12 + i * (kindsOf.length > 2 ? 17 : 21)}%${waiting ? ";animation-delay:" + i * 0.25 + "s" : ""}">`; })}
      <img class="ws" src="/img/home/house.webp" alt="" style="width:92px;left:86%">
      ${at != null && !rider ? "" : h`<img class="wr" src="/img/home/rider.webp" alt="" ${at == null ? "" : FK.raw('style="left:' + (S.roadAt == null ? at : S.roadAt) + '%"')}>`}</div>`;
  }
  function route(B) {
    var n = B.groups.length;
    return h`<section class="trip" aria-label="${n} ${n === 1 ? "shop" : "shops"}, one delivery"><b>${n > 1 ? h`${n} shops, <i>one rider</i>` : h`${bare(B.groups[0].shop.name)}, <i>to your door</i>`}</b>${way(B.groups.map(function (g) { return g.shop; }), null)}</section>`;
  }
  function basketRow(l, shop) {
    var it = l.item, n = names(it, shop.kind);
    return h`<div class="row"><button data-act="open" data-id="${it.id}" aria-label="${n.main}">${FK.thumb(it, shop.kind)}</button>
      <span class="stack" style="gap:4px"><span class="h3">${n.main}</span><span class="t12 muted">${l.cut || n.sub || ""}</span>
        <span><b class="price" style="font-size:17px">${FK.rs(l.line)}</b>${it.unit === "kg" || l.q > 1 ? h` <span class="t12 muted" style="white-space:nowrap">${FK.rs(it.price)}${FK.per(it.unit)}</span>` : ""}</span></span>
      ${control(it, shop)}</div>`;
  }
  function basket() {
    $tabs.hidden = true;
    var B = basketLines();
    if (!B.count) {
      FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/" aria-label="Back">${icon("back", 22)}</a><h1><i>Your</i> basket</h1></div>
        <div class="scroll"><div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Nothing in</i> the bag yet</h2>
        <p>Add fish, meat or vegetables. One rider brings it all.</p><a class="btn dark split" href="#/"><span>Start shopping</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a></div></div>`);
      floatBar();
      return;
    }
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="${/checkout/.test(backTo("")) ? "#/" : backTo("#/")}" aria-label="Back">${icon("back", 22)}</a>
      <h1><i>Your</i> basket<small>${B.count} ${B.count === 1 ? "item" : "items"} from ${B.groups.length} ${B.groups.length === 1 ? "shop" : "shops"}</small></h1></div>
      <div class="scroll" style="padding-bottom:calc(130px + var(--safe-b))">
        ${route(B)}
        ${B.groups.map(function (g) {
          var short = g.shop.min_order && g.subtotal < g.shop.min_order;
          return h`<section class="card bshop tn-${g.shop.kind}" aria-label="${bare(g.shop.name)}">
            <div class="bh"><img src="${ART[g.shop.kind]}" alt=""><b style="flex:1;min-width:0">${bare(g.shop.name)}</b><span class="price">${FK.rs(g.subtotal)}</span></div>
            ${g.shop.open ? "" : h`<div class="note r stop" style="margin:8px 0">${icon("alert", 18)}<span>Closed now. Remove these items to order the rest.</span></div>`}
            ${g.lines.map(function (l) { return basketRow(l, g.shop); })}
            ${short ? h`<div class="note a stop" style="margin:4px 0 8px">${icon("alert", 18)}<span>Add ${FK.rs(g.shop.min_order - g.subtotal)} more here. This shop takes orders from ${FK.rs(g.shop.min_order)}.</span></div>` : ""}
            <a class="link" href="#/shop/${g.shop.id}" style="justify-content:center;width:100%;min-height:54px;border-top:1px solid var(--line)">${icon("plus", 16, ' stroke-width="2.6"')}Add more from this shop</a>
          </section>`;
        })}
        ${meter(B)}
        <section class="card tile" aria-label="Bill" style="display:flex;flex-direction:column;gap:13px;padding:22px 20px">
          <div class="sum"><span>Items</span><span>${FK.rs(B.subtotal)}</span></div>
          <div class="sum"><span>Delivery${B.groups.length > 1 ? " from " + B.groups.length + " shops" : ""}</span><span>${B.fee ? FK.rs(B.fee) : "Free"}</span></div>
          <div class="dash"></div>
          <div class="sum total"><span>About</span><span>${FK.rs(B.total)}</span></div>
          <span class="hint">The final amount follows what each shop weighs and packs. You see it here before you pay.</span>
        </section>
      </div>
      <div class="dock tide night" style="--at:122px"><i class="swell" aria-hidden="true"></i><div class="in">
        <span class="stack" style="gap:6px"><b>${FK.rs(B.total)}</b><small>Pay at your door</small></span>
        <button class="btn lime split" data-act="checkout" style="width:auto;height:58px;padding:0 22px"><span>Continue</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>`);
    floatBar();
  }

  var PAY = { cash: ["cash", "Cash", "Pay the rider in cash", "sand"], upi: ["qr", "UPI", "Scan the QR the rider shows", "sky"] };
  function payWord(pay) { return pay === "upi" ? "UPI at the door" : "Cash at the door"; }
  function checkout() {
    $tabs.hidden = true;
    var B = basketLines();
    if (!B.count) { swap("#/basket"); return; }
    var p = S.profile;
    if (!S.cat.upi) p.pay = "cash";
    var pay = p.pay || "cash";
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/basket" aria-label="Back to basket">${icon("back", 22)}</a><h1><i>Almost</i> there</h1></div>
      <form class="scroll" id="co" novalidate style="padding-bottom:calc(130px + var(--safe-b))">
        <section class="card" style="padding:20px 18px 22px;margin-top:4px">
          <div class="between"><b class="h2" style="font-size:20px">Deliver to</b><button type="button" class="chip" data-act="area">${icon("pin", 15, ' style="color:var(--green)"')}${S.area}${icon("down", 15)}</button></div>
          <label class="field" style="margin-top:18px">House or flat, street and a landmark<textarea class="input" name="address" rows="3" maxlength="240" required autocomplete="street-address" aria-describedby="e-address" placeholder="Flat 4B, Pipeline Road, near the water tank">${p.address || ""}</textarea></label><span class="ferr" id="e-address" role="alert"></span>
          <label class="field" style="margin-top:16px">Mobile number<input class="input" name="phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" required aria-describedby="e-phone" placeholder="10-digit number" value="${p.phone || ""}"></label><span class="ferr" id="e-phone" role="alert"></span>
          <label class="field" style="margin-top:16px">Your name<input class="input" name="name" maxlength="60" autocomplete="name" placeholder="So the rider knows who to ask for" value="${p.name || ""}"></label>
          <label class="field" style="margin-top:16px">Note for the shops and the rider (optional)<input class="input" name="notes" maxlength="200" placeholder="For example, call when you arrive" value="${p.notes || ""}"></label>
        </section>
        <div class="sechead"><h2 id="pay-l"><i>Pay at</i> your door</h2></div>
        <div class="pays${S.cat.upi ? "" : " one"}" role="radiogroup" aria-labelledby="pay-l">${(S.cat.upi ? ["cash", "upi"] : ["cash"]).map(function (k) {
          return h`<button type="button" class="pay" style="--tint:var(--${PAY[k][3]})" role="radio" aria-checked="${pay === k}" data-pay="${k}"><span class="pi">${icon(PAY[k][0], 21)}</span><span class="tk">${icon("check", 15, ' stroke-width="3"')}</span><b>${PAY[k][1]}</b><small>${PAY[k][2]}</small></button>`;
        })}</div>
        <section class="card tile" style="display:flex;flex-direction:column;gap:13px;padding:22px 20px">
          ${B.groups.map(function (g) { return h`<div class="sum"><span>${bare(g.shop.name)}</span><span>${FK.rs(g.subtotal)}</span></div>`; })}
          <div class="sum"><span>Delivery</span><span>${B.fee ? FK.rs(B.fee) : "Free"}</span></div>
          <div class="dash"></div><div class="sum total"><span>About</span><span>${FK.rs(B.total)}</span></div>
          <span class="hint">Pay only the amount shown in the app. It is final once every shop has weighed and packed.</span>
        </section>
        <label class="check card" id="consent-c" style="padding:18px"><input type="checkbox" name="consent" aria-describedby="e-consent" ${p.consent ? FK.raw("checked") : ""}><span>The shops, the rider and FrescoKart may call or message me about this order.</span></label>
        <span class="ferr" id="e-consent" role="alert" style="padding:0 24px"></span>
        <p id="co-err" class="err" role="alert" style="margin:12px 24px 0"></p>
      </form>
      <div class="dock tide night" style="--at:122px"><i class="swell" aria-hidden="true"></i><div class="in">
        <span class="stack" style="gap:6px"><b>${FK.rs(B.total)}</b><small id="pay-w">${payWord(pay)}</small></span>
        <button class="btn lime split" data-act="place" style="width:auto;height:58px;padding:0 22px"><span class="lbl">${S.placing ? "Placing…" : "Place order"}</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>`);
    $view.querySelectorAll("[data-pay]").forEach(function (b) {
      b.onclick = function () {
        S.profile.pay = b.dataset.pay;
        $view.querySelectorAll("[data-pay]").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
        document.getElementById("pay-w").textContent = payWord(b.dataset.pay);
      };
    });
    var f = document.getElementById("co");
    f.onsubmit = function (e) { e.preventDefault(); place(); };
    f.oninput = function (e) {  // keep what is typed, even if they go back to the basket; clear the red once they fix it
      keepForm();
      if (e.target.name) fieldErr(e.target.name, "");
    };
    floatBar();
  }

  function formValues() {
    var f = document.getElementById("co");
    if (!f) return null;
    var el = function (n) { return f.elements.namedItem(n); };  // f.name would be the form's own name, so go through elements
    return { f: f, el: el, d: { name: el("name").value.trim(), phone: el("phone").value.trim(), address: el("address").value.trim(),
      notes: el("notes").value.trim(), consent: el("consent").checked } };
  }
  function keepForm() { var v = formValues(); if (v) { S.profile = Object.assign({}, S.profile, v.d); FK.save("fkm-profile", S.profile); } }
  function fieldErr(name, text) {  // the message sits right under its field, where they are looking
    var box = document.getElementById("e-" + name), v = formValues();
    if (!box || !v) return;
    box.textContent = text;
    var el = v.el(name);
    if (name === "consent") document.getElementById("consent-c").classList.toggle("bad", !!text);
    else el.classList.toggle("bad", !!text);
    el.setAttribute("aria-invalid", String(!!text));
  }

  function place() {
    if (S.placing) return;
    var v = formValues(), err = document.getElementById("co-err");
    if (!v) return;
    var d = v.d;
    var pay = S.profile.pay || "cash";
    S.profile = Object.assign({}, S.profile, d, { pay: pay });
    FK.save("fkm-profile", S.profile);
    var digits = d.phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    var bad = [["address", d.address.length < 6 ? "Add your house or flat number and street." : ""],
      ["phone", !/^[6-9]\d{9}$/.test(digits) ? "Enter a 10-digit mobile number." : ""],
      ["consent", !d.consent ? "Tick the box so the shop and the rider can reach you." : ""]];
    bad.forEach(function (b) { fieldErr(b[0], b[1]); });
    var first = bad.filter(function (b) { return b[1]; })[0];
    if (first) {
      var el = v.el(first[0]);
      el.focus({ preventScroll: true });
      (el.closest(".field, .check") || el).scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
      shake(el.closest(".check") || el);
      return;
    }
    err.textContent = "";
    var keys = Object.keys(S.basket).filter(function (k) { return byId[k]; });
    var items = keys.map(function (k) { return { item_id: Number(k), qty: S.basket[k].q, cut: S.basket[k].cut || "" }; });
    var remember = keys.map(function (k) {  // kept on this phone, so "Order again" can refill the basket later
      var it = byId[k].item;
      return { item_id: Number(k), q: S.basket[k].q, cut: S.basket[k].cut || "", name: names(it, byId[k].shop.kind).main, img: it.img || "", unit: it.unit };
    });
    S.placing = true;
    var btn = $view.querySelector("[data-act=place]"), lbl = btn.querySelector(".lbl");
    btn.disabled = true; lbl.textContent = "Placing…";
    FK.api("/api/m/orders", { body: { name: d.name, phone: digits, area: S.area, address: d.address, notes: d.notes, consent: true, pay_mode: pay, items: items } })
      .then(function (res) {
        S.placing = false;
        if (!res.ok) {
          btn.disabled = false; lbl.textContent = "Place order";
          err.textContent = FK.msg(res);
          FK.toast(FK.msg(res), true);  // the line above the button can be scrolled out of sight
          if (res.data && ["closed", "stock", "items"].indexOf(res.data.error) >= 0) loadCatalog();
          return;
        }
        var o = res.data, B = basketLines();
        S.orders.unshift({ id: o.id, t: o.token, ref: o.ref, code: o.code, at: new Date().toISOString(), total: B.total, status: "placed",
          shops: B.groups.map(function (g) { return g.shop.name; }), items: remember });
        S.orders = S.orders.slice(0, 30);
        FK.save("fkm-orders", S.orders);
        S.basket = {}; saveBasket();
        FK.buzz(40);
        swap("#/order/" + o.id);  // so Back from the order does not return to an empty checkout
      });
  }

  function reorder(id) {
    var o = S.orders.filter(function (x) { return x.id === id; })[0];
    if (!o || !o.items) return;
    var added = 0, missing = [];
    o.items.forEach(function (l) {
      var ref = byId[l.item_id];
      if (!ref || !ref.item.in_stock || !ref.shop.open) { missing.push(l.name); return; }
      var cuts = ref.item.cuts, cut = cuts.indexOf(l.cut) >= 0 ? l.cut : (cuts[0] || "");
      S.basket[l.item_id] = { q: l.q, cut: cut };
      added++;
    });
    saveBasket();
    if (!added) { FK.toast("None of those items are available right now.", true); return; }
    location.hash = "#/basket";
    FK.toast(missing.length ? "Added " + added + ". Not available today: " + missing.join(", ") + "." : "Added at today’s prices.");
  }

  /* ---------- an order, live ---------- */
  var HEAD = {
    placed: ["Sent to", "the shops", "Each shop is confirming your items. You can still cancel."],
    accepted: ["Your shops are", "packing", "They weigh, clean and seal each item."],
    ready: ["Packed and", "waiting", "Everything is packed. The rider is on the way to the shops."],
    picked: ["On the way,", "keep your code", "The rider has everything and is riding to you."],
    delivered: ["Delivered,", "enjoy!", "Thank you for ordering from shops near you."],
    cancelled: ["Order", "cancelled", ""]
  };
  var SHOP_PILL = { new: ["Confirming", "a"], accepted: ["Packing", "a"], ready: ["Packed", "g"], picked: ["Picked up", "g"], rejected: ["Could not take it", "r"], cancelled: ["Cancelled", "n"] };

  function step(state, head, sub, when) {
    return h`<li class="${state}"><span class="tdot">${state === "done" ? icon("check", 15, ' stroke-width="3"') : ""}</span>
      <span class="stack" style="gap:5px"><b>${head}</b>${sub ? h`<span>${sub}</span>` : ""}</span><time>${when || ""}</time></li>`;
  }
  function timeline(o) {
    var out = [step("done", "Order placed", "Sent to " + o.shops.length + (o.shops.length === 1 ? " shop" : " shops"), FK.clock(o.created_at))];
    o.shops.forEach(function (s) {
      var name = bare(s.name);
      if (s.status === "rejected") out.push(step("bad", name + " could not take it", (s.reject_reason ? s.reject_reason + ". " : "") + "You do not pay for these items.", ""));
      else if (s.status === "cancelled") out.push(step("next", name, "Cancelled", ""));
      else if (s.status === "ready" || s.status === "picked") out.push(step("done", name, "Weighed, packed and sealed", FK.clock(s.ready_at)));
      else if (s.status === "accepted") out.push(step("now", name, "Packing now, ready by about " + FK.clock(FK.addMins(s.accepted_at, s.ready_mins || 15)), ""));
      else out.push(step(o.status === "cancelled" ? "next" : "now", name, o.status === "cancelled" ? "" : "Checking your items", ""));
    });
    if (o.status === "cancelled") return h`<ol class="tl">${out}</ol>`;
    var rider = o.rider ? bare(o.rider.name) : "A rider";
    if (o.status === "picked") out.push(step("now", rider + " is riding to you", "Every bag picked up", ""));
    else if (o.status === "delivered") out.push(step("done", rider + " picked everything up", "", ""));
    else out.push(step("next", o.rider ? rider + " collects from the shops" : "A rider collects from the shops", "", ""));
    out.push(step(o.status === "delivered" ? "done" : "next", "At your door", o.status === "delivered" ? (o.pay_mode === "upi" ? "Paid by UPI" : "Paid in cash") : "Pay, then tell the rider your code", o.status === "delivered" ? FK.clock(o.delivered_at) : ""));
    return h`<ol class="tl">${out}</ol>`;
  }
  /* the shop's own promise, never a guess: the latest "ready by" among the shops still packing */
  function readyBy(o) {
    var t = o.shops.filter(function (s) { return s.status === "accepted"; }).map(function (s) { return FK.addMins(s.accepted_at, s.ready_mins || 15); }).sort().pop();
    return t ? "Packed by about " + FK.clock(t) + ". " : "";
  }
  function askCancel(mine) {
    FK.sheet(h`<h2 class="ttl" style="font-size:28px"><i style="font-size:27px">Cancel</i> this order?</h2><p class="sub" style="margin:10px 0 18px;font-size:14.5px">The shops have not started on it, so there is nothing to pay.</p>
      <div style="display:flex;flex-direction:column;gap:8px"><button class="btn red" data-yes>Yes, cancel it</button><button class="btn dark" data-close>Keep my order</button></div>`);
    document.querySelector("#layer [data-yes]").onclick = function () {
      FK.closeSheet();
      FK.api("/api/m/order-cancel", { body: { id: mine.id, t: mine.t } }).then(function (res) {
        FK.toast(res.ok ? "Order cancelled" : FK.msg(res), !res.ok);
        if (S.refresh) S.refresh();
      });
    };
  }

  function orderScreen(id) {
    $tabs.hidden = true;
    var mine = S.orders.filter(function (o) { return o.id === id; })[0], shown = "";
    if (!mine) { swap("#/orders"); return; }
    S.roadAt = null;
    function draw(o) {
      var head = HEAD[o.status] || HEAD.placed;
      var live = ["delivered", "cancelled"].indexOf(o.status) < 0;
      var at = { placed: 0, accepted: 34, ready: 46, picked: 64, delivered: 76 }[o.status];
      if (o.status === "accepted" && !o.rider) at = 30;
      FK.put($view, h`<div class="scroll" style="padding-bottom:calc(28px + var(--safe-b))">
        <header class="ohd${o.status === "delivered" ? " done" : o.status === "cancelled" ? " gone" : ""}">
          <div class="between"><a class="icon-btn" href="${/checkout|basket|order\//.test(backTo("")) ? "#/orders" : backTo("#/orders")}" aria-label="Back">${icon("back", 22)}</a>
            <span class="ref">${o.ref}, ${FK.clock(o.created_at)}</span></div>
          <h1 class="ttl xl"><i>${head[0]}</i>${head[1]}</h1>
          <p>${o.status === "cancelled" ? o.cancel_reason : o.status === "accepted" ? readyBy(o) + head[2] : o.status === "ready" && !o.rider ? "Everything is packed and waiting for a rider." : head[2]}</p>
          ${o.status === "cancelled" ? "" : way(o.shops.filter(function (s) { return s.status !== "rejected"; }), at, o.status === "placed", o.rider || o.status === "delivered")}
        </header>
        ${live && o.status !== "placed" ? h`<section class="code"><span><b>Your door code</b><small>Tell it to the rider when the bag is in your hand</small></span>
          <span class="digits" aria-label="${o.code.split("").join(" ")}">${o.code.split("").map(function (d) { return h`<span>${d}</span>`; })}</span></section>` : ""}
        ${o.rider && live ? h`<section class="card" style="display:flex;align-items:center;gap:14px;margin-top:10px;padding:12px">
          <span style="flex:0 0 auto;width:56px;height:56px;border-radius:50%;background:var(--mint);overflow:hidden"><img src="/img/home/rider.webp" alt="" style="display:block;width:72px;margin:3px 0 0 -8px"></span>
          <span class="stack" style="flex:1;gap:5px"><b class="h2" style="font-size:18px">${bare(o.rider.name)}</b><span class="t13 muted">${o.status === "picked" ? "Riding to you now" : "Collecting from the shops"}</span></span>
          <a class="add" href="${FK.tel(o.rider.phone)}" aria-label="Call ${bare(o.rider.name)}" style="width:52px;height:52px;border-radius:50%">${icon("phone", 21)}</a></section>` : ""}
        ${o.can_cancel ? h`<section class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px;padding:16px 16px 16px 20px"><span class="stack"><b class="h3">Changed your mind?</b><span class="t13 muted">Free until a shop starts on it</span></span><button class="btn sm red" data-act="cancel">Cancel</button></section>` : ""}
        <div style="padding:24px 22px 6px">${timeline(o)}</div>
        ${o.shops.map(function (s) {
          var pill = o.status === "delivered" && s.status === "picked" ? ["Delivered", "g"] : SHOP_PILL[s.status] || ["", "n"];
          return h`<section class="card" style="margin-top:10px;padding:8px 18px 10px">
            <div class="between" style="padding:10px 0 8px"><b class="h2" style="font-size:18px">${bare(s.name)}</b><span class="pill ${pill[1]}">${pill[0]}</span></div>
            ${s.items.map(function (l) {
              var packed = l.packed != null && !l.out, changed = packed && Math.abs(l.packed - l.qty) > 0.001, no = l.out || s.status === "rejected";
              return h`<div class="between" style="min-height:58px;border-top:1px solid var(--line);${no ? "color:var(--muted)" : ""}">
                <span class="stack" style="gap:4px"><span class="t14" style="font-weight:700;${no ? "text-decoration:line-through" : ""}">${names(l, s.kind).main}</span>
                <span class="t12 muted">${changed ? "Asked " + FK.qty(l.unit, l.qty) + ", packed " + FK.qty(l.unit, l.packed) : FK.qty(l.unit, l.qty)}${l.cut ? ", " + l.cut.toLowerCase() : ""}${l.out ? ". Out of stock, you do not pay" : ""}</span></span>
                <span class="t14" style="font-weight:800">${no ? "₹0" : FK.rs(packed ? l.price * l.packed : l.line)}</span></div>`;
            })}</section>`;
        })}
        ${o.status !== "cancelled" ? h`<section class="card tile" style="display:flex;flex-direction:column;gap:13px;margin-top:10px;padding:22px 20px">
          <div class="sum"><span>Items</span><span>${FK.rs(o.subtotal)}</span></div>
          <div class="sum"><span>Delivery</span><span>${o.delivery_fee ? FK.rs(o.delivery_fee) : "Free"}</span></div>
          <div class="dash"></div>
          <div class="sum total"><span>${o.status === "delivered" ? (o.pay_mode === "upi" ? "Paid by UPI" : "Paid in cash") : o.pay_mode === "upi" ? "Pay by UPI at the door" : "Pay the rider in cash"}</span><span>${FK.rs(o.total)}</span></div>
          ${o.status !== "delivered" && o.shops.some(function (s) { return s.packed_total == null && s.status !== "rejected"; }) ? h`<span class="hint">This changes if a shop packs a little more or less. It is final once every shop has packed.</span>` : ""}
        </section>` : ""}
        ${!live && mine.items && mine.items.length && S.cat ? h`<div style="margin:10px 8px 0"><button class="btn dark split" data-act="reorder" data-id="${o.id}" style="height:60px;border-radius:30px"><span>Order this again</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div>` : ""}
        <a class="helpb" href="https://wa.me/918157863503?text=${encodeURIComponent("Hi FrescoKart, I need help with order " + o.ref + ".")}" target="_blank" rel="noopener"><span class="hi">${icon("chat", 21)}</span>
          <span class="stack" style="flex:1"><b class="h3">Need help?</b><span class="t13 muted">Message FrescoKart on WhatsApp</span></span>${icon("next", 20)}</a>
      </div>`);
      var wr = $view.querySelector(".way:not(.loop) .wr"), was = S.roadAt;
      S.roadAt = at;
      if (wr && was != null && was !== at) { void wr.offsetWidth; wr.style.left = at + "%"; }  // the rider moves along the road when the order moves on
    }
    function fetchIt() {
      return FK.api("/api/m/order?id=" + id + "&t=" + encodeURIComponent(mine.t)).then(function (res) {
        if (location.hash !== "#/order/" + id) return;
        clearTimeout(pollTimer);
        if (!res.ok) {  // a dropped signal must not stop the updates
          if (!shown) FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/orders" aria-label="Back">${icon("back", 22)}</a></div><div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Could not</i> load this order</h2><p>${FK.msg(res)}</p><button class="btn dark" data-act="refresh">Try again</button></div>`);
          pollTimer = setTimeout(fetchIt, 8000);
          return;
        }
        var o = res.data.order, now = JSON.stringify(o);
        mine.status = o.status; mine.total = o.total;
        FK.save("fkm-orders", S.orders);
        if (now !== shown) {
          if (shown && JSON.parse(shown).status !== o.status) FK.buzz(60);
          shown = now;
          keepPlace(function () { draw(o); });
        }
        if (["delivered", "cancelled"].indexOf(o.status) < 0) pollTimer = setTimeout(fetchIt, 8000);
      });
    }
    FK.put($view, h`<div class="scroll"><header class="ohd" style="height:300px"></header><div style="padding:10px 8px 0"><div class="shim" style="height:96px;border-radius:32px"></div></div></div>`);
    S.refresh = fetchIt;
    fetchIt();
    floatBar();
  }

  function ordersScreen() {
    tabs("orders");
    var isLive = function (o) { return ["delivered", "cancelled"].indexOf(o.status) < 0; };
    var list = S.orders.filter(isLive).concat(S.orders.filter(function (o) { return !isLive(o); }));
    FK.put($view, h`<div class="scroll under"><div class="bar" style="padding-left:20px;padding-bottom:14px"><h1 class="ttl" style="font-size:34px"><i style="font-size:30px">Your</i> orders</h1></div>
      ${list.length ? list.map(function (o) {
        var tone = o.status === "delivered" ? "g" : o.status === "cancelled" ? "n" : "d", live = isLive(o);
        var label = { placed: "Confirming", accepted: "Packing", ready: "Packed", picked: "On the way", delivered: "Delivered", cancelled: "Cancelled" }[o.status] || o.status;
        return h`<section class="oc${live ? " live" : ""}">
          <a href="#/order/${o.id}"><div class="between"><span class="fs">${(o.items || []).slice(0, 4).map(function (l) { return h`<span>${l.img ? h`<img src="${l.img}" alt="">` : icon("bag", 22)}</span>`; })}</span><span class="pill ${tone}">${label}</span></div>
            <h2>${o.shops.map(bare).join(" and ")}</h2>
            <div class="between"><span class="t13 ${live ? "" : "muted"}">${o.ref}, ${new Date(o.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${FK.clock(o.at)}</span><span class="price">${FK.rs(o.total)}</span></div></a>
          ${live ? h`<a class="rb" href="#/order/${o.id}">Follow this order${icon("arrow", 17, ' stroke-width="2.4"')}</a>`
            : o.items && o.items.length && S.cat ? h`<button class="rb" data-act="reorder" data-id="${o.id}">${icon("refresh", 17)}Order again</button>` : ""}
        </section>`;
      }) : h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>No orders</i> yet</h2><p>Orders you place on this phone show here.</p><a class="btn dark split" href="#/"><span>Start shopping</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a></div>`}
      ${list.length ? FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Follow orders in one tap", text: "Add FrescoKart to your home screen.", days: 14 }) : ""}
    </div>`);
    floatBar();
  }

  function areaSheet() {
    if (!S.cat) return;
    FK.sheet(h`<h2 class="ttl" id="ar-l" style="font-size:26px"><i>Where should</i> we deliver?</h2><p class="sub" style="margin:8px 0 14px">We deliver in these areas for now.</p>
      <div role="radiogroup" aria-labelledby="ar-l" style="display:flex;flex-direction:column;gap:8px">${S.cat.areas.map(function (a) { return h`<button class="tile-opt" role="radio" aria-checked="${a === S.area}" data-area="${a}" style="justify-content:flex-start;padding:0 18px">${icon("pin", 18)}${a}</button>`; })}</div>`);
    document.getElementById("layer").querySelectorAll("[data-area]").forEach(function (b) {
      b.onclick = function () { keepForm(); S.area = b.dataset.area; FK.save("fkm-area", S.area); FK.closeSheet(); render(); };
    });
  }

  /* ---------- events ---------- */
  document.getElementById("app").addEventListener("click", function (e) {
    var bk = e.target.closest('a[aria-label^="Back"]');
    if (bk) { e.preventDefault(); goBack(bk.getAttribute("href")); return; }
    var t = e.target.closest("[data-act]");
    if (!t) return;
    var act = t.dataset.act, id = Number(t.dataset.id);
    if (act === "install") { FK.install.run("FrescoKart", "/app/icon-192.png"); return; }
    if (act === "install-later") { FK.install.later(t.dataset.key, Number(t.dataset.days) || 14); render(); return; }
    if (act === "add") {  // a size picked on an aisle card adds at once; a cut, or a weight not picked yet, asks first
      var ref = byId[id], q = Number(t.dataset.q) || 0;
      if (!ref) return;
      if (ref.item.cuts.length || (ref.item.unit === "kg" && !q)) addSheet(id, q);
      else {
        var im = t.closest(".pcard, .row"), from = im && im.querySelector("img:not(.sa)");
        from = from && from.getBoundingClientRect();
        setQty(id, q || 1); delete S.size[id]; keepPlace(render); FK.toast(names(ref.item, ref.shop.kind).main + " added"); fly(ref.item.img, from);
      }
    }
    else if (act === "open") location.hash = "#/item/" + id;
    else if (act === "size") { var w = Number(t.dataset.w); if (S.basket[id]) setQty(id, w); else S.size[id] = w; keepPlace(render); }
    else if (act === "asec") { S.aisle.sec = t.dataset.sec; render(); }
    else if (act === "afilter") { S.aisle.f[t.dataset.k] = !S.aisle.f[t.dataset.k]; render(); }
    else if (act === "aclear") { S.aisle.f = { low: false, under: false, open: false }; S.aisle.sec = ""; S.aisle.q = ""; render(); }
    else if (act === "asearch") {
      S.aisle.search = !S.aisle.search;
      if (!S.aisle.search) S.aisle.q = "";
      render();
      var aq = document.getElementById("aq");
      if (aq) aq.focus();
    }
    else if (act === "skind") { S.skind = t.dataset.k; keepPlace(render); }
    else if (act === "share") {
      var sr = byId[id];
      if (!sr) return;
      var nm = names(sr.item, sr.shop.kind).main, url = location.origin + "/app/#/item/" + id;
      var data = { title: nm + " · FrescoKart", text: nm + " from " + sr.shop.name + ", " + FK.rs(sr.item.price) + FK.per(sr.item.unit), url: url };
      if (navigator.share) navigator.share(data).catch(function () { });
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { FK.toast("Link copied"); }, function () { FK.toast("Could not copy the link", true); });
    }
    else if (act === "inc") { var it = byId[id].item; if (S.basket[id].q + stepFor(it.unit) <= (it.unit === "kg" ? 10 : 20)) setQty(id, S.basket[id].q + stepFor(it.unit)); keepPlace(render); }
    else if (act === "dec") { var it2 = byId[id].item; setQty(id, S.basket[id].q - stepFor(it2.unit)); keepPlace(render); }
    else if (act === "tab") { e.preventDefault(); swap(t.getAttribute("href")); }  // switching kinds is not a step to go Back through
    else if (act === "dish") { S.q = t.dataset.q; render(); $view.querySelector(".scroll").scrollTop = 0; }
    else if (act === "clear") { S.q = ""; render(); document.getElementById("q").focus(); }
    else if (act === "jump") {
      var sec = document.getElementById("sec-" + t.dataset.sec);
      S.jumped = Number(t.dataset.sec);
      if (sec) sec.firstElementChild.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
      $view.querySelectorAll("[data-act=jump]").forEach(function (c) { c.setAttribute("aria-pressed", String(c === t)); });
    }
    else if (act === "reorder") reorder(id);
    else if (act === "area") areaSheet();
    else if (act === "checkout") {
      var stop = $view.querySelector(".stop");  // a closed shop, or one below its smallest order: show why, do not just refuse
      if (stop) { stop.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); shake(stop); }
      else location.hash = "#/checkout";
    }
    else if (act === "place") place();
    else if (act === "reload") { loadCatalog().then(render); }
    else if (act === "refresh" && S.refresh) S.refresh();
    else if (act === "cancel") {
      var oid = Number(location.hash.split("/")[2]), mine = S.orders.filter(function (o) { return o.id === oid; })[0];
      if (mine) askCancel(mine);
    }
  });

  /* redraw the same screen without moving it: down the page, and along each sideways row */
  var SIDE = ".rail, .prail, .picks, .ro, .its";
  function keepPlace(draw) {
    var at = location.hash, old = $view.querySelector(".scroll"), y = old ? old.scrollTop : 0;
    var xs = Array.prototype.map.call($view.querySelectorAll(SIDE), function (r) { return r.scrollLeft; });
    draw();
    var now = $view.querySelector(".scroll");
    if (!now || location.hash !== at) return;
    now.scrollTop = y;
    var rows = $view.querySelectorAll(SIDE);
    if (rows.length === xs.length) xs.forEach(function (x, i) { if (x) { rows[i].style.scrollSnapType = "none"; rows[i].scrollLeft = x; rows[i].style.scrollSnapType = ""; } });
  }

  /* the photo hops into the basket */
  var flyNext = null, navTimer = null;
  function fly(src, from) {
    FK.buzz(15);
    var to = $tabs.hidden ? $float.querySelector(".dock") : $tabs.querySelector(".cart");
    if (!to || !src || !from || calm() || !to.animate) return;
    var app = document.getElementById("app"), a = app.getBoundingClientRect(), b = to.getBoundingClientRect(), im = document.createElement("img");
    var w = Math.min(from.width, 190), ht = w * 0.8, x0 = from.left + from.width / 2 - w / 2 - a.left, y0 = from.top + from.height / 2 - ht / 2 - a.top;
    var dx = b.left + ($tabs.hidden ? 40 : b.width / 2) - a.left - x0 - w / 2, dy = b.top + b.height / 2 - a.top - y0 - ht / 2;
    im.className = "flyer"; im.alt = ""; im.src = CUTOUT[src] || src;
    im.style.cssText = "left:" + x0 + "px;top:" + y0 + "px;width:" + w + "px;height:" + ht + "px;" + (CUTOUT[src] || /\/home\//.test(src) ? "" : "mix-blend-mode:multiply");
    app.appendChild(im);
    im.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + dx * 0.4 + "px," + (Math.min(0, dy * 0.4) - 60) + "px) scale(.75) rotate(-8deg)", opacity: 1, offset: 0.4 },
      { transform: "translate(" + dx + "px," + dy + "px) scale(.14) rotate(10deg)", opacity: 0.6 }], { duration: 620, easing: "cubic-bezier(.45,.05,.4,1)" }).onfinish = function () {
      im.remove();
      to.classList.remove("bump"); void to.offsetWidth; to.classList.add("bump");
    };
  }

  /* a sheet is a step of its own: the phone's Back button, Escape or a pull down closes it and leaves the screen as it was */
  var rawSheet = FK.sheet, rawClose = FK.closeSheet, opener = null;
  function sheetOpen() { return !!document.querySelector("#layer .sheet"); }
  FK.sheet = function (inner, onClose) {
    var fresh = !sheetOpen();
    if (fresh) { opener = document.activeElement; history.pushState({ sheet: 1 }, "", location.href); }
    rawSheet(inner, onClose);
    if (fresh) pull(document.querySelector("#layer .sheet"));
  };
  FK.closeSheet = function (gone) {  // gone: the page has already moved on, so there is no step to take back
    if (!sheetOpen()) return;
    rawClose();
    if (!gone && history.state && history.state.sheet) history.back();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  };
  window.addEventListener("popstate", function () { if (sheetOpen() && !(history.state && history.state.sheet)) FK.closeSheet(true); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheetOpen()) FK.closeSheet(); });
  function pull(el) {
    var y0 = null, dy = 0;
    el.addEventListener("pointerdown", function (e) { if (e.target.closest(".grab")) { y0 = e.clientY; dy = 0; el.style.animation = "none"; el.setPointerCapture(e.pointerId); } });
    el.addEventListener("pointermove", function (e) { if (y0 != null) { dy = Math.max(0, e.clientY - y0); el.style.transform = "translateY(" + dy + "px)"; } });
    function end() {
      if (y0 == null) return;
      y0 = null;
      if (dy > 90) FK.closeSheet(); else { el.style.transition = "transform .2s ease"; el.style.transform = ""; }
    }
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  }

  function render() {
    clearTimeout(pollTimer);
    S.refresh = null;
    var r = location.hash.replace(/^#\/?/, "").split("/");
    if (S.cat && S.cat.shops.length) {
      if (r[0] === "aisle") return aisleScreen(r[1]);
      if (r[0] === "item") return itemScreen(Number(r[1]));
      if (r[0] === "shops") return shopsScreen();
    }
    if (r[0] === "shop" && S.cat) return shopScreen(Number(r[1]));
    if (r[0] === "basket" && S.cat) return basket();
    if (r[0] === "checkout" && S.cat) return checkout();
    if (r[0] === "order") return orderScreen(Number(r[1]));
    if (r[0] === "orders") return ordersScreen();
    return home();
  }
  window.addEventListener("hashchange", function () {
    var now = hashOf();
    if (swapping) { swapping = false; trail[trail.length - 1] = now; if (trail[trail.length - 2] === now) trail.pop(); }
    else if (trail.length > 1 && trail[trail.length - 2] === now) trail.pop();  // went back
    else if (trail[trail.length - 1] !== now) trail.push(now);
    if (trail.length > 30) trail.shift();
    if (!/^#\/item\//.test(now)) S.ipick = null;
    FK.closeSheet(true);
    $view.classList.add("nav");
    clearTimeout(navTimer);
    navTimer = setTimeout(function () { $view.classList.remove("nav"); }, 900);
    render();
    var sc = $view.querySelector(".scroll");
    if (sc) sc.scrollTop = 0;
    if (flyNext) { fly(flyNext[0], flyNext[1]); flyNext = null; }
  });
  document.addEventListener("visibilitychange", function () {  // the phone was put away and is back: show what is true now
    if (document.visibilityState !== "visible") return;
    if (S.refresh) S.refresh(); else if (!S.cat) loadCatalog().then(render);
  });
  FK.watchNet();
  FK.registerSW("/app/sw.js", "/app/");
  FK.install.onChange = function () { var a = document.activeElement; if (!/checkout|order\//.test(location.hash) && !(a && a.tagName === "INPUT")) keepPlace(render); };
  render();
  loadCatalog().then(render);
  setInterval(function () { if (!/order\/|checkout/.test(location.hash) && document.visibilityState === "visible") loadCatalog().then(function () { if (!document.activeElement || document.activeElement.tagName !== "INPUT") keepPlace(render); }); }, 60000);
})();
