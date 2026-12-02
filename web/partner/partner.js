/* FrescoKart Partner: the shop's app for the pilot. Log in with the shop's number and PIN, keep the shop open,
   accept orders when they ring, pack and weigh, set today's prices and see every rupee. Talks to /api/m/login and
   /api/m/shop/*. Look: web/ui/fk.css ("Fresh look"). */
(function () {
  "use strict";
  var h = FK.html, icon = FK.icon;
  var $view = document.getElementById("view"), $tabs = document.getElementById("tabs"), $layer = document.getElementById("layer");
  var READY = [10, 15, 20, 30];
  var REASONS = ["An item is out of stock", "Too busy right now", "Closing soon"];

  var S = {
    token: FK.load("fkp-token", ""), shop: null, orders: [], open: false, items: null, edits: {}, money: null, meAt: 0,
    tab: "orders", sub: "new", seen: FK.load("fkp-seen", []), ready: 15, alarmFor: null, pack: {}, loaded: false, busy: false
  };
  var pollTimer = null;

  function api(path, body) {
    return FK.api(path, { body: body, auth: S.token }).then(function (res) {
      if (res.status === 401 && S.token) { logout("Please log in again."); }
      return res;
    });
  }
  function logout(msg) {
    S.token = ""; FK.drop("fkp-token"); S.shop = null; S.orders = []; S.items = null; S.money = null;
    clearTimeout(pollTimer); FK.ring(false); FK.keepAwake(false); $layer.innerHTML = "";
    render();
    if (msg) FK.toast(msg, true);
  }
  function plain(name) { return String(name || "").replace(/\s*\(demo\)$/, ""); }
  function short(ref) { return String(ref || "").replace(/^FM-/, ""); }

  /* ---------- polling ---------- */
  function poll() {
    clearTimeout(pollTimer);
    if (!S.token) return;
    api("/api/m/shop/orders").then(function (res) {
      if (res.ok) {
        S.orders = res.data.orders; S.open = res.data.open; S.loaded = true;
        if (S.tab === "orders" && !onPack()) keepPlace(render); else if (!onPack()) drawTabs();
        alarm();
        if (Date.now() - S.meAt > 60000) loadMe().then(function () { if (S.tab === "orders" && !onPack()) keepPlace(render); });
      }
      pollTimer = setTimeout(poll, document.visibilityState === "visible" ? 8000 : 15000);
    });
  }
  function loadMe() { return api("/api/m/shop/me").then(function (res) { if (res.ok) { S.shop = res.data.shop; S.open = S.shop.open; S.meAt = Date.now(); } }); }
  function onPack() { return /^#\/pack\//.test(location.hash); }
  function count(st) { return S.orders.filter(function (o) { return o.status === st; }).length; }
  function keepPlace(draw) {  // redraw without jumping to the top
    var at = location.hash, old = $view.querySelector(".scroll"), y = old ? old.scrollTop : 0;
    draw();
    var now = $view.querySelector(".scroll");
    if (now && location.hash === at) now.scrollTop = y;
  }

  /* ---------- ring + full-screen alert for new orders ---------- */
  function alarm() {
    var fresh = S.orders.filter(function (o) { return o.status === "new" && S.seen.indexOf(o.order_id) < 0; });
    if (!fresh.length) { if (S.alarmFor) { S.alarmFor = null; $layer.innerHTML = ""; } FK.ring(false); return; }
    var o = fresh[fresh.length - 1];
    FK.ring(true);
    if (S.alarmFor === o.order_id) return;
    S.alarmFor = o.order_id;
    drawAlarm(o);
  }
  function line(i, bg) {
    return h`<div class="between" style="gap:12px;min-height:60px;padding:6px 0">
      <span style="display:flex;align-items:center;gap:12px;min-width:0">${FK.thumb(i, S.shop && S.shop.kind, "sm")}<span class="stack"><b class="h3">${i.name}</b><span class="t12 muted">${i.cut || ""}</span></span></span>
      <b style="flex:0 0 auto;font:800 22px/1 var(--display);letter-spacing:-.02em">${FK.qty(i.unit, i.qty)}</b></div>`;
  }
  function drawAlarm(o) {
    FK.put($layer, h`<div class="alarm" role="alertdialog" aria-modal="true" aria-labelledby="al-h">
      <span class="wave"></span><span class="wave" style="animation-delay:.65s"></span><span class="wave" style="animation-delay:1.3s"></span>
      <div class="between" style="position:relative;padding:calc(14px + var(--safe-t)) 16px 0 20px"><span class="kicker">${S.shop ? plain(S.shop.name) + " · " : ""}${o.ref}</span>
        <button class="btn xs" data-act="quiet" style="background:#fff">${icon("sound", 16)}Quiet</button></div>
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;padding-top:42px;text-align:center">
        <span class="bell">${icon("bell", 42)}</span>
        <h1 id="al-h" class="ttl xl" style="margin-top:30px"><i>You have a</i>new order</h1>
        <div class="t14" style="margin-top:10px;font-weight:700">${FK.rs(o.subtotal)} · ${o.items.length} ${o.items.length === 1 ? "item" : "items"} · to ${o.area}</div>
      </div>
      <div style="position:relative;margin:18px 16px 0;padding:6px 16px;border-radius:30px;background:#fff">${o.items.map(function (i, n) { return h`${n ? FK.raw('<div style="height:1px;background:var(--line)"></div>') : ""}${line(i)}`; })}</div>
      <div style="position:relative;margin:18px 16px 0"><div class="t14" id="al-r" style="font-weight:800;padding-left:4px">When will it be packed?</div>
        <div class="grid4" role="radiogroup" aria-labelledby="al-r" style="margin-top:10px">${READY.map(function (m) { return h`<button class="opt" role="radio" aria-checked="${S.ready === m}" data-act="alarm-ready" data-m="${m}">${m}<small>MIN</small></button>`; })}</div>
        <p class="t13" style="display:flex;align-items:center;gap:8px;margin:12px 0 0 4px;font-weight:600;color:var(--green-ink)">${icon("bike", 17)}The rider is sent to arrive just as you finish.</p></div>
      <div style="position:relative;margin-top:auto;padding:16px 16px calc(10px + var(--safe-b))">
        ${FK.slide("Accept, ready in " + S.ready, "alarm-accept", 'data-id="' + o.order_id + '"')}
        <button class="btn" data-act="alarm-look" data-id="${o.order_id}" style="height:48px;margin-top:4px;font-size:14px">See it, decide later</button>
      </div></div>`);
  }
  function ack(id) { if (S.seen.indexOf(id) < 0) S.seen.push(id); S.seen = S.seen.slice(-200); FK.save("fkp-seen", S.seen); }

  /* ---------- actions ---------- */
  function act(body, okMsg) {
    if (S.busy) return Promise.resolve(false);
    S.busy = true;
    return api("/api/m/shop/order", body).then(function (res) {
      S.busy = false;
      if (!res.ok) { FK.toast(FK.msg(res), true); return false; }
      if (okMsg) FK.toast(okMsg);
      return true;
    });
  }
  function accept(id) {
    ack(id); S.alarmFor = null; $layer.innerHTML = ""; FK.ring(false);
    act({ order_id: id, action: "accept", ready_mins: S.ready }, "Accepted. Ready in " + S.ready + " min.").then(function () { S.sub = "packing"; poll(); });
  }
  function acceptSheet(id) {
    FK.sheet(h`<h2 class="ttl" id="rs-l"><i>When will it be</i> packed?</h2><p class="sub" style="margin:8px 0 14px">The rider is sent to arrive just then.</p>
      <div class="grid4" role="radiogroup" aria-labelledby="rs-l">${READY.map(function (m) { return h`<button class="tile-opt" role="radio" aria-checked="${S.ready === m}" data-m="${m}" style="flex-direction:column;gap:3px;height:62px"><b style="font:800 20px/1 var(--display)">${m}</b><small class="mono" style="font-size:9.5px">MIN</small></button>`; })}</div>
      <button class="btn dark split" data-ok style="margin-top:18px"><span>Accept, ready in ${S.ready} min</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>`);
    $layer.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { S.ready = Number(b.dataset.m); acceptSheet(id); }; });
    $layer.querySelector("[data-ok]").onclick = function () { FK.closeSheet(); accept(id); };
  }
  function rejectSheet(id) {
    var pick = 0;
    function draw() {
      FK.sheet(h`<h2 class="ttl" id="rj-l"><i>Why can’t you</i> take it?</h2><p class="sub" style="margin:8px 0 14px">The customer sees this, and gets everything else from the other shops.</p>
        <div role="radiogroup" aria-labelledby="rj-l" style="display:flex;flex-direction:column;gap:8px">${REASONS.map(function (r, i) { return h`<button class="tile-opt" role="radio" aria-checked="${pick === i}" data-i="${i}" style="justify-content:flex-start;padding:0 18px">${r}</button>`; })}</div>
        <button class="btn red" data-ok style="margin-top:18px">Turn down this order</button>`);
      $layer.querySelectorAll("[data-i]").forEach(function (b) { b.onclick = function () { pick = Number(b.dataset.i); draw(); }; });
      $layer.querySelector("[data-ok]").onclick = function () { FK.closeSheet(); ack(id); act({ order_id: id, action: "reject", reason: REASONS[pick] }, "Order turned down").then(poll); };
    }
    draw();
  }

  /* ---------- screens ---------- */
  function loginScreen() {
    $tabs.hidden = true;
    FK.put($view, h`<form class="login" id="lg" novalidate>
      <div class="top"><img src="/img/symbol-white.svg" alt="" width="46" height="44">
        <div class="kicker" style="margin-top:26px;color:var(--lime)">FRESCOKART PARTNER</div>
        <h1 class="ttl" style="margin-top:12px"><i>Orders from your area,</i>on this phone</h1>
        <p class="t14" style="margin:12px 0 0;font-weight:500;color:var(--on-dark)">Log in with the shop’s mobile number and the PIN FrescoKart gave you.</p></div>
      <div class="panel">
        <label class="field">Shop’s mobile number<input class="input" name="phone" type="tel" inputmode="numeric" autocomplete="username" maxlength="14" placeholder="10-digit number" required></label>
        <label class="field">PIN<input class="input" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" placeholder="4 to 6 digits" required></label>
        <p class="err" id="lg-err" role="alert" style="margin:10px 0 0"></p>
        <button class="btn dark split" style="margin-top:12px"><span>Log in</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>
        <p class="hint" style="margin:14px 0 0;text-align:center">New shop, or forgot the PIN? WhatsApp FrescoKart on +91 81578 63503.</p>
      </div></form>`);
    var f = document.getElementById("lg");
    f.onsubmit = function (e) {
      e.preventDefault();
      var phone = f.elements.namedItem("phone").value, pin = f.elements.namedItem("pin").value.trim(), err = document.getElementById("lg-err");
      FK.unlockAudio();
      FK.api("/api/m/login", { body: { role: "shop", phone: phone, pin: pin } }).then(function (res) {
        if (!res.ok) { err.textContent = FK.msg(res); return; }
        S.token = res.data.token; FK.save("fkp-token", S.token);
        S.loaded = false;
        FK.keepAwake(true);
        loadMe().then(function () { render(); poll(); });
      });
    };
  }

  function drawTabs() {
    var n = count("new");
    $tabs.hidden = false;
    FK.put($tabs, h`<div class="pillnav">
      <a href="#/" ${S.tab === "orders" ? FK.raw('aria-current="page"') : ""}>${icon("receipt", 21)}Orders${n ? h`<b class="badge">${n}</b>` : ""}</a>
      <a href="#/prices" ${S.tab === "prices" ? FK.raw('aria-current="page"') : ""}>${icon("tag", 21)}Prices</a>
      <a href="#/today" ${S.tab === "today" ? FK.raw('aria-current="page"') : ""}>${icon("cash", 21)}Money</a></div>`);
  }
  function openToggle() {
    return h`<button class="openx${S.open ? " on" : ""}" role="switch" aria-checked="${S.open}" data-act="open" aria-label="Shop open for orders">${S.open ? "Open" : "Closed"}<span aria-hidden="true"></span></button>`;
  }
  function header(light, bold, small) {
    return h`<div class="bar"><h1 class="lead"><i>${light}</i> ${bold}<small>${small || plain(S.shop ? S.shop.name : "")}</small></h1>${openToggle()}</div>`;
  }
  function soundStrip() {
    if (FK.audioReady()) return "";
    return h`<button class="note a" data-act="sound" style="width:calc(100% - 32px);text-align:left">${icon("sound", 20)}<span><b>Tap here to turn on the order ring.</b> Phones block sound until you tap once. Keep this app open, with the screen on.</span></button>`;
  }
  function left(o) {  // minutes left to pack, negative when late
    if (o.status !== "accepted" || !o.accepted_at) return null;
    return Math.round((new Date(FK.addMins(o.accepted_at, o.ready_mins || 15)) - Date.now()) / 60000);
  }

  function ordersScreen() {
    S.tab = "orders"; drawTabs();
    var lists = { new: [], packing: [], ready: [] };
    S.orders.forEach(function (o) {
      if (o.status === "new") lists.new.push(o);
      else if (o.status === "accepted") lists.packing.push(o);
      else if (o.status === "ready" || o.status === "picked" || o.status === "rejected" || o.status === "cancelled") lists.ready.push(o);
    });
    var list = lists[S.sub], t = S.shop ? S.shop.today : null;
    var counts = { new: lists.new.length, packing: lists.packing.length, ready: lists.ready.filter(function (o) { return o.status === "ready"; }).length };
    FK.put($view, h`<div class="scroll under">
      <header class="mhead" style="padding:calc(16px + var(--safe-t)) 16px 20px;border-radius:0 0 34px 34px">
        <div style="display:flex;align-items:center;gap:12px"><span class="thumb" style="width:52px;height:52px;border-radius:20px"><img src="${FK.shopPhoto[S.shop ? S.shop.kind : "fish"]}" alt="" style="mix-blend-mode:normal;filter:none"></span>
          <h1 style="flex:1;min-width:0;margin:0;display:flex;flex-direction:column;gap:5px"><span style="font:800 21px/1.1 var(--display);letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${plain(S.shop ? S.shop.name : "Your shop")}</span><span class="sub">${S.shop ? FK.kindName[S.shop.kind] + " · " + S.shop.area : ""}</span></h1>
          ${openToggle()}</div>
        <a href="#/today" style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:22px;padding:0 4px">
          <span class="stack" style="gap:8px"><span style="font:italic 300 19px/1 var(--body)">Today so far,</span><span style="font:800 46px/42px var(--display);letter-spacing:-.04em">${t ? FK.rs(t.sales) : "—"}</span></span>
          <span class="stack" style="align-items:flex-end;gap:8px;padding-bottom:4px"><b class="t13" style="font-weight:700">${t ? t.orders + (t.orders === 1 ? " order" : " orders") : ""}</b>
            <span class="pill" style="background:#fff;color:var(--green);height:30px;padding:0 8px 0 12px;border-radius:15px">Your share ${t ? FK.rs(t.payout) : ""}${icon("next", 15, ' stroke-width="2.4"')}</span></span></a>
      </header>
      ${S.open ? "" : h`<div class="note a">${icon("clock", 20)}<span>Your shop is closed, so customers cannot order. Turn it on when you are ready.</span></div>`}
      ${soundStrip()}
      ${FK.install.card({ key: "fkp-install", icon: "/partner/icon-192.png", title: "Install FrescoKart Partner", text: "Opens in one tap, stays logged in, and fills the screen, so new orders are hard to miss.", days: 1 })}
      <div class="seg" role="tablist" aria-label="Orders" style="margin:14px 16px 0">
        ${[["new", "New"], ["packing", "Packing"], ["ready", "Ready"]].map(function (x) {
          var on = S.sub === x[0];
          return h`<button role="tab" aria-selected="${on}" data-act="sub" data-s="${x[0]}">${x[1]}<span class="cnt${on && counts[x[0]] ? " on" : ""}">${counts[x[0]]}</span></button>`;
        })}
      </div>
      ${!S.loaded ? h`<div class="pad" style="margin-top:14px"><div class="shim" style="height:180px;border-radius:30px"></div></div>` : !list.length ? h`<div class="empty"><span class="ring">${icon(S.sub === "new" ? "bell" : "box", 28)}</span><b class="h2">${S.sub === "new" ? "No new orders" : S.sub === "packing" ? "Nothing to pack" : "Nothing yet today"}</b><span class="t13 muted">${S.sub === "new" ? "New orders ring here. Keep the app open." : ""}</span></div>`
        : list.map(function (o) { return orderCard(o); })}
    </div>`);
  }
  function ring(o) {
    var mins = o.ready_mins || 15, l = left(o), done = Math.max(0, Math.min(1, 1 - l / mins));
    var c = 182.2, late = l < 0;
    return h`<span role="img" aria-label="${late ? -l + " minutes late" : l + " minutes left"}" class="cring">
      <svg aria-hidden="true" width="66" height="66" viewBox="0 0 66 66"><circle cx="33" cy="33" r="29" fill="none" stroke="var(--tile)" stroke-width="7"/><circle cx="33" cy="33" r="29" fill="none" stroke="${late ? "var(--red)" : "var(--green)"}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(late ? c : c * (1 - done)).toFixed(1)} ${c}" transform="rotate(-90 33 33)"/></svg>
      <span><b style="${late ? "color:var(--red)" : ""}">${Math.abs(l)}</b><small>${late ? "LATE" : "MIN"}</small></span></span>`;
  }
  function orderCard(o) {
    var total = FK.rs(o.packed_total != null ? o.packed_total : o.subtotal);
    if (o.status === "new") {
      return h`<section class="tide lime rise" style="margin:14px 16px 0;--at:150px" aria-label="New order ${o.ref}">${FK.swell}
        <span class="kicker" style="position:absolute;right:20px;top:13px;display:flex;align-items:center;gap:7px"><i style="width:8px;height:8px;border-radius:50%;background:var(--orange)"></i>${S.seen.indexOf(o.order_id) < 0 ? "RINGING" : "WAITING"}</span>
        <div style="padding:10px 20px 10px">
          <div class="kicker">${o.ref}</div>
          <div class="between" style="align-items:baseline;margin-top:8px"><span class="big">${total}</span><span class="t12" style="font-weight:600">to ${o.area} · ${FK.clock(o.created_at)}</span></div>
          ${o.notes ? h`<p class="t12" style="margin:8px 0 0;font-weight:600">“${o.notes}”</p>` : ""}
          <div style="margin-top:6px">${o.items.map(function (i) { return line(i); })}</div></div>
        <div style="display:grid;grid-template-columns:108px minmax(0,1fr);gap:8px;padding:0 10px 10px">
          <button class="btn" data-act="reject" data-id="${o.order_id}" style="background:#fff;height:54px">Reject</button>
          <button class="btn dark split" data-act="accept" data-id="${o.order_id}" style="height:54px"><span>Accept</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div>
      </section>`;
    }
    if (o.status === "accepted") {
      return h`<section class="card" style="padding:16px" aria-label="Packing ${o.ref}">
        <div style="display:flex;align-items:center;gap:14px">${ring(o)}
          <span class="stack" style="flex:1;gap:6px"><span class="kicker muted">${o.ref} · PACKING</span>
            <b class="h3" style="font-size:15px">${o.items.map(function (i) { return i.name + " " + FK.qty(i.unit, i.qty); }).join(", ")}</b>
            <span class="t12 muted">${o.rider ? plain(o.rider) + " is coming" : "Finding a rider"} · ${total}</span></span></div>
        <a class="btn green" href="#/pack/${o.order_id}" style="margin-top:14px">${icon("scale", 20)}Pack and weigh</a></section>`;
    }
    var pill = o.status === "ready" ? h`<span class="pill d">PIN ${o.pin}</span>` : o.status === "picked" ? h`<span class="pill g">Picked up</span>` : o.status === "rejected" ? h`<span class="pill n">Turned down</span>` : h`<span class="pill r">Cancelled</span>`;
    return h`<section class="card ${o.status === "ready" ? "" : "tile"}" aria-label="${o.ref}">
      <div class="between"><span class="stack" style="gap:5px"><b class="h3">${o.ref} · ${total}</b><span class="t12 muted">${FK.clock(o.created_at)} · to ${o.area}</span></span>${pill}</div>
      <p class="t12 muted" style="margin:8px 0 0">${o.items.map(function (i) { return i.name + " " + (i.out ? "(not sent)" : FK.qty(i.unit, i.packed != null ? i.packed : i.qty)); }).join(" · ")}</p>
      ${o.status === "ready" ? h`<div class="note g" style="margin:12px 0 0">${icon("key", 18)}<span>${o.rider ? plain(o.rider) + " is coming. " : "Finding a rider. "}Hand it over only when the rider shows PIN <b>${o.pin}</b>.</span></div>` : ""}
    </section>`;
  }

  function packScreen(id) {
    S.tab = "orders"; drawTabs(); $tabs.hidden = true;
    var o = S.orders.filter(function (x) { return x.order_id === id; })[0];
    if (!o) { location.hash = "#/"; return; }
    var P = S.pack[id] || (S.pack[id] = {});
    o.items.forEach(function (i) { if (!P[i.id]) P[i.id] = { packed: i.packed != null ? i.packed : i.qty, out: i.out }; });
    var total = o.items.reduce(function (a, i) { return a + (P[i.id].out ? 0 : Math.round(i.price * (Number(P[i.id].packed) || 0))); }, 0);
    var todo = o.items.filter(function (i) { return !P[i.id].done && !P[i.id].out; }).length;
    var weighed = o.items.length - todo;
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/" aria-label="Back to orders">${icon("back", 22)}</a>
      <h1><i>Pack</i> ${short(o.ref)}<small>${o.items.length} ${o.items.length === 1 ? "item" : "items"} · to ${o.area}${o.rider ? " · " + plain(o.rider) + " is coming" : ""}</small></h1></div>
      <div class="scroll" style="padding-bottom:calc(130px + var(--safe-b))">
        <div class="note a" style="margin-top:6px">${icon("scale", 22)}<span><b>Weigh before cleaning.</b> Enter the weight from your scale. If you pack less, the customer pays less.</span></div>
        ${o.items.map(function (i) {
          var p = P[i.id], kg = i.unit === "kg";
          return h`<section class="card" style="padding:14px;${p.done ? "border:2px solid var(--green)" : ""}${p.out ? ";background:var(--tile);border-color:transparent" : ""}" aria-label="${i.name}">
            <div style="display:flex;align-items:center;gap:12px">${FK.thumb(i, S.shop && S.shop.kind)}
              <span class="stack" style="flex:1;gap:6px"><b class="h2" style="font-size:17px">${i.name}</b><span class="t12 muted">Ordered ${FK.qty(i.unit, i.qty)}${i.cut ? " · " + i.cut : ""} · ${FK.rs(i.price)}${FK.per(i.unit)}</span></span>
              <button class="tick${p.done ? " on" : ""}" role="checkbox" aria-checked="${!!p.done}" aria-label="${i.name} weighed and packed" data-act="done" data-i="${i.id}" ${p.out ? FK.raw("disabled") : ""}>${icon("check", 24, ' stroke-width="3"')}</button></div>
            ${p.out ? h`<div class="note r" style="margin:12px 0 0">${icon("alert", 18)}<span>Marked “can’t send”. The customer is not charged for it.</span></div>`
              : h`<div class="wbox">
                <button data-act="pk-dec" data-i="${i.id}" aria-label="${kg ? "50 grams" : "One"} less">${icon("minus", 22, ' stroke-width="2.6"')}</button>
                ${kg ? h`<label><span class="sr">Packed weight of ${i.name} in kg</span><input data-pk="${i.id}" inputmode="decimal" value="${Number(p.packed).toFixed(2)}"><small>kg</small></label>`
                  : h`<span class="wv">${p.packed}<small>${i.unit === "each" ? "" : i.unit}</small></span>`}
                <button data-act="pk-inc" data-i="${i.id}" aria-label="${kg ? "50 grams" : "One"} more">${icon("plus", 22, ' stroke-width="2.6"')}</button></div>`}
            <div class="between" style="margin-top:6px;padding:0 4px"><button class="link" data-act="out" data-i="${i.id}" style="color:${p.out ? "var(--green)" : "var(--orange)"}">${p.out ? "Undo, I can send it" : "Can’t send this"}</button>
              <span class="price">${p.out ? "₹0" : FK.rs(Math.round(i.price * (Number(p.packed) || 0)))}</span></div>
          </section>`;
        })}
        <div class="note g">${icon("box", 22)}<span>Seal each item in its own bag; fish and meat go in the ice bag. Write <b>${short(o.ref)}</b> on the bag, and hand it only to a rider who shows the pickup PIN.</span></div>
      </div>
      <div class="dock tide night" style="--at:126px">${FK.swell}<div class="in">
        <span class="stack" style="gap:6px"><b>${FK.rs(total)}</b><small>${todo ? weighed + " of " + o.items.length + " weighed" : "All weighed"}</small></span>
        <button class="btn lime split" data-act="ready" data-id="${id}" style="width:auto;height:58px;padding:0 22px" ${todo ? FK.raw("disabled") : ""}><span>Ready for pickup</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></div></div>`);
    $view.querySelectorAll("[data-pk]").forEach(function (inp) {
      inp.onchange = function () { P[Number(inp.dataset.pk)].packed = inp.value.replace(",", "."); keepPlace(function () { packScreen(id); }); };
    });
  }

  function pricesScreen() {
    S.tab = "prices"; drawTabs();
    if (!S.items) {
      FK.put($view, h`${header("Today’s", "prices")}<div class="scroll under"><div class="pad"><div class="shim" style="height:260px;border-radius:30px"></div></div></div>`);
      api("/api/m/shop/items").then(function (res) { if (res.ok) { S.items = res.data.items; if (S.tab === "prices") pricesScreen(); } });
      return;
    }
    var n = Object.keys(S.edits).length;
    FK.put($view, h`${header("Today’s", "prices", "Customers see a change as soon as you save")}<div class="scroll" style="padding-bottom:calc(${n ? 190 : 124}px + var(--safe-b))">
      <p class="sub pad" style="margin:2px 4px 0">Set prices each morning. Switch an item off when it sells out, and it disappears from the app.</p>
      ${S.items.map(function (it) {
        var e = S.edits[it.id] || {}, price = e.price != null ? e.price : it.price, stock = e.in_stock != null ? e.in_stock : it.in_stock;
        var num = Number(price), changed = e.price != null, warn = stock && num && (num >= it.price * 1.6 || num <= it.price * 0.5);
        return h`<section class="card" style="padding:14px;${stock ? "" : "background:var(--tile);border-color:transparent"}" aria-label="${it.name}">
          <div style="display:flex;align-items:center;gap:12px">${FK.thumb(Object.assign({}, it, { in_stock: stock }), S.shop && S.shop.kind)}
            <span class="stack" style="flex:1;gap:6px"><span style="display:flex;align-items:center;flex-wrap:wrap;gap:8px"><b class="h2" style="font-size:17px">${it.name}</b>${changed ? h`<span class="pill o" style="height:22px">was ${FK.rs(it.price)}</span>` : ""}</span>
              ${stock ? h`<span class="t12 muted">${it.local || it.section || ""}</span>` : h`<span class="t12" style="color:var(--orange-d);font-weight:700">Sold out, hidden from customers</span>`}</span>
            <button class="switch" role="switch" aria-checked="${stock}" aria-label="${it.name} in stock" data-act="stock" data-i="${it.id}"></button></div>
          ${stock ? h`<div class="pedit">
            <button data-act="p-dec" data-i="${it.id}" aria-label="₹10 less for ${it.name}">${icon("minus", 18, ' stroke-width="2.6"')}</button>
            <label class="${changed ? "on" : ""}${warn ? " warn" : ""}"><span class="sr">Price for ${it.name}</span><span class="cur">₹</span><input data-price="${it.id}" inputmode="numeric" value="${price}" size="${String(price).length + 1}"><small>${FK.per(it.unit).trim()}</small></label>
            <button data-act="p-inc" data-i="${it.id}" aria-label="₹10 more for ${it.name}">${icon("plus", 18, ' stroke-width="2.6"')}</button></div>` : ""}
          ${warn ? h`<div class="note a" style="margin:10px 0 0;padding:10px 12px">${icon("alert", 16)}<span style="flex:1">${FK.rs(num)} is far from ${FK.rs(it.price)}. A typo?</span><button class="btn xs line" data-act="p-undo" data-i="${it.id}">Undo</button></div>` : ""}
        </section>`;
      })}
      <button class="btn line" data-act="add-item" style="width:calc(100% - 32px);margin:12px 16px 0;border-style:dashed;border-width:1.5px;color:var(--green)">${icon("plus", 18, ' stroke-width="2.6"')}Add an item</button>
    </div>
    ${n ? h`<div class="savebar"><span>${n} ${n === 1 ? "change" : "changes"} not saved</span><button class="btn lime sm" data-act="save" style="height:50px">Save${icon("check", 18, ' stroke-width="2.8"')}</button></div>` : ""}`);
    $view.querySelectorAll("[data-price]").forEach(function (inp) {
      inp.onchange = function () { edit(Number(inp.dataset.price), { price: inp.value.replace(/[^\d.]/g, "") }); };
    });
  }
  function edit(id, patch) {
    var it = S.items.filter(function (x) { return x.id === id; })[0];
    var e = Object.assign({}, S.edits[id] || {}, patch);
    if (e.price != null && Number(e.price) === it.price) delete e.price;
    if (e.in_stock != null && e.in_stock === it.in_stock) delete e.in_stock;
    if (Object.keys(e).length) S.edits[id] = e; else delete S.edits[id];
    keepPlace(pricesScreen);
  }
  function addItemSheet() {
    FK.sheet(h`<form id="ai"><h2 class="ttl"><i>Add</i> an item</h2>
      <label class="field" style="margin-top:16px">Name<input class="input" name="iname" maxlength="60" required placeholder="For example, Anchovy"></label>
      <label class="field">Local name (helps people search)<input class="input" name="local" maxlength="60" placeholder="Netholi"></label>
      <div class="grid2" style="margin-top:14px"><label class="field">Sold by<select class="input" name="unit"><option value="kg">Per kg</option><option value="each">Each</option><option value="pack">Per pack</option><option value="bunch">Per bunch</option></select></label>
      <label class="field">Price (₹)<input class="input" name="price" inputmode="numeric" required></label></div>
      <label class="field" style="margin-top:14px">Section<input class="input" name="section" maxlength="40" placeholder="Fish"></label>
      <label class="field">Cuts, separated by commas (optional)<input class="input" name="cuts" maxlength="120" placeholder="Whole, cleaned, Curry cut"></label>
      <button class="btn dark split" style="margin-top:18px"><span>Add to my shop</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button></form>`);
    var f = document.getElementById("ai");
    f.onsubmit = function (e) {
      e.preventDefault();
      var g = function (n) { return f.elements.namedItem(n).value.trim(); };
      api("/api/m/shop/items", { add: { name: g("iname"), local: g("local"), unit: g("unit"), price: Number(g("price")), section: g("section"),
        cuts: g("cuts") ? g("cuts").split(",").map(function (x) { return x.trim(); }).filter(Boolean) : [] } }).then(function (res) {
        if (!res.ok) { FK.toast(FK.msg(res), true); return; }
        FK.closeSheet(); FK.toast("Added. It shows in the app now."); S.items = null; pricesScreen();
      });
    };
  }

  function moneyHistory(M) {
    if (!M) return h`<div class="pad"><div class="shim" style="height:120px;border-radius:24px"></div></div>`;
    if (!M.entries.length) return h`<p class="t13 muted pad" style="margin:0 4px">Each order you hand over and each payment to you shows here.</p>`;
    return h`<div style="padding:0 20px">${M.entries.map(function (e, n) {
      var sale = e.kind === "sale";
      return h`<div style="display:flex;align-items:center;gap:12px;padding:12px 0;${n ? "border-top:1px solid var(--line)" : ""}">
        <span class="mi${sale ? "" : " paid"}">${icon(sale ? "box" : "in", 21, ' stroke-width="2.1"')}</span>
        <span class="stack" style="flex:1;gap:6px"><b class="h3">${sale ? "Order " + short(e.ref) : "Paid to you"}</b>
          <span class="t12 muted">${FK.day(e.at)}${sale ? " · sale " + FK.rs(e.gross) + ", fee " + FK.rs(e.fee) : e.pay_ref ? " · ref " + e.pay_ref : ""}</span></span>
        <b class="price" style="font-size:17px;color:${sale ? "var(--ink)" : "var(--green)"}">${sale ? "+" + FK.rs(e.amount) : "−" + FK.rs(e.amount)}</b></div>`;
    })}</div>`;
  }
  function todayScreen() {
    S.tab = "today"; drawTabs();
    var t = S.shop ? S.shop.today : null, M = S.money;
    var shown = JSON.stringify([t, M]);
    var row = function (a, b, c) { return h`<div class="between" style="font:500 13px/1 var(--body);color:var(--on-dark)"><span>${a}</span><b style="font-weight:800;color:${c || "#fff"}">${b}</b></div>`; };
    FK.put($view, h`${header("Your", "money")}<div class="scroll under">
      <section class="tide night" style="margin:8px 16px 0;--at:190px" aria-label="Balance">${FK.swell}
        <div style="padding:18px 22px 22px">
          <span style="font:italic 300 17px/1 var(--body)">${M && M.owed < 0 ? "Paid to you in advance" : "FrescoKart still owes you"}</span>
          <div style="margin-top:10px;font:800 58px/58px var(--display);letter-spacing:-.045em;color:var(--lime)">${M ? FK.rs(Math.abs(M.owed)) : "—"}</div>
          <div style="display:flex;flex-direction:column;gap:12px;margin-top:18px;padding-top:16px;border-top:1px solid rgba(255,255,255,.16)">
            ${row("Sold today" + (t ? ", " + t.orders + (t.orders === 1 ? " order" : " orders") : ""), t ? FK.rs(t.sales) : "—")}
            ${row("FrescoKart fee, " + (S.shop ? S.shop.fee_pct : 10) + "%", t ? (t.fee ? "−" : "") + FK.rs(t.fee) : "—")}
            ${row("Your share today", t ? FK.rs(t.payout) : "—", "var(--lime)")}</div></div></section>
      <div class="sechead"><h2><i>Every</i> rupee</h2></div>
      ${moneyHistory(M)}
      <div class="note s" style="margin-top:14px">${icon("check", 20)}<span>FrescoKart marks each payment here with its reference. Check it against your bank.</span></div>
      <section class="card flush" style="margin-top:12px">
        ${FK.install.possible() ? h`<button class="row" data-act="install" style="width:100%;text-align:left">${icon("box", 20)}<span class="t14">Add this app to the home screen</span>${icon("next", 18)}</button>` : ""}
        <a class="row" href="${FK.tel("+918157863503")}">${icon("phone", 20)}<span class="t14">Call FrescoKart</span>${icon("next", 18)}</a>
        <button class="row" data-act="logout" style="width:100%;text-align:left;color:var(--muted)">${icon("logout", 20)}<span class="t14">Log out of this phone</span><span></span></button>
      </section></div>`);
    Promise.all([loadMe(), api("/api/m/shop/money")]).then(function (r) {
      if (r[1].ok) S.money = r[1].data;
      if (S.token && S.tab === "today" && location.hash === "#/today" && JSON.stringify([S.shop && S.shop.today, S.money]) !== shown) keepPlace(todayScreen);
    });
  }

  /* ---------- events ---------- */
  document.getElementById("app").addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]");
    if (!t) return;
    var a = t.dataset.act, id = Number(t.dataset.id), iid = Number(t.dataset.i);
    FK.unlockAudio();
    if (t.classList.contains("slide") && !FK.slideOk(e)) return;  // a slide acts only when slid all the way, or on Enter
    if (a === "install") { FK.install.run("FrescoKart Partner", "/partner/icon-192.png"); return; }
    if (a === "install-later") { FK.install.later(t.dataset.key, Number(t.dataset.days) || 1); render(); return; }
    if (a === "sound") { FK.chime(false); FK.keepAwake(true); render(); }
    else if (a === "open") {
      api("/api/m/shop/open", { open: !S.open }).then(function (res) { if (res.ok) { S.open = res.data.open; FK.toast(S.open ? "Open. Customers can order now." : "Closed. Customers cannot order."); keepPlace(render); } else FK.toast(FK.msg(res), true); });
    }
    else if (a === "sub") { S.sub = t.dataset.s; keepPlace(render); }
    else if (a === "accept") acceptSheet(id);
    else if (a === "reject") rejectSheet(id);
    else if (a === "quiet") { FK.ring(false); setTimeout(function () { alarm(); }, 30000); }
    else if (a === "alarm-ready") { S.ready = Number(t.dataset.m); var o = S.orders.filter(function (x) { return x.order_id === S.alarmFor; })[0]; if (o) drawAlarm(o); }
    else if (a === "alarm-accept") accept(id);
    else if (a === "alarm-look") { ack(id); S.alarmFor = null; $layer.innerHTML = ""; FK.ring(false); S.sub = "new"; location.hash = "#/"; render(); alarm(); }
    else if (a === "done" || a === "out" || a === "pk-inc" || a === "pk-dec") {
      var oid = Number(location.hash.split("/")[2]), P = S.pack[oid], o2 = S.orders.filter(function (x) { return x.order_id === oid; })[0];
      var item = o2 && o2.items.filter(function (x) { return x.id === iid; })[0];
      if (!P || !item) return;
      var p = P[iid];
      if (a === "done") p.done = !p.done;
      if (a === "out") { p.out = !p.out; p.done = false; }
      if (a === "pk-inc" || a === "pk-dec") {
        var step = item.unit === "kg" ? 0.05 : 1, v = (Number(p.packed) || 0) + (a === "pk-inc" ? step : -step);
        var max = item.unit === "kg" ? Math.round(item.qty * 1.1 * 100) / 100 : item.qty;
        p.packed = Math.round(Math.min(max, Math.max(item.unit === "kg" ? 0.05 : 1, v)) * 100) / 100;
      }
      keepPlace(function () { packScreen(oid); });
    }
    else if (a === "ready") {
      var P2 = S.pack[id], o3 = S.orders.filter(function (x) { return x.order_id === id; })[0];
      if (!P2 || !o3) return;
      var items = o3.items.map(function (i) { return { id: i.id, out: !!P2[i.id].out, packed: Number(P2[i.id].packed) }; });
      act({ order_id: id, action: "ready", items: items }, "Ready. Hand it over when the rider shows PIN " + o3.pin + ".").then(function (ok) {
        if (ok) { delete S.pack[id]; S.sub = "ready"; location.hash = "#/"; poll(); }
      });
    }
    else if (a === "stock") { var it = S.items.filter(function (x) { return x.id === iid; })[0], cur = S.edits[iid] && S.edits[iid].in_stock != null ? S.edits[iid].in_stock : it.in_stock; edit(iid, { in_stock: !cur }); }
    else if (a === "p-inc" || a === "p-dec") { var it2 = S.items.filter(function (x) { return x.id === iid; })[0], pr = S.edits[iid] && S.edits[iid].price != null ? Number(S.edits[iid].price) : it2.price; edit(iid, { price: String(Math.max(1, pr + (a === "p-inc" ? 10 : -10))) }); }
    else if (a === "p-undo") { var e2 = S.edits[iid]; if (e2) { delete e2.price; if (!Object.keys(e2).length) delete S.edits[iid]; } keepPlace(pricesScreen); }
    else if (a === "add-item") addItemSheet();
    else if (a === "save") {
      var changes = Object.keys(S.edits).map(function (k) { var e3 = S.edits[k], c = { id: Number(k) }; if (e3.price != null) c.price = Number(e3.price); if (e3.in_stock != null) c.in_stock = e3.in_stock; return c; });
      api("/api/m/shop/items", { changes: changes }).then(function (res) {
        if (!res.ok) { FK.toast(FK.msg(res), true); return; }
        S.edits = {}; S.items = null; FK.toast("Saved. Customers see the new prices now."); pricesScreen();
      });
    }
    else if (a === "logout") { if (confirm("Log out? New orders will not ring on this phone.")) logout(); }
  });
  document.getElementById("app").addEventListener("keydown", function (e) {  // Enter on a price box saves the change, like leaving it
    if (e.key === "Enter" && e.target.matches && e.target.matches("[data-price]")) e.target.blur();
  });

  function render() {
    if (!S.token) return loginScreen();
    var r = location.hash.replace(/^#\/?/, "").split("/");
    if (r[0] === "pack") return packScreen(Number(r[1]));
    if (r[0] === "prices") return pricesScreen();
    if (r[0] === "today") return todayScreen();
    return ordersScreen();
  }
  window.addEventListener("hashchange", function () { FK.closeSheet(); render(); var sc = $view.querySelector(".scroll"); if (sc) sc.scrollTop = 0; });
  FK.watchNet();
  FK.registerSW("/partner/sw.js", "/partner/");
  FK.install.onChange = function () { if (S.token && S.tab !== "prices" && !onPack()) keepPlace(render); };
  if (S.token) { FK.keepAwake(true); loadMe().then(function () { render(); }); poll(); }
  render();
})();
