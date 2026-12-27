import "./style.css";
import {createMap,geography,riderRoute} from "./map.js";
import {analytics,history} from "./analytics.js";
import {setupOperationsDrawer} from "./operations-drawer.js";
const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)], set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v};
const names={"baseline":"Baseline","dinner-rush":"Dinner rush","road-closure":"Road closure","monsoon":"Monsoon","rider-shortage":"Rider shortage"};
const clock=m=>[Math.floor((960+m)/60)%24,(960+m)%60].map(v=>String(v).padStart(2,"0")).join(":");
const id=(prefix,n)=>prefix+"-"+String(n).padStart(3,"0");
const isLive=!!q("#geo-map");
let g,map,s,socket,generation=0,tab="orders",selection,selectedCoord,historyTime=0;
const mode=(b,on)=>{b.classList.toggle("active-control",on);b.classList.toggle("inactive-control",!on);b.setAttribute("aria-pressed",String(on))};
function notice(message){const el=q("#notice");el.hidden=!message;el.textContent=message}
function setupScenarioPicker(){
 const picker=q("#scenario-picker"), trigger=q("#scenario-trigger"), options=q("#scenario-options");
 function expand(open){
   trigger.setAttribute("aria-expanded",String(open));
   options.inert=!open;
 }
 picker.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse")expand(true)});
 picker.addEventListener("pointerleave",e=>{
   if(e.pointerType==="mouse"&&!options.querySelector(":focus-visible"))expand(false);
 });
 trigger.addEventListener("click",e=>{
   if(e.detail && e.pointerType==="mouse")expand(true);
   else expand(options.inert);
 });
 trigger.addEventListener("keydown",e=>{
   if(e.key!=="ArrowDown")return;
   e.preventDefault();
   expand(true);
   options.querySelector('[aria-pressed="true"]').focus();
 });
 picker.addEventListener("keydown",e=>{
   if(e.key!=="Escape")return;
   trigger.focus();
   expand(false);
 });
 options.addEventListener("click",e=>{
   if(!e.target.closest("[data-scenario]")||e.pointerType==="mouse")return;
   trigger.focus();
   expand(false);
 });
 picker.addEventListener("focusout",e=>{if(!picker.contains(e.relatedTarget))expand(false)});
 document.addEventListener("pointerdown",e=>{if(!picker.contains(e.target))expand(false)});
}
async function request(path,body){const res=await fetch(path,body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!res.ok)throw Error("Request failed ("+res.status+"). "+(await res.text()).slice(0,150));return res.json()}
async function command(path,body={}){render(await request("/api/runs/"+s.id+"/"+path,body))}
function attach(data){
 generation++;socket?.close();sessionStorage.setItem("gridlock.run",data.id);selection=null;render(data);const target=Number(new URLSearchParams(location.search).get("incident"));if(isLive&&target&&s.orders.some(o=>o.id===target))select("orders",target,true);const seq=generation;
 function connect(){if(seq!==generation)return;
 socket=new WebSocket((location.protocol==="https:"?"wss://":"ws://")+location.host+"/ws/runs/"+data.id);
 socket.onmessage=e=>{if(seq===generation){notice("");render(JSON.parse(e.data))}};
 socket.onclose=()=>{if(seq===generation){notice("Reconnecting to the simulation…");setTimeout(connect,1200)}}}
 connect();
}
function shortest(start,end){
 const dist=new Map([[start,{minutes:0,km:0}]]),done=new Set();
 while(true){
 const next=[...dist].filter(([n])=>!done.has(n)).sort((a,b)=>a[1].minutes-b[1].minutes)[0];if(!next)return null;
 const [a,base]=next;if(a===end)return base;done.add(a);
 for(const e of g.edges){if(e.a!==a||s.blocked.some(([u,v])=>u===a&&v===e.b))continue;
 const minutes=base.minutes+e.minutes;if(minutes<(dist.get(e.b)?.minutes??Infinity))dist.set(e.b,{minutes,km:base.km+e.km})}}
}
function trip(o,r){
 if(!r||!o||o.status==="Delivered")return null;
 const remaining=riderRoute(r,g);
 if(o.status==="Assigned"){const second=shortest(o.pickup,o.dest);remaining.km+=second.km;remaining.minutes+=second.minutes}
 if(s.active.Monsoon)remaining.minutes/=.55;
 return remaining;
}
function select(type,n,center=false){selection={type,n};const panel=q("#inspection-panel");if(!panel)return;panel.classList.remove("hidden");panel.hidden=false;inspect();if(center&&selectedCoord)map?.center(selectedCoord)}
function inspect(){
 if(!selection){q("#inspection-panel").hidden=true;map?.highlight(null);return}
 const {type,n}=selection;let title,status,subtitle,values,notes,r;
 if(type==="merchants"){
 const orders=s.orders.filter(o=>o.pickup===n&&o.status!=="Delivered");
 title=g.nodes[n].name+(n===0||n===9?" warehouse":" kitchen");status="Operational";subtitle="Synthetic merchant · "+g.nodes[n].name;
 values=[["Active orders",orders.length],["Preparing",orders.filter(o=>o.status==="Preparing").length],["Ready",orders.filter(o=>o.status==="Ready").length],["Operating point",n+1]];
 notes="Select a dispatch from the operations feed to inspect its rider.";selectedCoord=g.nodes[n].coord;
 }else{
 const o=type==="orders"?s.orders.find(o=>o.id===n):s.orders.find(o=>o.id===s.riders[n-1]?.order);
 r=type==="riders"?s.riders[n-1]:s.riders.find(r=>r.id===o?.rider&&r.order===o?.id);
 status=o?.status??(r?.offline?"Offline":"Idle");const t=trip(o,r);
 title=type==="orders"?id("ORD",n):id("RDR",n);
 subtitle=o?g.nodes[o.pickup].name+" → "+g.nodes[o.dest].name:g.nodes[r.node].name;
 selectedCoord=g.nodes[r?.node??o.dest].coord;
 values=[["Remaining road",t?t.km.toFixed(2)+" km":"—"],["Delivery ETA",t?Math.ceil(t.minutes)+" min":status==="Delivered"?clock(o.times.Delivered):"Awaiting dispatch"],["Rider",r?id("RDR",r.id):o?.rider?id("RDR",o.rider):"—"],["Promise",o?clock(o.due)+" IST":"—"]];
 notes=t?"Estimated from the current road route and scenario speed.":status==="Delivered"?"Completed delivery · "+o.road_km.toFixed(2)+" km travelled.":"Synthetic fleet and delivery activity.";
 }
 set("inspect-type-tag",type==="merchants"?"FACILITY":type==="orders"?"DELIVERY":"RIDER");set("inspect-status-tag",status);set("inspect-title",title);set("inspect-subtitle",subtitle);set("inspect-notes",notes);
 values.forEach(([label,value],i)=>{set("inspect-k"+(i+1)+"-label",label);set("inspect-k"+(i+1)+"-val",value)});map?.highlight(r?.id);
}
function feed(){
 const panel=q("#panel-"+tab);let list=[];
 if(tab==="orders")list=s.orders.slice().reverse().sort((a,b)=>Number(a.status==="Delivered")-Number(b.status==="Delivered")).slice(0,75).map(o=>{
 const r=o.rider?s.riders[o.rider-1]:null,t=trip(o,r);
 return [o.id,id("ORD",o.id),t?Math.ceil(t.minutes)+"m ETA":o.status,g.nodes[o.pickup].name+" → "+g.nodes[o.dest].name,(o.rider?id("RDR",o.rider)+" · ":"")+o.status]});
 if(tab==="riders")list=s.riders.map(r=>[r.id,id("RDR",r.id),r.offline?"Offline":r.order?"On route":"Idle",g.nodes[r.node].name,r.order?id("ORD",r.order):"No active assignment"]);
 if(tab==="incidents"){
 const items=Object.keys(s.active).map(n=>[n,"SCENARIO",s.active[n]-s.minute+"m left",n,"Synthetic disruption"]);
 const late=s.orders.filter(o=>o.status!=="Delivered"&&o.due<s.minute).map(o=>[o.id,id("ORD",o.id),"+"+(s.minute-o.due)+"m","SLA exceeded",g.nodes[o.dest].name]);
 list=[...items,...late];}
 panel.innerHTML=list.map(([i,k,b,title,sub])=>'<button class="entry" data-item="'+i+'"><div class="top">'+k+'<span>'+b+'</span></div><strong>'+title+'</strong><small>'+sub+'</small></button>').join("")||'<p class="quiet">No active incidents.</p>';
}
function render(data){
 s=data;if(s.error)notice("Storage unavailable. Reload to retry saving this run.");
 const scenario=Object.keys(s.active)[0]||"Baseline";
 set("header-scenario-label",scenario==="Baseline"?"Baseline Flow":scenario);set("header-clock","Sim time · "+clock(s.minute)+" IST");
 if(!isLive){analytics(s,g);if(Date.now()-historyTime>5000){historyTime=Date.now();history(s.id,replay).catch(e=>notice(e.message))}return}
 map?.update(s);set("metric-orders",s.metrics.active);const prev=s.trend.at(-2);const delta=s.metrics.active-(prev?.active??0);set("metric-orders-delta",(delta>=0?"+":"")+delta+"/m");set("metric-riders",s.metrics.available);set("fleet-count","/ "+s.riders.length);set("metric-eta",s.metrics.average??"—");set("metric-ontime",s.metrics.ontime==null?"—":s.metrics.ontime+"%");
 set("scenario-current",scenario);
 all("[data-scenario]").forEach(b=>b.setAttribute("aria-pressed",String(names[b.dataset.scenario]===scenario)));all("[data-speed]").forEach(b=>mode(b,+b.dataset.speed===s.speed));
 set("ops-live-count",s.error?"OFFLINE":s.running?"LIVE":"FINISHED");
 const progress=q("#delivery-progress");
 progress.max=s.config.limit;
 progress.value=s.metrics.delivered;
 set("delivery-total",s.metrics.delivered+" / "+s.config.limit);
 feed();inspect();
}
async function replay(source){
 try{const r=await request("/api/runs/"+source+"/replay",{});
 if(s.running)await command("pause");
 sessionStorage.setItem("gridlock.replay",r.id);
 sessionStorage.setItem("gridlock.run",r.id);location.assign("/")}
 catch(e){notice(e.message)}
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b||!s)return;
 try{
 if(b.dataset.scenario)await command("scenarios",{name:names[b.dataset.scenario]});
 if(b.dataset.speed)await command("speed",{speed:+b.dataset.speed});
 if(b.id==="reset-sim-btn"){
   const next=await request("/api/runs",s.config);
   if(s.running)await command("pause");
   sessionStorage.removeItem("gridlock.replay");
   await openLiveRun(next);
 }
 if(b.classList.contains("ops-tab")){tab=b.id.slice(4);all(".ops-tab").forEach(t=>{const active=t===b;t.setAttribute("aria-selected",active);t.style.color=active?"#ff7a1a":"#a1a1aa";t.style.borderColor=active?"#ff7a1a":"transparent";q("#panel-"+t.id.slice(4)).hidden=!active});feed()}
 if(b.dataset.item){const n=Number(b.dataset.item);if(Number.isFinite(n))select(tab==="incidents"?"orders":tab,n,true);else if(s.closed)map?.center(g.nodes[s.closed[0]].coord);else notice(b.dataset.item+" is active until "+clock(s.active[b.dataset.item])+" IST.")}
 if(b.id==="close-inspect-btn"){selection=null;inspect()}
 if(b.id==="inspect-action-secondary"&&selectedCoord)map?.center(selectedCoord);
 if(b.dataset.layer&&map)mode(b,map.layer(b.dataset.layer));
 if(b.dataset.cam&&map){map.camera(b.dataset.cam);all("[data-cam]").forEach(el=>mode(el,b===el))}
 if(b.id==="zoom-in-btn")map?.zoom(1);if(b.id==="zoom-out-btn")map?.zoom(-1);
 if(b.dataset.range){all("[data-range]").forEach(el=>mode(el,el===b));q(({rush:"#comparison",monsoon:"#history","24h":"#kpis"})[b.dataset.range]).scrollIntoView({behavior:"smooth"})}
 }catch(err){notice(err.message)}
});
async function openLiveRun(data){
 const finished=data.metrics.delivered>=data.config.limit||data.id===sessionStorage.getItem("gridlock.replay");
 if(!data.running&&(data.error||!finished)){
   data=await request("/api/runs/"+data.id+"/start",{});
 }
 attach(data);
}
async function init(){
 if(isLive){setupOperationsDrawer();setupScenarioPicker()}
 g=await geography();
 if(isLive){
 try{map=createMap(g,(type,n)=>select(type,n));mode(q('[data-layer="labels"]'),true)}catch(e){q("#source-note").textContent="Map rendering unavailable · Operations feed active"}
 }else{const comp=document.createElement("section");comp.id="comparison";q("#history").before(comp)}
 const run=sessionStorage.getItem("gridlock.run");
 if(run){const response=await fetch("/api/runs/"+run+"/state");if(response.ok){const data=await response.json();if(!data.archived&&data.geography==="guwahati-v1"){await openLiveRun(data);return}}}
 await openLiveRun(await request("/api/runs",{}));
}
init().catch(e=>notice(e.message));
