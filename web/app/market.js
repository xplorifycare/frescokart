/* FrescoKart customer app for the shops pilot: browse shops near you, one basket from several shops,
   pay the rider on delivery, follow the order live. Talks to /api/m/*. Look: web/ui/fk.css ("Fresh look"). */
(function () {
  "use strict";
  var h = FK.html, icon = FK.icon;
  var $view = document.getElementById("view"), $float = document.getElementById("float"), $tabs = document.getElementById("tabs");

  var S = {
    cat: null, loadErr: false,
    area: FK.load("fkm-area", ""), pin: FK.load("fkm-pin", ""),  // the place they shop for: its name and postal PIN code
    basket: FK.load("fkm-basket", {}),         // {item_id: {q, cut}}
    profile: FK.load("fkm-profile", {}),       // {name, phone, at, notes, consent, pay}: at is the id of the saved place orders go to
    token: FK.load("fkm-login", ""),           // the login, once the number was checked with a code
    skip: FK.load("fkm-skip", false),          // "Skip" on the first screen
    orders: FK.load("fkm-orders", []),         // [{id, t, ref, code, at, total, shops, status, items: [{item_id, q, cut, name, img, unit}]}]
    kind: "fish", q: "", placing: false, roadAt: null,
    aisle: { kind: "", sec: "", q: "", search: false, f: { low: false, under: false, open: false } },
    size: {},          // {item_id: kg} picked on an aisle card before adding
    ipick: null,       // {id, cut, q} on an item's page, kept across refreshes
    skind: "all", sq: "",
    cheap: false,                              // search results: lowest price first
    recent: FK.load("fkm-recent", []),         // the last words searched on this phone
    saved: FK.load("fkm-saved", []),           // [item_id] kept with the heart
    places: FK.load("fkm-places", []),         // [{id, label, area, pin, address, landmark, who, phone, note, lat, lng}]
    near: null,                                // where this phone is, if they allow it: {lat, lng, pin, area, km: {pin: km}}
    asks: FK.load("fkm-asks", {}),             // {bag, call, bell, gate}: what to tell the shops and the rider
    tip: FK.load("fkm-tip", 0),                // rupees for the rider on this order
    list: FK.load("fkm-list", ""), lfix: {},   // the shopping list, and what they changed on each line
    also: ""                                   // the open tab of "Did you forget?"
  };
  // the first pilot knew three areas by name only: what a phone saved then still works
  var OLD = { "Edappally": "682024", "Palarivattom": "682025", "Kaloor": "682017" };
  if (!S.pin) { S.pin = OLD[S.area] || ""; if (!S.pin) S.area = ""; }
  // the app used to keep three places by name (Home, Work, Other) and the address as it was typed: bring them along once
  if (!Array.isArray(S.places)) {
    var had = S.places || {}, typed = (S.profile.address || "").trim();
    S.places = Object.keys(had).map(function (l) { return { id: "p-" + l, label: l, area: had[l].area, pin: had[l].pin || OLD[had[l].area] || "", address: had[l].address }; }).filter(function (p) { return p.pin && p.address; });
    if (typed.length > 5 && S.pin && !S.places.some(function (p) { return p.pin === S.pin && p.address === typed; }))
      S.places.push({ id: "p-typed", label: had.Home ? "My place" : "Home", area: S.area, pin: S.pin, address: typed });
    S.profile.at = (S.places.filter(function (p) { return p.pin === S.pin && p.address === typed; })[0] || {}).id || "";
    delete S.profile.address; delete S.profile.label;
    FK.save("fkm-places", S.places); FK.save("fkm-profile", S.profile);
  }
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
  function isLive(o) { return !o.lost && ["delivered", "cancelled"].indexOf(o.status) < 0; }
  function isLost(res) { return res.status === 404 && res.data.error === "not_found"; }  // our own answer, not a stray 404 page on the way
  function canBuy(it, s) { return it.in_stock && s.open; }
  function everyItem(ok) {
    var out = [];
    if (S.cat) S.cat.shops.forEach(function (s) { s.items.forEach(function (it) { if (!ok || ok(it, s)) out.push([it, s]); }); });
    return out;
  }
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
    var asked = S.pin;
    return FK.api("/api/m/catalog" + (asked ? "?pin=" + asked : "")).then(function (res) {
      if (asked !== S.pin) return;  // they have moved to another place since: that request brings its own shops
      if (!res.ok) {  // a weak signal: say so, and keep trying quietly until the shops arrive
        S.loadErr = true;
        if (!S.cat) { clearTimeout(retryTimer); retryTimer = setTimeout(function () { loadCatalog().then(function () { if (S.cat) render(); }); }, 4000); }
        return;
      }
      S.loadErr = false;
      S.cat = res.data;
      byId = {};
      S.cat.shops.forEach(function (s) { s.items.forEach(function (it) { byId[it.id] = { item: it, shop: s }; }); });
      var left = Object.keys(S.basket).filter(function (k) { return !byId[k]; });
      left.forEach(function (k) { delete S.basket[k]; });
      if (left.length) saveBasket();  // only when something went: another open tab may hold a newer basket
      var B = basketLines();
      S.wasFree = B.groups.length > 0 && B.subtotal >= B.freeOver;
    });
  }

  /* another place has other shops: load them first, and only then move, so the screen never mixes the two */
  function goTo(pin, name) {
    if (pin === S.pin) { S.area = name; FK.save("fkm-area", name); keepPlace(render); return Promise.resolve(true); }
    var was = { pin: S.pin, area: S.area }, had = Object.keys(S.basket).length;
    S.pin = pin; S.area = name;
    return loadCatalog().then(function () {
      if (S.pin !== pin) return false;
      if (S.loadErr) {
        S.pin = was.pin; S.area = was.area; S.loadErr = false;
        FK.toast("No internet, so your place did not change.", true); keepPlace(render);
        return false;
      }
      FK.save("fkm-pin", pin); FK.save("fkm-area", name);
      var lost = had - Object.keys(S.basket).length;
      if (lost > 0) FK.toast(lost + (lost === 1 ? " item was" : " items were") + " from shops too far from " + name + ", so your basket changed.");
      keepPlace(render);
      return true;
    });
  }

  function basketLines() {
    var groups = {}, gone = [];  // gone: picked earlier, but sold out or the shop has closed since
    Object.keys(S.basket).forEach(function (k) {
      var ref = byId[k];
      if (!ref) return;
      if (!canBuy(ref.item, ref.shop)) { gone.push({ item: ref.item, shop: ref.shop, q: S.basket[k].q, cut: S.basket[k].cut }); return; }
      var b = S.basket[k], g = groups[ref.shop.id] || (groups[ref.shop.id] = { shop: ref.shop, lines: [], subtotal: 0 });
      var line = Math.round(ref.item.price * b.q);
      g.lines.push({ item: ref.item, q: b.q, cut: b.cut, line: line });
      g.subtotal += line;
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    var subtotal = list.reduce(function (a, g) { return a + g.subtotal; }, 0);
    var count = list.reduce(function (a, g) { return a + g.lines.length; }, 0);
    var f = S.cat ? S.cat.fees : { delivery: 30, extra_shop: 10, free_over: 1599 };
    var full = list.length ? f.delivery + f.extra_shop * (list.length - 1) : 0, fee = subtotal >= f.free_over ? 0 : full;
    var tip = list.length && S.cat && S.cat.tips ? Math.min(S.tip, S.cat.tips) : 0;
    return { groups: list, gone: gone, subtotal: subtotal, count: count, fee: fee, saved: full - fee, tip: tip, total: subtotal + fee + tip,
      freeOver: f.free_over, extra: f.extra_shop };
  }

  /* ---------- basket changes ---------- */
  function setQty(id, q, cut) {
    var ref = byId[id];
    if (!ref) return;
    if (q <= 0) delete S.basket[id];
    else S.basket[id] = { q: Math.round(q * 100) / 100, cut: cut != null ? cut : (S.basket[id] && S.basket[id].cut) || "" };
    saveBasket();
    var B = basketLines(), free = B.groups.length > 0 && B.subtotal >= B.freeOver;
    if (free && !S.wasFree) setTimeout(function () { FK.toast("Delivery is free now. You save " + FK.rs(basketLines().saved) + "."); FK.buzz([20, 60, 20]); }, 900);
    S.wasFree = free;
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
  function pcard(it, shop, inShop, note) {
    var b = S.basket[it.id], n = names(it, shop.kind);
    return h`<div class="pcard tn-${shop.kind}">${pbox(it, shop)}
      <div class="price"><span>${FK.rs(it.price)}</span><small>${FK.per(it.unit)}</small></div>
      <div class="nm">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}<span>${n.main}</span></div>
      ${n.sub || (b && b.cut) ? h`<div class="en">${[n.sub, b && b.cut].filter(Boolean).join(", ")}</div>` : ""}
      ${inShop ? "" : h`<div class="sl">${icon("store", 14, ' stroke-width="2.2"')}${shortName(shop)}</div>`}
      ${note ? h`<div class="trn">${note}</div>` : ""}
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
    if (!B.count || !$tabs.hidden || /^#\/(basket|checkout|order|item|list)/.test(route)) { $float.innerHTML = ""; return; }
    var items = [];
    B.groups.forEach(function (g) { g.lines.forEach(function (l) { items.push(l.item); }); });
    FK.put($float, h`<a href="#/basket" class="dock tide night rise" style="--at:52px" aria-label="Basket, ${B.count} items, ${FK.rs(B.subtotal)}">${FK.swell}
      <span class="in"><span style="display:flex;align-items:center;gap:10px">${faces(items, 40)}
        <span class="stack"><b>${FK.rs(B.subtotal)}</b><small>${B.count} ${B.count === 1 ? "item" : "items"} · ${B.groups.length} ${B.groups.length === 1 ? "shop" : "shops"}</small></span></span>
        <span class="btn lime sm" style="height:50px">Basket${icon("arrow", 18, ' stroke-width="2.4"')}</span></span>${freeLine(B)}</a>`);
  }
  /* how far the basket is from free delivery, as a thin line under the basket button */
  function freeLine(B) { return h`<i class="fl" aria-hidden="true" style="--p:${Math.min(100, Math.round(B.subtotal / B.freeOver * 100))}%"></i>`; }
  function tabs(active) {
    var live = S.orders.filter(isLive).length;
    var B = basketLines();
    $tabs.hidden = false;
    function link(href, ic, label, on, badge) {
      return h`<a href="${href}" ${on ? FK.raw('aria-current="page"') : ""} ${badge ? FK.raw('aria-label="' + label + ", " + badge + ' in progress"') : ""}><span class="ic">${icon(ic, 21)}${badge ? h`<b class="badge" aria-hidden="true">${badge}</b>` : ""}</span><span class="l">${label}</span></a>`;
    }
    FK.put($tabs, h`<div class="pillnav icons">
        ${link("#/", "home", "Home", active === "home")}${link("#/all", "grid", "Browse", active === "aisle")}
        ${link("#/shops", "store", "Shops", active === "shops")}${link("#/orders", "receipt", "Orders", active === "orders", live)}</div>
      ${B.count || B.gone.length ? h`<a class="cart" href="#/basket" aria-label="Basket, ${B.count} items, ${FK.rs(B.subtotal)}">${icon("bag", 22, ' stroke-width="2.2"')}<span>${FK.rs(B.subtotal)}</span><b>${B.count + B.gone.length}</b>${freeLine(B)}</a>` : ""}`);
  }

  /* ---------- home ---------- */
  function usually() { var t = S.cat && S.cat.time; return t ? t.lo + " to " + t.hi + " min" : ""; }  // from real deliveries near this place; empty until there are enough
  function hintWords() {  // what the shops have right now, a different start each day
    var seen = {}, out = [];
    everyItem(canBuy).forEach(function (x) { var w = names(x[0], x[1].kind).main.split(",")[0]; if (!seen[w]) { seen[w] = 1; out.push(w); } });
    var d = new Date().getDate() % (out.length || 1);
    return out.slice(d).concat(out.slice(0, d)).filter(function (w, i) { return i % 3 === 0; }).slice(0, 8);
  }
  var hintTimer = null;
  function hintRun() {
    clearInterval(hintTimer);
    var words = hintWords(), n = 0;
    if (words.length < 2 || calm()) return;
    hintTimer = setInterval(function () {
      var el = document.getElementById("hw");
      if (!el) { clearInterval(hintTimer); return; }
      if (document.hidden) return;
      n = (n + 1) % words.length; el.textContent = "‘" + words[n] + "’";
      el.classList.remove("in"); void el.offsetWidth; el.classList.add("in");
    }, 2600);
  }
  function header() {
    var place = (chosen() || {}).label, who = (S.profile.name || "").trim().charAt(0).toUpperCase();
    return h`<header class="hm"><img class="lines" src="/img/home/line-top.webp" alt="" width="1448" height="255">
      <div class="between"><button data-act="area" class="areab" aria-label="Deliver to ${place ? place + ", " : ""}${S.area}, change">
          <span class="ad"><img src="/img/symbol-colour.svg" alt="" width="25" height="24"></span>
          <span class="stack"><span class="a2">Deliver to${place ? " " + place : ""}</span><span class="a1">${S.area || "Choose your place"}${icon("down", 17, ' stroke-width="2.4"')}</span></span></button>
        <a class="mk" href="#/me" aria-label="You: orders, saved items and addresses">${who ? h`<b>${who}</b>` : icon("user", 21)}</a></div>
      <h1 class="ttl xl"><i>${usually() ? "Usually here in " + usually() + "," : "Fresh from shops near you,"}</i>what’s cooking?</h1>
      <div class="srch ask"><button data-act="search" aria-label="Search items and shops">${icon("search", 21, ' stroke-width="2.2" style="color:var(--green)"')}<span class="hint2" aria-hidden="true">Search <b id="hw">‘${hintWords()[0] || "mathi"}’</b></span></button>
        <a class="sx" href="#/list" aria-label="Order from a shopping list">${icon("note", 20)}</a></div>
    </header>`;
  }
  /* the four kinds of shop, each with its stall; the count is what open shops have today */
  function kinds() {
    return h`<nav class="kinds" aria-label="What you can order">${KINDS.map(function (k) {
      var shops = S.cat.shops.filter(function (s) { return s.kind === k; }), open = shops.filter(function (s) { return s.open; });
      var n = open.reduce(function (a, s) { return a + inStock(s).length; }, 0);
      var line = !shops.length ? "Coming soon" : !open.length ? "Closed now" : !n ? "Sold out today" : n + (n === 1 ? " item" : " items");
      var low = open.reduce(function (a, s) { return inStock(s).reduce(function (b, it) { return !b || it.price < b.price ? it : b; }, a); }, null);
      var inner = h`<span class="kt"><b>${FK.kindShort[k]}</b><small>${line}</small></span><img src="${ART[k]}" alt="">${low ? h`<span class="kp">From ${FK.rs(low.price)}${low.unit === "kg" ? h`<small>/kg</small>` : ""}</span>` : ""}`;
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
  var LIVE = { placed: "The shops are checking it", accepted: "Your shops are packing", ready: "Packed, waiting for the rider", picked: "On the way to you" };
  function liveCard() {
    var on = S.orders.filter(isLive), o = on[0];
    if (!o) return "";
    return h`<a class="livec" href="#/order/${o.id}" aria-label="Follow order ${o.ref}: ${LIVE[o.status] || "in progress"}"><img src="/img/home/rider.webp" alt="">
      <span class="stack"><b>${LIVE[o.status] || "In progress"}</b><small>${on.length > 1 ? on.length + " orders on the go" : o.shops.map(bare).join(" and ")}</small></span>
      <span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a>`;
  }
  var seenAt = 0;
  function watchLive() {  // keeps that card true while Home is open: checked at once, then every 20 seconds
    var on = S.orders.filter(isLive).slice(0, 2);
    if (!on.length) return;
    clearTimeout(pollTimer);
    pollTimer = setTimeout(function () {
      seenAt = Date.now();
      if (document.hidden) { watchLive(); return; }
      Promise.all(on.map(function (o) {
        return FK.api("/api/m/order?id=" + o.id + "&t=" + encodeURIComponent(o.t)).then(function (res) {
          if (isLost(res)) { o.lost = true; FK.save("fkm-orders", S.orders); return true; }
          if (!res.ok || o.status === res.data.order.status) return false;
          o.status = res.data.order.status; o.total = res.data.order.total;
          FK.save("fkm-orders", S.orders); FK.buzz(60);
          return true;
        });
      })).then(function (r) {
        if (!/^#\/?$/.test(hashOf())) return;
        if (r.some(Boolean)) keepPlace(render); else watchLive();
      });
    }, Math.max(300, seenAt + 20000 - Date.now()));
  }
  function bought(least) {  // items from this phone's own orders, the most often bought first
    var n = {};
    S.orders.forEach(function (o) { if (o.status !== "cancelled") (o.items || []).forEach(function (l) { n[l.item_id] = (n[l.item_id] || 0) + 1; }); });
    return Object.keys(n).filter(function (k) { return n[k] >= least && byId[k] && canBuy(byId[k].item, byId[k].shop); })
      .sort(function (a, b) { return n[b] - n[a]; }).map(function (k) { return [byId[k].item, byId[k].shop]; });
  }
  function usuals() {
    var list = bought(2);
    if (list.length < 2) return "";
    return h`<div class="sechead"><h2><i>Your</i> usuals</h2></div><div class="prail">${list.slice(0, 10).map(function (x) { return pcard(x[0], x[1]); })}</div>`;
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
    if (S.cheap) found = found.slice().sort(function (a, b) { return a[0].price - b[0].price; });
    if (!found.length) return h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>No shop has</i> that yet</h2>
      <p>Nobody near you sells “${S.q.trim()}”. Try one of these.</p></div>
      <div class="gap8" style="justify-content:center;padding:0 16px">${[["mathi", "Mathi"], ["chicken", "Chicken"], ["tomato", "Tomato"], ["rice", "Rice"]].filter(function (w) { return hits(w[0]).length; }).map(function (w) { return h`<button class="chip" data-act="dish" data-q="${w[0]}">${w[1]}</button>`; })}</div>`;
    return h`<div class="sechead"><h2>${found.length} <i>found</i></h2>${found.length > 2 ? h`<button class="chip" data-act="cheap" aria-pressed="${S.cheap}">Lowest price</button>` : ""}</div>
      <div class="pad">${found.slice(0, 40).map(function (x) { return itemRow(x[0], x[1], true); })}</div>`;
  }
  function searchStart() {
    var kinds4 = KINDS.filter(function (k) { return S.cat.shops.some(function (s) { return s.kind === k; }); });
    return h`${S.recent.length ? h`<div class="sechead"><h2><i>You</i> looked for</h2><button class="link" data-act="forget">Clear</button></div>
        <div class="wrapc">${S.recent.map(function (w) { return h`<button class="chip" data-act="dish" data-q="${w}">${icon("clock", 15, ' style="color:var(--muted)"')}${w}</button>`; })}</div>` : ""}
      ${dishes()}
      <div class="sechead"><h2><i>Or go to</i> a shelf</h2></div>
      <div class="shelf">${kinds4.map(function (k) { return h`<a class="tn-${k}" href="#/aisle/${k}"><img src="${ART[k]}" alt="">${FK.kindShort[k]}</a>`; })}</div>
      <a class="lista" href="#/list"><span class="li">${icon("note", 24)}</span><span class="stack"><b><i>Got a</i> shopping list?</b><small>Type or paste it. We find each item in a shop near you.</small></span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a>`;
  }
  function keepWord() {  // remembered once it led somewhere, so half-typed words are not
    var w = S.q.trim().slice(0, 30);
    if (w.length < 2 || !hits(w).length) return;
    S.recent = [w].concat(S.recent.filter(function (x) { return x.toLowerCase() !== w.toLowerCase(); })).slice(0, 6);
    FK.save("fkm-recent", S.recent);
  }
  function searchScreen() {
    $tabs.hidden = true;
    var old = document.getElementById("q"), body = function () { return S.q.trim() ? results() : searchStart(); };
    if (old) { FK.put(document.getElementById("hbody"), body()); $view.querySelector(".sx").hidden = !S.q; floatBar(); return; }  // the box stays, so the keyboard does too
    var last = trail[trail.length - 1], from = last === "#/search" ? backTo("#/") : last;
    FK.put($view, h`<div class="sbar"><a class="icon-btn" href="${from}" aria-label="Back">${icon("back", 22)}</a>
        <label class="srch"><span class="sr">Search items and shops</span><input id="q" type="search" value="${S.q}" placeholder="Mathi, chicken, tomato…" autocomplete="off" enterkeyhint="search">
        <button type="button" class="sx" data-act="clear" aria-label="Clear the search" ${S.q ? "" : FK.raw("hidden")}>${icon("close", 18, ' stroke-width="2.4"')}</button></label></div>
      <div class="scroll" style="padding-bottom:calc(120px + var(--safe-b))"><div id="hbody">${body()}</div></div>`);
    var input = document.getElementById("q");
    input.oninput = function () {
      S.q = input.value;
      $view.querySelector(".sx").hidden = !S.q;
      FK.put(document.getElementById("hbody"), body());
      $view.querySelector(".scroll").scrollTop = 0;
    };
    input.onkeydown = function (e) { if (e.key === "Enter") { keepWord(); input.blur(); } };
    floatBar();
  }
  function homeBody() {
    var open = S.cat.shops.filter(function (s) { return s.open; }), shops = open.concat(S.cat.shops.filter(function (s) { return !s.open; }));
    return h`${liveCard()}${kinds()}${reorderCard()}${usuals()}${picks()}
      <a class="lista" href="#/list"><span class="li">${icon("note", 24)}</span><span class="stack"><b><i>Got a</i> shopping list?</b><small>Type or paste it. We find each item in a shop near you.</small></span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a>
      ${FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Get the FrescoKart app", text: "Add it to your home screen. Free, opens in one tap.", days: 14 })}
      ${dishes()}${freshRail("fish")}
      <div class="sechead" style="padding-bottom:18px"><h2><i>Shops</i> near you</h2><a class="link" href="#/shops">${open.length} open${icon("next", 16)}</a></div>
      ${shops.slice(0, 6).map(function (s) { return shopTile(s); })}
      ${freshRail("veg")}${freshRail("meat")}${closing()}`;
  }

  function home() {
    if (!S.cat && !S.pin && !S.loadErr && !S.orders.length) {  // the very first opening: the name, not an empty shop page
      $tabs.hidden = true;
      FK.put($view, h`<div class="wel first"><span class="brand"><img src="/img/symbol-colour.svg" alt="">Fresco<span class="k" style="margin-left:-8px">Kart</span></span></div>`);
      return;
    }
    if (!S.cat) {
      tabs("home");
      FK.put($view, h`<div class="scroll under"><header class="hm" style="height:262px"><span class="shim" style="display:block;width:150px;height:44px;border-radius:22px;background-color:#fff"></span><span class="shim" style="display:block;height:74px;width:82%;margin:26px 8px 0"></span></header>
        ${S.loadErr ? h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Could not</i> load the shops</h2><p>Check your internet, then try again.</p><button class="btn dark" data-act="reload">Try again</button></div>`
          : h`<div class="kinds">${KINDS.map(function (k) { return h`<span class="ktile kt-${k} shim" style="border-radius:28px"></span>`; })}</div>`}</div>`);
      return;
    }
    if (!S.cat.shops.length) { if (S.cat.any) { if (loginOn() && !S.token && !S.skip && !S.pin) welcome(); else nowhere(); } else prelaunch(); return; }
    tabs("home");
    FK.put($view, h`<div class="scroll under haswave">${header()}${homeBody()}</div>`);
    floatBar();
    hintRun();
    watchLive();
  }

  /* ---------- every shelf of every shop, on one page ---------- */
  function allScreen() {
    tabs("aisle");
    var kinds4 = KINDS.filter(function (k) { return aisleAll(k).length; }), open = S.cat.shops.filter(function (s) { return s.open; }).length;
    FK.put($view, h`<div class="scroll under"><div class="bar" style="padding-left:20px"><h1 class="ttl" style="font-size:34px"><i style="font-size:30px">Every</i> shelf<small>From ${open} ${open === 1 ? "shop" : "shops"} open now</small></h1>
          <button class="icon-btn" data-act="search" aria-label="Search items and shops">${icon("search", 20)}</button></div>
      ${kinds4.map(function (k) {
        var all = aisleAll(k), secs = [], on = S.cat.shops.filter(function (s) { return s.kind === k && s.open; }).length;
        all.forEach(function (x) { if (secs.indexOf(secOf(x[0])) < 0) secs.push(secOf(x[0])); });
        return h`<section class="aisb tn-${k}" aria-label="${FK.kindName[k]}"><img class="ab" src="${ART[k]}" alt="">
          <h2><i>${AISLE[k][0]}</i> ${AISLE[k][1]}</h2><small>${on ? on + (on === 1 ? " shop open" : " shops open") : "Closed now"}</small>
          <div class="shelves">${secs.map(function (sec) {
            var pics = all.filter(function (y) { return secOf(y[0]) === sec && y[0].img; }), plain = pics.filter(function (y) { return !/powder/.test(y[0].img); });
            pics = (plain.length ? plain : pics.slice(0, 1)).slice(0, 2);
            return h`<a href="#/aisle/${k}" data-act="shelf" data-k="${k}" data-sec="${sec}"><span class="${pics.length > 1 ? "duo" : ""}">${pics.length ? pics.map(function (y) { return h`<img class="${/powder/.test(y[0].img) ? "full" : ""}" src="${y[0].img}" alt="" loading="lazy">`; }) : icon(k, 30)}</span>${sec}</a>`;
          })}<a class="allt s${3 - secs.length % 3}" href="#/aisle/${k}" data-act="shelf" data-k="${k}" data-sec=""><b>${AISLE[k][2]}</b><small>${all.filter(function (y) { return canBuy(y[0], y[1]); }).length} today</small><i>${icon("arrow", 17, ' stroke-width="2.4"')}</i></a></div></section>`;
      })}
    </div>`);
    floatBar();
  }

  function townArt() {
    return h`<div class="town" aria-hidden="true">
          <svg viewBox="0 0 374 389" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M-20 214L394 96M-20 344L394 214M96 -20L260 420" stroke="#fff" stroke-width="26"/>
            <path d="M56 336C120 330 128 250 178 214S292 186 300 150 220 92 196 88" stroke="#0B5A36" stroke-width="13"/><path d="M56 336C120 330 128 250 178 214S292 186 300 150 220 92 196 88" stroke="#A8E63D" stroke-width="7"/></svg>
          <img class="g1" src="${ART.meat}" alt=""><img class="g2" src="${ART.fish}" alt=""><img class="g3" src="${ART.veg}" alt=""><img class="g4" src="${ART.grocery}" alt="">
          <img class="f1 nudge" src="/img/home/fly-coconut.webp" alt=""><img class="f2 nudge" src="/img/home/fly-fish.webp" alt=""><img class="f3 nudge" src="/img/home/fly-slice.webp" alt="">
          <img class="rd" src="/img/home/rider.webp" alt=""></div>`;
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
        ${townArt()}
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

  // Some places have shops and this phone is not in one of them: ask for the place, or say we are not there yet.
  function nowhere() {
    if (S.orders.length) tabs("home"); else $tabs.hidden = true;
    var ask = !S.pin;
    FK.put($view, h`<div class="scroll pre">
      <section class="stage"><img class="lines" src="/img/home/line-top.webp" alt="" width="1448" height="255">
        <div class="between"><span class="brand"><img src="/img/symbol-colour.svg" alt="">Fresco<span class="k" style="margin-left:-8px">Kart</span></span>
          ${inside() || S.places.length || S.orders.length ? h`<a class="icon-btn" href="#/me" aria-label="You: orders and places">${icon("user", 21)}</a>` : ask ? "" : h`<span class="soonp"><i class="dot live"></i>Not here yet</span>`}</div>
        <h1 class="ttl xl">${ask ? h`<i>Your nearby shops,</i>in your phone.` : h`<i>No shops yet near</i>${S.area}.`}</h1>
        <p>${ask ? "Fish, meat, vegetables and groceries from the shops you already trust. Tell us your place to see the ones that bring to your door."
          : "We are adding shops area by area. Put your name down, and we message you when the first ones near you open."}</p>
        <button class="pinform pickb" data-act="where">${icon(ask ? "search" : "pin", 22, ' stroke-width="2.2" style="flex:none;color:var(--green)"')}
          <span>${ask ? "Place or PIN" : h`${S.area} <small>${S.pin}</small>`}</span><b class="btn dark">${ask ? "Find shops" : "Change"}</b></button>
        ${ask ? h`<button class="btn line split hereb" data-act="here"><span>Use my location</span><span class="go">${icon("pin", 19, ' stroke-width="2.2"')}</span></button>
          <span class="pin-h" id="here-h" role="status">Or type it: Kazhakuttam, Cherthala, 691001.</span>`
          : h`<a class="btn lime split joinb" href="/join/${S.pin}?src=app-none"><span>Tell me when shops open</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a>`}
        ${townArt()}
      </section>
      <div class="join2"><a class="tw tn-fish" href="/join/${S.pin}?role=shop&amp;src=app-none"><b>Own a shop?</b><small>Get orders from homes near you</small><img src="${ART.fish}" alt="" loading="lazy"></a>
        <a class="tw tr tn-grocery" href="/join/${S.pin}?role=rider&amp;src=app-none"><b>Want to ride?</b><small>Deliver in your own area</small><img src="/img/home/rider.webp" alt="" loading="lazy"></a></div>
    </div>`);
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
          <p class="wh">${icon("pin", 16, ' style="flex:none;margin-top:1px;color:var(--green)"')}<span>${whereIs(s)}${s.min_order ? h`<br>Orders from ${FK.rs(s.min_order)}` : ""}</span></p>
          <img class="sa" src="${ART[s.kind]}" alt=""></header>
        ${sections.length > 1 ? h`<div class="rail jump">${sections.map(function (sec, i) { return h`<button class="chip" aria-pressed="${i === 0}" data-act="jump" data-sec="${i}">${sec}</button>`; })}</div>` : ""}
        ${s.open ? "" : h`<div class="note a" style="margin:12px 8px 0">${icon("clock", 20)}<span>This shop is closed now. You can look, and order when it opens.</span></div>`}
        ${sections.map(function (sec, i) {
          return h`<section id="sec-${i}"><div class="sechead" style="${i ? "" : "padding-top:12px"}"><h2>${sec}</h2></div><div class="pgrid">${s.items.filter(function (it) { return secOf(it) === sec; }).map(function (it) { return pcard(it, s, true); })}</div></section>`;
        })}
        ${s.fssai ? h`<p class="t13 muted" style="margin:22px 20px 0">Food licence (FSSAI) ${s.fssai}</p>` : ""}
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

  /* on a shop's page only one card changes: a big shop has hundreds, and drawing them all again is slow on an old phone */
  function redrawItem(id) {
    var sc = document.getElementById("shop-scroll"), at = sc && sc.querySelector('.pcard [data-act="open"][data-id="' + id + '"]'), box = document.createElement("div");
    if (!at || !byId[id]) { keepPlace(render); return; }
    FK.put(box, pcard(byId[id].item, byId[id].shop, true));
    at.closest(".pcard").replaceWith(box.firstElementChild);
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
        setQty(id, pick.q, pick.cut); delete S.size[id]; FK.closeSheet(); redrawItem(id); FK.toast(n.main + (cur.q ? " updated" : " added")); fly(it.img, from); };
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
            <span style="display:flex;gap:8px"><button class="icon-btn heart" data-act="save" data-id="${id}" aria-pressed="${isSaved(id)}" aria-label="Keep ${n.main} in saved items">${icon("heart", 21)}</button>
            <button class="icon-btn" data-act="share" data-id="${id}" aria-label="Share ${n.main}">${icon("share", 20)}</button></span></div>
          ${cut ? h`<span class="shade" aria-hidden="true"></span><img class="icut nudge${it.img === "/img/seer.webp" ? "" : " mid"}" src="${cut}" alt="${n.main}">`
            : h`<span class="iph">${it.img ? h`<img src="${it.img}" alt="${n.main}">` : icon(shop.kind, 96, ' stroke-width="1.2"')}</span>`}
        </div>
        <div class="ititle"><span class="stack" style="gap:0"><h1 class="${n.main.length > 10 ? "long" : ""}">${n.main}</h1>
            <span class="en">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}${n.sub || FK.kindName[shop.kind]}</span></span>
          <span class="ip"><b>${FK.rs(it.price)}</b><small>${it.mrp > it.price ? h`MRP <s>${FK.rs(it.mrp)}</s>, ` : ""}${FK.per(it.unit).replace("/", "per ")}</small></span></div>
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
        ${twinRows(it, shop)}
        ${pairRail("Goes well", "with it", goesWith([shop.kind], [id]))}
        ${aboutItem(it, shop)}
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

  /* what is in the pack and who sells it */
  var PACK = /(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|gm|litre|l|ml)\b/gi;
  function packOf(it) {  // {size: "250 g", each: "₹22 per 100 g"}, read from the item's name; nothing when the name is not clear
    if (it.unit !== "pack" && it.unit !== "each") return {};
    var all = [], m, n = /,\s*(\d+)$/.exec(it.name);
    PACK.lastIndex = 0;
    while ((m = PACK.exec(it.name))) all.push(m);
    if (all.length > 1) return {};
    if (!all.length) return n && Number(n[1]) > 1 ? { size: n[1] + " pieces", each: money2(it.price / Number(n[1])) + " a piece" } : {};
    m = all[0];
    var u = m[3].toLowerCase(), wet = u === "l" || u === "ml" || u === "litre", big = u === "kg" || u === "l" || u === "litre", one = Number(m[2]), base = (Number(m[1]) || 1) * one * (big ? 1000 : 1);
    if (!(base > 0)) return {};
    return { size: (m[1] ? m[1] + " × " : "") + one + (big ? (wet ? (one === 1 ? " litre" : " litres") : " kg") : wet ? " ml" : " g"),
      each: base >= 1000 ? money2(it.price / base * 1000) + (wet ? " a litre" : " a kilo") : money2(it.price / base * 100) + (wet ? " per 100 ml" : " per 100 g") };
  }
  function money2(v) { return "₹" + (Math.round(v * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: v % 1 > 0.004 && v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 }); }
  function whereIs(s) { return s.address ? s.address + (s.address.toLowerCase().indexOf(s.area.toLowerCase()) < 0 ? ", " + s.area : "") : s.area; }
  function aboutItem(it, shop) {
    var k = packOf(it), rows = [["Sold by", h`<b>${bare(shop.name)}</b><br>${whereIs(shop)}`]];
    if (shop.fssai) rows.push(["Food licence", "FSSAI " + shop.fssai]);
    if (k.size) rows.push(["In the pack", k.size]);
    if (k.each) rows.push(["Price", k.each]);
    if (it.mrp) rows.push(["MRP", h`${FK.rs(it.mrp)}${it.mrp - it.price >= 1 ? h` <em>You save ${FK.rs(it.mrp - it.price)}</em>` : ""}`]);
    if (it.maker) rows.push(["Made by", it.maker]);
    return h`<div class="sechead"><h2><i>About</i> this item</h2></div><dl class="facts">${rows.map(function (r) { return h`<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`; })}</dl>`;
  }

  /* ---------- the same thing at other shops, and what goes with it ---------- */
  function keyOf(it) { return it.name.toLowerCase().split(/[,(]/)[0].trim() + "|" + it.unit; }
  function twins(it, shop) {
    return everyItem(canBuy).filter(function (x) { return x[1].id !== shop.id && x[1].kind === shop.kind && x[0].id !== it.id && keyOf(x[0]) === keyOf(it) && (x[0].name === it.name || it.unit === "kg"); })
      .sort(function (a, b) { return a[0].price - b[0].price; });
  }
  function twinRows(it, shop) {
    var list = twins(it, shop).slice(0, 4);
    if (!list.length) return "";
    return h`<div class="sechead"><h2><i>Also at</i> ${list.length === 1 ? "another shop" : "other shops"}</h2></div>
      <div class="twins">${list.map(function (x) {
        var d = Math.round(x[0].price - it.price);
        return h`<a class="ishop tn-${x[1].kind}" href="#/item/${x[0].id}"><img src="${ART[x[1].kind]}" alt=""><span class="stack" style="flex:1;gap:6px"><b>${bare(x[1].name)}</b><small>${x[1].address || x[1].area}</small></span>
          <span class="stack" style="align-items:flex-end;gap:6px"><b class="price">${FK.rs(x[0].price)}<small>${FK.per(x[0].unit)}</small></b>${d ? h`<small class="${d < 0 ? "less" : ""}">${FK.rs(Math.abs(d))} ${d < 0 ? "less" : "more"}</small>` : h`<small>Same price</small>`}</span></a>`;
      })}</div>`;
  }
  var PAIRS = {  // a Kerala kitchen's usual company for each kind
    fish: ["green chilli", "ginger", "curry leaves", "coconut", "fish masala", "shallots", "coconut oil", "turmeric"],
    meat: ["onion", "ginger", "green chilli", "curry leaves", "chilli powder", "coconut oil", "coriander"],
    veg: ["coconut", "green chilli", "curry leaves", "coconut oil", "turmeric", "matta rice"],
    grocery: ["tomato", "onion", "mackerel", "coconut", "chicken", "eggs"]
  };
  function goesWith(kinds, skip) {
    var words = [], out = [], here = {};
    kinds.forEach(function (k) { PAIRS[k].forEach(function (w) { if (words.indexOf(w) < 0) words.push(w); }); });
    basketLines().groups.forEach(function (g) { here[g.shop.id] = 1; });
    words.forEach(function (w) {
      var x = everyItem(canBuy).filter(function (y) { return y[0].name.toLowerCase().indexOf(w) === 0; })
        .sort(function (a, b) { return (here[b[1].id] || 0) - (here[a[1].id] || 0) || a[0].price - b[0].price; })[0];
      if (x && skip.indexOf(x[0].id) < 0 && !S.basket[x[0].id]) out.push(x);
    });
    return out;
  }
  function tripNote(shop, B) {  // what adding from this shop does to the delivery fee
    if (!B.groups.length || !B.fee) return "";
    return B.groups.some(function (g) { return g.shop.id === shop.id; }) ? "No extra delivery" : "+" + FK.rs(B.extra) + " delivery";
  }
  function pairRail(a, b, list) {
    if (list.length < 2) return "";
    var B = basketLines();
    return h`<div class="sechead"><h2><i>${a}</i> ${b}</h2></div><div class="prail">${list.slice(0, 8).map(function (x) { return pcard(x[0], x[1], false, tripNote(x[1], B)); })}</div>`;
  }

  /* ---------- saved items ---------- */
  function isSaved(id) { return S.saved.indexOf(id) >= 0; }
  function keepItem(id, on) {
    S.saved = S.saved.filter(function (x) { return x !== id; });
    if (on) S.saved.unshift(id);
    S.saved = S.saved.slice(0, 60);
    FK.save("fkm-saved", S.saved);
    if (inside()) { clearTimeout(savedTimer); savedTimer = setTimeout(function () { FK.api("/api/m/me/save", { auth: S.token, body: { saved: S.saved } }); }, 700); }
  }
  var savedTimer = null;
  function subBar(a, b, small, back) {
    return h`<div class="bar"><a class="icon-btn" href="${back}" aria-label="Back">${icon("back", 22)}</a><h1><i>${a}</i> ${b}${small ? h`<small>${small}</small>` : ""}</h1></div>`;
  }
  function savedScreen() {
    $tabs.hidden = true;
    var list = S.saved.filter(function (id) { return byId[id]; }).map(function (id) { return byId[id]; });
    FK.put($view, h`${subBar("Saved", "items", list.length ? list.length + (list.length === 1 ? " item" : " items") + ", at today’s prices" : "", backTo("#/me"))}
      <div class="scroll" style="padding-bottom:calc(120px + var(--safe-b))">${list.length ? h`<div class="pgrid" style="padding-top:10px">${list.map(function (x) { return pcard(x.item, x.shop); })}</div>`
        : h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Nothing</i> saved yet</h2><p>Open an item and tap the heart. It waits for you here.</p><a class="btn dark split" href="#/all"><span>See every shelf</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a></div>`}</div>`);
    floatBar();
  }

  /* ---------- places: as many as they like, each with its own name; on this phone, and in the account after a login ---------- */
  function placeIcon(l) { return /home|house|flat|veed|vidu|villa/i.test(l) ? "home" : /work|office|shop|college|hospital/i.test(l) ? "work" : "pin"; }
  function placeBy(id) { return S.places.filter(function (p) { return p.id === id; })[0]; }
  function chosen() { var p = placeBy(S.profile.at); return p && p.pin === S.pin ? p : null; }  // the saved place this order goes to
  function setProfile(d) { S.profile = Object.assign({}, S.profile, d); FK.save("fkm-profile", S.profile); }
  function keepPlaces(list) { S.places = list; FK.save("fkm-places", list); }
  function phoneText(v) { var d = digitsOf(v); return d.length === 10 ? d.slice(0, 5) + " " + d.slice(5) : v || ""; }
  function digitsOf(v) { return String(v || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""); }
  function goodPhone(v) { return /^[6-9]\d{9}$/.test(digitsOf(v)); }
  function usePlace(id) {
    var p = placeBy(id);
    if (!p) return Promise.resolve(false);
    setProfile({ at: id });
    return goTo(p.pin, p.area);
  }
  function placeLine(p) { return [p.address, p.landmark, p.area].filter(Boolean).join(", "); }
  function awayText(p) { var d = awayKm(p); return d == null ? "" : d < 0.3 ? "You are here" : (d < 10 ? Math.round(d * 10) / 10 : Math.round(d)) + " km away"; }
  function awayKm(p) {  // from this phone: to the marked door, or else to the middle of its PIN area
    if (!S.near) return null;
    if (p.lat != null) return gapKm(S.near, p);
    var d = S.near.km[p.pin];
    return d == null ? null : Math.max(d, 0.3);
  }
  function gapKm(a, b) { var r = Math.PI / 180; return 6371 * Math.hypot((b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), (b.lat - a.lat) * r); }
  function nearestFirst() {
    return S.places.slice().sort(function (a, b) { var x = awayKm(a), y = awayKm(b); return x == null || y == null ? 0 : x - y; });
  }

  /* where this phone is. Asked only when they tap a location button; looked up again on opening if they have allowed it before */
  function myPosition() {
    return new Promise(function (ok, no) {
      if (!navigator.geolocation) { no("This phone does not share its location. Type your place instead."); return; }
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); },
        function (e) { no(e.code === 1 ? "Location is off for FrescoKart. Turn it on in your phone’s settings, or type your place." : "We could not find you. Try again in the open, or type your place."); },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
    });
  }
  function lookAround() {
    return myPosition().then(function (at) {
      return FK.api("/api/m/here", { body: { lat: at.lat, lng: at.lng, pins: S.places.map(function (p) { return p.pin; }) } }).then(function (res) {
        if (!res.ok) throw FK.msg(res);
        S.near = { lat: at.lat, lng: at.lng, acc: at.acc, pin: res.data.pin, area: res.data.area, km: res.data.km };
        return S.near;
      });
    });
  }
  function findMe(say, done) {
    say("Finding you…", false);
    lookAround().then(function (n) { if (n.pin) done(n.pin, n.area); else say("You are outside Kerala’s delivery areas. Type the place to deliver to.", true); },
      function (why) { say(typeof why === "string" ? why : "We could not find you. Type your place instead.", true); });
  }
  function quietLook() {  // never asks: only when they have allowed it earlier
    if (!S.places.length || !navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({ name: "geolocation" }).then(function (r) {
      if (r.state !== "granted") return;
      lookAround().then(function () {
        var now = chosen(), best = nearestFirst()[0], a = now && awayKm(now), b = awayKm(best);
        if (b != null && b <= 2 && best !== now && (a == null || a - b >= 3) && !Object.keys(S.basket).length && !sheetOpen() && /^#\/?$/.test(hashOf()))
          usePlace(best.id).then(function (ok) { if (ok) FK.toast("You are near " + best.label + ", so these are the shops there."); });
        else if (/checkout/.test(location.hash) && !S.placing && !sheetOpen()) { keepForm(); keepPlace(render); }
      }, function () { });
    }, function () { });
  }

  var QUICK = ["Home", "Work", "Amma’s house", "Friend’s place"];
  function placeSheet(id, use) {  // use: orders go there from now on
    var old = placeBy(id), d = Object.assign({ label: "", area: S.area, pin: S.pin, address: "", landmark: "", who: "", phone: "", note: "", lat: null, lng: null }, old), said = "", other = !!d.phone, busy = false;
    if (!old && !S.places.some(function (p) { return p.label === "Home"; })) d.label = "Home";
    function field(n) { return document.getElementById("pl-" + n); }
    function keep() { ["label", "address", "landmark", "who", "phone", "note"].forEach(function (n) { var el = field(n); if (el) d[n] = el.value; }); }
    function err(n, text) { var e = document.getElementById("pe-" + n), el = field(n); if (e) e.textContent = text; if (el) { el.classList.toggle("bad", !!text); if (text) { shake(el); el.focus(); } } }
    function choose() { keep(); findSheet(function (pin, name) { if (pin !== d.pin) { d.lat = d.lng = null; said = ""; } d.pin = pin; d.area = name; draw(); }); }
    function mark() {
      keep();
      if (d.lat != null) { d.lat = d.lng = null; said = ""; redraw(); return; }
      said = "Finding your door…"; redraw();
      lookAround().then(function (n) {
        if (!d.pin && n.pin) { d.pin = n.pin; d.area = n.area; }
        if (n.acc > 80) said = "The signal is weak here, so the spot is not exact. Step outside and try again.";
        else if (d.pin !== n.pin && awayKm({ pin: d.pin }) == null) return FK.api("/api/m/here", { body: { lat: n.lat, lng: n.lng, pins: [d.pin] } }).then(function (r) { put(n, r.ok ? r.data.km[d.pin] : null); });
        else put(n, d.pin === n.pin ? 0 : S.near.km[d.pin]);
        redraw();
      }, function (why) { said = typeof why === "string" ? why : "We could not find you. Try again."; redraw(); });
    }
    function put(n, far) {
      if (far != null && far > 8) said = "You are about " + Math.round(far) + " km from " + d.area + " now. Mark the door when you are there.";
      else { d.lat = n.lat; d.lng = n.lng; said = ""; }
      redraw();
    }
    function redraw() { if (!field("address")) return; var el = document.querySelector("#layer .sheet"), y = el.scrollTop; keep(); draw(); el.scrollTop = y; }
    function draw() {
      FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>${old ? "Change" : "Add"}</i> ${old ? old.label : "a place"}</h2>
        <label class="field" style="margin-top:16px">Call it<input class="input" id="pl-label" maxlength="24" autocomplete="off" placeholder="Home, Amma’s house, Beach flat" value="${d.label}"></label><span class="ferr" id="pe-label" role="alert"></span>
        <div class="wrapc quick" role="group" aria-label="Names people use">${QUICK.map(function (x) { return h`<button class="chip" data-l="${x}" aria-pressed="${d.label === x}">${x}</button>`; })}</div>
        <button class="spot" data-where style="margin-top:16px"><span class="hi">${icon("pin", 19)}</span><span class="stack" style="flex:1;gap:4px"><b>${d.pin ? d.area : "Choose the area"}</b><small>${d.pin || "Name or PIN code"}</small></span><span class="lk">${d.pin ? "Change" : ""}</span></button>
        <label class="field" style="margin-top:16px">House or flat, and street<textarea class="input" id="pl-address" rows="2" maxlength="150" autocomplete="street-address" placeholder="Flat 4B, Pipeline Road">${d.address}</textarea></label><span class="ferr" id="pe-address" role="alert"></span>
        <label class="field" style="margin-top:14px">Landmark (optional)<input class="input" id="pl-landmark" maxlength="70" autocomplete="off" placeholder="Near the water tank" value="${d.landmark}"></label>
        <button class="spot" data-mark style="margin-top:14px" aria-pressed="${d.lat != null}"><span class="hi${d.lat != null ? " on" : ""}">${icon(d.lat != null ? "check" : "map", 19, ' stroke-width="2.4"')}</span><span class="stack" style="flex:1;gap:4px"><b>${d.lat != null ? "Your door is marked" : "I am at this door now"}</b><small role="status">${said || (d.lat != null ? "The rider’s map opens at the exact spot" : "Mark the exact spot for the rider’s map")}</small></span><span class="lk">${d.lat != null ? "Remove" : ""}</span></button>
        <button class="spot swc2" role="switch" aria-checked="${other}" data-other style="margin-top:8px"><span class="hi">${icon("user", 19)}</span><span class="stack" style="flex:1;gap:4px"><b>Someone else receives it</b><small>They give the door code and pay the rider</small></span><i class="sw" aria-hidden="true"></i></button>
        ${other ? h`<label class="field" style="margin-top:14px">Their name<input class="input" id="pl-who" maxlength="60" autocomplete="off" placeholder="Amma" value="${d.who}"></label>
          <label class="field" style="margin-top:14px">Their mobile number<input class="input" id="pl-phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="10-digit number" value="${phoneText(d.phone)}"></label><span class="ferr" id="pe-phone" role="alert"></span>` : ""}
        <label class="field" style="margin-top:14px">Note for the rider (optional)<input class="input" id="pl-note" maxlength="100" autocomplete="off" placeholder="Blue gate, second floor" value="${d.note}"></label>
        <span class="ferr" id="pe-all" role="alert"></span>
        <button class="btn lime split" data-ok style="margin-top:16px;height:60px;border-radius:30px"><span>Save this place</span><span class="go">${icon("check", 19, ' stroke-width="2.6"')}</span></button>
        ${old ? h`<button class="link" data-del style="width:100%;justify-content:center;margin-top:6px;color:var(--red)">Remove this place</button>` : ""}`);
      var L = document.getElementById("layer");
      L.querySelectorAll("[data-l]").forEach(function (b) { b.onclick = function () { field("label").value = b.dataset.l; err("label", ""); L.querySelectorAll("[data-l]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); }; });
      L.querySelector("[data-where]").onclick = choose;
      L.querySelector("[data-mark]").onclick = mark;
      L.querySelector("[data-other]").onclick = function () { other = !other; if (!other) { keep(); d.who = d.phone = ""; draw(); } else redraw(); };
      ["label", "address", "phone"].forEach(function (n) { if (field(n)) field(n).oninput = function () { if (document.getElementById("pe-" + n).textContent) err(n, ""); }; });
      L.querySelector("[data-ok]").onclick = save;
      var del = L.querySelector("[data-del]");
      if (del) del.onclick = function () {
        if (busy) return;
        busy = true;
        dropPlace(old.id).then(function (ok) { busy = false; if (ok) { FK.closeSheet(); keepPlace(render); FK.toast(old.label + " removed"); } });
      };
    }
    function save() {
      if (busy) return;
      keep();
      d.label = d.label.trim().replace(/\s+/g, " "); d.address = d.address.trim();
      if (!d.label) { err("label", "Give it a name, so you can find it again."); return; }
      if (S.places.some(function (p) { return p.id !== d.id && p.label.toLowerCase() === d.label.toLowerCase(); })) { err("label", "You already have a place called " + d.label + "."); return; }
      if (!d.pin) { choose(); return; }
      if (d.address.length < 6) { err("address", "Add the house or flat number and the street."); return; }
      if (other && !goodPhone(d.phone)) { err("phone", "Enter a 10-digit mobile number."); return; }
      busy = true;
      var was = S.profile.at;
      sendPlace(d).then(function (r) {
        busy = false;
        if (!r.id) { err("all", r.why); return; }
        if (S.near) lookAround().catch(function () { });  // how far this one is
        FK.closeSheet(); FK.toast(d.label + " saved");
        if (use || was === r.id) usePlace(r.id); else keepPlace(render);
      });
    }
    draw();
  }
  function sendPlace(d) {  // {id} once it is kept, or {why}
    d = { id: d.id, label: d.label, area: d.area, pin: d.pin, address: d.address, landmark: d.landmark.trim(), who: d.who.trim(), phone: d.phone ? digitsOf(d.phone) : "", note: d.note.trim(), lat: d.lat, lng: d.lng };
    if (inside()) return FK.api("/api/m/me/place", { auth: S.token, body: { place: d } }).then(function (res) {
      if (res.status === 401) { forgetLogin(); return { why: "Your login has ended. Log in again under You." }; }
      if (!res.ok) return { why: FK.msg(res) };
      keepPlaces(res.data.places);
      return { id: res.data.id };
    });
    if (!d.id) {
      if (S.places.length >= 12) return Promise.resolve({ why: "You can keep 12 places. Remove one first." });
      d.id = "p-" + Date.now();
      keepPlaces(S.places.concat([d]));
    } else keepPlaces(S.places.map(function (p) { return p.id === d.id ? d : p; }));
    return Promise.resolve({ id: d.id });
  }
  function dropPlace(id) {
    if (!inside()) { keepPlaces(S.places.filter(function (p) { return p.id !== id; })); return Promise.resolve(true); }
    return FK.api("/api/m/me/place-remove", { auth: S.token, body: { id: id } }).then(function (res) {
      if (!res.ok) { FK.toast(FK.msg(res), true); return false; }
      keepPlaces(res.data.places);
      return true;
    });
  }

  /* ---------- the account: a mobile number checked with a code. Looking around and filling the basket never needs it ---------- */
  function loginOn() { return !!(S.cat && S.cat.login); }
  function inside() { return loginOn() && !!S.token; }
  function forgetLogin() { S.token = ""; FK.drop("fkm-login"); }
  function telForm(cls, word) {
    return h`<form class="pinform telf ${cls}" novalidate><span class="cc" aria-hidden="true">+91</span>
      <input name="tel" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel-national" placeholder="Mobile number" aria-label="Your mobile number" value="${phoneText(S.profile.phone)}">
      <button class="btn lime" aria-label="${word}"><span class="go">${icon("arrow", 20, ' stroke-width="2.4"')}</span></button></form><span class="tel-e" role="alert"></span>`;
  }
  function wireTel(box, after) {
    var f = box.querySelector(".telf"), inp = f.elements.namedItem("tel"), e = box.querySelector(".tel-e"), busy = false;
    inp.oninput = function () { e.textContent = ""; };
    f.onsubmit = function (ev) {
      ev.preventDefault();
      if (busy) return;
      if (!goodPhone(inp.value)) { e.textContent = "Enter a 10-digit mobile number."; shake(f); inp.focus(); return; }
      busy = true; f.classList.add("busy");
      askCode(digitsOf(inp.value)).then(function (r) {
        busy = false; f.classList.remove("busy");
        if (r.ok) codeSheet(digitsOf(inp.value), r.data.test, after); else { e.textContent = FK.msg(r); shake(f); }
      });
    };
    return inp;
  }
  function askCode(phone) { return FK.api("/api/m/me/code", { body: { phone: phone } }); }
  function welcome() {
    $tabs.hidden = true;
    FK.put($view, h`<div class="scroll wel">
      <section class="stage"><img class="lines" src="/img/home/line-top.webp" alt="" width="1448" height="255">
        <div class="between"><span class="brand"><img src="/img/symbol-colour.svg" alt="">Fresco<span class="k" style="margin-left:-8px">Kart</span></span>
          <button class="chip" data-act="skip">Skip</button></div>${townArt()}</section>
      <section class="welb tide night">${FK.swell}<h1 class="ttl xl"><i>Many shops,</i>one delivery.</h1>
        <p>Fish, meat, vegetables and groceries from shops near you, brought by one rider.</p>
        ${telForm("", "Get my code")}
        <small>We send a 6-digit code to check your number. <a href="/privacy.html">What we keep</a></small></section></div>`);
    wireTel($view, function () { if (!S.pin && S.places.length > 1) areaSheet(); });
  }
  function loginSheet(why, after) {
    FK.sheet(h`<h2 class="ttl" style="font-size:28px"><i style="font-size:27px">${why ? "One last thing," : "Log in with"}</i> your number</h2>
      <p class="sub" style="margin:10px 0 16px;font-size:14.5px">${why || "Your places, orders and saved items then come with you to any phone."}</p>
      ${telForm("line", "Get my code")}
      <p class="hint" style="margin:12px 6px 0">We send a 6-digit code to check it. No password to remember.</p>`);
    var inp = wireTel(document.querySelector("#layer .sheet"), after);
    setTimeout(function () { inp.focus({ preventScroll: true }); }, 60);
  }
  var againTimer = null;
  function codeSheet(phone, test, after) {
    var busy = false, left = 30;
    FK.sheet(h`<h2 class="ttl" style="font-size:28px"><i style="font-size:27px">Type the</i> 6-digit code</h2>
      <p class="sub" style="margin:10px 0 16px;font-size:14.5px">Sent to +91 ${phoneText(phone)}. <button class="link inl" data-chg>Change</button></p>
      <input class="input otp" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="6-digit code" aria-describedby="otp-e">
      <span class="ferr" id="otp-e" role="alert"></span>
      <div class="note testn" id="otp-t">${test ? h`${icon("alert", 18)}<span><b>Test copy.</b> No SMS is sent. Your code is <b>${test}</b>.</span>` : ""}</div>
      <button class="btn lime split" data-ok style="margin-top:16px;height:60px;border-radius:30px"><span>Continue</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>
      <button class="link" data-again disabled style="width:100%;justify-content:center;margin-top:6px"></button>`);
    var L = document.getElementById("layer"), inp = document.getElementById("otp"), e = document.getElementById("otp-e"), again = L.querySelector("[data-again]"), ok = L.querySelector("[data-ok]");
    function tick() {
      if (!document.body.contains(again)) { clearInterval(againTimer); return; }
      again.disabled = left > 0; again.textContent = left > 0 ? "Send it again in " + left + " s" : "Send it again";
      left--;
    }
    function count() { clearInterval(againTimer); left = 30; tick(); againTimer = setInterval(tick, 1000); }
    function go() {
      var code = inp.value.replace(/\D/g, "");
      if (busy) return;
      if (code.length < 6) { e.textContent = "The code has 6 digits."; shake(inp); inp.focus(); return; }
      busy = true; ok.disabled = true;
      FK.api("/api/m/me/login", { body: { phone: phone, code: code, keep: { name: S.profile.name || "", saved: S.saved, places: S.places,
        orders: S.orders.filter(function (o) { return !o.lost; }).map(function (o) { return { id: o.id, t: o.t }; }) } } }).then(function (res) {
        busy = false;
        if (!document.body.contains(inp)) { if (res.ok) { enter(res.data); render(); } return; }
        ok.disabled = false;
        if (!res.ok) { e.textContent = FK.msg(res); inp.value = ""; shake(inp); inp.focus(); return; }
        enter(res.data);
        FK.buzz(30);
        afterSheet(function () {
          var first = (S.profile.name || "").trim().split(" ")[0], only = !S.pin && S.places.length === 1 && S.places[0];
          FK.toast(first ? "Welcome, " + first : "You are in");
          if (only) usePlace(only.id); else keepPlace(render);
          if (after) after();
        });
      });
    }
    inp.oninput = function () { var v = inp.value.replace(/\D/g, "").slice(0, 6); if (v !== inp.value) inp.value = v; e.textContent = ""; if (v.length === 6) go(); };
    inp.onkeydown = function (ev) { if (ev.key === "Enter") { ev.preventDefault(); go(); } };
    ok.onclick = go;
    L.querySelector("[data-chg]").onclick = function () { S.profile.phone = phone; loginSheet("", after); };
    again.onclick = function () {
      again.disabled = true;
      askCode(phone).then(function (r) {
        if (!document.body.contains(inp)) return;
        e.textContent = r.ok ? "" : FK.msg(r);
        if (r.ok && r.data.test) document.querySelector("#otp-t span").innerHTML = "<b>Test copy.</b> No SMS is sent. Your new code is <b>" + Number(r.data.test).toString().padStart(6, "0") + "</b>.";
        if (r.ok) FK.toast("A new code is on its way");
        count();
      });
    };
    count();
    setTimeout(function () { inp.focus({ preventScroll: true }); }, 60);
  }
  /* the account is what counts: this phone now shows what it holds */
  function enter(d) {
    if (d.token) { S.token = d.token; FK.save("fkm-login", d.token); }
    var me = d.me, was = placeBy(S.profile.at), on = {};
    keepPlaces(me.places);
    var same = was && me.places.filter(function (p) { return p.id === was.id || (p.pin === was.pin && p.address.toLowerCase() === was.address.toLowerCase()); })[0];
    setProfile({ name: me.name, phone: digitsOf(me.phone), at: same ? same.id : "" });
    me.orders.forEach(function (o) { on[o.id] = 1; });
    S.orders = me.orders.concat(S.orders.filter(function (o) { return !on[o.id] && !o.lost; })).sort(function (a, b) { return b.id - a.id; }).slice(0, 30);
    FK.save("fkm-orders", S.orders);
    S.saved = me.saved; FK.save("fkm-saved", S.saved);
  }
  function syncMe() {  // on opening: places and orders made on another phone
    if (!inside()) return Promise.resolve();
    return FK.api("/api/m/me", { auth: S.token }).then(function (res) {
      if (res.status === 401) { forgetLogin(); FK.toast("Please log in again to see your places and orders."); return; }
      if (res.ok && !S.placing) enter(res.data);
    });
  }
  /* nothing of theirs stays on this phone; the place, and with "basket" the basket too, can stay so the shops are still there */
  function forgetAll(everything) {
    ["profile", "orders", "recent", "saved", "places", "asks", "tip", "list", "login"].concat(everything ? ["area", "pin", "basket"] : []).forEach(function (k) { FK.drop("fkm-" + k); });
    S.profile = {}; S.orders = []; S.recent = []; S.saved = []; S.places = []; S.asks = {}; S.tip = 0; S.list = ""; S.lfix = {}; S.token = ""; S.near = null;
    if (everything) { S.basket = {}; S.area = ""; S.pin = ""; }
  }
  function afterSheet(go) {  // closes the sheet, and goes on once its own step is taken back
    var step = history.state && history.state.sheet;
    if (step) window.addEventListener("popstate", function () { setTimeout(go, 0); }, { once: true });
    FK.closeSheet();
    if (!step) go();
  }
  function logoutSheet() {
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>Log</i> out?</h2><p class="sub" style="margin:10px 0 18px;font-size:14.5px">Your places, orders and saved items leave this phone. They come back when you log in with the same number.${S.orders.some(isLive) ? " That goes for the door code of the order on its way too." : ""}</p>
      <div style="display:flex;flex-direction:column;gap:8px"><button class="btn red" data-yes>Yes, log out</button><button class="btn dark" data-close>Stay logged in</button></div>`);
    document.querySelector("#layer [data-yes]").onclick = function () { forgetAll(false); afterSheet(function () { swap("#/"); render(); FK.toast("You are logged out"); }); };
  }
  function goneSheet() {
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>Delete</i> your account?</h2>
      <div style="margin:12px 0 18px"><div class="rule"><span class="hi">${icon("close", 19)}</span><span class="stack" style="gap:4px"><b class="h3">Deleted for good</b><span class="t13 muted">Your number, name, places and saved items, and your name, number and address on past orders.</span></span></div>
        <div class="rule"><span class="hi">${icon("receipt", 19)}</span><span class="stack" style="gap:4px"><b class="h3">What stays</b><span class="t13 muted">The items and amounts of past orders, without your details, for the shops’ and our accounts.</span></span></div></div>
      <span class="ferr" id="gone-e" role="alert" style="margin:0 0 12px"></span>
      <div style="display:flex;flex-direction:column;gap:8px"><button class="btn red" data-yes>Delete my account</button><button class="btn dark" data-close>Keep it</button></div>`);
    var yes = document.querySelector("#layer [data-yes]");
    yes.onclick = function () {
      yes.disabled = true;
      FK.api("/api/m/me/delete", { auth: S.token, body: { sure: true } }).then(function (res) {
        if (!res.ok) { yes.disabled = false; document.getElementById("gone-e").textContent = FK.msg(res); return; }
        forgetAll(true);
        afterSheet(function () { swap("#/"); FK.toast("Your account is deleted"); loadCatalog().then(render); });
      });
    };
  }

  /* ---------- you: everything this phone remembers ---------- */
  function meScreen() {
    tabs("me");
    var p = S.profile, who = (p.name || "").trim().split(" ")[0], live = S.orders.filter(isLive).length, kept = S.saved.filter(function (i) { return byId[i]; }).length;
    var row = function (href, ic, text, sub, out) {
      return h`<a class="merow" href="${href}" ${out ? FK.raw('target="_blank" rel="noopener"') : ""}><span class="hi">${icon(ic, 20)}</span><span class="stack" style="flex:1"><b class="h3">${text}</b>${sub ? h`<span class="t13 muted">${sub}</span>` : ""}</span>${icon("next", 19)}</a>`;
    };
    FK.put($view, h`<div class="scroll under"><header class="hm mehd"><img class="lines" src="/img/home/line-top.webp" alt="" width="1448" height="255">
        <div class="between"><a class="icon-btn" href="${backTo("#/")}" aria-label="Back">${icon("back", 22)}</a><button class="chip" data-act="edit-me" style="height:44px;border:0">${who ? "Edit" : "Add your name"}</button></div>
        <h1 class="ttl xl"><i>${who ? "Good to see you," : "This is"}</i>${who || "your corner."}</h1>${p.phone ? h`<p>${phoneText(p.phone)}</p>` : ""}</header>
      ${loginOn() && !S.token ? h`<button class="tide night loginc" data-act="login">${FK.swell}<span class="stack" style="flex:1;gap:7px"><b><i>Log in</i> with your number</b><small>Your places, orders and saved items on any phone</small></span><span class="go">${icon("arrow", 20, ' stroke-width="2.4"')}</span></button>` : ""}
      <div class="megrid">
        <a class="mt lime" href="#/orders"><span class="mi2">${icon("receipt", 21)}</span><b>Orders</b><small>${live ? live + " on the way" : S.orders.length ? S.orders.length + " so far" : "None yet"}</small></a>
        <a class="mt tn-meat" href="#/saved"><span class="mi2">${icon("heart", 21)}</span><b>Saved</b><small>${kept ? kept + (kept === 1 ? " item" : " items") : "Tap a heart to keep"}</small></a>
        <a class="mt tn-fish wide" href="#/list"><span class="mi2">${icon("note", 21)}</span><b>Shopping list</b><small>Paste it and fill the basket at once</small><img src="/img/home/bag.webp" alt=""></a></div>
      <div class="sechead"><h2><i>Your</i> places</h2></div>
      <section class="card flush" style="padding:0 6px 0 8px">${S.places.map(function (x) {
        return h`<button class="merow" data-act="spot" data-l="${x.id}"><span class="hi">${icon(placeIcon(x.label), 20)}</span><span class="stack" style="flex:1"><b class="h3">${x.label}</b><span class="t13 muted">${placeLine(x)}</span>${x.phone ? h`<span class="t13 muted">${x.who || "Someone else"} receives it</span>` : ""}</span><span class="lk">Edit</span></button>`;
      })}<button class="merow" data-act="spot" data-l=""><span class="hi">${icon("plus", 20)}</span><span class="stack" style="flex:1"><b class="h3">Add ${S.places.length ? "another place" : "a place"}</b><span class="t13 muted">Home, work, Amma’s house: call it what you like</span></span></button></section>
      <div class="sechead"><h2><i>Help</i> and more</h2></div>
      <section class="card flush" style="padding:0 6px 0 8px">
        ${row("https://wa.me/919995136137?text=" + encodeURIComponent("Hi FrescoKart, I need help."), "chat", "Message us", "FrescoKart on WhatsApp", true)}
        ${S.cat && S.cat.help ? row("https://wa.me/919995136137?text=" + encodeURIComponent("Hi " + S.cat.help + ", I have a complaint about FrescoKart."), "user", "Complaints", S.cat.help + " answers them, 99951 36137", true) : ""}
        <button class="merow" data-act="rules"><span class="hi">${icon("alert", 20)}</span><span class="stack" style="flex:1"><b class="h3">Cancelling and paying</b><span class="t13 muted">How it works, in five lines</span></span>${icon("next", 19)}</button>
        ${FK.install.possible() ? h`<button class="merow" data-act="install"><span class="hi">${icon("box", 20)}</span><span class="stack" style="flex:1"><b class="h3">Add the app to this phone</b><span class="t13 muted">Free, opens in one tap</span></span>${icon("next", 19)}</button>` : ""}
        ${row("/join/?role=shop&src=app-me", "store", "Sell on FrescoKart", "For shop owners")}
        ${row("/join/?role=rider&src=app-me", "bike", "Ride with us", "Deliver in your own area")}
        ${row("/privacy.html", "key", "Privacy", "What we keep and why")}</section>
      ${inside() ? h`<div class="grid2 pad" style="margin-top:14px"><button class="btn line" data-act="logout">Log out</button><button class="btn red" data-act="gone">Delete account</button></div>`
        : h`<button class="link" data-act="wipe" style="width:100%;justify-content:center;margin-top:10px;color:var(--muted)">Clear my details from this phone</button>`}</div>`);
    floatBar();
  }
  function editMe() {
    var guest = !loginOn();
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>About</i> you</h2><p class="sub" style="margin:8px 0 16px">${inside() ? "Shops and riders see your name only on your orders." : "Kept on this phone. Shops and riders see it only on your orders."}</p>
      <label class="field">Your name<input class="input" id="me-n" maxlength="60" autocomplete="name" value="${S.profile.name || ""}"></label>
      ${guest ? h`<label class="field" style="margin-top:14px">Mobile number<input class="input" id="me-p" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" value="${S.profile.phone || ""}"></label>`
        : S.token ? h`<p class="hint" style="margin:12px 6px 0">You are logged in with ${phoneText(S.profile.phone)}. To use another number, log out first.</p>` : ""}
      <button class="btn lime split" data-ok style="margin-top:18px;height:60px;border-radius:30px"><span>Save</span><span class="go">${icon("check", 19, ' stroke-width="2.6"')}</span></button>`);
    document.querySelector("#layer [data-ok]").onclick = function () {
      saveName(document.getElementById("me-n").value.trim());
      if (guest) setProfile({ phone: document.getElementById("me-p").value.trim() });
      FK.closeSheet(); keepPlace(render);
    };
  }
  function saveName(v) {
    if (v === (S.profile.name || "")) return;
    setProfile({ name: v });
    if (inside()) FK.api("/api/m/me/save", { auth: S.token, body: { name: v } });
  }
  function rulesSheet() {
    var rows = [["check", "Cancel free until a shop starts.", "The Cancel button is on your order until then."],
      ["scale", "After that, your items are being cut and packed.", "The app cannot cancel any more. Message us and we will talk to the shop."],
      ["bag", "An item a shop cannot give is not charged.", "The other shops’ items still come."],
      ["cash", "You pay for what is packed.", "If a shop packs a little less, you pay less."],
      ["chat", "Something wrong with an item?", "Message us on WhatsApp, 99951 36137, with your order number and a photo if you can." + (S.cat && S.cat.help ? " " + S.cat.help + " answers complaints." : "")]];
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>Cancelling</i> and paying</h2>
      <div style="margin:12px 0 18px">${rows.map(function (r) { return h`<div class="rule"><span class="hi">${icon(r[0], 19)}</span><span class="stack" style="gap:4px"><b class="h3">${r[1]}</b><span class="t13 muted">${r[2]}</span></span></div>`; })}</div>
      <button class="btn dark" data-close>Got it</button>`);
  }
  function wipeSheet() {
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>Clear</i> this phone?</h2><p class="sub" style="margin:10px 0 18px;font-size:14.5px">Your name, number, addresses, saved items, list, basket and order history leave this phone. ${S.orders.some(isLive) ? "You also lose the door code of the order on its way." : ""}</p>
      <div style="display:flex;flex-direction:column;gap:8px"><button class="btn red" data-yes>Yes, clear it</button><button class="btn dark" data-close>Keep everything</button></div>`);
    document.querySelector("#layer [data-yes]").onclick = function () {
      forgetAll(true);
      afterSheet(function () { swap("#/"); FK.toast("Cleared"); loadCatalog().then(render); });
    };
  }

  /* ---------- a shopping list, typed or pasted, turned into a basket ---------- */
  var NUMS = { half: 0.5, ara: 0.5, "അര": 0.5, quarter: 0.25, "കാൽ": 0.25, one: 1, oru: 1, "ഒരു": 1, "ഒന്ന്": 1, two: 2, randu: 2, "രണ്ട്": 2, three: 3, moonnu: 3, "മൂന്ന്": 3, four: 4, naalu: 4, "നാല്": 4, five: 5, anchu: 5, "അഞ്ച്": 5, six: 6, aaru: 6, "ആറ്": 6 };
  var MEAS = {};
  [["kg", "kg kgs kilo kilos കിലോ കി"], ["g", "g gm gms gram grams ഗ്രാം"], ["l", "l litre litres liter ltr ലിറ്റർ"], ["ml", "ml"], ["n", "pack packs packet packets pkt pkts bunch bunches nos no pc pcs piece pieces പാക്കറ്റ് എണ്ണം കെട്ട്"]]
    .forEach(function (m) { m[1].split(" ").forEach(function (w) { MEAS[w] = m[0]; }); });
  var SKIP = " of the a some fresh please want need and വേണം venam ";
  function readLine(line) {
    var n = null, unit = "", words = [];
    line.toLowerCase().replace(/½/g, " .5 ").replace(/¼/g, " .25 ").replace(/¾/g, " .75 ").replace(/(\d)([a-z\u0d00-\u0d7f])/g, "$1 $2").replace(/[^\w\s.\u0d00-\u0d7f\u200d\u200c]/g, " ").split(/\s+/).forEach(function (w) {
      w = w.replace(/\.+$/, "").replace(/^\.+(?!\d)/, "");
      if (!w || SKIP.indexOf(" " + w + " ") >= 0) return;
      var v = /^\d*\.?\d+$/.test(w) ? Number(w) : NUMS[w];
      if (v != null) n = v < 1 && n ? n + v : n == null ? v : n;
      else if (w === "dozen") n = (n || 1) * 12;
      else if (MEAS[w]) unit = unit || MEAS[w];
      else words.push(w);
    });
    return { n: n, unit: unit, words: words };
  }
  function howMuch(it, r) {
    if (it.unit === "kg") {
      if (!r.n || (r.unit !== "kg" && r.unit !== "g")) return r.unit === "kg" ? 1 : defSize(it);
      return Math.min(10, Math.max(0.25, Math.round((r.unit === "g" ? r.n / 1000 : r.n) * 4) / 4));
    }
    var n = r.n || 1, size = /(\d+(?:\.\d+)?)\s*(kg|g|litre|l|ml)\b/i.exec(it.name), pack = /,\s*(\d+)$/.exec(it.name), big = { kg: 1000, litre: 1000, l: 1000, g: 1, ml: 1 };
    if (big[r.unit]) n = size ? Math.ceil(n * big[r.unit] / (Number(size[1]) * big[size[2].toLowerCase()]) - 0.01) : 1;
    else if (pack && r.unit !== "n") n = Math.ceil(n / Number(pack[1]));
    return Math.min(20, Math.max(1, Math.round(n)));
  }
  function forWords(words) {  // the shops' items that fit, best first: named exactly so, then a shop already in use, then the lower price
    var here = {}, all = everyItem(canBuy);
    basketLines().groups.forEach(function (g) { here[g.shop.id] = 1; });
    function look(toks, loose) {
      var out = [];
      all.forEach(function (x) {
        var own = (x[0].name + " " + x[0].local).toLowerCase(), more = "";
        Object.keys(ALSO).forEach(function (k) { if (own.indexOf(k) >= 0) more += " " + ALSO[k]; });
        var mine = own.split(/[\s,()]+/), every = mine.concat(more.split(" ")).filter(Boolean);
        var fits = toks.every(function (t) { return every.some(function (w) { return w.indexOf(t) === 0 || (loose && t.length > 3 && w.length > 3 && near(t, w)); }); });
        if (fits) out.push([x, (mine[0].indexOf(toks[0]) === 0 || x[0].local.toLowerCase().indexOf(toks[0]) === 0 ? 0 : 1) + (mine.length > toks.length + 1 ? 0.5 : 0)]);
      });
      return out.sort(function (a, b) { return a[1] - b[1] || (here[b[0][1].id] || 0) - (here[a[0][1].id] || 0) || a[0][0].price - b[0][0].price; }).map(function (y) { return y[0]; });
    }
    var got = look(words);
    if (!got.length) got = look(words, true);
    if (!got.length && words.length > 1) words.slice().sort(function (a, b) { return b.length - a.length; }).some(function (w) { got = w.length > 2 ? look([w]) : []; return got.length; });
    return got;
  }
  function listLines() {
    return S.list.split(/[\n,;]+/).map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 40).map(function (text) {
      var r = readLine(text), all = r.words.length ? forWords(r.words) : [], fix = S.lfix[text] || {};
      var x = all.filter(function (y) { return y[0].id === fix.id; })[0] || all[0];
      return { text: text, all: all, x: x, off: !!fix.off, q: x ? howMuch(x[0], r) : 0 };
    }).filter(function (l) { return l.x || readLine(l.text).words.length; });
  }
  function listBody() {
    var lines = listLines();
    if (!lines.length) return h`<div class="eg"><b>For example</b>${["Mathi 1 kg", "Tomato 500 g", "2 coconut", "അര കിലോ ഉള്ളി"].map(function (t) { return h`<button class="chip" data-act="eg" data-q="${t}">${icon("plus", 14, ' stroke-width="2.6"')}${t}</button>`; })}<p>English, Manglish or Malayalam. Your phone’s keyboard mic works too.</p></div>`;
    return h`<div class="sechead"><h2>${lines.filter(function (l) { return l.x; }).length} <i>of ${lines.length} found</i></h2></div>
      <section class="card flush" style="padding:0 14px">${lines.map(function (l, i) {
        if (!l.x) return h`<div class="lrow none"><span class="lck">${icon("close", 16)}</span><span class="stack" style="flex:1;gap:4px"><b class="h3">${l.text}</b><span class="t13 muted">No shop near you has this today</span></span></div>`;
        var it = l.x[0], s = l.x[1], n = names(it, s.kind);
        return h`<div class="lrow tn-${s.kind}${l.off ? " off" : ""}"><button class="lck" role="checkbox" aria-checked="${!l.off}" data-act="ltick" data-i="${i}" aria-label="${n.main}">${icon("check", 16, ' stroke-width="3"')}</button>${FK.thumb(it, s.kind, "sm")}
          <span class="stack" style="flex:1;gap:4px"><b class="h3">${n.main}</b><span class="t13 muted">${[FK.qty(it.unit, l.q), it.cuts[0]].filter(Boolean).join(", ")}</span><span class="t13" style="color:var(--green);font-weight:700">${shortName(s)}</span></span>
          <span class="stack" style="align-items:flex-end;gap:2px"><b class="price" style="font-size:16px">${FK.rs(Math.round(it.price * l.q))}</b>${l.all.length > 1 ? h`<button class="link" data-act="lswap" data-i="${i}" style="min-height:36px">Change</button>` : ""}</span></div>`;
      })}</section>`;
  }
  function listDock() {
    var on = listLines().filter(function (l) { return l.x && !l.off; }), sum = on.reduce(function (a, l) { return a + Math.round(l.x[0].price * l.q); }, 0);
    if (!on.length) return "";
    return h`<div class="dock tide night" style="--at:122px"><i class="swell" aria-hidden="true"></i><div class="in"><span class="stack" style="gap:6px"><b>${FK.rs(sum)}</b><small>${on.length} ${on.length === 1 ? "item" : "items"}</small></span>
      <button class="btn lime split" data-act="ladd" style="width:auto;height:58px;padding:0 22px"><span>Fill the basket</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>`;
  }
  function listScreen() {
    $tabs.hidden = true;
    FK.put($view, h`${subBar("Your", "shopping list", "One item on each line", backTo("#/"))}
      <div class="scroll" style="padding-bottom:calc(130px + var(--safe-b))"><label class="paper"><span class="sr">Your list</span><textarea id="lt" rows="5" maxlength="1500" placeholder="Mathi 1 kg&#10;Tomato 500 g&#10;2 coconut">${S.list}</textarea></label>
      <div id="lb">${listBody()}</div></div><div id="ld">${listDock()}</div>`);
    var t = document.getElementById("lt"), wait = null;
    var grow = function () { t.style.height = "auto"; t.style.height = Math.max(150, t.scrollHeight) + "px"; };
    t.oninput = function () { S.list = t.value; grow(); clearTimeout(wait); wait = setTimeout(function () { FK.save("fkm-list", S.list); drawList(); }, 220); };
    grow();
    floatBar();
  }
  function drawList() {
    var b = document.getElementById("lb");
    if (b) { FK.put(b, listBody()); FK.put(document.getElementById("ld"), listDock()); }
  }

  /* ---------- swap a sold-out item for something close ---------- */
  function likeIt(it, shop) {
    var key = keyOf(it);
    return everyItem(canBuy).filter(function (x) { return x[1].kind === shop.kind && x[0].id !== it.id && !S.basket[x[0].id]; }).map(function (x) {
      return [x, (keyOf(x[0]) === key ? 0 : secOf(x[0]) === secOf(it) ? 1 : 2) + Math.min(0.9, Math.abs(x[0].price - it.price) / 1000)];
    }).sort(function (a, b) { return a[1] - b[1]; }).map(function (y) { return y[0]; });
  }
  function pickSheet(title, list, word, done) {
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>${title[0]}</i> ${title[1]}</h2><div style="margin-top:8px">${list.map(function (x) {
      var n = names(x[0], x[1].kind);
      return h`<div class="row tn-${x[1].kind}" style="padding:12px 0">${FK.thumb(x[0], x[1].kind)}<span class="stack" style="gap:5px"><b class="h3">${n.main}</b><span class="t12 muted">${[n.sub, shortName(x[1])].filter(Boolean).join(", ")}</span><span class="price" style="font-size:16px">${FK.rs(x[0].price)}<span class="t12 muted" style="font-family:var(--body);font-weight:600">${FK.per(x[0].unit)}</span></span></span><button class="btn sm dark" data-pick="${x[0].id}" aria-label="${word} ${n.main} from ${shortName(x[1])}">${word}</button></div>`;
    })}</div>`);
    document.querySelectorAll("#layer [data-pick]").forEach(function (b) { b.onclick = function () { var id = Number(b.dataset.pick); FK.closeSheet(); done(id); }; });
  }

  /* what the shops and the rider are told, in the order's note */
  var ASKS = [["call", "Call when you arrive"], ["bell", "Do not ring the bell"], ["gate", "Meet me at the gate"]];
  function noteText(own) {
    return [S.asks.bag ? "No extra carry bag" : ""].concat(ASKS.map(function (a) { return S.asks[a[0]] ? a[1] : ""; }), own).filter(Boolean).join(". ").slice(0, 200);
  }
  function tipSheet() {
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>Your own</i> tip</h2><p class="sub" style="margin:8px 0 16px">All of it goes to the rider.</p>
      <label class="field">Rupees<input class="input" id="tp" inputmode="numeric" maxlength="3" value="${S.tip || ""}" placeholder="50" style="font:800 24px/1 var(--display);height:64px"></label><span class="ferr" id="tp-e" role="alert"></span>
      <button class="btn lime split" data-ok style="margin-top:16px;height:60px;border-radius:30px"><span>Add this tip</span><span class="go">${icon("check", 19, ' stroke-width="2.6"')}</span></button>`);
    document.querySelector("#layer [data-ok]").onclick = function () {
      var v = Number(document.getElementById("tp").value.replace(/\D/g, "")) || 0;
      if (v > S.cat.tips) { document.getElementById("tp-e").textContent = "The most the app takes is " + FK.rs(S.cat.tips) + "."; return; }
      setTip(v); FK.closeSheet(); keepPlace(render);
    };
  }
  function setTip(v) { S.tip = v; FK.save("fkm-tip", v); }

  /* help on one order: say what is wrong, and the message is written for them */
  function helpSheet(o) {
    var done = o.status === "delivered", pick = { why: "", items: {} };
    var whys = done ? ["Something is missing", "Not fresh or damaged", "I got the wrong item", "The amount is wrong", "Something else"]
      : ["Where is my order?", "I want to change an item", "I want to cancel", "My address is wrong", "Something else"];
    var lines = [];
    o.shops.forEach(function (s) { if (s.status !== "rejected") s.items.forEach(function (l) { if (!l.out) lines.push(names(l, s.kind).main); }); });
    function draw() {
      var ask = done && whys.indexOf(pick.why) >= 0 && whys.indexOf(pick.why) < 3 && lines.length > 1;
      var chosen = Object.keys(pick.items).filter(function (k) { return pick.items[k]; });
      var text = "Hi FrescoKart, I need help with order " + o.ref + "." + (pick.why ? " " + pick.why + (/\?$/.test(pick.why) ? "" : chosen.length && ask ? ": " + chosen.join(", ") + "." : ".") : "");
      FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>${done ? "What went" : "How can"}</i> ${done ? "wrong?" : "we help?"}</h2>
        <div role="radiogroup" aria-label="Pick one" style="display:flex;flex-direction:column;gap:8px;margin-top:16px">${whys.map(function (w) { return h`<button class="tile-opt" role="radio" aria-checked="${pick.why === w}" data-why="${w}" style="justify-content:flex-start;padding:0 18px">${w}</button>`; })}</div>
        ${ask ? h`<div class="sechead" style="padding:18px 4px 10px"><h2 style="font-size:19px"><i style="font-size:18px">Which</i> item?</h2></div><div class="wrapc" style="padding:0">${lines.map(function (l) { return h`<button class="chip" aria-pressed="${!!pick.items[l]}" data-it="${l}">${l}</button>`; })}</div>` : ""}
        ${done && pick.why ? h`<div class="note a" style="margin:14px 0 0">${icon("bag", 20)}<span>Add a photo of it in the chat. It helps us settle it faster.</span></div>` : ""}
        ${S.cat && S.cat.help ? h`<p class="hint" style="margin:14px 6px 0">${S.cat.help} answers complaints at FrescoKart, on WhatsApp and phone: 99951 36137.</p>` : ""}
        <a class="btn lime split" data-go href="https://wa.me/919995136137?text=${encodeURIComponent(text)}" target="_blank" rel="noopener" style="margin-top:16px;height:60px;border-radius:30px"><span>Open WhatsApp</span><span class="go">${icon("chat", 19)}</span></a>`);
      var L = document.getElementById("layer");
      L.querySelectorAll("[data-why]").forEach(function (b) { b.onclick = function () { pick.why = b.dataset.why; draw(); }; });
      L.querySelectorAll("[data-it]").forEach(function (b) { b.onclick = function () { pick.items[b.dataset.it] = !pick.items[b.dataset.it]; draw(); }; });
      L.querySelector("[data-go]").addEventListener("click", function () { setTimeout(function () { FK.closeSheet(); }, 300); });
    }
    draw();
  }

  /* what each button on these screens does */
  var more = {
    save: function (t, id) { var on = !isSaved(id); keepItem(id, on); t.setAttribute("aria-pressed", String(on)); if (on) FK.buzz(15); FK.toast(on ? "Saved. Find it under You." : "Removed from saved items"); },
    spot: function (t) { var v = t.dataset.l; placeSheet(/^\d+$/.test(v) ? Number(v) : v); },
    newplace: function () { keepForm(); placeSheet("", true); },
    "edit-me": editMe, rules: rulesSheet, wipe: wipeSheet, logout: logoutSheet, gone: goneSheet,
    login: function () { loginSheet(""); },
    skip: function () { S.skip = true; FK.save("fkm-skip", true); render(); },
    here: function (t) {
      var hint = document.getElementById("here-h");
      t.disabled = true;
      findMe(function (text, bad) { if (hint) { hint.textContent = text; hint.classList.toggle("bad", bad); } if (bad) t.disabled = false; }, moveTo);
    },
    eg: function (t) { S.list = (S.list.trim() ? S.list.trim() + "\n" : "") + t.dataset.q; FK.save("fkm-list", S.list); listScreen(); },
    ltick: function (t) { var l = listLines()[Number(t.dataset.i)]; S.lfix[l.text] = Object.assign({}, S.lfix[l.text], { off: !l.off }); drawList(); },
    lswap: function (t) { var l = listLines()[Number(t.dataset.i)]; pickSheet(["For", "“" + l.text + "”"], l.all.slice(0, 8), "Pick", function (id) { S.lfix[l.text] = { id: id }; drawList(); }); },
    ladd: function () {
      var on = listLines().filter(function (l) { return l.x && !l.off; });
      on.forEach(function (l) { var b = S.basket[l.x[0].id]; setQty(l.x[0].id, l.q, b ? b.cut : l.x[0].cuts[0] || ""); });
      S.list = ""; S.lfix = {}; FK.save("fkm-list", "");
      swap("#/basket"); FK.toast(on.length + (on.length === 1 ? " item" : " items") + " added. Check the cuts and amounts.");
    },
    swapit: function (t, id) {
      var ref = byId[id], old = S.basket[id], list = likeIt(ref.item, ref.shop).slice(0, 8);
      pickSheet(["Instead of", names(ref.item, ref.shop.kind).main], list, "Swap", function (nid) {
        var x = byId[nid].item, cut = x.cuts.indexOf(old.cut) >= 0 ? old.cut : x.cuts[0] || "";
        delete S.basket[id]; setQty(nid, x.unit === ref.item.unit ? old.q : defSize(x), cut);
        keepPlace(render); FK.toast(names(x, byId[nid].shop.kind).main + " is in instead");
      });
    },
    later: function (t, id) { keepItem(id, true); setQty(id, 0); keepPlace(render); FK.toast("Moved to saved items"); },
    dropall: function () { basketLines().gone.forEach(function (g) { delete S.basket[g.item.id]; }); saveBasket(); keepPlace(render); },
    also: function (t) { S.also = t.dataset.k; keepPlace(render); },
    bag: function () { S.asks.bag = !S.asks.bag; FK.save("fkm-asks", S.asks); keepPlace(render); },
    ask: function (t) { var k = t.dataset.k; S.asks[k] = !S.asks[k]; FK.save("fkm-asks", S.asks); t.setAttribute("aria-pressed", String(S.asks[k])); },
    tip: function (t) { var v = Number(t.dataset.v); if (!v) { tipSheet(); return; } setTip(S.tip === v ? 0 : v); keepPlace(render); },
    bill: function () { document.getElementById("bill").scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); },
    help: function () { if (S.now) helpSheet(S.now); }
  };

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
        <path d="${wave}" pathLength="100" fill="none" stroke="#0F2319" stroke-width="8" stroke-linecap="round" ${pct < 100 ? FK.raw('stroke-dasharray="' + pct + ' 100"') : ""} vector-effect="non-scaling-stroke"/></svg></section>`;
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
    return h`<section class="trip" aria-label="${n} ${n === 1 ? "shop" : "shops"}, one delivery"><b>${n > 1 ? h`${n} shops, <i>one rider</i>` : h`${bare(B.groups[0].shop.name)}, <i>to your door</i>`}</b>${usually() ? h`<small class="tm">${icon("clock", 15, ' stroke-width="2.2"')}Usually here in ${usually()}</small>` : ""}${way(B.groups.map(function (g) { return g.shop; }), null)}</section>`;
  }
  /* sold out, or the shop has closed: said once, at the top, with a way out for each */
  function goneCard(B) {
    if (!B.gone.length) return "";
    return h`<section class="card gonec stop" aria-label="Not available now">
      <div class="between"><b class="h2" style="font-size:19px">${B.gone.length} ${B.gone.length === 1 ? "item" : "items"} not available</b>${B.gone.length > 1 ? h`<button class="link" data-act="dropall" style="color:var(--red)">Remove all</button>` : ""}</div>
      ${B.gone.map(function (g) {
        var n = names(g.item, g.shop.kind), can = likeIt(g.item, g.shop).length;
        return h`<div class="gr tn-${g.shop.kind}">${FK.thumb({ img: g.item.img, in_stock: false }, g.shop.kind)}<span class="stack" style="flex:1;gap:4px"><b class="h3">${n.main}</b><span class="t13 muted">${g.shop.open ? "Sold out at " : "Closed now: "}${shortName(g.shop)}</span></span>
          <span class="gb">${can ? h`<button class="btn sm dark" data-act="swapit" data-id="${g.item.id}">Swap</button>` : ""}<button class="btn sm line" data-act="later" data-id="${g.item.id}">Keep for later</button></span></div>`;
      })}</section>`;
  }
  /* "Did you forget?": what goes with this basket, what they bought before, and the shelves they have not been to */
  function alsoRail(B) {
    var inb = B.groups.map(function (g) { return g.shop.kind; }), kinds = KINDS.filter(function (k) { return inb.indexOf(k) >= 0; });
    var has = function (x) { return !S.basket[x[0].id]; }, tabsOf = [["pair", "For the kitchen", goesWith(kinds, [])], ["again", "Bought before", bought(1).filter(has)]];
    KINDS.forEach(function (k) { if (inb.indexOf(k) < 0) tabsOf.push([k, FK.kindShort[k], everyItem(canBuy).filter(function (x) { return x[1].kind === k && has(x); })]); });
    tabsOf = tabsOf.filter(function (t) { return t[2].length > 1; });
    if (!tabsOf.length) return "";
    var on = tabsOf.filter(function (t) { return t[0] === S.also; })[0] || tabsOf[0];
    return h`<div class="sechead"><h2><i>Did you</i> forget?</h2></div>
      ${tabsOf.length > 1 ? h`<div class="rail" role="group" aria-label="Show" style="padding-bottom:14px">${tabsOf.map(function (t) { return h`<button class="chip" data-act="also" data-k="${t[0]}" aria-pressed="${t === on}">${t[1]}</button>`; })}</div>` : ""}
      <div class="prail">${on[2].slice(0, 10).map(function (x) { return pcard(x[0], x[1], false, tripNote(x[1], B)); })}</div>`;
  }
  function tipCard(B) {
    if (!S.cat.tips) return "";
    var mine = S.tip && [10, 20, 30].indexOf(S.tip) < 0;
    return h`<section class="card tipc" aria-label="Tip the rider"><img src="/img/home/rider.webp" alt=""><b><i>Tip your</i> rider</b><p>All of it goes to the rider. ${S.tip ? "Tap again to take it off." : ""}</p>
      <div class="tips">${[10, 20, 30].map(function (v) { return h`<button data-act="tip" data-v="${v}" aria-pressed="${S.tip === v}">${FK.rs(v)}</button>`; })}<button data-act="tip" data-v="0" aria-pressed="${!!mine}">${mine ? FK.rs(S.tip) : "Other"}</button></div></section>`;
  }
  function billRows(B, perShop) {
    return h`${perShop ? B.groups.map(function (g) { return h`<div class="sum"><span>${bare(g.shop.name)}</span><span>${FK.rs(g.subtotal)}</span></div>`; }) : h`<div class="sum"><span>Items</span><span>${FK.rs(B.subtotal)}</span></div>`}
      <div class="sum"><span>Delivery${!perShop && B.groups.length > 1 ? " from " + B.groups.length + " shops" : ""}</span><span>${B.fee ? FK.rs(B.fee) : h`<s>${FK.rs(B.saved)}</s> Free`}</span></div>
      ${B.tip ? h`<div class="sum"><span>Tip for the rider</span><span>${FK.rs(B.tip)}</span></div>` : ""}
      <div class="dash"></div><div class="sum total"><span>About</span><span>${FK.rs(B.total)}</span></div>`;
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
    if (!B.count && !B.gone.length) {
      FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/" aria-label="Back">${icon("back", 22)}</a><h1><i>Your</i> basket</h1></div>
        <div class="scroll"><div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Nothing in</i> the bag yet</h2>
        <p>Add fish, meat or vegetables. One rider brings it all.</p><a class="btn dark split" href="#/"><span>Start shopping</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a></div></div>`);
      floatBar();
      return;
    }
    var spot = chosen();
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="${/checkout/.test(backTo("")) ? "#/" : backTo("#/")}" aria-label="Back">${icon("back", 22)}</a>
      <h1><i>Your</i> basket<small>${B.count} ${B.count === 1 ? "item" : "items"} from ${B.groups.length} ${B.groups.length === 1 ? "shop" : "shops"}</small></h1></div>
      <div class="scroll" style="padding-bottom:calc(${B.count ? 130 : 30}px + var(--safe-b))">
        <button class="toadd" data-act="area"><span class="hi">${icon(spot ? placeIcon(spot.label) : "pin", 19)}</span><span class="stack" style="flex:1;gap:4px"><b>${spot ? spot.label + ", " + S.area : "To " + (S.area || "your place")}</b><small>${spot ? spot.address : "Tap to pick a place"}</small></span>${icon("down", 18, ' stroke-width="2.4"')}</button>
        ${goneCard(B)}
        ${B.count ? route(B) : ""}
        ${B.groups.map(function (g) {
          var short = g.shop.min_order && g.subtotal < g.shop.min_order;
          return h`<section class="card bshop tn-${g.shop.kind}" aria-label="${bare(g.shop.name)}">
            <div class="bh"><img src="${ART[g.shop.kind]}" alt=""><b style="flex:1;min-width:0">${bare(g.shop.name)}</b><span class="price">${FK.rs(g.subtotal)}</span></div>
            ${g.lines.map(function (l) { return basketRow(l, g.shop); })}
            ${short ? h`<div class="note a stop" style="margin:4px 0 8px">${icon("alert", 18)}<span>Add ${FK.rs(g.shop.min_order - g.subtotal)} more here. This shop takes orders from ${FK.rs(g.shop.min_order)}.</span></div>` : ""}
            <a class="link" href="#/shop/${g.shop.id}" style="justify-content:center;width:100%;min-height:54px;border-top:1px solid var(--line)">${icon("plus", 16, ' stroke-width="2.6"')}Add more from this shop</a>
          </section>`;
        })}
        ${B.count ? h`${alsoRail(B)}<div style="height:14px"></div>${meter(B)}
        ${tipCard(B)}
        <button class="card swc" role="switch" aria-checked="${!!S.asks.bag}" data-act="bag"><span class="hi">${icon("bag", 20)}</span><span class="stack" style="flex:1;gap:4px"><b class="h3">I don’t need a carry bag</b><span class="t13 muted">Shops still seal each item</span></span><i class="sw" aria-hidden="true"></i></button>
        <section class="card tile" id="bill" aria-label="Bill" style="display:flex;flex-direction:column;gap:13px;padding:22px 20px">
          ${billRows(B)}
          <span class="hint">The final amount follows what each shop weighs and packs. You see it here before you pay.</span>
        </section>
        <button class="rulel" data-act="rules">${icon("alert", 18)}<span>Cancel free until a shop starts on your order. <b>How it works</b></span></button>` : ""}
      </div>${B.count ? h`
      <div class="dock tide night" style="--at:122px"><i class="swell" aria-hidden="true"></i><div class="in">
        <button class="stack vb" data-act="bill" aria-label="${FK.rs(B.total)}, see the bill" style="gap:6px"><b>${FK.rs(B.total)}</b><small>View bill</small></button>
        <button class="btn lime split" data-act="checkout" style="width:auto;height:58px;padding:0 22px"><span>Continue</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>` : ""}`);
    floatBar();
  }

  var PAY = { cash: ["cash", "Cash", "Pay the rider in cash", "sand"], upi: ["qr", "UPI", "Scan the QR the rider shows", "sky"] };
  function payWord(pay) { return pay === "upi" ? "UPI at the door" : "Cash at the door"; }
  function checkout() {
    $tabs.hidden = true;
    var B = basketLines();
    if (!B.count || B.gone.length) { swap("#/basket"); return; }
    var p = S.profile;
    if (!S.cat.upi) p.pay = "cash";
    var pay = p.pay || "cash", spot = chosen(), far = spot && awayKm(spot);
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/basket" aria-label="Back to basket">${icon("back", 22)}</a><h1><i>Almost</i> there</h1></div>
      <form class="scroll" id="co" novalidate style="padding-bottom:calc(130px + var(--safe-b))">
        <section class="card dest" style="margin-top:4px"><div class="between"><b class="h2" style="font-size:20px">Deliver to</b>${spot ? h`<button type="button" class="chip" data-act="area">Change</button>` : ""}</div>
          ${spot ? h`<button type="button" class="dp" data-act="spot" data-l="${spot.id}" aria-label="Edit ${spot.label}"><span class="hi">${icon(placeIcon(spot.label), 21)}</span><span class="stack" style="flex:1;gap:5px"><b>${spot.label}</b><span>${placeLine(spot)}</span>${spot.note ? h`<span class="muted">For the rider: ${spot.note}</span>` : ""}</span><span class="lk">Edit</span></button>
            ${spot.phone ? h`<p class="recv">${icon("user", 17, ' stroke-width="2.2"')}<span><b>${spot.who || phoneText(spot.phone)}</b> receives it${spot.who ? h`, ${phoneText(spot.phone)}` : ""}</span></p>` : far != null && far > 4 ? h`<p class="recv farw">${icon("alert", 17, ' stroke-width="2.2"')}<span>You are about <b>${Math.round(far)} km</b> from ${spot.label} now. Is this the right place?</span></p>` : ""}`
            : h`<button type="button" class="spot add2" data-act="${S.places.length ? "area" : "newplace"}" id="no-place"><span class="hi">${icon("plus", 19, ' stroke-width="2.4"')}</span><span class="stack" style="flex:1;gap:4px"><b>${S.places.length ? "Choose or add a place" : "Add your address"}</b><small>In ${S.area}, ${S.pin}</small></span></button>`}
          <span class="ferr" id="e-place" role="alert"></span></section>
        <section class="card" style="padding:18px 18px 20px">
          ${loginOn() ? (S.token ? h`<div class="between" style="min-height:30px;margin-bottom:14px"><span class="stack" style="gap:5px"><span class="t13 muted">Your number</span><b class="h3">${phoneText(p.phone)}</b></span><span class="pill g">${icon("check", 14, ' stroke-width="3"')}Checked</span></div>` : "")
            : h`<label class="field">Your mobile number<input class="input" name="phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" required aria-describedby="e-phone" placeholder="10-digit number" value="${p.phone || ""}"></label><span class="ferr" id="e-phone" role="alert"></span><div style="height:14px"></div>`}
          <label class="field">Your name<input class="input" name="name" maxlength="60" autocomplete="name" placeholder="So the rider knows who to ask for" value="${p.name || ""}"></label>
          ${loginOn() && !S.token ? h`<p class="hint" style="margin:10px 4px 0">We check your mobile number with a code when you place the order.</p>` : ""}
        </section>
        <div class="sechead"><h2><i>Tell the</i> rider</h2></div>
        <div class="wrapc">${ASKS.map(function (a) { return h`<button type="button" class="chip" data-act="ask" data-k="${a[0]}" aria-pressed="${!!S.asks[a[0]]}">${a[1]}</button>`; })}</div>
        <section class="card" style="padding:16px 18px 18px;margin-top:14px"><label class="field">Note for the shops and the rider (optional)<input class="input" name="notes" maxlength="110" placeholder="For example, small pieces please" value="${(p.notes || "").slice(0, 110)}"></label></section>
        <div class="sechead"><h2 id="pay-l"><i>Pay at</i> your door</h2></div>
        <div class="pays${S.cat.upi ? "" : " one"}" role="radiogroup" aria-labelledby="pay-l">${(S.cat.upi ? ["cash", "upi"] : ["cash"]).map(function (k) {
          return h`<button type="button" class="pay" style="--tint:var(--${PAY[k][3]})" role="radio" aria-checked="${pay === k}" data-pay="${k}"><span class="pi">${icon(PAY[k][0], 21)}</span><span class="tk">${icon("check", 15, ' stroke-width="3"')}</span><b>${PAY[k][1]}</b><small>${PAY[k][2]}</small></button>`;
        })}</div>
        <section class="card tile" style="display:flex;flex-direction:column;gap:13px;padding:22px 20px">
          ${billRows(B, true)}
          <span class="hint">Pay only the amount shown in the app. It is final once every shop has weighed and packed.</span>
        </section>
        <button type="button" class="rulel" data-act="rules">${icon("alert", 18)}<span>Cancel free until a shop starts on your order. <b>How it works</b></span></button>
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
    return { f: f, el: el, d: { name: el("name").value.trim(), phone: el("phone") ? el("phone").value.trim() : S.profile.phone || "",
      notes: el("notes").value.trim(), consent: el("consent").checked } };
  }
  function keepForm() { var v = formValues(); if (v) setProfile(v.d); }
  function fieldErr(name, text) {  // the message sits right under its field, where they are looking
    var box = document.getElementById("e-" + name), v = formValues();
    if (!box || !v) return;
    box.textContent = text;
    var el = name === "place" ? document.getElementById("no-place") : v.el(name);
    if (!el) return;
    if (name === "consent") document.getElementById("consent-c").classList.toggle("bad", !!text);
    else el.classList.toggle("bad", !!text);
    el.setAttribute("aria-invalid", String(!!text));
  }

  function place() {
    if (S.placing) return;
    var v = formValues(), err = document.getElementById("co-err");
    if (!v) return;
    var d = v.d, spot = chosen();
    var pay = S.profile.pay || "cash";
    setProfile({ name: d.name, phone: d.phone, notes: d.notes, consent: d.consent, pay: pay });
    var bad = [["place", spot ? "" : "Add the address this order goes to."],
      ["phone", !loginOn() && !goodPhone(d.phone) ? "Enter a 10-digit mobile number." : ""],
      ["consent", !d.consent ? "Tick the box so the shop and the rider can reach you." : ""]];
    bad.forEach(function (b) { fieldErr(b[0], b[1]); });
    var first = bad.filter(function (b) { return b[1]; })[0];
    if (first) {
      if (first[0] === "place" && !S.places.length) { placeSheet("", true); return; }  // nothing to choose from: straight to the address
      var el = first[0] === "place" ? document.getElementById("no-place") : v.el(first[0]);
      el.focus({ preventScroll: true });
      (el.closest(".field, .check") || el).scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
      shake(el.closest(".check") || el);
      return;
    }
    err.textContent = "";
    if (basketLines().gone.length) { swap("#/basket"); FK.toast("Something just sold out. Please check your basket.", true); return; }
    if (loginOn() && !S.token) { loginSheet("The rider calls this number at your door.", place); return; }  // the order goes on by itself after the code
    saveName(d.name);
    var keys = Object.keys(S.basket).filter(function (k) { return byId[k]; }), tip = basketLines().tip;
    var items = keys.map(function (k) { return { item_id: Number(k), qty: S.basket[k].q, cut: S.basket[k].cut || "" }; });
    var remember = keys.map(function (k) {  // kept on this phone, so "Order again" can refill the basket later
      var it = byId[k].item;
      return { item_id: Number(k), q: S.basket[k].q, cut: S.basket[k].cut || "", name: names(it, byId[k].shop.kind).main, img: it.img || "", unit: it.unit };
    });
    S.placing = true;
    var btn = $view.querySelector("[data-act=place]"), lbl = btn.querySelector(".lbl");
    btn.disabled = true; lbl.textContent = "Placing…";
    var other = !!spot.phone, mine = digitsOf(d.phone);
    FK.api("/api/m/orders", { auth: inside() ? S.token : "", body: { name: other ? spot.who || "" : d.name, phone: other ? digitsOf(spot.phone) : mine, area: S.area, pin: S.pin, address: spot.address, notes: noteText(d.notes), consent: true, pay_mode: pay, tip: tip, items: items,
      door: { landmark: spot.landmark || "", note: spot.note || "", lat: spot.lat, lng: spot.lng, by_name: d.name, by_phone: mine } } })
      .then(function (res) {
        S.placing = false;
        if (!res.ok) {
          btn.disabled = false; lbl.textContent = "Place order";
          if (res.status === 401 && res.data.error === "login") { forgetLogin(); loginSheet("Please log in again to place this order.", place); return; }
          err.textContent = FK.msg(res);
          FK.toast(FK.msg(res), true);  // the line above the button can be scrolled out of sight
          if (res.data && ["closed", "stock", "items", "far"].indexOf(res.data.error) >= 0) loadCatalog();
          if (res.data && res.data.error === "area") areaSheet();
          return;
        }
        var o = res.data, B = basketLines();
        S.orders.unshift({ id: o.id, t: o.token, ref: o.ref, code: o.code, at: new Date().toISOString(), total: B.total, status: "placed",
          shops: B.groups.map(function (g) { return g.shop.name; }), items: remember });
        S.orders = S.orders.slice(0, 30);
        FK.save("fkm-orders", S.orders);
        S.basket = {}; saveBasket(); setTip(0); S.wasFree = false;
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
      S.now = o;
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
        ${o.to && live && o.status !== "placed" ? h`<section class="card" style="display:flex;align-items:center;gap:12px;margin-top:10px;padding:14px 14px 14px 20px"><span class="stack" style="flex:1;gap:5px"><b class="h3">${o.to.name || phoneText(o.to.phone)} receives it</b><span class="t13 muted">Send them the door code and the amount</span></span>
          <a class="btn sm dark" href="https://wa.me/${o.to.phone.replace(/\D/g, "")}?text=${encodeURIComponent("FrescoKart is bringing an order for you, " + o.ref + ". Give this code to the rider when the bag is in your hand: " + o.code + ". To pay at the door: about " + FK.rs(o.total) + ", by " + (o.pay_mode === "upi" ? "UPI" : "cash") + ".")}" target="_blank" rel="noopener">Send${icon("chat", 17)}</a></section>` : ""}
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
          ${o.tip ? h`<div class="sum"><span>Tip for the rider</span><span>${FK.rs(o.tip)}</span></div>` : ""}
          <div class="dash"></div>
          <div class="sum total"><span>${o.status === "delivered" ? (o.pay_mode === "upi" ? "Paid by UPI" : "Paid in cash") : o.pay_mode === "upi" ? "Pay by UPI at the door" : "Pay the rider in cash"}</span><span>${FK.rs(o.total)}</span></div>
          ${o.status !== "delivered" && o.shops.some(function (s) { return s.packed_total == null && s.status !== "rejected"; }) ? h`<span class="hint">This changes if a shop packs a little more or less. It is final once every shop has packed.</span>` : ""}
        </section>` : ""}
        ${!live && mine.items && mine.items.length && S.cat ? h`<div style="margin:10px 8px 0"><button class="btn dark split" data-act="reorder" data-id="${o.id}" style="height:60px;border-radius:30px"><span>Order this again</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div>` : ""}
        <button class="helpb" data-act="help"><span class="hi">${icon("chat", 21)}</span>
          <span class="stack" style="flex:1"><b class="h3">${o.status === "delivered" ? "Something not right?" : "Need help?"}</b><span class="t13 muted">Tell us what, and message us on WhatsApp</span></span>${icon("next", 20)}</button>
      </div>`);
      var wr = $view.querySelector(".way:not(.loop) .wr"), was = S.roadAt;
      S.roadAt = at;
      if (wr && was != null && was !== at) { void wr.offsetWidth; wr.style.left = at + "%"; }  // the rider moves along the road when the order moves on
    }
    function fetchIt() {
      return FK.api("/api/m/order?id=" + id + "&t=" + encodeURIComponent(mine.t)).then(function (res) {
        if (location.hash !== "#/order/" + id) return;
        clearTimeout(pollTimer);
        if (isLost(res)) {
          mine.lost = true; FK.save("fkm-orders", S.orders);
          FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/orders" aria-label="Back">${icon("back", 22)}</a></div><div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>This order is</i> closed</h2><p>We no longer have ${mine.ref}. If you were waiting for it, message us.</p><a class="btn dark" href="https://wa.me/919995136137?text=${encodeURIComponent("Hi FrescoKart, I need help with order " + mine.ref + ".")}" target="_blank" rel="noopener">Message FrescoKart</a></div>`);
          return;
        }
        if (!res.ok) {  // a dropped signal must not stop the updates
          if (!shown) FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/orders" aria-label="Back">${icon("back", 22)}</a></div><div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>Could not</i> load this order</h2><p>${FK.msg(res)}</p><button class="btn dark" data-act="refresh">Try again</button></div>`);
          pollTimer = setTimeout(fetchIt, 8000);
          return;
        }
        var o = res.data.order, now = JSON.stringify(o);
        mine.status = o.status; mine.total = o.total; delete mine.lost;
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
    var list = S.orders.filter(isLive).concat(S.orders.filter(function (o) { return !isLive(o); }));
    FK.put($view, h`<div class="scroll under"><div class="bar" style="padding-left:20px;padding-bottom:14px"><h1 class="ttl" style="font-size:34px"><i style="font-size:30px">Your</i> orders</h1></div>
      ${list.length ? list.map(function (o) {
        var tone = o.status === "delivered" ? "g" : o.status === "cancelled" ? "n" : "d", live = isLive(o);
        var label = { placed: "Confirming", accepted: "Packing", ready: "Packed", picked: "On the way", delivered: "Delivered", cancelled: "Cancelled" }[o.status] || o.status;
        if (o.lost) { tone = "n"; label = "Closed"; }
        return h`<section class="oc${live ? " live" : ""}">
          <a href="#/order/${o.id}"><div class="between"><span class="fs">${(o.items || []).slice(0, 4).map(function (l) { return h`<span>${l.img ? h`<img src="${l.img}" alt="">` : icon("bag", 22)}</span>`; })}</span><span class="pill ${tone}">${label}</span></div>
            <h2>${o.shops.map(bare).join(" and ")}</h2>
            <div class="between"><span class="t13 ${live ? "" : "muted"}">${o.ref}, ${new Date(o.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${FK.clock(o.at)}</span><span class="price">${FK.rs(o.total)}</span></div></a>
          ${live ? h`<a class="rb" href="#/order/${o.id}">Follow this order${icon("arrow", 17, ' stroke-width="2.4"')}</a>`
            : o.items && o.items.length && S.cat ? h`<button class="rb" data-act="reorder" data-id="${o.id}">${icon("refresh", 17)}Order again</button>` : ""}
        </section>`;
      }) : h`<div class="zero"><img src="/img/home/bag.webp" alt=""><h2><i>No orders</i> yet</h2><p>${loginOn() && !S.token ? h`Ordered before on another phone? <button class="link inl" data-act="login">Log in</button>` : "Your orders show here, with each step to your door."}</p><a class="btn dark split" href="#/"><span>Start shopping</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a></div>`}
      ${list.length ? FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Follow orders in one tap", text: "Add FrescoKart to your home screen.", days: 14 }) : ""}
    </div>`);
    floatBar();
  }

  function moveTo(pin, name) {
    FK.closeSheet();
    var there = S.places.filter(function (p) { return p.pin === pin; }), now = placeBy(S.profile.at);  // a place saved elsewhere is not where this order goes
    if (!now || now.pin !== pin) setProfile({ at: there.length === 1 ? there[0].id : "" });
    goTo(pin, name);
  }

  /* ---------- finding a place: every post office in Kerala, by name or PIN code ---------- */
  var PLACES = null, placesBusy = null;
  // "Edappally" and "Edapally", "Kazhakkoottam" and "Kazhakuttam" are one place: compare how a name sounds, not its letters
  function sound(s) {
    return s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/zh/g, "l").replace(/th/g, "t").replace(/dh/g, "d").replace(/oo/g, "u").replace(/ee/g, "i").replace(/ph/g, "f").replace(/w/g, "v").replace(/ck/g, "k").replace(/c(?!h)/g, "k").replace(/y/g, "i").replace(/(.)\1+/g, "$1");
  }
  // names people use that are not a post office's own
  var PLACE_ALSO = { "Trivandrum": "695001", "Thiruvananthapuram": "695001", "Thampanoor": "695001", "Statue": "695001", "East Fort": "695023", "Palayam": "695034", "Kowdiar": "695003", "Vellayambalam": "695010", "Kesavadasapuram": "695004", "Ulloor": "695011", "Technopark": "695581", "Quilon": "691001", "Chinnakada": "691001", "Pallimukku": "691010", "Alleppey": "688001", "Kayamkulam": "690502", "Kochi": "682011", "Cochin": "682011", "Marine Drive": "682031", "Fort Kochi": "682001", "Kadavanthra": "682020", "Vazhakkala": "682021", "Alwaye": "683101" };
  function loadPlaces() {
    if (!placesBusy) placesBusy = fetch("/join/data/places.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (P) {
      PLACES = P.places.map(function (p) { var z = P.zones[p[1]]; return { name: p[0].replace(/ SO .*$/, ""), pin: z[1], d: P.districts[p[2]][1], k: sound(p[0].replace(/ SO .*$/, "")), main: p[0] === z[0] ? 0 : 1 }; });
      for (var n in PLACE_ALSO) { var at = PLACES.find(function (p) { return p.pin === PLACE_ALSO[n]; }); if (at) PLACES.push({ name: n, pin: at.pin, d: at.d, k: sound(n), main: 2 }); }
    }).catch(function () { placesBusy = null; });
    return placesBusy;
  }
  // where FrescoKart is opening first: these come before places of the same name elsewhere
  function ours(p) { return /^(68[2389]|69[015]|686[67])/.test(p.pin) ? 0 : 1; }
  function findPlaces(q) {
    q = q.trim();
    var num = q.replace(/\s/g, ""), k = sound(q), out;
    if (/^\d+$/.test(num)) out = num.length < 3 ? [] : PLACES.filter(function (p) { return p.pin.indexOf(num) === 0; }).sort(function (a, b) { return a.pin < b.pin ? -1 : a.pin > b.pin ? 1 : a.main - b.main; });
    else {
      if (k.length < 2) return [];
      var rank = function (p) { return p.k === k ? 0 : p.k.indexOf(k) === 0 ? 1 : 2; };
      out = PLACES.filter(function (p) { return p.k.indexOf(k) >= 0; }).sort(function (a, b) { return rank(a) - rank(b) || ours(a) - ours(b) || a.main - b.main || a.name.length - b.name.length || (a.name < b.name ? -1 : 1); });
    }
    return out.slice(0, 12);
  }
  function findSheet(done) {
    FK.sheet(h`<h2 class="ttl" style="font-size:26px"><i>Where</i> are you?</h2>
      <label class="pinform" style="margin-top:16px;box-shadow:0 0 0 1.5px var(--line)">${icon("search", 21, ' stroke-width="2.2" style="flex:none;color:var(--green)"')}<input id="pk" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="40" placeholder="Place or PIN code" aria-label="Your place or PIN code"></label>
      <button class="spot add2" id="pk-me" style="margin-top:10px"><span class="hi">${icon("pin", 19, ' stroke-width="2.4"')}</span><span class="stack" style="flex:1;gap:4px"><b>Use my location</b><small role="status"></small></span></button>
      <div id="pk-r" class="found" role="status"></div>`);
    var me = document.getElementById("pk-me"), meSays = me.querySelector("small");
    me.onclick = function () { me.disabled = true; findMe(function (text, bad) { meSays.textContent = text; if (bad) me.disabled = false; }, function (pin, name) { if (document.body.contains(me)) done(pin, name); }); };
    var inp = document.getElementById("pk"), box = document.getElementById("pk-r");
    function draw() {
      if (!document.body.contains(box)) return;
      var q = inp.value.trim(), out = PLACES && q ? findPlaces(q) : [];
      FK.put(box, !PLACES ? h`<p class="sub">${placesBusy ? "One moment…" : "Could not load the places. Check your internet, then type again."}</p>`
        : !q ? h`<p class="sub">Type the name of your place, or your 6-digit PIN code.</p>`
        : out.length ? h`${out.map(function (p) { return h`<button class="spot" data-p="${p.pin}" data-n="${p.name}"><span class="hi">${icon("pin", 19)}</span><span class="stack" style="flex:1;gap:4px"><b>${p.name}</b><small>${p.d}, ${p.pin}</small></span></button>`; })}`
        : q.length < 3 ? h`<p class="sub">Keep typing…</p>` : h`<p class="sub">No place like that in Kerala. Try a bigger place near you, or your PIN code.</p>`);
      box.querySelectorAll("[data-p]").forEach(function (b) { b.onclick = function () { done(b.dataset.p, b.dataset.n); }; });
    }
    inp.oninput = function () { if (!PLACES && !placesBusy) loadPlaces().then(draw); draw(); };
    inp.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); var b = box.querySelector("[data-p]"); if (b) b.click(); } };
    if (!PLACES) loadPlaces().then(draw);
    draw();
    inp.focus();
  }

  function areaSheet() {
    if (!S.cat) return;
    var now = chosen(), list = nearestFirst();
    FK.sheet(h`<h2 class="ttl" id="ar-l" style="font-size:26px"><i>Where should</i> we deliver?</h2>
      ${list.length ? h`<div role="radiogroup" aria-label="Your places" style="display:flex;flex-direction:column;gap:8px;margin-top:16px">${list.map(function (p) { var far = awayText(p); return h`<button class="spot" role="radio" aria-checked="${now === p}" data-spot="${p.id}"><span class="hi">${icon(placeIcon(p.label), 19)}</span><span class="stack" style="flex:1;gap:4px"><b>${p.label}</b><small>${placeLine(p)}</small></span>${far ? h`<span class="lk km">${far}</span>` : ""}</button>`; })}</div>` : ""}
      ${list.length < 12 ? h`<button class="spot add2" data-new><span class="hi">${icon("plus", 19, ' stroke-width="2.4"')}</span><b>Add ${list.length ? "another place" : "your address"}</b></button>` : ""}
      ${loginOn() && !S.token ? h`<button class="spot add2" data-log><span class="hi">${icon("user", 19, ' stroke-width="2.2"')}</span><span class="stack" style="gap:4px"><b>Log in</b><small>To see the places you saved before</small></span></button>` : ""}
      <p class="sub" style="margin:18px 0 10px">${S.pin ? h`Showing shops near <b>${S.area}</b>, ${S.pin}.` : "We show the shops near the place you choose."}</p>
      <button class="spot" data-where><span class="hi">${icon("search", 19, ' stroke-width="2.4"')}</span><b>Look in another area</b></button>`);
    var L = document.getElementById("layer");
    L.querySelector("[data-where]").onclick = function () { keepForm(); findSheet(moveTo); };
    L.querySelectorAll("[data-spot]").forEach(function (b) { b.onclick = function () { var v = b.dataset.spot; keepForm(); FK.closeSheet(); usePlace(/^\d+$/.test(v) ? Number(v) : v); }; });
    var nw = L.querySelector("[data-new]"), lg = L.querySelector("[data-log]");
    if (nw) nw.onclick = function () { keepForm(); placeSheet("", true); };
    if (lg) lg.onclick = function () { keepForm(); loginSheet(""); };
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
        setQty(id, q || 1); delete S.size[id]; redrawItem(id); FK.toast(names(ref.item, ref.shop.kind).main + " added"); fly(ref.item.img, from);
      }
    }
    else if (act === "open") { if (/^#\/search/.test(location.hash)) keepWord(); location.hash = "#/item/" + id; }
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
    else if (act === "inc") { var it = byId[id].item; if (S.basket[id].q + stepFor(it.unit) <= (it.unit === "kg" ? 10 : 20)) setQty(id, S.basket[id].q + stepFor(it.unit)); redrawItem(id); }
    else if (act === "dec") { var it2 = byId[id].item; setQty(id, S.basket[id].q - stepFor(it2.unit)); redrawItem(id); }
    else if (act === "tab") { e.preventDefault(); swap(t.getAttribute("href")); }  // switching kinds is not a step to go Back through
    else if (act === "dish") {
      S.q = t.dataset.q;
      keepWord();
      var box = document.getElementById("q");
      if (box) { box.value = S.q; searchScreen(); $view.querySelector(".scroll").scrollTop = 0; } else location.hash = "#/search";
    }
    else if (act === "search") {  // drawn right away, inside the tap, so an iPhone opens its keyboard too
      S.q = ""; S.cheap = false;
      location.hash = "#/search"; searchScreen();
      document.getElementById("q").focus();
    }
    else if (act === "clear") { S.q = ""; var qb = document.getElementById("q"); qb.value = ""; searchScreen(); qb.focus(); }
    else if (act === "cheap") { S.cheap = !S.cheap; searchScreen(); }
    else if (act === "forget") { S.recent = []; FK.save("fkm-recent", []); searchScreen(); }
    else if (act === "shelf") { S.aisle.kind = t.dataset.k; S.aisle.sec = t.dataset.sec; S.aisle.q = ""; S.aisle.search = false; S.aisle.f = { low: false, under: false, open: false }; }
    else if (more[act]) more[act](t, id);
    else if (act === "jump") {
      var sec = document.getElementById("sec-" + t.dataset.sec);
      S.jumped = Number(t.dataset.sec);
      if (sec) sec.firstElementChild.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
      $view.querySelectorAll("[data-act=jump]").forEach(function (c) { c.setAttribute("aria-pressed", String(c === t)); });
    }
    else if (act === "reorder") reorder(id);
    else if (act === "area") areaSheet();
    else if (act === "where") { if (S.places.length) areaSheet(); else findSheet(moveTo); }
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
  var SIDE = ".rail, .prail, .picks, .ro, .its, .shelf";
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
    var t = document.querySelector(".toast");
    if (t) t.remove();  // it would cover what the sheet asks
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
      if (r[0] === "search") return searchScreen();
      if (r[0] === "all") return allScreen();
      if (r[0] === "list") return listScreen();
      if (r[0] === "saved") return savedScreen();
    }
    if (r[0] === "me" && S.cat) return meScreen();  // also where no shop delivers yet: to change a place, log out or delete the account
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
  window.addEventListener("storage", function (e) {  // the app is open in another tab too: both show the same basket
    if (e.key === "fkm-login" && FK.load("fkm-login", "") !== S.token) { location.reload(); return; }  // logged in or out over there
    if (e.key !== "fkm-basket") return;
    S.basket = FK.load("fkm-basket", {});
    if (S.cat && !S.placing && !sheetOpen() && !/checkout|order\//.test(location.hash)) keepPlace(render);
  });
  document.addEventListener("visibilitychange", function () {  // the phone was put away and is back: show what is true now
    if (document.visibilityState !== "visible") return;
    if (S.refresh) S.refresh(); else if (!S.cat) loadCatalog().then(render);
  });
  FK.watchNet();
  FK.registerSW("/app/sw.js", "/app/");
  FK.install.onChange = function () { var a = document.activeElement; if (!/checkout|order\//.test(location.hash) && !(a && a.tagName === "INPUT")) keepPlace(render); };
  render();
  loadCatalog().then(function () {
    render();
    syncMe().then(function () { if (S.token && !sheetOpen() && !/checkout|order\//.test(location.hash)) keepPlace(render); quietLook(); });
  });
  setInterval(function () { if (!/order\/|checkout/.test(location.hash) && document.visibilityState === "visible") loadCatalog().then(function () { if (!document.activeElement || document.activeElement.tagName !== "INPUT") keepPlace(render); }); }, 60000);
})();
