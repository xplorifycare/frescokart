/* FrescoKart Rider: the delivery app for the pilot. Go online, take an order, pick up at each shop with its PIN,
   deliver with the customer's code and collect cash or UPI. Talks to /api/m/login and /api/m/rider/*.
   Look: web/ui/fk.css ("Fresh look"). Accepting, picking up and delivering are slides, so a stray tap does nothing. */
(function () {
  "use strict";
  var h = FK.html, icon = FK.icon;
  var $view = document.getElementById("view"), $tabs = document.getElementById("tabs");
  var S = { token: FK.load("fkr-token", ""), me: null, current: null, offers: [], loaded: false, code: "", busy: false, seenOffers: [] };
  var pollTimer = null;
  var MONEY = { trip: "Delivery pay", tip: "Tip from the customer", payout: "Paid to you", cash: "Cash from customer", cash_in: "Cash you handed in" };

  function api(path, body) {
    return FK.api(path, { body: body, auth: S.token }).then(function (res) {
      if (res.status === 401 && S.token) logout("Please log in again.");
      return res;
    });
  }
  function logout(msg) {
    S.token = ""; FK.drop("fkr-token"); S.me = null; S.current = null; S.offers = []; S.money = null; S.paid = null;
    clearTimeout(pollTimer); FK.keepAwake(false);
    render();
    if (msg) FK.toast(msg, true);
  }
  function plain(name) { return String(name || "").replace(/\s*\(demo\)$/, ""); }
  function short(ref) { return String(ref || "").replace(/^FM-/, ""); }
  function typing() { var a = document.activeElement; return a && a.tagName === "INPUT"; }
  /* redraw the same screen without jumping to the top, so a QR code stays in view while the customer scans it */
  function keepPlace(draw) {
    var at = location.hash, old = $view.querySelector(".scroll"), y = old ? old.scrollTop : 0;
    draw();
    var now = $view.querySelector(".scroll");
    if (now && location.hash === at) now.scrollTop = y;
  }

  function poll() {
    clearTimeout(pollTimer);
    if (!S.token) return Promise.resolve();
    return api("/api/m/rider/jobs").then(function (res) {
      if (res.ok) {
        S.loaded = true;
        var hadJob = !!S.current;
        S.current = res.data.current; S.offers = res.data.offers;
        var fresh = S.offers.filter(function (o) { return S.seenOffers.indexOf(o.id) < 0; });
        if (fresh.length && FK.audioReady()) { FK.chime(true); FK.buzz([200, 100, 200]); }
        S.seenOffers = S.offers.map(function (o) { return o.id; }).concat(S.seenOffers).slice(0, 100);
        if (hadJob && !S.current && location.hash === "#/job") location.hash = "#/";
        if (!typing()) keepPlace(render);
      }
      var active = (S.me && S.me.online) || S.current;
      pollTimer = setTimeout(poll, active ? 8000 : 30000);
    });
  }
  function loadMe() { return api("/api/m/rider/me").then(function (res) { if (res.ok) S.me = res.data.rider; }); }

  /* ---------- screens ---------- */
  function loginScreen() {
    $tabs.hidden = true;
    FK.put($view, h`<form class="login" id="lg" novalidate>
      <div class="top"><img src="/img/symbol-white.svg" alt="" width="46" height="44">
        <div class="kicker" style="margin-top:26px;color:var(--lime)">FRESCOKART RIDER</div>
        <h1 class="ttl" style="margin-top:12px"><i>Short trips, fresh food,</i>near home</h1>
        <p class="t14" style="margin:12px 0 0;font-weight:500;color:var(--on-dark)">Log in with your mobile number and the PIN FrescoKart gave you.</p></div>
      <div class="panel">
        <label class="field">Mobile number<input class="input" name="phone" type="tel" inputmode="numeric" autocomplete="username" maxlength="14" placeholder="10-digit number" required></label>
        <label class="field">PIN<input class="input" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" placeholder="4 to 6 digits" required></label>
        <p class="err" id="lg-err" role="alert" style="margin:10px 0 0"></p>
        <button class="btn dark split" style="margin-top:12px"><span>Log in</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></button>
        <p class="hint" style="margin:14px 0 0;text-align:center">Want to ride with FrescoKart? WhatsApp +91 99951 36137.</p>
      </div></form>`);
    var f = document.getElementById("lg");
    f.onsubmit = function (e) {
      e.preventDefault();
      FK.unlockAudio();
      var err = document.getElementById("lg-err");
      FK.api("/api/m/login", { body: { role: "rider", phone: f.elements.namedItem("phone").value, pin: f.elements.namedItem("pin").value.trim() } }).then(function (res) {
        if (!res.ok) { err.textContent = FK.msg(res); return; }
        S.token = res.data.token; FK.save("fkr-token", S.token);
        loadMe().then(function () { render(); poll(); });
      });
    };
  }

  function drawTabs(active) {
    $tabs.hidden = false;
    FK.put($tabs, h`<div class="pillnav">
      <a href="#/" ${active === "ride" ? FK.raw('aria-current="page"') : ""}>${icon("bike", 21)}Ride</a>
      <a href="#/today" ${active === "today" ? FK.raw('aria-current="page"') : ""}>${icon("cash", 21)}Earnings</a></div>`);
  }
  function hello() { var hr = new Date().getHours(); return hr < 12 ? "Good morning," : hr < 17 ? "Good afternoon," : "Good evening,"; }
  function stops(shops, area, total, payMode) {
    var row = function (mark, name, sub, pill) {
      return h`<li><span class="sm">${mark}</span><span class="stack" style="gap:4px"><b>${name}</b><span>${sub}</span></span>${pill || ""}</li>`;
    };
    return h`<ol class="stops">${shops.map(function (s, i) {
      var packed = s.status === "ready" || s.status === "picked";
      return row(h`<span class="n">${i + 1}</span>`, plain(s.name), s.area, h`<span class="pill ${packed ? "l" : "dk"}">${s.status === "picked" ? "Picked up" : packed ? "Packed" : "Packing"}</span>`);
    })}${row(h`<span class="n home">${icon("home", 15, ' stroke-width="2.4"')}</span>`, "Drop at " + area, (payMode === "cash" ? "Collect " : "UPI at the door, ") + FK.rs(total))}</ol>`;
  }

  function home() {
    drawTabs("ride");
    var me = S.me || { name: "", online: false, today: { trips: 0, pay: 0 }, cash_held: 0 };
    var first = plain(me.name).split(" ")[0];
    FK.put($view, h`<div class="scroll under">
      <header class="mhead" style="padding:calc(16px + var(--safe-t)) 16px 18px;border-radius:0 0 34px 34px">
        <div style="display:flex;align-items:center;gap:12px"><span class="av">${(first || "R").charAt(0)}</span>
          <h1 style="flex:1;margin:0;display:flex;flex-direction:column;gap:4px"><span style="font:italic 300 15px/1 var(--body)">${hello()}</span><span style="font:800 24px/1 var(--display);letter-spacing:-.02em">${first}</span></h1>
          <a class="icon-btn" href="${FK.tel("+919995136137")}" aria-label="Call FrescoKart" style="width:48px;height:48px;border-color:#fff">${icon("phone", 20)}</a></div>
        <button class="online${me.online ? " on" : ""}" role="switch" aria-checked="${me.online}" data-act="online">
          <span class="stack" style="gap:7px"><b>${me.online ? "You are online" : "You are offline"}</b><small>${me.online ? "New trips ring on this phone" : "Tap to start getting trips"}</small></span>
          <span class="knobs"><span>${icon("bike", 25, ' stroke-width="2"')}</span></span></button>
      </header>
      ${FK.install.card({ key: "fkr-install", icon: "/rider/icon-192.png", title: "Install FrescoKart Rider", text: "Opens in one tap and stays logged in. Add it before your shift.", days: 1 })}
      ${FK.audioReady() ? "" : h`<button class="note a" data-act="sound" style="width:calc(100% - 32px);text-align:left">${icon("sound", 20)}<span><b>Tap to turn on the trip sound.</b> Keep the app open while you ride.</span></button>`}
      ${S.current ? h`<a class="tide night rise" href="#/job" style="display:block;margin:14px 16px 0;--at:170px" aria-label="Your trip ${S.current.ref}">${FK.swell}
          <span class="kicker" style="position:absolute;right:20px;top:13px;display:flex;align-items:center;gap:7px;color:var(--lime-e)"><i style="width:8px;height:8px;border-radius:50%;background:var(--lime-e)"></i>YOUR TRIP</span>
          <div style="padding:10px 20px 20px"><span class="kicker" style="color:var(--on-dark)">${S.current.ref}</span>
            <div style="margin-top:10px;font:800 28px/1.05 var(--display);letter-spacing:-.03em">${S.current.status === "picked" ? "Deliver to " + S.current.area : "Pick up from " + S.current.shops.filter(function (s) { return s.status !== "rejected" && s.status !== "picked"; }).length + (S.current.shops.length === 1 ? " shop" : " shops")}</div>
            <span class="btn lime split" style="margin-top:16px"><span>Open trip</span><span class="go">${icon("arrow", 19, ' stroke-width="2.4"')}</span></span></div></a>` : ""}
      ${!S.current && me.online ? (S.offers.length ? S.offers.map(function (o) {
          return h`<section class="tide night rise" style="margin:14px 16px 0;--at:176px" aria-label="New trip ${o.ref}">${FK.swell}
            <span class="kicker" style="position:absolute;right:20px;top:13px;display:flex;align-items:center;gap:7px;color:var(--lime-e)"><i style="width:8px;height:8px;border-radius:50%;background:var(--lime-e)"></i>NEW TRIP</span>
            <div style="padding:8px 20px 6px">
              <span style="font:italic 300 16px/1 var(--body)">You earn</span>
              <div class="between" style="align-items:flex-end"><span style="font:800 54px/56px var(--display);letter-spacing:-.045em;color:var(--lime)">${FK.rs(o.rider_pay + (o.tip || 0))}</span>
                <span class="stack" style="align-items:flex-end;gap:7px;padding-bottom:6px"><span class="pill" style="background:#fff;color:var(--night)">${icon(o.pay_mode === "cash" ? "cash" : "qr", 14, ' stroke-width="2.2"')}${o.pay_mode === "cash" ? "Cash at door" : "UPI at door"}</span>
                <span class="t12" style="color:var(--on-dark)">${o.shops.length} ${o.shops.length === 1 ? "pickup" : "pickups"}, 1 drop${o.km >= 1 ? ", about " + o.km + " km" : ""}</span>${o.tip ? h`<span class="t12" style="color:var(--lime)">${FK.rs(o.tip)} of it is a tip</span>` : ""}</span></div>
              ${stops(o.shops, o.area, o.total, o.pay_mode)}</div>
            <div style="padding:0 10px 10px">${FK.slide("Slide to accept", "claim", 'data-id="' + o.id + '"', "lime")}</div>
          </section>`;
        }) : h`<div class="empty"><span class="ring">${icon("bell", 28)}</span><b class="h2">${S.loaded ? "No trips right now" : "Looking for trips"}</b><span class="t13 muted">Stay near the market. New trips ring here.</span></div>`) : ""}
      ${!me.online && !S.current ? h`<div class="empty"><span class="ring">${icon("bike", 28)}</span><b class="h2">Go online to get trips</b><span class="t13 muted">Carry the ice bag on every trip. Fish and meat stay cold until the door.</span></div>` : ""}
      <div class="grid3" style="margin:14px 16px 0">
        <a class="stat" href="#/today"><b>${FK.rs(me.today.pay)}</b><span>earned today</span></a>
        <a class="stat" href="#/today"><b>${me.today.trips}</b><span>${me.today.trips === 1 ? "trip" : "trips"} today</span></a>
        <a class="stat${me.cash_held ? " cash" : ""}" href="#/today"><b>${FK.rs(me.cash_held)}</b><span>cash you hold</span></a></div>
    </div>`);
  }

  /* what the rider picked at the door for this order; until then, what the customer chose at checkout */
  function payChoice(o) {
    var c = S.paid && S.paid.id === o.id ? S.paid.v : o.pay_mode;
    return c === "upi" && o.status === "picked" && !o.upi ? "cash" : c;
  }
  function mapTo(place) { return FK.mapLink(place); }

  function job() {
    drawTabs("ride"); $tabs.hidden = true;
    var o = S.current;
    if (!o && !S.loaded) { FK.put($view, h`<div class="scroll"><div class="pad" style="padding-top:24px"><div class="shim" style="height:200px;border-radius:30px"></div></div></div>`); return; }
    if (!o) { location.hash = "#/"; return; }
    var live = o.shops.filter(function (s) { return s.status !== "rejected"; });
    var picked = live.filter(function (s) { return s.status === "picked"; }).length;
    var allPicked = o.status === "picked";
    var paidBy = payChoice(o);
    var next = live.filter(function (s) { return s.status !== "picked"; })[0];
    FK.put($view, h`<div class="bar"><a class="icon-btn" href="#/" aria-label="Back">${icon("back", 22)}</a>
      <h1>${allPicked ? h`<i>Deliver</i> ${short(o.ref)}` : h`<i>Pickup</i> ${Math.min(picked + 1, live.length)} of ${live.length}`}<small>You earn ${FK.rs(o.rider_pay)}${o.tip ? " + " + FK.rs(o.tip) + " tip" : ""} · ${paidBy === "cash" ? "collect cash" : "customer pays by UPI"}</small></h1></div>
      <div class="scroll" style="padding-bottom:calc(${allPicked || next ? 110 : 28}px + var(--safe-b))">
        ${live.map(function (s, i) {
          var done = s.status === "picked", ready = s.status === "ready";
          if (done) return h`<section class="card tile" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px"><span class="stack" style="gap:5px"><span class="kicker muted">STOP ${i + 1}</span><b class="h3">${plain(s.name)}</b></span><span class="pill g">${icon("check", 14, ' stroke-width="3"')}Picked up</span></section>`;
          return h`<section class="card" style="padding:16px" aria-label="Stop ${i + 1}, ${s.name}">
            <div class="between" style="align-items:flex-start"><span class="stack" style="gap:6px"><span class="kicker muted">STOP ${i + 1}</span><b class="ttl" style="font-size:28px">${plain(s.name)}</b><span class="sub">${s.address || s.area}</span></span>
              <span class="pill ${ready ? "l" : "a"}">${ready ? "Packed" : s.status === "new" ? "Confirming" : "Packing"}</span></div>
            <div class="grid2" style="margin-top:14px"><a class="btn sm line" href="${FK.tel(s.phone)}" style="width:100%">${icon("phone", 18, ' style="color:var(--green)"')}Call shop</a><a class="btn sm line" href="${mapTo([plain(s.name), s.address, s.area, s.postal].filter(Boolean).join(", "))}" target="_blank" rel="noopener" style="width:100%">${icon("map", 18, ' style="color:var(--green)"')}Open map</a></div>
            <div class="card dark" style="margin:12px 0 0;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 14px 14px 18px">
              <span class="stack" style="gap:7px"><b class="h3">Pickup PIN</b><span class="t12" style="color:var(--on-dark)">Show it at<br>the counter</span></span>
              <span class="digits" aria-label="${s.pin.split("").join(" ")}">${s.pin.split("").map(function (d) { return h`<span>${d}</span>`; })}</span></div>
            <ul style="margin:8px 0 0;padding:0;list-style:none" aria-label="Collect these">${s.items.filter(function (it) { return !it.out; }).map(function (it) {
              return h`<li style="display:flex;align-items:center;gap:12px;padding:8px 0">${FK.thumb(it, s.kind, "sm")}<span class="stack" style="flex:1;gap:4px"><b class="h3">${it.name}</b><span class="t12 muted">${it.cut || ""}</span></span><b class="price">${FK.qty(it.unit, it.packed != null ? it.packed : it.qty)}</b></li>`;
            })}</ul>
          </section>`;
        })}
        <section class="card" style="padding:16px;${allPicked ? "" : "background:var(--tile);border-color:transparent"}" aria-label="Drop">
          <div style="display:flex;align-items:center;gap:12px"><span class="stack" style="flex:1;gap:6px"><span class="kicker muted">DROP</span><b class="h2">${o.name || "Customer"}</b><span class="sub">${o.address}, ${o.area}</span>${o.landmark ? h`<span class="t13" style="font-weight:700">${o.landmark}</span>` : ""}</span>
            <a class="add" href="${FK.tel(o.phone)}" aria-label="Call ${o.name || "the customer"}" style="width:48px;height:48px;border-radius:50%;background:var(--mint);color:var(--green)">${icon("phone", 20)}</a>
            <a class="add" href="${o.spot ? "https://www.google.com/maps/dir/?api=1&destination=" + o.spot.join(",") : mapTo([o.address, o.area, o.postal].filter(Boolean).join(", "))}" target="_blank" rel="noopener" aria-label="Map to the customer" style="width:48px;height:48px;border-radius:50%;background:var(--mint);color:var(--green)">${icon("map", 20)}</a></div>
          ${o.spot ? h`<div class="note a" style="margin:12px 0 0">${icon("map", 18)}<span>The customer marked the exact door. The map button takes you there.</span></div>` : ""}
          ${o.door_note ? h`<div class="note a" style="margin:12px 0 0">${icon("pin", 18)}<span><b>At the door:</b> ${o.door_note}</span></div>` : ""}
          ${o.notes ? h`<div class="note a" style="margin:12px 0 0">${icon("chat", 18)}<span>“${o.notes}”</span></div>` : ""}
          ${allPicked ? "" : h`<p class="hint" style="margin:10px 0 0">Pick up from every shop first.</p>`}
        </section>
        ${allPicked ? h`
          ${o.upi ? h`<div class="seg" role="radiogroup" aria-label="How is the customer paying?" style="margin:12px 16px 0">
            <button role="radio" aria-checked="${paidBy === "upi"}" data-act="paid-by" data-v="upi">${icon("qr", 19)}UPI</button>
            <button role="radio" aria-checked="${paidBy === "cash"}" data-act="paid-by" data-v="cash">${icon("cash", 19)}Cash</button></div>` : ""}
          <section class="tide lime" style="margin:12px 16px 0;--at:190px;--rise:18px" aria-label="Payment">${FK.swell}
            <div style="padding:6px 22px ${paidBy === "upi" && o.upi ? 12 : 20}px">
              <span style="font:italic 300 14px/1 var(--body)">${paidBy === "upi" ? "Collect by UPI" : "Collect in cash"}</span>
              <div style="margin-top:6px;font:800 42px/42px var(--display);letter-spacing:-.045em">${FK.rs(o.total)}</div>
              ${paidBy === "upi" && o.upi ? h`<div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:12px">
                ${o.upi.qr ? h`<span style="display:flex;padding:14px;border-radius:26px;background:#fff"><img src="${o.upi.qr}" alt="UPI QR code for ${FK.rs(o.upi.amount)} to ${o.upi.name}" style="width:180px;height:180px"></span>` : ""}
                <span class="mono" style="font-size:11.5px;overflow-wrap:anywhere;text-align:center">${o.upi.id}</span></div>` : ""}
            </div></section>
          <div class="note a">${icon("alert", 20)}<span>${paidBy === "upi" ? h`Hand over only after their phone shows <b>${FK.rs(o.total)} paid</b>.` : h`Count the cash, <b>${FK.rs(o.total)}</b>, before you hand over.`}</span></div>
          <div class="sechead"><h2 id="code-l"><i>Their</i> door code</h2></div>
          <label class="pad" style="display:block"><span class="sr">Customer’s 4-digit delivery code</span><input class="input code" id="code" inputmode="numeric" maxlength="4" autocomplete="one-time-code" aria-labelledby="code-l" value="${S.code}" placeholder="••••"></label>
          <p class="hint pad" style="margin:8px 4px 0">It is on their order screen. It proves the bag reached the right person.</p>` : ""}
        ${picked === 0 ? h`<button class="link pad" data-act="release" style="margin-top:8px;color:var(--orange)">Can’t do this trip? Give it back</button>` : ""}
      </div>
      ${allPicked ? h`<div class="dock" style="filter:drop-shadow(0 14px 22px rgba(15,35,25,.26))">${FK.slide(paidBy === "upi" ? "UPI paid, delivered" : "Cash collected, delivered", "deliver")}</div>`
        : next ? h`<div class="dock" style="filter:drop-shadow(0 14px 22px rgba(15,35,25,.26))">${next.status === "ready" ? FK.slide("Picked up from " + plain(next.name).split(" ").slice(0, 2).join(" "), "picked", 'data-id="' + next.shop_id + '"') : FK.slide("Waiting for the shop to pack", "picked", 'disabled="disabled"')}</div>` : ""}`);
    var code = document.getElementById("code");
    if (code) code.oninput = function () { S.code = code.value.replace(/\D/g, "").slice(0, 4); if (code.value !== S.code) code.value = S.code; };
  }

  function today() {
    drawTabs("today");
    var t = S.me ? S.me.today : { trips: 0, pay: 0 };
    var M = S.money, held = M ? M.cash_held : 0;
    var shown = JSON.stringify([t, M]);
    FK.put($view, h`<div class="bar"><h1 class="lead"><i>Your</i> earnings<small>${plain(S.me ? S.me.name : "")}</small></h1><a class="icon-btn" href="${FK.tel("+919995136137")}" aria-label="Call FrescoKart">${icon("phone", 20)}</a></div>
      <div class="scroll under">
      <section class="tide lime" style="margin:8px 16px 0;--at:190px" aria-label="Today">${FK.swell}
        <div style="padding:16px 22px 20px">
          <span style="font:italic 300 17px/1 var(--body)">You made today</span>
          <div class="between" style="align-items:flex-end;margin-top:10px"><span style="font:800 58px/58px var(--display);letter-spacing:-.045em">${FK.rs(t.pay)}</span>
            <span class="pill" style="background:#fff;color:var(--night);height:32px;padding:0 13px;border-radius:16px;margin-bottom:8px">${icon("bike", 16, ' stroke-width="2.1"')}${t.trips} ${t.trips === 1 ? "trip" : "trips"}</span></div>
          <div class="between" style="margin-top:16px;padding-top:14px;border-top:1px solid rgba(15,35,25,.18);font:700 13px/1 var(--body)"><span>Pay FrescoKart still owes you</span><b class="price" style="font-size:17px">${M ? FK.rs(M.pay_owed) : "—"}</b></div></div></section>
      ${M ? h`<section class="card ${held ? "dark" : "mint"}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 20px">
        <span class="stack" style="gap:8px"><b class="h3">${held ? "Cash you are holding" : "No cash to hand over"}</b><span class="t12" style="${held ? "color:var(--on-dark)" : "color:var(--green-ink)"}">${held ? h`Hand it to FrescoKart<br>by 10 PM tonight` : "Cash from customers shows here."}</span></span>
        <b style="font:800 32px/1 var(--display);letter-spacing:-.03em;${held ? "color:var(--lime)" : ""}">${FK.rs(held)}</b></section>` : ""}
      <div class="sechead"><h2><i>Every</i> rupee</h2></div>
      ${!M ? h`<div class="pad"><div class="shim" style="height:120px;border-radius:24px"></div></div>` : !M.entries.length ? h`<p class="t13 muted pad" style="margin:0 4px">Your deliveries and payments show here.</p>`
        : h`<div style="padding:0 20px">${M.entries.map(function (e, n) {
          var cls = e.kind === "payout" ? " paid" : e.kind === "cash" ? " cash" : "", ic = { trip: "bike", tip: "cash", payout: "in", cash: "cash", cash_in: "check" }[e.kind] || "cash";
          var plus = e.kind === "trip" || e.kind === "tip";
          return h`<div style="display:flex;align-items:center;gap:12px;padding:12px 0;${n ? "border-top:1px solid var(--line)" : ""}"><span class="mi${cls}">${icon(ic, 21, ' stroke-width="2.1"')}</span>
            <span class="stack" style="flex:1;gap:6px"><b class="h3">${MONEY[e.kind] || e.kind}</b><span class="t12 muted">${FK.day(e.at)}${e.ref ? " · " + e.ref : ""}${e.pay_ref ? " · ref " + e.pay_ref : ""}</span></span>
            <b class="price" style="font-size:17px;color:${e.kind === "payout" ? "var(--green)" : "var(--ink)"}">${plus ? "+" : ""}${FK.rs(e.amount)}</b></div>`; })}</div>`}
      <div class="note s" style="margin-top:14px">${icon("check", 20)}<span>FrescoKart marks each payment here with its reference. The amounts are the pilot’s example rates.</span></div>
      <section class="card flush" style="margin-top:12px">
        ${FK.install.possible() ? h`<button class="row" data-act="install" style="width:100%;text-align:left">${icon("box", 20)}<span class="t14">Add this app to the home screen</span>${icon("next", 18)}</button>` : ""}
        <button class="row" data-act="logout" style="width:100%;text-align:left;color:var(--muted)">${icon("logout", 20)}<span class="t14">Log out of this phone</span><span></span></button></section></div>`);
    Promise.all([loadMe(), api("/api/m/rider/money")]).then(function (r) {
      if (r[1].ok) S.money = r[1].data;
      if (location.hash === "#/today" && S.me && JSON.stringify([S.me.today, S.money]) !== shown) keepPlace(today);
    });
  }

  /* ---------- events ---------- */
  function jobAct(body, okMsg) {
    if (S.busy) return Promise.resolve(false);
    S.busy = true;
    return api("/api/m/rider/job", body).then(function (res) {
      S.busy = false;
      if (!res.ok) { FK.toast(FK.msg(res), true); return false; }
      if (okMsg) FK.toast(okMsg);
      return true;
    });
  }
  document.getElementById("app").addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]");
    if (!t) return;
    var a = t.dataset.act, id = Number(t.dataset.id);
    FK.unlockAudio();
    if (t.classList.contains("slide") && !FK.slideOk(e)) return;  // a slide acts only when slid all the way, or on Enter
    if (a === "install") { FK.install.run("FrescoKart Rider", "/rider/icon-192.png"); return; }
    if (a === "install-later") { FK.install.later(t.dataset.key, Number(t.dataset.days) || 1); render(); return; }
    if (a === "sound") { FK.chime(false); render(); }
    else if (a === "online") {
      var on = !(S.me && S.me.online);
      api("/api/m/rider/online", { online: on }).then(function (res) {
        if (!res.ok) { FK.toast(FK.msg(res), true); return; }
        S.me.online = res.data.online; FK.keepAwake(S.me.online); render(); poll();
      });
    }
    else if (a === "claim") jobAct({ order_id: id, action: "claim" }, "It’s yours. Head to the first shop.").then(function (ok) { poll().then(function () { if (ok && S.current) location.hash = "#/job"; }); });
    else if (a === "picked") jobAct({ order_id: S.current.id, action: "picked", shop_id: id }, "Picked up").then(poll);
    else if (a === "deliver") {
      if (!/^\d{4}$/.test(S.code)) { FK.toast("Enter the 4-digit code from the customer.", true); var c = document.getElementById("code"); if (c) c.focus(); return; }
      jobAct({ order_id: S.current.id, action: "deliver", code: S.code, paid_by: payChoice(S.current) }, "Delivered. " + FK.rs(S.current.rider_pay + (S.current.tip || 0)) + " added to today.").then(function (ok) {
        if (ok) { S.code = ""; S.paid = null; S.current = null; location.hash = "#/"; loadMe().then(render); poll(); }
      });
    }
    else if (a === "paid-by") { S.paid = { id: S.current.id, v: t.dataset.v }; keepPlace(job); }
    else if (a === "release") { if (confirm("Give this trip back? Another rider will take it.")) jobAct({ order_id: S.current.id, action: "release" }, "Trip given back").then(function () { location.hash = "#/"; poll(); }); }
    else if (a === "logout") { if (confirm("Log out? You will stop getting trips on this phone.")) { api("/api/m/rider/online", { online: false }).then(function () { logout(); }); } }
  });

  function render() {
    if (!S.token) return loginScreen();
    var r = location.hash.replace(/^#\/?/, "");
    if (r === "job") return job();
    if (r === "today") return today();
    return home();
  }
  window.addEventListener("hashchange", function () { render(); var sc = $view.querySelector(".scroll"); if (sc) sc.scrollTop = 0; });
  FK.watchNet();
  FK.registerSW("/rider/sw.js", "/rider/");
  FK.install.onChange = function () { if (S.token && !typing()) keepPlace(render); };
  if (S.token) loadMe().then(function () { if (S.me && S.me.online) FK.keepAwake(true); render(); poll(); });
  render();
})();
