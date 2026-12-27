import distance from "@turf/distance";
const q=s=>document.querySelector(s);
const num=(v,end="")=>v==null?"—":Number(v.toFixed(1))+end;
const mean=arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
const percent=(a,b)=>b?100*a/b:null;
const table=(selector,rows,empty,cols)=>{q(selector).innerHTML=rows.length?rows.join(""):'<tr><td colspan="'+cols+'">'+empty+'</td></tr>'};
export async function history(current,replay){
 const res=await fetch("/api/runs");if(!res.ok)throw Error("Run history unavailable");
 const all=await res.json();
 table("#history tbody",all.map(r=>'<tr><td class="text-primary font-mono">'+r.id.slice(0,8)+'</td><td>'+r.scenario+'</td><td>'+r.orders+'</td><td>'+num(r.average," min")+'</td><td>'+num(r.ontime,"%")+'</td><td><button class="text-primary" data-replay="'+r.id+'">Replay run</button></td></tr>'),"No recorded runs",6);
 q("#history tbody").onclick=e=>{const id=e.target.closest("[data-replay]")?.dataset.replay;if(id)replay(id)};
}
export function analytics(s,g){
 const completed=s.orders.filter(o=>o.status==="Delivered"), dispatched=s.orders.filter(o=>o.rider!=null);
 const groups=g.nodes.map((n,i)=>{
 const orders=s.orders.filter(o=>o.zone===i),done=completed.filter(o=>o.zone===i);
 const late=orders.filter(o=>o.due<(o.times.Delivered??s.minute));
 const direct=done.reduce((sum,o)=>sum+distance(n.coord,g.nodes[o.dest].coord),0),km=done.reduce((sum,o)=>sum+o.road_km,0);
 return {id:i,name:n.name,total:orders.length,avg:mean(done.map(o=>o.times.Delivered-o.created)),late,eff:percent(direct,km),direct,km};});
 const late=groups.filter(z=>z.late.some(o=>o.status!=="Delivered"));
 const eff=percent(groups.reduce((a,z)=>a+z.direct,0),groups.reduce((a,z)=>a+z.km,0));
 const cards=[["dispatches",dispatched.length,"Assigned orders","Across 12 operating points"],["sla",num(s.metrics.ontime,"%"),"Delivered orders","Mean delivery "+num(s.metrics.average," min")],["efficiency",num(eff,"%"),"Distance ratio","Direct distance / travelled delivery distance"],["bottlenecks",late.length,"Active delays",s.metrics.delayed+" overdue orders"]];
 cards.forEach(([id,val,badge,desc])=>{const el=q("#kpi-"+id),card=el.closest("article");el.textContent=val;card.firstElementChild.lastElementChild.textContent=badge;card.lastElementChild.textContent=desc});
 const peak=Math.max(...groups.map(z=>z.total),1);
 q("#heat .grid-cols-2").innerHTML=groups.slice().sort((a,b)=>b.total-a.total).map(z=>'<div class="zone" style="--heat:'+z.total/peak+'"><strong>'+z.name+'</strong><span>'+z.total+' ord</span><small>'+num(z.avg,"m avg")+'</small></div>').join("");
 const travelled=new Map();
 for(const o of completed)for(const [key,km] of Object.entries(o.corridors||{}))
     travelled.set(key,(travelled.get(key)||0)+km);
 q("#efficiency header").nextElementSibling.innerHTML=[...travelled].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([key])=>{
 const road=g.roads.get(key),a=g.nodes[road.a],b=g.nodes[road.b],ratio=100*distance(a.coord,b.coord)/road.km;
 return '<div class="corridor"><strong>'+a.name+' ? '+b.name+'</strong><code>'+num(ratio,"%")+'</code><progress max="100" value="'+ratio+'"></progress></div>'
 }).join("")||'<p>Awaiting completed routes.</p>';
 q("#bottlenecks header a").href=late.length?"/?incident="+late[0].late.find(o=>o.status!=="Delivered").id:"/";
 table("#bottlenecks tbody",late.map(z=>{const orders=z.late.filter(o=>o.status!=="Delivered");const reasons={Ready:"Waiting for rider",Preparing:"Merchant preparation",Assigned:"Pickup travel",InTransit:"Delivery travel"};return '<tr><td>'+z.name+'</td><td>'+reasons[orders[0].status]+'</td><td>'+num(mean(orders.map(o=>s.minute-o.due))," min")+'</td><td>'+orders.length+'</td></tr>'}),"No active SLA delays",4);
 const bins=new Map();
 for(let i=Math.max(0,Math.floor(s.minute/60)-23);i<=Math.floor(s.minute/60);i++)bins.set(i,[]);
 completed.forEach(o=>bins.get(Math.floor(o.times.Delivered/60))?.push(o));
 const hours=[...bins],max=Math.max(1,...hours.map(([,os])=>os.length));
 const x=i=>hours.length===1?345:48+i*588/(hours.length-1),y=v=>176-v*142;
 const vols=hours.map(([,os],i)=>[x(i),y(os.length/max)]);
 const sla=hours.flatMap(([,os],i)=>os.length?[[x(i),y(os.filter(o=>o.times.Delivered<=o.due).length/os.length)]]:[]);
 const pts=arr=>arr.map(p=>p.join(",")).join(" ");
 q("#throughput svg").innerHTML='<defs><linearGradient id="glow" x2="0" y2="1"><stop stop-color="#ff7a1a" stop-opacity=".38"/><stop offset="1" stop-color="#ff7a1a" stop-opacity=".02"/></linearGradient></defs>'+[0,.5,1].map(v=>'<path d="M48 '+y(v)+'h588" stroke="#333338"/><text x="8" y="'+y(v)+'">'+Math.round(v*max)+'</text><text x="642" y="'+y(v)+'">'+v*100+'%</text>').join("")+'<polygon fill="url(#glow)" points="'+vols[0][0]+',176 '+pts(vols)+' '+vols.at(-1)[0]+',176"/><polyline fill="none" stroke="#ff7a1a" stroke-width="3" points="'+pts(vols)+'"/><polyline fill="none" stroke="#34d399" stroke-width="2" stroke-dasharray="4 4" points="'+pts(sla)+'"/>'+vols.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="#ff7a1a"><title>'+hours[i][1].length+' deliveries</title></circle>').join("")+sla.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="#34d399"/>').join("")+hours.map(([h],i)=>i%Math.ceil(hours.length/8)===0?'<text x="'+x(i)+'" y="204" text-anchor="middle">'+String((16+h)%24).padStart(2,"0")+':00</text>':"").join("");
 const comp=q("#comparison");comp.innerHTML='<h2>Scenario comparison</h2><p>Same seed and simulation clock · '+s.minute+' minutes</p><table><thead><tr><th>Measure</th><th>Baseline</th><th>Current run</th></tr></thead><tbody>'+[["delivered","Deliveries",""],["average","Average delivery"," min"],["ontime","On-time SLA","%"],["available","Available riders",""],["delayed","Delayed orders",""]].map(([k,l,u])=>'<tr><td>'+l+'</td><td>'+num(s.baseline[k],u)+'</td><td>'+num(s.metrics[k],u)+'</td></tr>').join("")+'</tbody></table>';
}
