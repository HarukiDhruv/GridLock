import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import distance from "@turf/distance";
import along from "@turf/along";
import {cityDaylight,mapPalette} from "./daylight.js";

const fc=features=>({type:"FeatureCollection",features});
const point=(coordinates,properties)=>({type:"Feature",properties,geometry:{type:"Point",coordinates}});
const line=(coordinates,properties={})=>({type:"Feature",properties,geometry:{type:"LineString",coordinates}});
const key=(a,b)=>a+"-"+b;
export async function geography(){
 const res=await fetch("/data/guwahati.json");
 if(!res.ok)throw Error("The local Guwahati road cache is unavailable.");
 const g=await res.json();
 for(const e of g.edges){
   e.lengths=[0];
   for(let i=1;i<e.geometry.length;i++)e.lengths.push(e.lengths[i-1]+distance(e.geometry[i-1],e.geometry[i]));
 }
 g.roads=new Map(g.edges.map(e=>[key(e.a,e.b),e]));
 return g;
}
export function riderRoute(r,g){
 const edges=r.route.map((b,i)=>g.roads.get(key(i?r.route[i-1]:r.node,b)));
 const ratio=edges.length?r.progress/edges[0].minutes:0;
 return {edges,km:edges.reduce((n,e)=>n+e.km,0)-(edges[0]?.km||0)*ratio,
 minutes:edges.reduce((n,e)=>n+e.minutes,0)-r.progress};
}
function at(e,f){
 if(f<=0)return e.geometry[0];
 if(f>=1)return e.geometry.at(-1);
 const km=e.lengths.at(-1)*f;
 let lo=0,hi=e.lengths.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(e.lengths[mid]<=km)lo=mid;else hi=mid}
 return along(line([e.geometry[lo],e.geometry[hi]]),km-e.lengths[lo]).geometry.coordinates;
}
export function createMap(g,onSelect){
 const tileBounds=[91.69,26.10,91.86,26.23];
 let lightingMode=sessionStorage.getItem("gridlock.lighting");
 if(!["day","night"].includes(lightingMode))lightingMode="auto";
 const lightLevel=daylight=>lightingMode==="day"?1:lightingMode==="night"?0:daylight;
 let level=lightLevel(cityDaylight(new Date()).daylight);
 function lightingPaint(light){
   const p=mapPalette(light),dark=1-light;
   return {
     land:{"background-color":p.land},parks:{"fill-color":p.parks},landuse:{"fill-color":p.landuse},
     water:{"fill-color":p.water},streams:{"line-color":p.streams},
     blocks:{"fill-color":p.blocks,"fill-outline-color":p.outlines},streets:{"line-color":p.streets},
     arterials:{"line-color":p.arterials}, "lit-buildings":{"fill-opacity":dark*.37},
     "lamp-glow":{"circle-opacity":dark*.5},"lamp-core":{"circle-opacity":dark*.75},
     routes:{"line-color":p.routes},selected:{"line-color":p.selected}
   };
 }
 const attribution='<a href="https://openfreemap.org">OpenFreeMap</a> · © <a href="https://openmaptiles.org">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap">Fix the map</a>';
 const layers=[{id:"land",type:"background",paint:{}}];
 function base(id,sourceLayer,type,paint,filter){layers.push({id,source:"osm","source-layer":sourceLayer,type,paint,...(filter?{filter}:{})})}
 base("parks","landcover","fill",{"fill-opacity":.85});
 base("landuse","landuse","fill",{"fill-opacity":.6});
 base("water","water","fill",{});
 base("streams","waterway","line",{"line-width":2});
 base("blocks","building","fill",{});
 base("lit-buildings","building","fill",{"fill-color":"#ce995f"},["==",["%",["to-number",["id"],0],19],3]);
 base("streets","transportation","line",{"line-width":["interpolate",["linear"],["zoom"],11,.45,14,1.4,17,4]});
 base("arterials","transportation","line",{"line-width":["interpolate",["linear"],["zoom"],11,1,15,3.2,18,7]},["in","class","primary","secondary","trunk","motorway"]);
 // Pin lights to the cached junctions and routed streets. Nearby return routes share a light.
 const lamps=g.nodes.map(n=>point(n.coord,{hub:true}));
 for(const road of g.edges){
   for(let km=.55;km<road.km;km+=.85){
     const coord=at(road,km/road.km);
     if(!lamps.some(lamp=>distance(lamp.geometry.coordinates,coord)<.30))lamps.push(point(coord,{hub:false}));
   }
 }
 layers.push(
   {id:"lamp-glow",type:"circle",source:"lamps",paint:{"circle-radius":["case",["get","hub"],11,6],"circle-blur":.85,"circle-color":"#ffb268"}},
   {id:"lamp-core",type:"circle",source:"lamps",paint:{"circle-radius":["case",["get","hub"],1.8,1.1],"circle-color":"#ffdb9d"}}
 );
 const initialPaint=lightingPaint(level);
 for(const layer of layers)Object.assign(layer.paint,initialPaint[layer.id]);
 maplibregl.setWorkerCount(2);
 const map=new maplibregl.Map({pixelRatio:Math.min(devicePixelRatio,1.5),maxTileCacheSize:80,container:"geo-map",center:[91.774,26.161],zoom:12.15,pitch:12,
 maxBounds:[[91.69,26.10],[91.86,26.23]],minZoom:11,maxZoom:17,attributionControl:false,
 style:{version:8,sources:{osm:{type:"vector",tiles:[location.origin+"/data/tiles/{z}/{x}/{y}.pbf"],bounds:tileBounds,minzoom:11,maxzoom:14,attribution},lamps:{type:"geojson",data:fc(lamps)}},layers}});
 map.addControl(new maplibregl.AttributionControl({compact:false}),"top-right");
 let state,previous,selected,ready=false,tick=0,lastPaint=0,moving=false;
 const lightingButtons=[...document.querySelectorAll("[data-lighting]")];
 const istClock=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"});
 function refreshLighting(force=false){
   const now=new Date(),sun=cityDaylight(now),next=lightLevel(sun.daylight);
   document.getElementById("map-local-time").textContent=sun.phase+" · "+istClock.format(now)+" IST";
   for(const button of lightingButtons)button.setAttribute("aria-pressed",String(button.dataset.lighting===lightingMode));
   if(!force&&level===next)return;
   level=next;
   const p=mapPalette(level),container=map.getContainer();
   container.style.setProperty("--place-color",p.labels);
   container.style.setProperty("--place-halo",p.halo);
   container.style.setProperty("--river-color",p.riverLabel);
   if(!ready)return;
   for(const [layer,paint] of Object.entries(lightingPaint(level))){
     for(const [property,value] of Object.entries(paint))map.setPaintProperty(layer,property,value);
   }
 }
 for(const button of lightingButtons){
   button.disabled=false;
   button.addEventListener("click",()=>{
     lightingMode=button.dataset.lighting;
     sessionStorage.setItem("gridlock.lighting",lightingMode);
     refreshLighting();
   });
 }
 refreshLighting(true);
 const lightingTimer=setInterval(refreshLighting,60_000);
 function refreshOnReturn(){if(!document.hidden)refreshLighting()}
 document.addEventListener("visibilitychange",refreshOnReturn);
 map.once("remove",()=>{clearInterval(lightingTimer);document.removeEventListener("visibilitychange",refreshOnReturn)});
 const switches={routes:true,congestion:true,landmarks:true,labels:true};
 const labels=g.nodes.map(n=>{
 const el=document.createElement("span");el.className="place";el.textContent=n.name;
 return new maplibregl.Marker({element:el,offset:[0,-14]}).setLngLat(n.coord).addTo(map)});
 const river=document.createElement("span");river.className="place river";river.textContent="Brahmaputra River";
 labels.push(new maplibregl.Marker({element:river}).setLngLat([91.747,26.1938]).addTo(map));
 function source(id,data){map.getSource(id)?.setData(fc(data))}
 function routeLines(){
 if(!ready||!state)return;
 const usage=new Map();
 for(const r of state.riders){if(!r.route.length)continue;const k=key(r.node,r.route[0]);usage.set(k,(usage.get(k)||0)+1)}
 source("routes",state.riders.filter(r=>r.order).flatMap(r=>riderRoute(r,g).edges.map(e=>line(e.geometry))));
 const focus=state.riders.find(r=>r.id===selected);
 source("selected",focus?riderRoute(focus,g).edges.map(e=>line(e.geometry)):[]);
 source("traffic",g.edges.filter(e=>usage.get(key(e.a,e.b))>=3||state.blocked.some(([a,b])=>a===e.a&&b===e.b)).map(e=>line(e.geometry)));
 source("merchants",state.merchants.map(id=>point(g.nodes[id].coord,{id})));
 source("orders",state.orders.filter(o=>o.status!=="Delivered").map(o=>point(g.nodes[o.dest].coord,{id:o.id})));
 }
 function position(r,f){
 const old=previous?.riders[r.id-1];
 if(old?.route.length&&f<1){
 const e=g.roads.get(key(old.node,old.route[0]));
 if(e && (r.node===old.node||r.node===e.b)){
 const end=r.node===old.node?r.progress/e.minutes:1;
 return at(e,old.progress/e.minutes+(end-old.progress/e.minutes)*f);
 }}
 return r.route.length?at(g.roads.get(key(r.node,r.route[0])),r.progress/g.roads.get(key(r.node,r.route[0])).minutes):g.nodes[r.node].coord;
 }
 function animate(now){
 moving=false;if(!state||!ready)return;
 const f=state.running?Math.min(1,(now-tick)/(1000/state.speed)):1;
 if(now-lastPaint>=50||f===1){
 source("riders",state.riders.map(r=>point(position(r,f),{id:r.id,offline:r.offline})));lastPaint=now}
 if(f<1){moving=true;requestAnimationFrame(animate)}
 }
 function paint(){routeLines();if(!moving)animate(performance.now())}
 map.on("load",()=>{
 for(const id of ["routes","traffic","selected","merchants","orders","riders"]){
 map.addSource(id,{type:"geojson",data:fc([])});
 if(["routes","traffic","selected"].includes(id)){
 map.addLayer({id,source:id,type:"line",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":id==="traffic"?"#f87171":id==="selected"?"#ffbd63":"#ff7a1a","line-width":id==="selected"?5:2.6,"line-opacity":id==="routes"?.67:.95}});
 }else if(id==="riders"){
 const c=document.createElement("canvas");c.width=40;c.height=40;const p=c.getContext("2d");p.fillStyle="#1d1d21";p.strokeStyle="#ff7a1a";p.lineWidth=2;p.beginPath();p.roundRect(2,2,36,33,9);p.fill();p.stroke();p.strokeStyle="#ff963f";p.lineWidth=2.5;for(const x of [11,29]){p.beginPath();p.arc(x,25,4,0,7);p.stroke()}p.beginPath();p.moveTo(10,20);p.lineTo(17,20);p.lineTo(20,25);p.lineTo(26,25);p.lineTo(24,13);p.lineTo(20,13);p.stroke();p.fillRect(9,14,8,4);
 map.addImage("scooter",p.getImageData(0,0,40,40),{pixelRatio:2});
 map.addLayer({id,source:id,type:"symbol",layout:{"icon-image":"scooter","icon-offset":[7,-7],"icon-allow-overlap":true},paint:{"icon-opacity":["case",["get","offline"],.45,1]}});
 }else map.addLayer({id,source:id,type:"circle",paint:{"circle-radius":id==="orders"?4:7,"circle-color":id==="orders"?"#ffaf66":"#34d399","circle-stroke-color":"#111113","circle-stroke-width":2,"circle-translate":id==="orders"?[4,3]:[-4,-3]}});
 }
 ready=true;refreshLighting(true);paint();
 });
 map.on("click",e=>{if(!ready)return;const hit=map.queryRenderedFeatures(e.point,{layers:["riders","orders","merchants"]})[0];if(hit)onSelect(hit.layer.id,+hit.properties.id)});
 document.getElementById("zoom-label").textContent=map.getZoom().toFixed(1)+"z";
 map.on("zoom",()=>document.getElementById("zoom-label").textContent=map.getZoom().toFixed(1)+"z");
 map.on("error",()=>document.getElementById("source-note").textContent="Map detail unavailable · Cached OSRM routes active");
 return {update(s){if(!state||s.minute!==state.minute||s.id!==state.id){previous=state?.id===s.id?state:null;tick=performance.now()}state=s;paint()},
 highlight(id){selected=id;routeLines()},center(xy){map.easeTo({center:xy,zoom:14,duration:450})},
 resize(){map.resize()},zoom(n){map.zoomTo(map.getZoom()+n)},camera(which){map.easeTo({center:which==="river"?[91.749,26.19]:which==="flyover"?[91.787,26.147]:[91.774,26.161],pitch:which==="flyover"?38:12,zoom:which==="iso"?12.15:14})},
 layer(k){switches[k]=!switches[k];const show=switches[k];if(k==="labels")labels.forEach(l=>l.getElement().hidden=!show);
 else for(const id of ({routes:["routes","selected"],landmarks:["merchants","orders"],congestion:["traffic"]}[k]))if(map.getLayer(id))map.setLayoutProperty(id,"visibility",show?"visible":"none");return show}};
}

