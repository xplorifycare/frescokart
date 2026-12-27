"""The admin's money lab at /admin/leads/model: order, rider, shop, growth and market simulators.

Everything is worked out in the browser from the settings on the page. Nothing is read from or written to the database.
The part of SCRIPT between ENGINE-START and ENGINE-END has no DOM code, so it can be tested with node."""

CSP = ("default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")

STYLE = r"""
:root{--ink:#0F2319;--muted:#4F6057;--green:#006B48;--lime:#C8F46F;--orange:#C8380A;--mint:#EDF4E8;--sky:#E3F0F2;--blush:#FAE8E2;--sand:#F7EFDD;--tile:#F4F6F1;--line:#E4EAE2;
  --display:'Bricolage Grotesque',system-ui,sans-serif;--body:'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html{color-scheme:light;-webkit-text-size-adjust:100%}
body{font:500 14.5px/1.5 var(--body);color:var(--ink);background:#fff;overflow-x:clip}
.wrap{max-width:1240px;margin:0 auto;padding:14px 14px 60px}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header a.back{color:var(--green);font-weight:700;text-decoration:none;padding:10px 0;display:inline-block}
h1{font:800 clamp(28px,5vw,44px)/1.05 var(--display);letter-spacing:-.03em;margin:6px 0 2px}
h2{font:800 20px/1.2 var(--display);letter-spacing:-.02em;margin-bottom:8px}
h3{font-size:14px;font-weight:800;margin-bottom:6px}
.sub{color:var(--muted);max-width:760px}
nav{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.95);display:flex;gap:6px;overflow-x:auto;padding:10px 0}
nav a{flex:none;text-decoration:none;color:var(--ink);font-weight:700;padding:9px 15px;border-radius:99px;background:var(--tile)}
nav a[aria-current]{background:var(--ink);color:#fff}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 12px}
button{font:700 13px var(--body);border:0;border-radius:99px;padding:10px 15px;background:var(--tile);color:var(--ink);cursor:pointer}
button[aria-pressed=true]{background:var(--lime)}
.page{display:grid;grid-template-columns:330px minmax(0,1fr);gap:14px;align-items:start}
.page[hidden]{display:none}
.ctl{display:flex;flex-direction:column;gap:10px}
details{background:var(--tile);border-radius:18px;padding:4px 14px}
summary{font-weight:800;padding:10px 0;cursor:pointer}
label{display:grid;grid-template-columns:1fr 84px;gap:2px 10px;align-items:center;padding:6px 0;font-size:13px}
label span{color:var(--muted)}
label input[type=number]{width:100%;border:1px solid var(--line);border-radius:10px;padding:6px 8px;font:700 13px var(--body);text-align:right;background:#fff}
label input[type=range]{grid-column:1/-1;width:100%;accent-color:var(--green)}
.out{display:flex;flex-direction:column;gap:12px;min-width:0}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.tile{border-radius:20px;padding:14px 16px;background:var(--tile);min-width:0}
.tile small{display:block;color:var(--muted);font-size:12px}
.tile b{display:block;font:800 27px/1.15 var(--display);letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.mint{background:var(--mint)}.sky{background:var(--sky)}.blush{background:var(--blush)}.sand{background:var(--sand)}.lime{background:var(--lime)}.ink{background:var(--ink);color:#fff}.ink small{color:#c5d3ca}
.card{border:1px solid var(--line);border-radius:20px;padding:16px;min-width:0}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}
.r{display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px solid var(--line)}
.r span{color:var(--muted)}.r b{font-variant-numeric:tabular-nums;white-space:nowrap}
.r.t{border:0;font-weight:800}.r.t span{color:var(--ink)}
.neg{color:var(--orange)}
.hb{display:grid;grid-template-columns:150px 1fr 82px;gap:8px;align-items:center;font-size:12.5px;padding:3px 0}
.hb i{display:block;height:13px;border-radius:4px;background:var(--green);min-width:2px}
.hb i.c{background:#D9774F}
.hb b{text-align:right;font-variant-numeric:tabular-nums}
svg.chart{width:100%;height:auto;display:block}
svg.chart text{font:600 11px var(--body);fill:var(--muted)}
.scroll{overflow-x:auto}
.up{color:var(--green)}small.neg,small.up{font-size:11px;font-weight:700}
label.yn input{width:22px;height:22px;justify-self:end;accent-color:var(--green)}
table{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums}
th,td{padding:6px 9px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
th:first-child,td:first-child{text-align:left}
td.w{white-space:normal;text-align:left}
.note{font-size:12.5px;color:var(--muted)}
@media(max-width:860px){.page{grid-template-columns:minmax(0,1fr)}.out{order:-1}.hb{grid-template-columns:112px 1fr 70px}}
"""

BODY = r"""
<div class="wrap">
<header><a class="back" href="/admin/leads">← Back to sign-ups</a><span class="note">Estimates from your settings, not real sales</span></header>
<h1>Money lab</h1>
<p class="sub">Try an order, a rider's day, a shop's month and two years of growth. Change any number and every page updates. Your settings stay in this browser.</p>
<nav id="nav" aria-label="Pages"></nav>
<div class="bar"><button data-preset="base">Pilot today</button><button data-preset="swiggy">Charge like the big apps</button><button data-preset="extra">All our extras on</button><button data-preset="festival">Rainy festival rush</button><button id="save">Save my scenario</button><button id="load">Load saved</button></div>
<main id="main"></main>
</div>
"""

SCRIPT = r"""
/* ENGINE-START */
// [key, label, default, min, max, step]
const GROUPS={
 order:['This order',[['g','Goods value ₹',400,50,3000,10],['shops','Shops in the order',1,1,4,1],['km','Distance km',3,0.5,20,0.5],['isSurge','Rush hour (0 or 1)',0,0,1,1],['isRain','Raining (0 or 1)',0,0,1,1],['isNight','Late night (0 or 1)',0,0,1,1],['isMember','Customer is a member (0 or 1)',0,0,1,1],['isCoupon','Coupon used (0 or 1)',0,0,1,1],['isFirst','First order offer (0 or 1)',0,0,1,1],['isClean','Cleaning and cutting asked (0 or 1)',0,0,1,1],['isTip','Customer tips (0 or 1)',0,0,1,1]]],
 mix:['Order mix (share of all orders, %)',[['avgG','Average goods value ₹',400,100,2000,10],['avgShops','Average shops per order',1.3,1,3,0.1],['avgKm','Average distance km',3,1,12,0.5],['pSurge','Rush-hour orders %',25,0,100,5],['pRain','Rain orders %',15,0,100,5],['pNight','Late-night orders %',5,0,100,5],['pMember','Orders by members %',0,0,80,5],['pCoupon','Orders with a coupon %',15,0,100,5],['pFirst','First orders %',10,0,100,5],['pClean','Orders with cleaning %',40,0,100,5],['pTip','Orders with a tip %',15,0,100,5],['pUpi','Paid online or UPI %',50,0,100,5],['pFree','Orders with free delivery %',3,0,100,1],['pSmall','Small-basket orders %',10,0,100,5]]],
 shopfee:['Money from shops',[['fee','Commission %',10,0,30,0.5],['adFee','Sponsored listing ₹ per shop a month',0,0,5000,100],['adShare','Shops buying listings %',0,0,100,5],['subFee','Shop tools plan ₹ a month',0,0,2000,50],['subShare','Shops on the plan %',0,0,100,5],['brandAd','Brand ads ₹ a month (masala, oil)',0,0,200000,1000]]],
 custfee:['Money from customers',[['del','Delivery fee ₹',30,0,100,5],['extraShopFee','Each extra shop ₹',10,0,50,5],['freeKm','Km included',8,0,15,1],['kmFee','Extra km fee ₹',0,0,20,1],['freeOver','Free delivery over ₹',1599,0,3000,50],['plat','Platform fee ₹',0,0,25,1],['smallMin','Small basket under ₹',199,0,600,10],['smallFee','Small basket fee ₹',0,0,50,5],['surgeFee','Rush-hour fee ₹',0,0,60,5],['rainFee','Rain fee ₹',0,0,60,5],['nightFee','Late-night fee ₹',0,0,60,5],['cleanFee','Cleaning fee ₹',0,0,80,5],['cleanShop','Shop keeps of cleaning fee %',100,0,100,5],['packFee','Handling fee ₹',0,0,30,1],['memFee','Membership ₹ a month',99,0,499,10],['ordersPerCust','Orders per customer a month',4,1,20,1],['tip','Average tip ₹',20,0,100,5],['bulk','Bulk and hotel supply margin ₹ a month',0,0,500000,5000]]],
 offers:['Offers we give',[['cPct','Coupon %',10,0,60,5],['cCap','Coupon limit ₹',50,0,300,10],['first','First order off ₹',50,0,200,10],['shopShare','Shop pays of discounts %',0,0,100,5]]],
 rider:['Rider pay',[['base','Trip pay ₹ (up to 8 km)',40,20,100,1],['extraPick','Each extra shop ₹',10,0,40,1],['perKm','Per km after 8 km ₹',8,0,20,1],['rSurge','Rush-hour extra ₹',0,0,50,5],['rRain','Rain extra ₹',0,0,50,5],['rNight','Night extra ₹',0,0,50,5],['t1','Daily target 1: trips',10,0,40,1],['b1','Target 1 bonus ₹',0,0,1000,10],['t2','Daily target 2: trips',18,0,50,1],['b2','Target 2 bonus ₹ (replaces 1)',0,0,1500,10],['guar','Daily guarantee ₹',0,0,1500,50],['join','Joining bonus ₹ (after 25 trips)',300,0,2000,50],['refer','Referral bonus ₹',300,0,2000,50],['referShare','Riders who came by referral %',30,0,100,5],['riderLife','Trips a rider stays for',500,25,3000,25]]],
 day:["A rider's day",[['hours','Hours online',8,2,14,0.5],['tph','Trips per hour',1.8,0.5,4,0.1],['days','Days a month',26,5,31,1],['fuel','Petrol ₹ a litre',107,80,140,1],['mileage','Scooter km a litre',45,25,70,1],['deadKm','Empty return km (share of trip) %',60,0,150,10]]],
 cost:['Running costs',[['gw','Payment charges % (online)',2,0,4,0.1],['refund','Refunds and waste % of goods',1,0,6,0.25],['support','Support ₹ per order',3,0,30,1],['tech','Tech and messages ₹ per order',2,0,20,0.5],['gst','GST on our fees (0 or 1)',0,0,1,1]]],
 shopm:['A shop',[['sOrders','Online orders a day',8,1,100,1],['sBasket','Shop sale per order ₹',350,100,2000,10],['sCost','Goods cost % of price',75,40,95,1],['sPack','Packing ₹ per order',6,0,30,1]]],
 big:['Big app, for comparison',[['bFee','Commission %',24,10,35,1],['bGst','GST on commission %',18,0,18,1],['bAds','Ads and discounts paid by shop %',6,0,20,1],['bDel','Delivery fee ₹',40,0,100,5],['bPlat','Platform fee ₹',12,0,25,1],['bBase','Rider base ₹',25,15,60,1],['bKmIn','Km in base',6,2,10,1],['bKm','Per km after ₹',5.5,0,15,0.5]]],
 vs:['Fair comparison',[['drop','Orders lost when charging like big apps %',0,0,80,5]]],
 grow:['Growth plan',[['months','Months to project',24,6,36,1],['areas0','Areas at the start',1,1,10,1],['areaEvery','New area every (months)',3,1,12,1],['areasMax','Most areas',8,1,60,1],['shopsArea','Shops per area',12,1,60,1],['opd0','Orders per shop a day at start',1,0.2,10,0.1],['opd1','Orders per shop a day when mature',7,1,40,0.5],['ramp','Months to mature',9,1,24,1],['season','Festival months lift %',20,0,80,5],['found','Free month for new shops (0 or 1)',1,0,1,1]]],
 fixed:['Fixed costs and money in hand',[['team','Core team ₹ a month',60000,0,1000000,5000],['perArea','Each area ₹ a month (lead, travel)',15000,0,200000,1000],['office','Office, tools, legal ₹ a month',10000,0,200000,1000],['cac','Cost to win a customer ₹',80,0,500,10],['lost','Customers lost a month %',8,0,40,1],['cash','Money in hand ₹',300000,0,10000000,25000]]],
 market:['Your market',[['homes','Homes in your areas',40000,1000,1000000,1000],['reach','Homes that order online %',35,5,100,5],['freq','Orders per home a month (all apps and shops)',6,1,30,1],['mBasket','Value per order ₹',400,100,2000,10],['shareGoal','Share you can win %',5,0.5,50,0.5]]]
};
const DEF={};Object.values(GROUPS).forEach(g=>g[1].forEach(f=>DEF[f[0]]=f[2]));
const PRESETS={base:{},
 swiggy:{fee:24,plat:12,del:40,surgeFee:20,rainFee:25,nightFee:20,smallFee:25,packFee:5,kmFee:6,adFee:1500,adShare:40,pMember:20,pCoupon:40,rSurge:10,rRain:15,b1:100,b2:250,shopShare:50},
 extra:{plat:5,surgeFee:10,rainFee:10,cleanFee:20,cleanShop:60,adFee:500,adShare:25,subFee:299,subShare:20,brandAd:10000,pMember:10,bulk:25000},
 festival:{avgG:650,avgShops:1.8,g:1200,shops:3,pSurge:60,pRain:60,isSurge:1,isRain:1,surgeFee:15,rainFee:15,rSurge:10,rRain:10,opd1:14,pTip:30}};

const km8=(s,km)=>Math.max(0,km-8);
// Daily incentive for a number of trips: the highest target reached pays.
function incentive(s,trips){return trips>=s.t2&&s.b2?s.b2:trips>=s.t1&&s.b1?s.b1:0}
// o = one order: values and probabilities from 0 to 1. The same sums serve one order and the average order.
function econ(s,o){
 const trips=Math.max(1,Math.floor(s.hours*s.tph));
 const member=o.member, free=o.free, extra=Math.max(0,o.shops-1);
 const delivery=(1-free)*(1-member)*(s.del+s.extraShopFee*extra+s.kmFee*Math.max(0,o.km-s.freeKm));
 const platform=s.plat, small=o.small*s.smallFee, surge=o.surge*s.surgeFee, rain=o.rain*s.rainFee, night=o.night*s.nightFee;
 const clean=o.clean*s.cleanFee, pack=s.packFee, tip=o.tip*s.tip;
 const coupon=o.coupon*Math.min(o.g*s.cPct/100,s.cCap), first=o.first*s.first, discount=Math.min(o.g,coupon+first);
 const total=o.g+delivery+platform+small+surge+rain+night+clean+pack+tip-discount;
 const commission=o.g*s.fee/100*(1-(o.freeShops||0));
 const shopDisc=discount*s.shopShare/100, shopClean=clean*s.cleanShop/100;
 const shopGets=o.g-commission-shopDisc+shopClean;
 const trip=s.base+s.extraPick*extra+s.perKm*km8(s,o.km)+o.surge*s.rSurge+o.rain*s.rRain+o.night*s.rNight;
 const daily=incentive(s,trips), guarTop=Math.max(0,s.guar-(trip*trips+daily));
 const boost=(daily+guarTop)/trips, acquire=(s.join+s.refer*s.referShare/100)/s.riderLife;
 const riderCost=trip+boost+acquire;
 const rev={'Commission':commission,'Delivery fee':delivery,'Platform fee':platform,'Small basket fee':small,'Rush, rain and night fees':surge+rain+night,'Cleaning fee (our part)':clean-shopClean,'Handling fee':pack};
 const revenue=Object.values(rev).reduce((a,b)=>a+b,0);
 const cost={'Rider trip pay':trip,'Rider targets and guarantee':boost,'Rider joining and referral':acquire,'Discounts we pay':discount-shopDisc,'Payment charges':o.upi*total*s.gw/100,'Refunds and waste':o.g*s.refund/100,'Support':s.support,'Tech and messages':s.tech,'GST on our fees':s.gst*revenue*18/118};
 const costs=Object.values(cost).reduce((a,b)=>a+b,0);
 return {total,delivery,platform,small,surge,rain,night,clean,pack,tip,discount,commission,shopDisc,shopClean,shopGets,trip,boost,riderGets:trip+boost+tip,rev,revenue,cost,costs,profit:revenue-costs,trips}
}
const oneOrder=s=>({g:s.g,shops:s.shops,km:s.km,surge:s.isSurge,rain:s.isRain,night:s.isNight,member:s.isMember,coupon:s.isCoupon,first:s.isFirst,clean:s.isClean,free:s.g>=s.freeOver?1:0,small:s.g<s.smallMin?1:0,tip:s.isTip,upi:s.pUpi/100});
const avgOrder=(s,freeShops=0)=>({g:s.avgG,shops:s.avgShops,km:s.avgKm,surge:s.pSurge/100,rain:s.pRain/100,night:s.pNight/100,member:s.pMember/100,coupon:s.pCoupon/100,first:s.pFirst/100,clean:s.pClean/100,free:s.pFree/100,small:s.pSmall/100,tip:s.pTip/100,upi:s.pUpi/100,freeShops});
function bigOrder(s,o){
 const commission=o.g*s.bFee/100, shopGets=o.g-commission*(1+s.bGst/100)-o.g*s.bAds/100;
 const rider=s.bBase+s.bKm*Math.max(0,o.km-s.bKmIn);
 return {total:o.g+s.bDel+s.bPlat,shopGets,rider,commission}
}
function riderDay(s){
 const o=avgOrder(s), e=econ(s,o), trips=e.trips;
 const pay=Math.max(e.trip*trips+incentive(s,trips),s.guar), tips=e.tip*trips;
 const km=trips*s.avgKm*(1+s.deadKm/100), fuel=km*s.fuel/s.mileage;
 const bigPay=bigOrder(s,o).rider*trips+tips;
 return {trips,pay,tips,km,fuel,net:pay+tips-fuel,bigNet:bigPay-fuel}
}
function shopMonth(s,opdOverride){
 const n=(opdOverride||s.sOrders)*30, sales=n*s.sBasket, goods=sales*s.sCost/100, pack=n*s.sPack;
 const fee=sales*s.fee/100, ads=s.adFee*s.adShare/100, plan=s.subFee*s.subShare/100;
 const bFee=sales*s.bFee/100*(1+s.bGst/100), bAds=sales*s.bAds/100;
 return {n,sales,goods,pack,fee,ads,plan,net:sales-goods-pack-fee-ads-plan,bFee,bAds,bigNet:sales-goods-pack-bFee-bAds}
}
function project(s){
 const rows=[];let cash=s.cash,prevCust=0,prevShops=0,low=s.cash,even=0;
 for(let m=1;m<=s.months;m++){
  const areas=Math.min(s.areasMax,s.areas0+Math.floor((m-1)/s.areaEvery));
  const shops=areas*s.shopsArea, newShops=Math.max(0,shops-prevShops);
  // each area ramps from its own start month
  let orders=0;
  for(let a=1;a<=areas;a++){const born=a<=s.areas0?1:(a-s.areas0)*s.areaEvery+1, age=m-born, f=Math.min(1,age/s.ramp);
   orders+=s.shopsArea*(s.opd0+(s.opd1-s.opd0)*f)*30}
  orders/=s.avgShops; // an order from two shops counts once
  if(m%12===8||m%12===0) orders*=1+s.season/100; // Onam and Christmas, if month 1 is January
  const freeShare=s.found?newShops/shops:0, e=econ(s,avgOrder(s,freeShare));
  const customers=orders/s.ordersPerCust, members=customers*s.pMember/100;
  const orderRev=e.revenue*orders;
  const other=members*s.memFee+shops*(s.adFee*s.adShare+s.subFee*s.subShare)/100+s.brandAd+s.bulk;
  const variable=e.costs*orders;
  const won=Math.max(0,customers-prevCust*(1-s.lost/100));
  const fixed=s.team+s.perArea*areas+s.office, marketing=won*s.cac;
  const net=orderRev+other-variable-fixed-marketing;
  cash+=net;low=Math.min(low,cash);if(net>0&&!even)even=m;if(net<=0)even=0;
  rows.push({m,areas,shops,orders,customers,members,riders:Math.ceil(orders/30/e.trips),gmv:orders*s.avgG,revenue:orderRev+other,other,variable,fixed,marketing,net,cash});
  prevCust=customers;prevShops=shops;
 }
 return {rows,low,even,need:Math.max(0,-low)}
}
/* ENGINE-END */

const $=(q,el=document)=>el.querySelector(q), $$=(q,el=document)=>[...el.querySelectorAll(q)];
let S={...DEF};
try{Object.assign(S,JSON.parse(localStorage.getItem('fk-lab')||'{}'))}catch(e){}
const R=n=>(n<-0.5?'-':'')+'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
const L=n=>Math.abs(n)>=1e7?(n<0?'-':'')+'₹'+(Math.abs(n)/1e7).toFixed(2)+' Cr':Math.abs(n)>=1e5?(n<0?'-':'')+'₹'+(Math.abs(n)/1e5).toFixed(1)+' L':R(n);
const N=n=>Math.round(n).toLocaleString('en-IN');
const cls=n=>n<-0.5?' class="neg"':'';
const tile=(k,v,c='',sub='')=>`<div class="tile ${c}"><small>${k}</small><b>${v}</b>${sub?`<small>${sub}</small>`:''}</div>`;
const rows=list=>list.map(([k,v,t])=>`<div class="r${t?' t':''}"><span>${k}</span><b${cls(v)}>${R(v)}</b></div>`).join('');
const card=(h,body)=>`<div class="card"><h2>${h}</h2>${body}</div>`;
const bars=(list,fmt=R)=>{const max=Math.max(1,...list.map(x=>Math.abs(x[1])));return list.map(([k,v,c])=>`<div class="hb"><span>${k}</span><span><i class="${c||v<0?'c':''}" style="width:${Math.abs(v)/max*100}%"></i></span><b>${fmt(v)}</b></div>`).join('')};

const PAGES={
 order:['One order',['order','custfee','shopfee','offers','rider','cost','big'],s=>{
  const o=oneOrder(s),e=econ(s,o),b=bigOrder(s,o);
  return `<div class="tiles">${tile('Customer pays',R(e.total),'sky')}${tile('Shop gets',R(e.shopGets),'mint')}${tile('Rider gets',R(e.riderGets),'sand')}${tile('FrescoKart keeps',R(e.profit),e.profit<0?'blush':'lime','after all per-order costs')}</div>
  <div class="cols">${card("Customer's bill",rows([['Goods',o.g],['Delivery',e.delivery],['Platform fee',e.platform],['Small basket fee',e.small],['Rush, rain, night',e.surge+e.rain+e.night],['Cleaning',e.clean],['Handling',e.pack],['Tip',e.tip],['Offers',-e.discount],['Total',e.total,1]]))}
  ${card('Shop payout',rows([['Goods sold',o.g],['Commission',-e.commission],['Share of discount',-e.shopDisc],['Cleaning fee',e.shopClean],['Shop gets',e.shopGets,1]]))}
  ${card('Rider',rows([['Trip pay',e.trip],['Targets and guarantee, per trip',e.boost],['Tip',e.tip],['Rider gets',e.riderGets,1]]))}</div>
  <div class="cols">${card('Our revenue streams',bars(Object.entries(e.rev))+rows([['Revenue',e.revenue,1]]))}${card('Our costs',bars(Object.entries(e.cost).map(x=>[x[0],x[1],1]))+rows([['Costs',e.costs,1],['Left for us',e.profit,1]]))}</div>
  ${card('Same order: us and a big app',`<div class="scroll"><table><tr><th></th><th>FrescoKart</th><th>Big app</th></tr><tr><td>Customer pays (before offers and tips on theirs)</td><td>${R(e.total)}</td><td>${R(b.total)}</td></tr><tr><td>Shop gets</td><td>${R(e.shopGets)}</td><td>${R(b.shopGets)}</td></tr><tr><td>Rider trip pay</td><td>${R(e.trip)}</td><td>${R(b.rider)}</td></tr></table></div>`)}`}],
 streams:['Revenue streams',['mix','shopfee','custfee','offers','cost'],s=>{
  const p=project(s),last=p.rows[p.rows.length-1],e=econ(s,avgOrder(s)),n=last.orders;
  const list=Object.entries(e.rev).map(([k,v])=>[k,v*n]);
  list.push(['Membership',last.members*s.memFee],['Sponsored listings',last.shops*s.adFee*s.adShare/100],['Shop tools plan',last.shops*s.subFee*s.subShare/100],['Brand ads',s.brandAd],['Bulk and hotel supply',s.bulk]);
  list.sort((a,b)=>b[1]-a[1]);const tot=list.reduce((a,x)=>a+x[1],0);
  return `<div class="tiles">${tile('Revenue in month '+last.m,L(tot),'mint')}${tile('Revenue per order',R(e.revenue),'sky')}${tile('Cost per order',R(e.costs),'sand')}${tile('Left per order',R(e.profit),e.profit<0?'blush':'lime')}</div>
  ${card('Where the money would come from, month '+last.m,bars(list,L))}
  ${card('What each switch is worth a month',`<p class="note">Change from what you have now if only this one is switched on or raised.</p>`+bars([['Platform fee +₹5',{plat:s.plat+5}],['Commission +2%',{fee:s.fee+2}],['Delivery fee +₹10',{del:s.del+10}],['Rush fee ₹15',{surgeFee:s.surgeFee+15}],['Cleaning fee ₹20 (ours)',{cleanFee:s.cleanFee+20,cleanShop:0}],['Listings ₹500, 30% of shops',{adFee:s.adFee+500,adShare:Math.max(s.adShare,30)}],['Shop plan ₹299, 25%',{subFee:s.subFee+299,subShare:Math.max(s.subShare,25)}],['Members 10% more',{pMember:s.pMember+10}],['Coupons stopped',{pCoupon:0}],['One more shop per order +0.3',{avgShops:s.avgShops+0.3,avgG:s.avgG*1.2}],['Trip pay -₹5',{base:s.base-5}]].map(([k,d])=>{const q=project({...s,...d}).rows;return [k,q[q.length-1].net-last.net]}).sort((a,b)=>b[1]-a[1]),L))}
  <p class="note">These sums do not guess how customers react. A higher fee usually means fewer orders.</p>`}],
 rider:['Rider',['day','rider','mix','big'],s=>{
  const d=riderDay(s),o=avgOrder(s),e=econ(s,o);
  const ex=[['Short trip',{km:2,shops:1,surge:0,rain:0}],['Two shops',{km:3,shops:2,surge:0,rain:0}],['Long trip, 12 km',{km:12,shops:1,surge:0,rain:0}],['Rush hour',{km:3,shops:1,surge:1,rain:0}],['Rain and rush, 3 shops',{km:6,shops:3,surge:1,rain:1}]];
  return `<div class="tiles">${tile('Trips a day',d.trips,'sky')}${tile('Take home a day',R(d.net),'lime','after petrol')}${tile('Take home a month',L(d.net*s.days),'mint',s.days+' days')}${tile('Per hour',R(d.net/s.hours),'sand')}</div>
  <div class="cols">${card('The day',rows([['Trip pay and targets',d.pay],['Tips',d.tips],['Petrol ('+N(d.km)+' km)',-d.fuel],['Take home',d.net,1]]))}
  ${card('Against a big app, a month',bars([['FrescoKart',d.net*s.days],['Big app base pay',d.bigNet*s.days,1]],L)+'<p class="note">Big app figure has no surge or incentives, so real pay there can be higher.</p>')}</div>
  ${card('Ride by ride',`<div class="scroll"><table><tr><th>Ride</th><th>Rider pay</th><th>Petrol</th><th>Big app</th><th>We keep</th></tr>${ex.map(([k,x])=>{const q={...o,...x},r=econ(s,q);return `<tr><td>${k}</td><td>${R(r.trip)}</td><td>${R(x.km*(1+s.deadKm/100)*s.fuel/s.mileage)}</td><td>${R(bigOrder(s,q).rider)}</td><td${cls(r.profit)}>${R(r.profit)}</td></tr>`}).join('')}</table></div>`)}
  ${card('Trips a day and pay',bars([4,8,12,16,20,24].map(t=>{const h=t/s.tph,q=riderDay({...s,hours:h+0.001});return [t+' trips ('+h.toFixed(1)+' h)',q.net]})))}`}],
 shop:['Shop',['shopm','shopfee','big'],s=>{
  const m=shopMonth(s);
  return `<div class="tiles">${tile('Sales a month',L(m.sales),'sky',N(m.n)+' orders')}${tile('Shop keeps with us',L(m.net),'lime','after goods and packing')}${tile('With a big app',L(m.bigNet),'blush')}${tile('Extra with us',L(m.net-m.bigNet),'mint','a month')}</div>
  <div class="cols">${card('With FrescoKart',rows([['Sales',m.sales],['Goods',-m.goods],['Packing',-m.pack],['Commission',-m.fee],['Listings and plan (average)',-m.ads-m.plan],['Keeps',m.net,1]]))}${card('With a big app',rows([['Sales',m.sales],['Goods',-m.goods],['Packing',-m.pack],['Commission and GST',-m.bFee],['Ads and discounts',-m.bAds],['Keeps',m.bigNet,1]]))}</div>
  ${card('Orders a day and monthly gain',bars([3,5,8,12,20,30].map(n=>[n+' a day',shopMonth(s,n).net]),L))}
  <p class="note">Rent, staff and power are left out, because the shop pays them with or without online orders.</p>`}],
 growth:['Projections',['grow','fixed','mix','shopfee','custfee','rider','cost','offers'],s=>{
  const cases=[['Careful',{opd1:s.opd1*0.6,cac:s.cac*1.4,lost:s.lost*1.3,avgG:s.avgG*0.85},'#C8380A','6 4'],['Your plan',{},'#006B48',''],['Strong',{opd1:s.opd1*1.4,cac:s.cac*0.8,avgG:s.avgG*1.1},'#2C78B8','2 3']].map(c=>({name:c[0],p:project({...s,...c[1]}),col:c[2],dash:c[3]}));
  const p=cases[1].p,last=p.rows[p.rows.length-1];
  const chart=(key,title)=>{const all=cases.flatMap(c=>c.p.rows.map(r=>r[key])),hi=Math.max(0,...all),lo=Math.min(0,...all),W=760,H=250,x=i=>70+i*(W-80)/(s.months-1),y=v=>10+(hi-v)/((hi-lo)||1)*(H-40);
   return card(title,`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}, three cases">${[hi,0,lo].filter((v,i)=>i!==0||y(0)-y(hi)>16).map(v=>`<line x1="70" x2="${W-10}" y1="${y(v)}" y2="${y(v)}" stroke="#E4EAE2"/><text x="64" y="${y(v)+4}" text-anchor="end">${L(v)}</text>`).join('')}${p.rows.map((r,i)=>i%3===0?`<text x="${x(i)}" y="${H-6}" text-anchor="middle">M${r.m}</text>`:'').join('')}${cases.map(c=>`<polyline fill="none" stroke="${c.col}" stroke-width="2.5" stroke-dasharray="${c.dash}" points="${c.p.rows.map((r,i)=>x(i)+','+y(r[key])).join(' ')}"/>`).join('')}</svg><p class="note">${cases.map(c=>`<span style="color:${c.col}">${c.dash?'┅':'━'}</span> ${c.name}: ${L(c.p.rows[c.p.rows.length-1][key])}`).join(' &nbsp; ')}</p>`)};
  const sens=[['Orders per shop','opd1'],['Basket value','avgG'],['Commission','fee'],['Delivery fee','del'],['Trip pay','base'],['Cost per customer','cac'],['Team cost','team'],['Shops per area','shopsArea'],['Shops per order','avgShops']].map(([k,key])=>{const at=f=>{const q=project({...s,[key]:s[key]*f}).rows;return q[q.length-1].net};return [k,at(1.2)-last.net,at(0.8)-last.net]}).sort((a,b)=>Math.abs(b[1]-b[2])-Math.abs(a[1]-a[2]));
  return `<div class="tiles">${tile('Profit in month '+last.m,L(last.net),last.net<0?'blush':'lime')}${tile('Monthly profit from',p.even?'Month '+p.even:'Not yet','mint')}${tile('Extra money needed',L(p.need),p.need?'blush':'sky','beyond money in hand')}${tile('Orders a day, month '+last.m,N(last.orders/30),'sand',N(last.riders)+' riders, '+N(last.shops)+' shops')}</div>
  ${card('What it takes to break even',(()=>{const e=econ(s,avgOrder(s)),fx=last.fixed+last.marketing,need=fx-last.other;return rows([['Left per order after order costs',e.profit],['Fixed and marketing costs, month '+last.m,fx],['Covered by monthly income (ads, members, plans)',last.other]])+`<p class="note">${need<=0?'Monthly income already covers the fixed costs.':e.profit<=0?'Each order loses money, so more orders lose more. Raise what an order earns or cut what it costs.':'You need about '+N(need/e.profit/30)+' orders a day. The plan reaches '+N(last.orders/30)+'.'}</p>`})())}
  ${chart('net','Profit each month')}${chart('cash','Money in hand')}
  ${card('What moves month '+last.m+' profit most',`<div class="scroll"><table><tr><th>Setting</th><th>20% more</th><th>20% less</th></tr>${sens.map(x=>`<tr><td>${x[0]}</td><td${cls(x[1])}>${L(x[1])}</td><td${cls(x[2])}>${L(x[2])}</td></tr>`).join('')}</table></div>`)}
  ${card('Month by month',`<div class="bar"><button id="csv">Download CSV</button></div><div class="scroll"><table><tr>${['Month','Areas','Shops','Orders','Riders','Goods sold','Our revenue','Order costs','Fixed','Marketing','Profit','Money in hand'].map(h=>`<th>${h}</th>`).join('')}</tr>${p.rows.map(r=>`<tr><td>${r.m}</td><td>${r.areas}</td><td>${r.shops}</td><td>${N(r.orders)}</td><td>${r.riders}</td><td>${L(r.gmv)}</td><td>${L(r.revenue)}</td><td>${L(r.variable)}</td><td>${L(r.fixed)}</td><td>${L(r.marketing)}</td><td${cls(r.net)}>${L(r.net)}</td><td${cls(r.cash)}>${L(r.cash)}</td></tr>`).join('')}</table></div>`)}`}],
 market:['Market size',['market','mix','shopfee','custfee'],s=>{
  const buying=s.homes*s.reach/100,all=buying*s.freq*s.mBasket,ours=all*s.shareGoal/100,orders=ours/s.mBasket,e=econ(s,{...avgOrder(s),g:s.mBasket});
  return `<div class="tiles">${tile('All food shopping by these homes',L(s.homes*s.freq*s.mBasket),'sky','a month')}${tile('By homes that order online',L(all),'mint','a month')}${tile('Your share',L(ours),'lime',N(orders/30)+' orders a day')}${tile('Your revenue from it',L(orders*e.revenue),'sand',L(orders*e.profit)+' left after order costs')}</div>
  ${card('Share of the market',bars([1,3,5,10,20].map(x=>[x+'% share, revenue a year',orders/(s.shareGoal||1)*x*e.revenue*12]),L))}
  <p class="note">These are your own assumptions, not market research. Check homes per area against ward or census figures.</p>`}],
 compare:['Compare',['vs'],s=>{
  // Each preset keeps your growth, cost and market numbers, and changes only what the preset itself sets.
  const own={...s};Object.keys(PRESETS).forEach(n=>Object.keys(PRESETS[n]).forEach(k=>own[k]=DEF[k]));
  const cols=[['Your settings now',s],['Pilot today',own],['All our extras',{...own,...PRESETS.extra}],['Rainy festival',{...own,...PRESETS.festival}],['Big-app fees',{...own,...PRESETS.swiggy,opd0:own.opd0*(1-s.drop/100),opd1:own.opd1*(1-s.drop/100)}]]
   .map(([name,c])=>{const e=econ(c,avgOrder(c)),p=project(c),last=p.rows[p.rows.length-1];return {name,c,e,p,last,rider:riderDay(c).net*c.days,shop:shopMonth(c).net}});
  const big=cols[cols.length-1];
  const metrics=[['One average order'],['Customer pays',x=>x.e.total,R,-1],['Shop gets',x=>x.e.shopGets,R,1],['Rider gets',x=>x.e.riderGets,R,1],['FrescoKart revenue',x=>x.e.revenue,R,1],['FrescoKart keeps',x=>x.e.profit,R,1],
   ['A month'],['Rider takes home',x=>x.rider,L,1],['Shop keeps',x=>x.shop,L,1],
   ['Month '+big.last.m+' of the plan'],['Orders a day',x=>x.last.orders/30,N,1],['FrescoKart revenue',x=>x.last.revenue,L,1],['FrescoKart profit',x=>x.last.net,L,1],['Extra money needed',x=>x.p.need,L,-1]];
  const table=metrics.map(([label,get,fmt,good])=>{if(!get)return `<tr><th colspan="${cols.length+1}" style="text-align:left;padding-top:16px">${label}</th></tr>`;
   return `<tr><td>${label}</td>${cols.map(x=>{const v=get(x),d=v-get(big),same=x===big||Math.abs(d)<0.5;return `<td><b${cls(v)}>${fmt(v)}</b>${same?'':`<br><small class="${d*good>0?'up':'neg'}">${d>0?'+':''}${fmt(d)}</small>`}</td>`}).join('')}</tr>`}).join('')
   +`<tr><td>Monthly profit from</td>${cols.map(x=>`<td>${x.p.even?'Month '+x.p.even:'Not yet'}</td>`).join('')}</tr>`;
  const set=[cols[1],cols[2],cols[3],big];
  const diff=Object.values(GROUPS).flatMap(g=>g[1]).filter(([k])=>!['opd0','opd1'].includes(k)&&set.some(x=>x.c[k]!==set[0].c[k]));
  return `${card('Your presets against big-app fees',`<div class="scroll"><table><tr><th></th>${cols.map(x=>`<th>${x.name}</th>`).join('')}</tr>${table}</table></div><p class="note">The small figure is the gap from the big-app column: green is better for that person, orange is worse. Order numbers are the same in every column except for the loss you set for big-app fees and the festival preset. "Big-app fees" means our business charging what the big apps charge, with the rush and rain pay and targets that preset adds, not what a big app really pays its riders. The festival column also has a bigger basket.</p>`)}
  <div class="cols">${card('Profit in month '+big.last.m,bars(cols.map(x=>[x.name,x.last.net]),L))}${card('Shop keeps a month',bars(cols.map(x=>[x.name,x.shop]),L))}</div>
  ${card('Settings that differ between the presets',`<div class="scroll"><table><tr><th>Setting</th>${set.map(x=>`<th>${x.name}</th>`).join('')}</tr>${diff.map(([k,label])=>`<tr><td class="w">${label}</td>${set.map(x=>`<td>${+(+x.c[k]).toFixed(2)}</td>`).join('')}</tr>`).join('')}</table></div>`)}`}],
 features:['Features',[],()=>card('Big-app features and ours',`<div class="scroll"><table><tr><th>Feature</th><th style="text-align:left">Big apps</th><th style="text-align:left">FrescoKart</th></tr>${[
  ['Search, categories, basket, reorder','Yes','Built'],['One order from several shops','Rare','Built, our edge'],['Shop sets its own price and weight','Partly','Built, our edge'],['Shop ring, accept, stock, earnings','Yes','Built'],['Rider trips and money record','Yes','Built'],['Shops near you, by location','Yes','Build first'],['Complaints and refunds','Yes','Build first'],['Alerts when the app is closed','Yes','Build first'],['Rush and rain pricing','Yes','Simulate here'],['Coupons and offers','Yes','Simulate here'],['Membership','Yes','Simulate here'],['Rider targets and guarantees','Yes','Simulate here'],['Ratings and reviews','Yes','Next'],['Online payment','Yes','Next'],['Live rider map','Yes','Later'],['Sponsored listings','Yes','Optional; we promise none today'],['Pre-order tonight for fresh catch','Scheduled slots','Our extra, next'],["Today's catch board",'No','Our extra, next'],['Cleaning and cut choices','Limited','Our extra, next'],['Malayalam shop app and voice stock','Limited','Our extra, later'],["Tomorrow's buying list for shops",'No','Our extra, later'],['Evening clearance','Some','Our extra, later'],['Neighbour group delivery','Limited','Our extra, later'],['Hotel and bulk supply','Separate service','Our extra, later']].map(f=>`<tr><td class="w">${f[0]}</td><td class="w">${f[1]}</td><td class="w">${f[2]}</td></tr>`).join('')}</table></div><p class="note">Big-app column is a general view, not checked feature by feature.</p>`)]
};

function controls(groups){return groups.map((g,i)=>`<details${i?'':' open'}><summary>${GROUPS[g][0]}</summary>${GROUPS[g][1].map(([k,label,,min,max,step])=>max===1&&step===1?`<label class="yn"><span>${label.replace(' (0 or 1)','')}</span><input type="checkbox" data-k="${k}" min="0" max="1"></label>`:`<label><span>${label}</span><input type="number" data-k="${k}" min="${min}" max="${max}" step="${step}" inputmode="decimal" aria-label="${label}"><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" aria-label="${label} slider"></label>`).join('')}</details>`).join('')}
let cur='';
function fill(skip){$$('[data-k]').forEach(i=>{if(i===skip)return;if(i.type==='checkbox')i.checked=+S[i.dataset.k]===1;else i.value=+(+S[i.dataset.k]).toFixed(2)})}
function draw(){$('#out').innerHTML=PAGES[cur][2](S);const c=$('#csv');if(c)c.onclick=csv}
function show(){
 cur=PAGES[location.hash.slice(1)]?location.hash.slice(1):'order';
 $('#nav').innerHTML=Object.entries(PAGES).map(([k,p])=>`<a href="#${k}"${k===cur?' aria-current="page"':''}>${p[0]}</a>`).join('');
 const g=PAGES[cur][1];
 $('#main').innerHTML=`<div class="page"${g.length?'':' style="grid-template-columns:minmax(0,1fr)"'}>${g.length?`<div class="ctl">${controls(g)}</div>`:''}<div class="out" id="out"></div></div>`;
 fill();draw()
}
function keep(){try{localStorage.setItem('fk-lab',JSON.stringify(S))}catch(e){}}
function csv(){const r=project(S).rows,k=Object.keys(r[0]),a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([k.join(','),...r.map(x=>k.map(c=>Math.round(x[c])).join(','))].join('\n'));a.download='frescokart-projection.csv';a.click()}
let timer;
document.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k||e.target.value==='')return;
 const f=+e.target.min,t=+e.target.max,v=e.target.type==='checkbox'?+e.target.checked:+e.target.value;if(!isFinite(v))return;
 S[k]=Math.min(t,Math.max(f,v));fill(e.target);keep();clearTimeout(timer);timer=setTimeout(draw,60)});
document.addEventListener('change',e=>{if(e.target.dataset.k)fill()});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.preset){S={...DEF,...PRESETS[b.dataset.preset]};$$('[data-preset]').forEach(x=>x.setAttribute('aria-pressed',x===b));keep();fill();draw()}
 if(b.id==='save'){try{localStorage.setItem('fk-lab-saved',JSON.stringify(S));b.textContent='Saved'}catch(x){b.textContent='Could not save'}}
 if(b.id==='load'){const v=localStorage.getItem('fk-lab-saved');if(v){S={...DEF,...JSON.parse(v)};keep();fill();draw()}else b.textContent='Nothing saved yet'}
});
addEventListener('hashchange',show);show();
"""

PAGE = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="robots" content="noindex"><title>FrescoKart money lab</title>'
        '<link rel="icon" href="/img/symbol-colour.svg" type="image/svg+xml">'
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap">'
        "<style>" + STYLE + "</style></head><body>" + BODY + "<script>" + SCRIPT + "</script></body></html>")
