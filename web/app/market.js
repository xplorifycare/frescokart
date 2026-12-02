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
    kind: "all", q: "", placing: false,
    aisle: { kind: "", sec: "", q: "", search: false, f: { low: false, under: false, open: false } },
    size: {},          // {item_id: kg} picked on an aisle card before adding
    ipick: null,       // {id, cut, q} on an item's page, kept across refreshes
    skind: "all", sq: ""
  };
  var byId = {};
  var pollTimer = null;
  var trail = [hashOf()];  // screens visited, so Back returns to where you came from (an aisle, a shop, an item)
  function hashOf() { return location.hash.replace(/^#?\/?/, "#/"); }
  function backTo(fallback) { return trail.length > 1 ? trail[trail.length - 2] : fallback; }
  function shortName(s) { return s.name.replace(/\s*\(demo\)$/, "").split(" ").slice(0, 2).join(" "); }
  var CUTOUT = { "/img/seer.webp": "/img/seer-cut.webp" };  // fish photos that also come cut out, for the big card on Home
  var DISHES = [["/img/dish-mathi.webp", "Mathi fry", "mathi"], ["/img/dish-ayala.webp", "Ayala curry", "ayala"],
    ["/img/dish-chemmeen.webp", "Prawn roast", "prawn"], ["/img/dish-pollichathu.webp", "Pollichathu", "karimeen"],
    ["/img/dish-koonthal.webp", "Squid fry", "squid"]];

  function saveBasket() { FK.save("fkm-basket", S.basket); }
  function shopOf(id) { return S.cat && S.cat.shops.filter(function (s) { return s.id === id; })[0]; }
  function seaOrMeat(kind) { return kind === "fish" || kind === "meat"; }

  /* ---------- data ---------- */
  function loadCatalog() {
    return FK.api("/api/m/catalog").then(function (res) {
      if (!res.ok) { S.loadErr = true; return; }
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
    if (!it.in_stock) return h`<button class="add txt" disabled>SOLD OUT</button>`;
    if (!shop.open) return h`<button class="add txt" disabled>CLOSED</button>`;
    if (!b) return h`<button class="add" data-act="add" data-id="${it.id}" aria-label="Add ${it.name}">${icon("plus", 20, ' stroke-width="2.6"')}</button>`;
    return stepper(it, b);
  }
  /* a product card: the photo melts into a light tile, and the add button sits in a white notch */
  function pbox(it, shop, q) {
    var b = S.basket[it.id], off = !it.in_stock || !shop.open, n = names(it, shop.kind);
    return h`<div class="pbox">
      <button class="ph${off ? " out" : ""}" data-act="open" data-id="${it.id}" aria-label="${n.main}${n.sub ? ", " + n.sub : ""}, ${FK.rs(it.price)}${FK.per(it.unit)}" style="width:100%">${picture(it, shop.kind)}</button>
      ${!it.in_stock ? h`<span class="flag">SOLD OUT</span>` : !shop.open ? h`<span class="flag">CLOSED</span>` : ""}
      ${off ? "" : h`<span class="socket">${b ? stepper(it, b, "green") : h`<button class="add" data-act="add" data-id="${it.id}" ${q ? FK.raw('data-q="' + q + '"') : ""} aria-label="Add ${n.main}">${icon("plus", 21, ' stroke-width="2.6"')}</button>`}</span>`}</div>`;
  }
  function pcard(it, shop, inShop) {
    var b = S.basket[it.id], n = names(it, shop.kind);
    return h`<div class="pcard">${pbox(it, shop)}
      <div class="price"><span>${FK.rs(it.price)}</span><small>${FK.per(it.unit)}</small></div>
      <div class="nm">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}<span>${n.main}</span></div>
      <div class="en">${inShop ? n.sub : (n.sub ? n.sub + " · " : "") + shop.name}</div>
      ${b && b.cut ? h`<div class="en" style="color:var(--green-ink);font-weight:700">${b.cut}</div>` : ""}
    </div>`;
  }
  function itemRow(it, shop, showShop) {
    var b = S.basket[it.id], n = names(it, shop.kind);
    var sub = [n.sub, showShop ? shop.name : (b && b.cut) || ""].filter(Boolean).join(" · ");
    return h`<div class="row" style="padding:10px 0">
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
    if (!B.count || !$tabs.hidden || /basket|checkout|order|item/.test(route)) { $float.innerHTML = ""; return; }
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
      return h`<a href="${href}" ${on ? FK.raw('aria-current="page"') : ""} aria-label="${label}${badge ? ", " + badge + " on the way" : ""}"><span class="ic">${icon(ic, 21)}${badge ? h`<b class="badge" aria-hidden="true">${badge}</b>` : ""}</span><span class="l">${label}</span></a>`;
    }
    FK.put($tabs, h`<div class="pillnav icons">
        ${link("#/", "home", "Home", active === "home")}${link("#/aisle/" + (S.kind === "all" ? "fish" : S.kind), "grid", "Aisles", false)}
        ${link("#/shops", "store", "Shops", false)}${link("#/orders", "receipt", "Orders", active === "orders", live)}</div>
      ${B.count ? h`<a class="cart" href="#/basket" aria-label="Basket, ${B.count} items, ${FK.rs(B.subtotal)}">${icon("bag", 22, ' stroke-width="2.2"')}<span>${FK.rs(B.subtotal)}</span><b>${B.count}</b></a>` : ""}`);
  }

  /* ---------- home ---------- */
  function header() {
    var kinds = ["all", "fish", "meat", "veg", "grocery"];
    return h`<header class="mhead">
      <div class="between" style="padding:calc(14px + var(--safe-t)) 16px 0 20px">
        <button data-act="area" class="areab" aria-label="Delivery area ${S.area}, change">
          <span class="a1">${icon("pin", 19, ' stroke-width="2.2" style="color:var(--green)"')}${S.area}${icon("down", 17, ' stroke-width="2.4"')}</span>
          <span class="a2">Pay at your door, in cash${S.cat && S.cat.upi ? " or UPI" : ""}</span></button>
        <img src="/img/symbol-colour.svg" alt="FrescoKart" width="38" height="36">
      </div>
      <h1 class="ttl xl" style="padding:18px 20px 18px"><i>Fresh from shops near you,</i>what’s cooking?</h1>
      <div class="ftabs" role="tablist" aria-label="Show">${kinds.map(function (k) {
        var on = S.kind === k;
        return h`<button class="ftab" role="tab" aria-selected="${on}" data-act="kind" data-k="${k}">
          <span class="fp">${k === "all" ? h`<img src="/img/symbol-colour.svg" alt="" style="padding:10px;object-fit:contain">` : h`<img src="${FK.kindPhoto[k]}" alt="">`}</span>${k === "all" ? "All" : FK.kindShort[k]}</button>`;
      })}</div>
    </header>`;
  }
  function searchRow() {
    return h`<label class="srch">${icon("search", 21, ' stroke-width="2.2" style="color:var(--green)"')}<span class="sr">Search</span>
      <input id="q" type="search" value="${S.q}" placeholder="Try ‘mathi’ or ‘chicken’" autocomplete="off" enterkeyhint="search"></label>`;
  }
  /* today's lowest price for each fish, across the open shops: real numbers from the shops' own prices */
  function board() {
    var low = {};
    S.cat.shops.forEach(function (s) {
      if (s.kind !== "fish" || !s.open) return;
      s.items.forEach(function (it) {
        if (!it.in_stock || it.unit !== "kg") return;
        var k = (it.local || it.name).toUpperCase();
        if (!low[k] || it.price < low[k]) low[k] = it.price;
      });
    });
    var keys = Object.keys(low).sort(function (a, b) { return low[a] - low[b]; });
    if (keys.length < 2) return "";
    return h`<div class="board" role="note" aria-label="Lowest fish prices today: ${keys.map(function (k) { return k.toLowerCase() + " " + FK.rs(low[k]); }).join(", ")}">
      <span class="bt"><i></i>LOWEST TODAY</span><span class="bl" aria-hidden="true">${keys.map(function (k) { return h`<span><span>${k}</span> ${FK.rs(low[k])}</span>`; })}</span></div>`;
  }
  function pick() {  // the big card: a fish with a cut-out if one is in stock, else the first fish with a photo
    var all = [];
    S.cat.shops.forEach(function (s) { if (s.kind === "fish" && s.open) s.items.forEach(function (it) { if (it.in_stock && it.img) all.push({ it: it, s: s }); }); });
    return all.filter(function (x) { return CUTOUT[x.it.img]; })[0] || all[0] || null;
  }
  function hero() {
    var p = pick();
    if (!p || (S.kind !== "all" && S.kind !== "fish")) return "";
    var n = names(p.it, "fish"), cut = CUTOUT[p.it.img];
    return h`<section class="tide lime hero" aria-label="Today’s pick" style="--at:168px;--bw:70px;--rise:26px">${FK.swell}
      <div class="hin">
        <span class="hp"><b>${FK.rs(p.it.price)}</b><small>${FK.per(p.it.unit).replace("/", "per ")}</small></span>
        <span class="hk">${icon("store", 13, ' stroke-width="2.3"')}TODAY’S PICK</span>
        <h2>${n.main}</h2><p>${n.sub ? n.sub + " from " : "From "}${p.s.name.replace(/\s*\(demo\)$/, "")}</p>
        ${cut ? h`<img class="hcut" src="${cut}" alt="">` : h`<span class="hph"><img src="${p.it.img}" alt=""></span>`}
        <button class="hgo" data-act="open" data-id="${p.it.id}">Get it<span>${icon("arrow", 18, ' stroke-width="2.4"')}</span></button>
      </div></section>`;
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
    return h`<div class="sechead"><h2><i>${who ? who + "," : "Same"}</i> again?</h2><a class="link" href="#/orders">All orders${icon("next", 16)}</a></div>
      <section class="card tile" style="margin-top:0" aria-label="Your last order">
        <div class="between"><span class="kicker muted">${new Date(o.at).toLocaleDateString("en-IN", { weekday: "long" }).toUpperCase()} · ${o.shops.length} ${o.shops.length === 1 ? "SHOP" : "SHOPS"}</span><span class="price">${FK.rs(o.total)}</span></div>
        <div class="ro">${o.items.slice(0, 4).map(function (l) {
          return h`<span class="rc"><span class="rp">${l.img ? h`<img src="${l.img}" alt="">` : icon("bag", 26, ' style="color:var(--green)"')}</span><b>${l.name}</b><small>${FK.qty(l.unit, l.q)}</small></span>`;
        })}</div>
        <button class="btn dark split" data-act="reorder" data-id="${o.id}" style="margin-top:16px"><span>Order again in one tap</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>
      </section>`;
  }
  function dishes() {
    var list = DISHES.filter(function (d) { return hits(d[2]).length; });
    if (list.length < 2 || (S.kind !== "all" && S.kind !== "fish")) return "";
    return h`<div class="sechead"><h2><i>On your</i> mind</h2></div>
      <div class="rail dish">${list.map(function (d) { return h`<button data-act="dish" data-q="${d[2]}"><span><img src="${d[0]}" alt=""></span>${d[1]}</button>`; })}</div>`;
  }
  function freshRail() {
    var kind = S.kind === "all" ? "fish" : S.kind, list = [];
    S.cat.shops.forEach(function (s) { if (s.kind === kind && s.open) s.items.forEach(function (it) { if (it.in_stock) list.push([it, s]); }); });
    if (!list.length) return "";
    var title = { fish: ["Fresh", "fish today"], meat: ["Fresh", "meat today"], veg: ["Today’s", "vegetables"], grocery: ["Kitchen", "basics"] }[kind];
    return h`<div class="sechead"><h2><i>${title[0]}</i> ${title[1]}</h2><a class="link" href="#/aisle/${kind}">See all${icon("next", 16)}</a></div>
      <div class="prail">${list.slice(0, 12).map(function (x) { return pcard(x[0], x[1]); })}</div>`;
  }
  function shopCard(s) {
    var instock = s.items.filter(function (i) { return i.in_stock; }).length;
    return h`<a href="#/shop/${s.id}" class="shopcard" aria-label="${s.name}, ${s.open ? "open" : "closed now"}">
      <span class="sp${s.open ? "" : " closed"}"><img src="${FK.shopPhoto[s.kind]}" alt="" loading="lazy"></span>
      <span class="st${s.open ? "" : " off"}"><i></i>${s.open ? instock + " items today" : "Closed now"}</span>
      <span class="gs"></span><span class="ga">${icon("arrow", 22, ' stroke-width="2.3"')}</span>
      <span class="tx"><b>${s.name}</b><span class="sub">${FK.kindName[s.kind]} · ${s.area}${s.min_order ? " · min. order " + FK.rs(s.min_order) : ""}</span></span></a>`;
  }
  function hits(q) {
    var out = [];
    q = (q || "").trim().toLowerCase();
    if (!q || !S.cat) return out;
    S.cat.shops.forEach(function (s) { s.items.forEach(function (it) { if ((it.name + " " + it.local + " " + s.name).toLowerCase().indexOf(q) >= 0) out.push([it, s]); }); });
    return out;
  }

  function home() {
    tabs("home");
    if (!S.cat) {
      FK.put($view, h`<div class="scroll under"><header class="mhead" style="padding:calc(20px + var(--safe-t)) 20px 26px">
          <span class="shim" style="display:block;height:22px;width:46%;background-color:#fff"></span><span class="shim" style="display:block;height:76px;width:82%;margin-top:22px"></span></header>
        ${S.loadErr ? h`<div class="empty"><span class="ring">${icon("refresh", 30)}</span><b class="h3">Could not load the shops</b><span class="t13 muted">Check your internet.</span><button class="btn sm dark" data-act="reload">Try again</button></div>`
          : h`<div class="pad" style="padding-top:20px">${[1, 2].map(function () { return h`<span class="shim" style="display:block;height:164px;border-radius:30px;margin-bottom:16px"></span>`; })}</div>`}</div>`);
      return;
    }
    if (!S.cat.shops.length) { prelaunch(); floatBar(); return; }
    var shops = S.cat.shops.filter(function (s) { return S.kind === "all" || s.kind === S.kind; });
    var found = hits(S.q);
    FK.put($view, h`<div class="scroll under">${header()}${searchRow()}
      ${S.q.trim() ? h`<div class="sechead"><h2>${found.length ? h`${found.length} <i>found</i>` : h`<i>Nothing</i> found`}</h2>${S.q ? h`<button class="link" data-act="clear">Clear</button>` : ""}</div>
          <div class="pad">${found.length ? found.slice(0, 40).map(function (x) { return itemRow(x[0], x[1], true); }) : h`<p class="t13 muted" style="margin:0">No shop near you lists “${S.q}” yet. Try a shorter word.</p>`}</div>`
        : h`${board()}${hero()}
          ${FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Get the FrescoKart app", text: "Add it to your home screen. Free, opens in one tap.", days: 14 })}
          ${reorderCard()}${dishes()}${freshRail()}
          <div class="sechead"><h2><i>Shops you</i> know</h2><a class="link" href="#/shops">${shops.filter(function (s) { return s.open; }).length} open now${icon("next", 16)}</a></div>
          ${shops.length ? shops.map(shopCard) : h`<div class="empty"><span class="ring">${icon("store", 30)}</span><b class="h3">No shops here yet</b><span class="t13 muted">Shops in ${S.area} are joining. Check back soon.</span></div>`}
          <div class="outro"><b>Weighed fair,<br><i>brought home.</i></b><span>${icon("scale", 18, ' style="color:var(--green)"')}Fish is weighed before cleaning. You pay for what the shop weighs and packs.</span></div>`}
      </div>`);
    var input = document.getElementById("q");
    input.oninput = function () { S.q = input.value; var pos = input.selectionStart; home(); var n = document.getElementById("q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } };
    floatBar();
  }

  // Before launch the live site has no shops yet. The app says so and sends people to the waiting list; once shops
  // are added on /admin/market the normal home appears by itself, in the app people have already installed.
  function prelaunch() {
    FK.put($view, h`<div class="scroll under">
      <header class="mhead" style="padding:calc(16px + var(--safe-t)) 20px 30px;border-radius:0 0 34px 34px">
        <div class="between"><span style="font:800 22px/1 var(--display);letter-spacing:-.03em">Fresco<span style="color:var(--green)">Kart</span></span>
          <img src="/img/symbol-colour.svg" alt="" width="38" height="36"></div>
        <h1 class="ttl xl" style="margin-top:22px"><i>Your nearby shops,</i>in your phone.</h1>
        <p class="sub" style="margin:12px 0 0;font-size:14px">Fish, meat, vegetables and groceries from the shops you trust. Many shops, one order, one delivery.</p>
      </header>
      <section class="tide lime" style="margin:20px 16px 0;--at:150px" aria-label="Coming soon">${FK.swell}
        <div style="display:flex;flex-direction:column;gap:10px;padding:8px 20px 20px">
          <span class="kicker">COMING SOON</span>
          <b class="ttl" style="font-size:24px"><i>We’re signing up shops,</i> place by place.</b>
          <span class="t13" style="font-weight:500">Join the list for your area. When enough homes join, we start there and tell you first on WhatsApp.</span>
          <a class="btn dark split" href="/join/?src=app-prelaunch" style="margin-top:6px"><span>Join the list for your area</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></a>
        </div></section>
      ${FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Keep FrescoKart on your phone", text: "Add it to your home screen now. It opens in one tap, and your shops appear here the day we start.", days: 14 })}
      <div class="note s" style="margin-top:14px">${icon("bike", 20)}<span>One rider picks up from each shop and brings it all to your door, together.</span></div>
      <p class="t13 muted" style="margin:18px 16px 0;text-align:center">Own a shop or want to deliver? <a href="/join/?role=shop&amp;src=app-prelaunch" style="color:var(--green);font-weight:800">Shops</a> · <a href="/join/?role=rider&amp;src=app-prelaunch" style="color:var(--green);font-weight:800">Riders</a></p>
    </div>`);
  }

  /* ---------- a shop's page ---------- */
  function shopScreen(id) {
    $tabs.hidden = true;
    var s = shopOf(id);
    if (!s) { location.hash = "#/"; return; }
    var sections = [];
    s.items.forEach(function (it) { var sec = it.section || "More"; if (sections.indexOf(sec) < 0) sections.push(sec); });
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="${backTo("#/")}" aria-label="Back">${icon("back", 22)}</a>
      <h1>${s.name}<small>${FK.kindName[s.kind]} · ${s.area}${s.min_order ? " · min. order " + FK.rs(s.min_order) : ""}</small></h1></div>
      <div class="scroll under" id="shop-scroll">
        ${sections.length > 1 ? h`<div class="rail" style="padding-top:6px">${sections.map(function (sec, i) { return h`<button class="chip" aria-pressed="${i === 0}" data-act="jump" data-sec="${i}">${sec}</button>`; })}</div>` : ""}
        ${s.open ? "" : h`<div class="note a">${icon("clock", 20)}<span>This shop is closed now. You can look, and order when it opens.</span></div>`}
        ${s.address ? h`<p class="sub pad" style="display:flex;align-items:center;gap:6px;margin:12px 0 0">${icon("pin", 15, ' style="color:var(--green)"')}${s.address}</p>` : ""}
        ${sections.map(function (sec, i) {
          return h`<div class="sechead" id="sec-${i}"><h2>${sec}</h2></div><div class="pgrid">${s.items.filter(function (it) { return (it.section || "More") === sec; }).map(function (it) { return pcard(it, s, true); })}</div>`;
        })}
      </div>`);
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
      FK.sheet(h`<div class="sph">${it.img ? h`<img src="${it.img}" alt="">` : icon(shop.kind, 64)}</div>
        <div class="between" style="align-items:flex-start;margin-top:14px">
          <span class="stack" style="gap:8px"><span class="ttl" style="font-size:34px;line-height:34px;letter-spacing:-.035em">${n.main}</span>
            <span style="display:flex;align-items:center;gap:8px">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}<span style="font:italic 300 17px/1.2 var(--body)">${n.sub ? n.sub + ", " : ""}${shop.name}</span></span></span>
          <span class="stack" style="align-items:flex-end;gap:6px;padding-top:4px"><span class="big" style="font-size:26px;color:var(--green)">${FK.rs(it.price)}</span><span class="t12 muted">${FK.per(it.unit).replace("/", "per ")}</span></span></div>
        ${it.cuts.length ? h`<div class="sechead" style="padding:14px 4px 4px"><h2 id="cut-l"><i>How should they</i> cut it?</h2></div>
          <div class="grid3" role="radiogroup" aria-labelledby="cut-l">${it.cuts.map(function (c) { return h`<button class="tile-opt" role="radio" aria-checked="${pick.cut === c}" data-cut="${c}" style="height:56px;padding:0 6px">${c}</button>`; })}</div>` : ""}
        <div class="sechead" style="padding:14px 4px 4px"><h2 id="w-l"><i>How</i> ${it.unit === "kg" ? "much?" : "many?"}</h2></div>
        <div class="seg" role="radiogroup" aria-labelledby="w-l">${weights.map(function (w) { return h`<button role="radio" aria-checked="${pick.q === w}" data-w="${w}" style="flex-direction:column;gap:0;min-height:58px">${FK.qty(it.unit, w)}<small>${FK.rs(Math.round(it.price * w))}</small></button>`; })}</div>
        ${it.unit === "kg" ? h`<div class="note a" style="margin:12px 0 0">${icon("scale", 20)}<span>${shop.kind === "fish" ? h`<b>Weighed before cleaning.</b> The cleaned fish weighs less. ` : ""}If the shop packs a little less, you pay less.</span></div>` : ""}
        <button class="btn lime split" data-ok style="margin-top:16px;height:64px;border-radius:32px"><span class="two">${cur.q ? "Update basket" : "Add to basket"}<small>${FK.rs(Math.round(it.price * pick.q))} · ${FK.qty(it.unit, pick.q)}${pick.cut ? " · " + pick.cut : ""}</small></span><span class="go">${icon("arrow", 20, ' stroke-width="2.4"')}</span></button>`);
      var layer = document.getElementById("layer");
      layer.querySelectorAll("[data-cut]").forEach(function (b) { b.onclick = function () { pick.cut = b.dataset.cut; draw(); }; });
      layer.querySelectorAll("[data-w]").forEach(function (b) { b.onclick = function () { pick.q = Number(b.dataset.w); draw(); }; });
      layer.querySelector("[data-ok]").onclick = function () { setQty(id, pick.q, pick.cut); delete S.size[id]; FK.closeSheet(); keepPlace(render); FK.toast(n.main + (cur.q ? " updated" : " added")); };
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
    var list = aisleAll(kind).filter(function (x) {
      var it = x[0], s = x[1];
      if (A.sec && secOf(it) !== A.sec) return false;
      if (A.f.under && it.price > cap) return false;
      if (A.f.open && (!s.open || !it.in_stock)) return false;
      return !q || (it.name + " " + it.local + " " + s.name).toLowerCase().indexOf(q) >= 0;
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
      ${n.sub || (b && b.cut) ? h`<div class="en">${[n.sub, b && b.cut].filter(Boolean).join(" · ")}</div>` : ""}
      <div class="sl">${icon("store", 13, ' stroke-width="2.2"')}${shortName(shop)}</div></div>`;
  }
  function aisleGrid(kind) {
    var list = aisleItems(kind);
    if (!list.length) return h`<div class="empty"><span class="ring">${icon(kind, 30)}</span><b class="h3">Nothing here right now</b>
      <span class="t13 muted">Try another section, or clear the filters.</span><button class="btn sm dark" data-act="aclear">Clear filters</button></div>`;
    return h`<div class="pgrid">${list.map(function (x) { return acard(x[0], x[1]); })}</div>`;
  }
  function aisleScreen(kind) {
    if (!AISLE[kind]) kind = "fish";
    $tabs.hidden = true;
    var A = S.aisle, T = AISLE[kind];
    if (A.kind !== kind) { A.kind = kind; A.sec = ""; A.q = ""; A.search = false; }
    var all = aisleAll(kind), secs = [];
    all.forEach(function (x) { if (secs.indexOf(secOf(x[0])) < 0) secs.push(secOf(x[0])); });
    if (A.sec && secs.indexOf(A.sec) < 0) A.sec = "";
    var shops = S.cat.shops.filter(function (s) { return s.kind === kind; }), open = shops.filter(function (s) { return s.open; }).length;
    function pic(sec) {
      if (!sec) return h`<img class="cover" src="${FK.kindPhoto[kind]}" alt="">`;
      var x = all.filter(function (y) { return secOf(y[0]) === sec && y[0].img; })[0];
      return x ? h`<img src="${x[0].img}" alt="">` : icon(kind, 28);
    }
    var oldRail = $view.querySelector(".arail"), railY = oldRail ? oldRail.scrollTop : 0;
    var chip = function (key, label) { return h`<button class="chip" data-act="afilter" data-k="${key}" aria-pressed="${!!A.f[key]}">${label}</button>`; };
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="${backTo("#/")}" aria-label="Back">${icon("back", 22)}</a>
        <h1><i>${T[0]}</i> ${T[1]}<small>${shops.length} ${shops.length === 1 ? "shop" : "shops"} · ${open} open now</small></h1>
        <button class="icon-btn" data-act="asearch" aria-expanded="${A.search}" aria-label="Search the aisle">${icon(A.search ? "close" : "search", 20)}</button></div>
      ${A.search ? h`<label class="srch" style="margin:2px 16px 10px;height:50px">${icon("search", 19, ' stroke-width="2.2" style="color:var(--green)"')}<span class="sr">Search</span>
        <input id="aq" type="search" value="${A.q}" placeholder="Search ${T[1]}" autocomplete="off" enterkeyhint="search"></label>` : ""}
      <div class="rail achips" role="group" aria-label="Filters">${chip("low", "Lowest price")}${chip("under", "Under " + FK.rs(T[3]))}${chip("open", "Open now")}</div>
      <div class="aisle">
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
    if (!ref) { location.hash = "#/"; return; }
    var it = ref.item, shop = ref.shop, cur = S.basket[id] || {}, n = names(it, shop.kind), off = !it.in_stock || !shop.open;
    if (!S.ipick || S.ipick.id !== id) S.ipick = { id: id, cut: cur.cut || it.cuts[0] || "", q: cur.q || S.size[id] || defSize(it) };
    var pick = S.ipick, step = stepFor(it.unit), max = it.unit === "kg" ? 10 : 20, kg = it.unit === "kg";
    var weights = kg ? [0.25, 0.5, 1, 1.5] : [1, 2, 3, 4];
    if (weights.indexOf(pick.q) < 0) weights = weights.concat([pick.q]).sort(function (a, b) { return a - b; }).slice(-4);
    var cut = CUTOUT[it.img], back = backTo("#/aisle/" + shop.kind);
    FK.put($view, h`<div class="scroll" style="padding-bottom:calc(124px + var(--safe-b))">
        <div class="ihero">
          <svg class="bg" aria-hidden="true" viewBox="0 0 390 372" preserveAspectRatio="none"><path d="M0 0H390V318C390 340 372 356 350 356H286C246 356 238 334 195 334C152 334 142 372 100 372H40C18 372 0 356 0 334Z"/></svg>
          <span class="halo" aria-hidden="true"></span>
          <div class="itop"><a class="icon-btn" href="${back}" aria-label="Back">${icon("back", 22)}</a>
            <button class="icon-btn" data-act="share" data-id="${id}" aria-label="Share ${n.main}">${icon("share", 20)}</button></div>
          ${cut ? h`<span class="shade" aria-hidden="true"></span><img class="icut" src="${cut}" alt="${n.main}">`
            : h`<span class="iph">${it.img ? h`<img src="${it.img}" alt="${n.main}">` : icon(shop.kind, 96, ' stroke-width="1.2"')}</span>`}
        </div>
        <div class="ititle"><span class="stack" style="gap:0"><h1 class="${n.main.length > 10 ? "long" : ""}">${n.main}</h1>
            <span class="en">${seaOrMeat(shop.kind) ? FK.nonveg() : ""}${n.sub || FK.kindName[shop.kind]}</span></span>
          <span class="ip"><b>${FK.rs(it.price)}</b><small>${FK.per(it.unit).replace("/", "per ")}</small></span></div>
        <a class="ishop" href="#/shop/${shop.id}"><img src="${FK.shopPhoto[shop.kind]}" alt="">
          <span class="stack" style="flex:1;gap:6px"><b>${shop.name}</b><small>${shop.open ? "Open now" : "Closed now"} · ${shop.address || shop.area}</small></span>${icon("next", 20)}</a>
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
      location.hash = back;
    };
  }

  /* ---------- every shop, as a dark card ---------- */
  function shopx(s) {
    var words = s.name.replace(/\s*\(demo\)$/, "").split(" "), lead = words.slice(0, words.length > 2 ? 2 : 1), rest = words.slice(lead.length);
    var stock = s.items.filter(function (i) { return i.in_stock; });
    return h`<a class="tide night shopx${s.open ? "" : " off"}" href="#/shop/${s.id}" aria-label="${s.name}, ${s.open ? "open now" : "closed now"}">${FK.swell}<span class="in">
      <span class="kicker">${s.address || s.area}${s.demo ? " · demo" : ""}</span>
      <b class="nmx">${lead.join(" ")}${rest.length ? h`<i>${rest.join(" ")}</i>` : ""}</b>
      <span class="meta"><span>${icon("pin", 16, ' stroke-width="2.2"')}${s.area}</span><span>${icon("clock", 16, ' stroke-width="2.2"')}${s.open ? "Open now" : "Closed now"}</span><span>${icon("box", 16, ' stroke-width="2.2"')}${stock.length} ${stock.length === 1 ? "item" : "items"} today</span></span>
      ${stock.length ? h`<span class="its">${stock.slice(0, 3).map(function (it) {
        return h`<span><i>${it.img ? h`<img src="${it.img}" alt="">` : icon(s.kind, 22)}</i><span><b>${names(it, s.kind).main}</b><small>${FK.rs(it.price)}</small></span></span>`;
      })}</span>` : ""}
      <span class="ft"><small>${FK.kindName[s.kind]}${s.min_order ? " · min. order " + FK.rs(s.min_order) : ""}</small><span class="go">${icon("arrow", 24, ' stroke-width="2.3"')}</span></span>
    </span></a>`;
  }
  function shopList() {
    var q = S.sq.trim().toLowerCase();
    var list = S.cat.shops.filter(function (s) {
      return (S.skind === "all" || s.kind === S.skind) && (!q || (s.name + " " + s.area + " " + FK.kindName[s.kind]).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return (b.open ? 1 : 0) - (a.open ? 1 : 0); });
    return list.length ? list.map(shopx) : h`<div class="empty"><span class="ring">${icon("store", 30)}</span><b class="h3">No shops match</b><span class="t13 muted">Try another word or kind.</span></div>`;
  }
  function shopsScreen() {
    $tabs.hidden = true;
    var open = S.cat.shops.filter(function (s) { return s.open; }).length;
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="${backTo("#/")}" aria-label="Back">${icon("back", 22)}</a>
        <h1><i>Shops</i> near you<small>${open} of ${S.cat.shops.length} open now</small></h1></div>
      <div class="scroll" style="padding-bottom:calc(124px + var(--safe-b))">
        <label class="srch lime" style="margin-top:2px">${icon("search", 21, ' stroke-width="2.2"')}<span class="sr">Search shops</span>
          <input id="sq" type="search" value="${S.sq}" placeholder="Search shops near you" autocomplete="off" enterkeyhint="search"></label>
        <div class="rail" role="group" aria-label="Show" style="padding-top:12px">${["all", "fish", "meat", "veg", "grocery"].map(function (k) {
          return h`<button class="chip" data-act="skind" data-k="${k}" aria-pressed="${S.skind === k}">${k === "all" ? "All" : FK.kindShort[k]}</button>`;
        })}</div>
        <div id="shoplist">${shopList()}</div>
      </div>`);
    var input = document.getElementById("sq");
    input.oninput = function () { S.sq = input.value; FK.put(document.getElementById("shoplist"), shopList()); };
    floatBar();
  }

  /* ---------- basket and checkout ---------- */
  function route(B) {
    var stops = B.groups.map(function (g) { return h`<span class="rs"><span class="face"><img src="${FK.kindPhoto[g.shop.kind]}" alt=""></span><b>${g.shop.name.replace(/\s*\(demo\)$/, "").split(" ").slice(0, 2).join(" ")}</b></span><i class="rl" aria-hidden="true"></i>`; });
    return h`<section class="card mint routec" aria-label="${B.groups.length} ${B.groups.length === 1 ? "shop" : "shops"}, one delivery">
      <div class="rr">${stops}<span class="rs"><span class="face home">${icon("home", 22, ' stroke-width="2.1"')}</span><b>You</b></span></div>
      <p>${icon("bike", 15, ' stroke-width="2"')}${B.groups.length > 1 ? "One rider collects from every shop" : "One rider brings it to your door"}</p></section>`;
  }
  function meter(B) {
    var gap = B.freeOver - B.subtotal, pct = Math.max(3, Math.min(100, Math.round(B.subtotal / B.freeOver * 100)));
    var wave = "M4 18C30 4 54 4 80 18S130 32 160 18 214 4 242 18 292 32 318 18";
    return h`<section class="card lime" aria-label="Free delivery">
      <div class="between" style="align-items:baseline"><b class="t14" style="font-weight:800">${gap > 0 ? FK.rs(gap) + " more and delivery is free" : "Delivery is free"}</b><span class="mono" style="font-size:11px">${Math.min(B.subtotal, B.freeOver)} / ${B.freeOver}</span></div>
      <svg role="img" aria-label="${pct}% of the way to free delivery" viewBox="0 0 322 30" preserveAspectRatio="none" style="display:block;width:100%;height:30px;margin-top:8px">
        <path d="${wave}" pathLength="100" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
        <path d="${wave}" pathLength="100" fill="none" stroke="#0F2319" stroke-width="8" stroke-linecap="round" stroke-dasharray="${pct} 100" vector-effect="non-scaling-stroke"/></svg></section>`;
  }
  function basket() {
    $tabs.hidden = true;
    var B = basketLines();
    if (!B.count) {
      FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/" aria-label="Back">${icon("back", 22)}</a><h1><i>Your</i> basket</h1></div>
        <div class="scroll"><div class="empty"><span class="ring">${icon("bag", 30)}</span><b class="h2">Your basket is empty</b>
        <span class="t13 muted">Add fish, meat or vegetables from shops near you.</span><a class="btn sm dark" href="#/">See shops</a></div></div>`);
      floatBar();
      return;
    }
    var closed = B.groups.filter(function (g) { return !g.shop.open; });
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="${/checkout/.test(backTo("")) ? "#/" : backTo("#/")}" aria-label="Back">${icon("back", 22)}</a>
      <h1><i>Your</i> basket<small>${B.count} ${B.count === 1 ? "item" : "items"} from ${B.groups.length} ${B.groups.length === 1 ? "shop" : "shops"} · one delivery</small></h1></div>
      <div class="scroll" style="padding-bottom:calc(130px + var(--safe-b))">
        ${route(B)}
        ${B.groups.map(function (g) {
          return h`<section class="card" style="padding:6px 16px 0" aria-label="${g.shop.name}">
            <div class="between" style="padding:12px 0 4px"><span class="stack" style="gap:6px"><b class="h2" style="font-size:18px">${g.shop.name}</b><span class="t12" style="color:var(--green);font-weight:700">${FK.kindName[g.shop.kind]}</span></span><span class="price">${FK.rs(g.subtotal)}</span></div>
            ${g.shop.open ? "" : h`<div class="note r" style="margin:8px 0">${icon("alert", 18)}<span>Closed now. Remove these items to order the rest.</span></div>`}
            ${g.lines.map(function (l) { return itemRow(l.item, g.shop, false); })}
            ${g.shop.min_order && g.subtotal < g.shop.min_order ? h`<div class="note a" style="margin:4px 0 8px">Add ${FK.rs(g.shop.min_order - g.subtotal)} more from this shop (min. order ${FK.rs(g.shop.min_order)}).</div>` : ""}
            <a class="link" href="#/shop/${g.shop.id}" style="justify-content:center;width:100%;min-height:52px;border-top:1px dashed #C6D3C9">${icon("plus", 16, ' stroke-width="2.6"')}Add more from ${g.shop.name.replace(/\s*\(demo\)$/, "")}</a>
          </section>`;
        })}
        ${meter(B)}
        <section class="card tile" aria-label="Bill" style="display:flex;flex-direction:column;gap:13px;padding:20px 18px">
          <div class="sum"><span>Items</span><span>${FK.rs(B.subtotal)}</span></div>
          <div class="sum"><span>Delivery${B.groups.length > 1 ? " from " + B.groups.length + " shops" : ""}</span><span>${B.fee ? FK.rs(B.fee) : "Free"}</span></div>
          <div class="dash"></div>
          <div class="sum total"><span>About</span><span>${FK.rs(B.total)}</span></div>
          <span class="hint">The final amount follows what each shop weighs and packs. The rider tells you before you pay.</span>
        </section>
      </div>
      <div class="dock tide night" style="--at:122px"><i class="swell" aria-hidden="true"></i><div class="in">
        <span class="stack" style="gap:6px"><b>${FK.rs(B.total)}</b><small>about, pay at your door</small></span>
        <button class="btn lime split" data-act="checkout" style="width:auto;height:58px;padding:0 22px" ${closed.length ? FK.raw("disabled") : ""}><span>Continue</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>`);
    floatBar();
  }

  function checkout() {
    $tabs.hidden = true;
    var B = basketLines();
    if (!B.count) { location.hash = "#/basket"; return; }
    var p = S.profile;
    if (!S.cat.upi) p.pay = "cash";
    var pay = p.pay || "cash";
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/basket" aria-label="Back to basket">${icon("back", 22)}</a><h1><i>Almost</i> there<small>Pay the rider when it arrives</small></h1></div>
      <form class="scroll" id="co" novalidate style="padding-bottom:calc(130px + var(--safe-b))">
        <section class="card">
          <div class="between"><b class="h2" style="font-size:18px">Deliver to</b><button type="button" class="chip" data-act="area">${icon("pin", 15, ' style="color:var(--green)"')}${S.area}${icon("down", 15)}</button></div>
          <label class="field" style="margin-top:16px">House or flat, street and a landmark<textarea class="input" name="address" rows="3" maxlength="240" required placeholder="Flat 4B, Sea Breeze Apartments, Pipeline Road, near the water tank">${p.address || ""}</textarea></label>
          <label class="field">Your name<input class="input" name="name" maxlength="60" autocomplete="name" value="${p.name || ""}"></label>
          <label class="field">Mobile number<input class="input" name="phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" required placeholder="10-digit number" value="${p.phone || ""}"></label>
          <label class="field">Note for the shops and the rider (optional)<input class="input" name="notes" maxlength="200" placeholder="For example, call when you arrive" value="${p.notes || ""}"></label>
        </section>
        <div class="sechead"><h2 id="pay-l"><i>Pay at</i> your door</h2></div>
        <div class="seg" role="radiogroup" aria-labelledby="pay-l" style="margin:0 16px">
          <button type="button" role="radio" aria-checked="${pay === "cash"}" data-pay="cash">${icon("cash", 19)}Cash</button>
          ${S.cat.upi ? h`<button type="button" role="radio" aria-checked="${pay === "upi"}" data-pay="upi">${icon("qr", 19)}UPI</button>` : ""}
        </div>
        <p class="hint pad" style="margin:10px 4px 0">${S.cat.upi ? "For UPI, the rider shows a QR with the exact amount." : "Pay the rider in cash."} Pay only the amount shown in the app.</p>
        <section class="card tile" style="display:flex;flex-direction:column;gap:12px;padding:18px">
          ${B.groups.map(function (g) { return h`<div class="sum"><span>${g.shop.name}</span><span>${FK.rs(g.subtotal)}</span></div>`; })}
          <div class="sum"><span>Delivery</span><span>${B.fee ? FK.rs(B.fee) : "Free"}</span></div>
          <div class="dash"></div><div class="sum total"><span>About</span><span>${FK.rs(B.total)}</span></div>
        </section>
        <label class="check card" style="padding:16px 18px"><input type="checkbox" name="consent" ${p.consent ? FK.raw("checked") : ""}><span>The shops, the rider and FrescoKart may call or message me about this order.</span></label>
        <p id="co-err" class="err pad" role="alert" style="margin:12px 4px 0"></p>
      </form>
      <div class="dock tide night" style="--at:122px"><i class="swell" aria-hidden="true"></i><div class="in">
        <span class="stack" style="gap:6px"><b>${FK.rs(B.total)}</b><small>${pay === "upi" ? "by UPI at the door" : "in cash at the door"}</small></span>
        <button class="btn lime split" data-act="place" style="width:auto;height:58px;padding:0 22px"><span class="lbl">${S.placing ? "Placing…" : "Place order"}</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>`);
    $view.querySelectorAll("[data-pay]").forEach(function (b) {
      b.onclick = function () {
        S.profile.pay = b.dataset.pay;
        $view.querySelectorAll("[data-pay]").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
        var small = $view.querySelector(".dock small");
        if (small) small.textContent = b.dataset.pay === "upi" ? "by UPI at the door" : "in cash at the door";
      };
    });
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

  function place() {
    if (S.placing) return;
    var v = formValues(), err = document.getElementById("co-err");
    if (!v) return;
    var d = v.d, f = { phone: v.el("phone"), address: v.el("address") };
    var pay = S.profile.pay || "cash";
    S.profile = Object.assign({}, S.profile, d, { pay: pay });
    FK.save("fkm-profile", S.profile);
    var digits = d.phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    f.phone.classList.toggle("bad", !/^[6-9]\d{9}$/.test(digits));
    f.address.classList.toggle("bad", d.address.length < 6);
    if (d.address.length < 6) { err.textContent = "Add your house or flat number and street."; f.address.focus(); return; }
    if (!/^[6-9]\d{9}$/.test(digits)) { err.textContent = "Enter a 10-digit mobile number."; f.phone.focus(); return; }
    if (!d.consent) { err.textContent = "Tick the box so the shop and the rider can reach you."; return; }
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
          if (res.data && ["closed", "stock", "items"].indexOf(res.data.error) >= 0) loadCatalog();
          return;
        }
        var o = res.data, B = basketLines();
        S.orders.unshift({ id: o.id, t: o.token, ref: o.ref, code: o.code, at: new Date().toISOString(), total: B.total, status: "placed",
          shops: B.groups.map(function (g) { return g.shop.name; }), items: remember });
        S.orders = S.orders.slice(0, 30);
        FK.save("fkm-orders", S.orders);
        S.basket = {}; saveBasket();
        location.hash = "#/order/" + o.id;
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
      var name = s.name.replace(/\s*\(demo\)$/, "");
      if (s.status === "rejected") out.push(step("bad", name + " could not take it", s.reject_reason || "You are not charged for these items.", ""));
      else if (s.status === "cancelled") out.push(step("next", name, "Cancelled", ""));
      else if (s.status === "ready" || s.status === "picked") out.push(step("done", name + " packed your order", "Weighed and sealed", FK.clock(s.ready_at)));
      else if (s.status === "accepted") out.push(step("now", name + " is packing", "Ready by about " + FK.clock(FK.addMins(s.accepted_at, s.ready_mins || 15)), ""));
      else out.push(step(o.status === "cancelled" ? "next" : "now", name + " is confirming", "", ""));
    });
    var rider = o.rider ? o.rider.name.replace(/\s*\(demo\)$/, "") : "A rider";
    if (o.status === "picked") out.push(step("now", rider + " is riding to you", "Every bag picked up", ""));
    else if (o.status === "delivered") out.push(step("done", rider + " picked everything up", "", ""));
    else out.push(step("next", o.rider ? rider + " collects from the shops" : "A rider collects from the shops", "", ""));
    out.push(step(o.status === "delivered" ? "done" : "next", "At your door", o.status === "delivered" ? (o.pay_mode === "upi" ? "Paid by UPI" : "Paid in cash") : "Pay and share your code", o.status === "delivered" ? FK.clock(o.delivered_at) : ""));
    return h`<ol class="tl">${out}</ol>`;
  }

  function orderScreen(id) {
    $tabs.hidden = true;
    var mine = S.orders.filter(function (o) { return o.id === id; })[0];
    if (!mine) { location.hash = "#/orders"; return; }
    function draw(o) {
      var head = HEAD[o.status] || HEAD.placed;
      var live = ["delivered", "cancelled"].indexOf(o.status) < 0;
      FK.put($view, h`<div class="scroll" style="padding-bottom:28px">
        <header class="mhead" style="padding:calc(12px + var(--safe-t)) 16px 26px;border-radius:0 0 34px 34px;${o.status === "cancelled" ? "background:var(--tile)" : ""}">
          <div class="between"><a class="icon-btn" href="#/orders" aria-label="Back">${icon("back", 22)}</a>
            ${live ? h`<button class="icon-btn" data-act="refresh" aria-label="Refresh">${icon("refresh", 20)}</button>` : ""}</div>
          <div class="between" style="align-items:flex-end;margin-top:18px;padding:0 4px">
            <h1 class="ttl xl"><i>${head[0]}</i>${head[1]}</h1>
            <span class="stack" style="align-items:flex-end;gap:6px;padding-bottom:4px"><span class="mono" style="font-size:11px">${o.ref}</span><span class="t12 b" style="color:var(--green)">${FK.clock(o.created_at)}</span></span></div>
          <p class="sub" style="margin:10px 4px 0;font-size:13.5px">${o.status === "cancelled" ? o.cancel_reason : head[2]}</p>
        </header>
        ${live && o.status !== "placed" ? h`<section class="card dark" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 16px 16px 20px;margin-top:16px">
          <span class="stack" style="gap:7px"><b class="h3">Your door code</b><span class="t12" style="color:var(--on-dark)">Tell it to the rider when<br>the bag is in your hand</span></span>
          <span class="digits" aria-label="${o.code.split("").join(" ")}">${o.code.split("").map(function (d) { return h`<span>${d}</span>`; })}</span></section>` : ""}
        ${o.rider && live ? h`<section class="card" style="display:flex;align-items:center;gap:12px;padding:12px">
          <span class="face" style="display:flex;align-items:center;justify-content:center;background:var(--mint);color:var(--green)">${icon("bike", 26)}</span>
          <span class="stack" style="flex:1;gap:5px"><b class="h2" style="font-size:17px">${o.rider.name.replace(/\s*\(demo\)$/, "")}</b><span class="t12 muted">${o.status === "picked" ? "Riding to you now" : "Collecting from the shops"}</span></span>
          <a class="add" href="${FK.tel(o.rider.phone)}" aria-label="Call ${o.rider.name}" style="width:50px;height:50px;border-radius:50%">${icon("phone", 21)}</a></section>` : ""}
        ${o.can_cancel ? h`<section class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px"><span class="stack"><b class="h3">Changed your mind?</b><span class="t12 muted">Free until a shop starts on it</span></span><button class="btn sm red" data-act="cancel">Cancel</button></section>` : ""}
        <div style="padding:20px 20px 0">${timeline(o)}</div>
        ${o.shops.map(function (s) {
          var pill = SHOP_PILL[s.status] || ["", "n"];
          return h`<section class="card" style="padding:6px 16px 8px">
            <div class="between" style="padding:10px 0 6px"><b class="h2" style="font-size:17px">${s.name}</b><span class="pill ${pill[1]}">${pill[0]}</span></div>
            ${s.items.map(function (l) {
              var packed = l.packed != null && !l.out, changed = packed && Math.abs(l.packed - l.qty) > 0.001;
              return h`<div class="between" style="min-height:48px;border-top:1px solid var(--line);${l.out || s.status === "rejected" ? "color:var(--muted)" : ""}">
                <span class="stack"><span class="t14" style="font-weight:700;${l.out ? "text-decoration:line-through" : ""}">${l.name}</span>
                <span class="t12 muted">${FK.qty(l.unit, l.qty)}${l.cut ? " · " + l.cut : ""}${changed ? " · packed " + FK.qty(l.unit, l.packed) : ""}${l.out ? " · out of stock, not charged" : ""}</span></span>
                <span class="t14" style="font-weight:800">${l.out || s.status === "rejected" ? "₹0" : FK.rs(packed ? l.price * l.packed : l.line)}</span></div>`;
            })}</section>`;
        })}
        ${o.status !== "cancelled" ? h`<section class="card tile" style="display:flex;flex-direction:column;gap:12px;padding:18px">
          <div class="sum"><span>Items</span><span>${FK.rs(o.subtotal)}</span></div>
          <div class="sum"><span>Delivery</span><span>${o.delivery_fee ? FK.rs(o.delivery_fee) : "Free"}</span></div>
          <div class="dash"></div>
          <div class="sum total"><span>${o.status === "delivered" ? (o.pay_mode === "upi" ? "Paid by UPI" : "Paid in cash") : o.pay_mode === "upi" ? "Pay by UPI at the door" : "Pay the rider in cash"}</span><span>${FK.rs(o.total)}</span></div>
          ${o.status !== "delivered" && o.shops.some(function (s) { return s.packed_total == null && s.status !== "rejected"; }) ? h`<span class="hint">This changes if a shop packs a little more or less. It is final once every shop has packed.</span>` : ""}
        </section>` : ""}
        <p class="t12 muted pad" style="margin:16px 4px 0">Need help? Call FrescoKart on WhatsApp +91 81578 63503.</p>
      </div>`);
    }
    function fetchIt() {
      return FK.api("/api/m/order?id=" + id + "&t=" + encodeURIComponent(mine.t)).then(function (res) {
        if (location.hash !== "#/order/" + id) return;
        if (!res.ok) { if (!$view.innerHTML) FK.put($view, h`<div class="empty"><b class="h3">Could not load this order</b><button class="btn sm dark" data-act="refresh">Try again</button></div>`); return; }
        var o = res.data.order, sc = $view.querySelector(".scroll"), y = sc ? sc.scrollTop : 0;
        mine.status = o.status; mine.total = o.total;
        FK.save("fkm-orders", S.orders);
        draw(o);
        var now = $view.querySelector(".scroll");
        if (now) now.scrollTop = y;  // a refresh keeps your place
        clearTimeout(pollTimer);
        if (["delivered", "cancelled"].indexOf(o.status) < 0) pollTimer = setTimeout(fetchIt, 8000);
      });
    }
    FK.put($view, h`<div class="scroll"><header class="mhead" style="height:200px;border-radius:0 0 34px 34px"></header><div class="pad" style="padding-top:20px"><div class="shim" style="height:120px;border-radius:28px"></div></div></div>`);
    S.refresh = fetchIt;
    fetchIt();
    floatBar();
  }

  function ordersScreen() {
    tabs("orders");
    FK.put($view, h`<div class="bar"><h1 class="lead"><i>Your</i> orders</h1></div><div class="scroll under">
      ${FK.install.card({ key: "fkm-install", icon: "/app/icon-192.png", title: "Follow orders in one tap", text: "Add FrescoKart to your home screen.", days: 14 })}
      ${S.orders.length ? S.orders.map(function (o) {
        var tone = o.status === "delivered" ? "g" : o.status === "cancelled" ? "n" : "l";
        var label = { placed: "Confirming", accepted: "Packing", ready: "Packed", picked: "On the way", delivered: "Delivered", cancelled: "Cancelled" }[o.status] || o.status;
        return h`<section class="card" style="padding:0">
          <a href="#/order/${o.id}" style="display:block;padding:16px 18px">
            <div class="between" style="align-items:flex-start"><b class="h2" style="font-size:17px">${o.shops.join(" and ")}</b><span class="pill ${tone}">${label}</span></div>
            <div class="between t12 muted" style="margin-top:8px"><span>${o.ref} · ${new Date(o.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${FK.clock(o.at)}</span><span class="price" style="color:var(--ink)">${FK.rs(o.total)}</span></div></a>
          ${o.items && o.items.length && S.cat ? h`<button class="link" data-act="reorder" data-id="${o.id}" style="justify-content:center;width:100%;min-height:50px;border-top:1px solid var(--line)">${icon("refresh", 16)}Order again</button>` : ""}
        </section>`;
      }) : h`<div class="empty"><span class="ring">${icon("receipt", 30)}</span><b class="h2">No orders yet</b><span class="t13 muted">Orders you place on this phone show here.</span><a class="btn sm dark" href="#/">See shops</a></div>`}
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
    var t = e.target.closest("[data-act]");
    if (!t) return;
    var act = t.dataset.act, id = Number(t.dataset.id);
    if (act === "install") { FK.install.run("FrescoKart", "/app/icon-192.png"); return; }
    if (act === "install-later") { FK.install.later(t.dataset.key, Number(t.dataset.days) || 14); render(); return; }
    if (act === "add") {  // a size picked on an aisle card adds at once; a cut, or a weight not picked yet, asks first
      var ref = byId[id], q = Number(t.dataset.q) || 0;
      if (!ref) return;
      if (ref.item.cuts.length || (ref.item.unit === "kg" && !q)) addSheet(id, q);
      else { setQty(id, q || 1); delete S.size[id]; keepPlace(render); FK.toast(names(ref.item, ref.shop.kind).main + " added"); }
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
    else if (act === "kind") { S.kind = t.dataset.k; keepPlace(render); }
    else if (act === "dish") { S.q = t.dataset.q; render(); }
    else if (act === "clear") { S.q = ""; render(); }
    else if (act === "jump") {
      var sec = document.getElementById("sec-" + t.dataset.sec);
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      $view.querySelectorAll("[data-act=jump]").forEach(function (c) { c.setAttribute("aria-pressed", String(c === t)); });
    }
    else if (act === "reorder") reorder(id);
    else if (act === "area") areaSheet();
    else if (act === "checkout") location.hash = "#/checkout";
    else if (act === "place") place();
    else if (act === "reload") { loadCatalog().then(render); }
    else if (act === "refresh" && S.refresh) S.refresh();
    else if (act === "cancel") {
      var oid = Number(location.hash.split("/")[2]), mine = S.orders.filter(function (o) { return o.id === oid; })[0];
      if (!mine || !confirm("Cancel this order?")) return;
      FK.api("/api/m/order-cancel", { body: { id: oid, t: mine.t } }).then(function (res) {
        FK.toast(res.ok ? "Order cancelled" : FK.msg(res), !res.ok);
        if (S.refresh) S.refresh();
      });
    }
  });

  /* redraw the same screen without jumping to the top */
  function keepPlace(draw) {
    var at = location.hash, old = $view.querySelector(".scroll"), y = old ? old.scrollTop : 0;
    draw();
    var now = $view.querySelector(".scroll");
    if (now && location.hash === at) now.scrollTop = y;
  }
  function render() {
    clearTimeout(pollTimer);
    S.refresh = null;
    FK.closeSheet();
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
    if (trail.length > 1 && trail[trail.length - 2] === now) trail.pop();  // went back
    else if (trail[trail.length - 1] !== now) trail.push(now);
    if (trail.length > 30) trail.shift();
    if (!/^#\/item\//.test(now)) S.ipick = null;
    render();
    var sc = $view.querySelector(".scroll");
    if (sc) sc.scrollTop = 0;
  });
  FK.watchNet();
  FK.registerSW("/app/sw.js", "/app/");
  FK.install.onChange = function () { var a = document.activeElement; if (!/checkout/.test(location.hash) && !(a && a.tagName === "INPUT")) keepPlace(render); };
  render();
  loadCatalog().then(render);
  setInterval(function () { if (!/order\/|checkout/.test(location.hash) && document.visibilityState === "visible") loadCatalog().then(function () { if (!document.activeElement || document.activeElement.tagName !== "INPUT") keepPlace(render); }); }, 60000);
})();
