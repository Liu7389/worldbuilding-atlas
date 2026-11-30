(() => {
  "use strict";
  const svg = document.getElementById("map-canvas");
  if (!svg) return;
  const byId = id => document.getElementById(id);
  const ns = "http://www.w3.org/2000/svg";
  svg.setAttribute("xmlns",ns);
  svg.setAttribute("preserveAspectRatio","xMidYMid meet");
  function node(tag, attributes = {}, parent = null, content = null, namespace = false) {
    const n = namespace ? document.createElementNS(ns, tag) : document.createElement(tag);
    Object.entries(attributes).forEach(([key, value]) => { if (value != null) n.setAttribute(key, value); });
    if (content !== null) n.textContent = content;
    if (parent) parent.append(n);
    return n;
  }
  const draw = (tag, attrs, parent, content) => node(tag, attrs, parent, content, true);
  const geo = window.AtlasGeography || {};
  const territories = window.TerritoryRegister || {};
  const provinces = window.ProvinceRegister || [];
  const shapes = [...(window.ProvinceShapes || []), ...(window.MemberShapes || [])];
  const missingData = !geo.members || !territories.members || !Array.isArray(window.ProvinceShapes) || !Array.isArray(window.MemberShapes);
  const departments = [...provinces, ...(territories.regions || [])];
  const normal = value => String(value || "").replace(/台/g, "臺").replace(/\s+/g, "").toLowerCase();
  const memberKey = n => normal(n).replace(/構成國|聯邦直轄市/g, "");
  const memberColors = { "中國本土":"#d4bb84", "東北":"#b6bf86", "蒙古":"#b1c7a0", "新疆":"#dbc298", "西藏":"#c7adbb", "臺灣":"#80b1a0", "香港":"#c79478", "澳門":"#999fb8" };
  const colorFor = name => memberColors[memberKey(name)] || "#c2bd99";
  const toggles = [
    ["members","構成國與聯邦直轄","#5c7251"],
    ["provinces","省區與地方行政區","#9a7956"],
    ["cities","首都與陪都","#9d4837"],
    ["places","城市、條約與省界地名","#837052"],
    ["islands","離島與邊域","#38757b"],
    ["pending","待定界線及歸屬","#95628a"],
    ["grid","經緯網","#8fa396"]
  ];
  const enabled = new Set(toggles.map(t => t[0]));
  const presets = [
    ["all","聯邦全境",[70,6.9,138,55.3]], ["northeast","東北與哈桑",[116,39,136,53.9]],
    ["west","西部邊疆",[70,26,100.3,50.8]], ["nanjing","南京與江淮",[115.8,29.6,122.5,33.8]],
    ["taiwan","臺澎金馬",[117.7,21.2,123.1,26.9]], ["hkmo","港澳",[113.33,21.95,114.62,22.66]],
    ["zhongsha","中沙",[112.5,14.7,115.2,17.4]], ["southsea","南海諸島",[109,7,119,21.5]]
  ];
  const project = (lon,lat) => [(lon-70)*12,(56-lat)*14.4];
  const inverse = (x,y) => [x/12+70,56-y/14.4];
  const bound = (v,min,max) => Math.max(min,Math.min(max,v));
  const coords = data => [data.lon, data.lat].map(v => v == null || v === "" ? NaN : Number(v));
  const isPoint = (point) => point && point.length >=2 && point.every(Number.isFinite);
  const members = [...(territories.members || [])];
  const sourceLayers = { member:"members",federal:"members",province:"provinces",region:"provinces",capital:"cities",city:"places",island:"islands",pending:"pending",land:null };
  const typeLabels = { member:"構成國", federal:"聯邦直轄", province:"本土行政區",region:"地方行政",capital:"首都／陪都",city:"城市",island:"離島與邊域",pending:"待定",land:"周邊地理" };
  const records=[], registry = new Map(), byName = new Map();
  const clampNote = data => Array.isArray(data) ? data.join("、") : String(data || "");
  function addRecord(type, data, extra = {}) {
    const name = clampNote(data.name || data.capital);
    if (!name) return null;
    const rec = {...data, ...extra, name, type, key: type + "_" + records.length};
    rec.point = isPoint(coords(rec)) ? coords(rec) : null;
    rec.phrase = normal([rec.name,rec.capital,rec.seat,rec.kind,rec.member,rec.ref,rec.note].join(" "));
    records.push(rec);registry.set(rec.key,rec);
    const alias = normal(name);
    if (!byName.has(alias)) byName.set(alias,[]);
    byName.get(alias).push(rec);
    return rec;
  }
  const countryRecords = new Map();
  members.forEach(m => { const r = addRecord("member",m); if(r) countryRecords.set(memberKey(m.name),r); });
  const divisions = new Map();
  departments.forEach(d => {
    const key = memberKey(d.member) + "/" + normal(d.name);
    if(divisions.has(key)) return;
    const isFederal = normal(d.name).startsWith("中沙") && /聯邦|直轄/.test(d.member || d.kind);
    const r = addRecord(isFederal?"federal":provinces.includes(d)?"province":"region",d);
    if(r) divisions.set(key,r);
  });
  const divided = [...divisions.values()];
  function divisionOf(s) {
    const short = n => normal(n).replace(/特別行政區|自治區|自治州|直轄市|構成國|[省市縣]$/g,"");
    return divisions.get(memberKey(s.member)+"/"+normal(s.name)) || divided.find(r =>
      (!s.member || memberKey(r.member) === memberKey(s.member)) && short(r.name) === short(s.name));
  }
  const cities = (territories.cities || []).map(c => addRecord(/正都|首都|陪都/.test(c.kind) ? "capital" : "city",c)).filter(Boolean);
  members.forEach(m => {
    if (!m.capital || cities.some(c => normal(c.name) === normal(m.capital) || normal(m.capital).startsWith(normal(c.name)))) return;
    const c = addRecord("capital",{...m,name:m.capital,member:m.name,kind:"構成國首都"});
    if(c) cities.push(c);
  });
  (territories.islands || []).forEach(s => addRecord(/聯邦直轄市/.test(s.kind) ? "federal" : "island",s));
  (territories.pending || []).forEach(s => addRecord("pending",s));
  // World coordinates use a fixed equirectangular projection throughout all insets.
  const root = draw("g",{},svg);
  const defs = draw("defs",{},root);
  draw("style",{},defs, `
    .area-shape{cursor:pointer;stroke-linejoin:round;vector-effect:non-scaling-stroke}
    .area-shape:hover{stroke:#78513e;stroke-width:1.65}
    .area-shape.is-active{stroke:#913f29;stroke-width:2.7}
    .map-point{cursor:pointer}.map-point text,.geo-text{paint-order:stroke;stroke:#fbf9e9;stroke-linejoin:round}
    .map-point text{stroke-width:3.3px;font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;fill:#263f34;font-size:12px}
    .map-point:hover text,.map-point.is-active text{fill:#792e1c;font-weight:bold}
    .marker-halo{fill:#f8f3dc;stroke:#4d6453;stroke-width:1.1}
    .map-point.is-active .marker-halo{stroke:#963e26;stroke-width:2.5}
    .geo-text{font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;stroke-width:3.6px}
  `);
  const sea = draw("rect",{fill:"#c2d8d2","pointer-events":"all"},root);
  const gLand = draw("g",{"aria-label":"地理底圖"},root);
  const gMember = draw("g",{"aria-label":"構成國色塊"},root);
  const gProvince = draw("g",{"aria-label":"省域示意"},root);
  const gWater = draw("g",{"pointer-events":"none"},root);
  const gMemberLine = draw("g",{"pointer-events":"none"},root);
  const gMargin = draw("g",{"pointer-events":"none"},root);
  const gGrid = draw("g",{"pointer-events":"none"},root);
  const gLabels = draw("g",{},root);
  const geometry = new Map(), paths = new Map(), clipIds = new Map();
  function pathData(rings=[],closed=true) {
    return rings.filter(r => r && r.length>1).map(r => {
      const points = r.filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map(p => project(p[0],p[1]).map(x=>+x.toFixed(3)).join(" "));
      return points.length ? "M"+points.join("L")+(closed?"Z":"") : "";
    }).join("");
  }
  function storeRings(r,rings) {
    if(!r || !rings?.length) return;
    const geometryRings = geometry.get(r.key) || [];
    geometry.set(r.key,geometryRings.concat(rings));
  }
  function shape(parent,r,d,attributes={}) {
    const element=draw("path",{d,...attributes,class:"area-shape","data-key":r?.key},parent);
    if(r) {
      draw("title",{},element,r.name);
      if(!paths.has(r.key)) paths.set(r.key,[]);
      paths.get(r.key).push(element);
    }
    return element;
  }
  const internalLabels = new Set(["中國","中華人民共和國","蒙古國","蒙古","臺灣","china","mongolia","taiwan"]);
  (geo.land || []).forEach(c => {
    const d=pathData(c.rings);
    if(!d) return;
    const label=clampNote(c.name);
    let record = null;
    if(label && !internalLabels.has(normal(label)) && !(geo.members || []).some(m => normal(m.name)===normal(label))) {
      record=addRecord("land",{name:label,kind:"地理底圖",note:geo.scopeNotes?.[0] || "海岸與島嶼採地理參照圖形。",ref:c.ref||""});
      storeRings(record,c.rings);
    }
    shape(gLand,record,d,{fill:"#e7e6d1",stroke:"#9b9e82","stroke-width":.65});
  });
  (geo.members || []).forEach((m,index) => {
    let r=countryRecords.get(memberKey(m.name));
    if(!r){r=addRecord("member",m);if(r)countryRecords.set(memberKey(m.name),r);}
    const d=pathData(m.rings);
    if(!r || !d) return;
    const id="member-clip-"+index;
    clipIds.set(memberKey(m.name),id);
    draw("path",{d},draw("clipPath",{id},defs));
    shape(gMember,r,d,{fill:colorFor(m.name),stroke:"#596d52","stroke-width":1.05});
    draw("path",{d,fill:"none",stroke:"#68765c","stroke-width":1, "vector-effect":"non-scaling-stroke"},gMemberLine);
    storeRings(r,m.rings);
    if(m.note) r.boundaryNote=m.note;
  });
  (geo.federal || []).forEach(m => {
    let r=records.find(d => d.type==="federal" && normal(d.name).includes("中沙"));
    if(!r) r=addRecord("federal",{...m,member:"聯邦直轄",ref:m.ref || "§5.2"});
    const d=pathData(m.rings);
    if(!r || !d) return;
    shape(gMember,r,d,{fill:"#cda76d",stroke:"#815f39","stroke-width":1.3});
    storeRings(r,m.rings);
  });
  const shades=["#f0e0b5","#c8b789","#e4ca99","#d8c49f","#caba94","#e7d3a8","#d0bea4","#e6d6b2"];
  function shadeIndex(s){let v=0;for(const c of s)v=(v*31+c.charCodeAt(0))>>>0;return v%shades.length;}
  function divisionColor(shape, i) {
    const slot=(shadeIndex(shape.name)+i)%shades.length;
    if(memberKey(shape.member || "中國本土")==="中國本土")return shades[slot];
    const base=colorFor(shape.member).slice(1), tone=[.20,-.09,.12,-.045,.3,-.14,.08,-.02][slot];
    const channels=[0,2,4].map(offset=>{
      const value=parseInt(base.slice(offset,offset+2),16);
      return Math.round(tone<0 ? value*(1+tone):value+(255-value)*tone);
    });
    return "rgb("+channels.join(",")+")";
  }
  shapes.forEach((s,i) => {
    const clip=clipIds.get(memberKey(s.member || "中國本土"));
    const d=pathData(s.rings);
    if(!clip || !d) return;
    const r=divisionOf(s) || addRecord("province",s);
    if(!r) return;
    storeRings(r,s.rings);
    r.boundaryNote=[s.quality,s.note].filter(Boolean).join("。");
    shape(gProvince,r,d,{fill:divisionColor(s,i),"fill-opacity":.72,"fill-rule":"evenodd",
      stroke:"#826e55","stroke-opacity":.88,"stroke-width":.84,"stroke-dasharray":"3.2 2.3","clip-path":"url(#"+clip+")"});
  });
  (geo.lakes || []).forEach(l=>draw("path",{d:pathData(l.rings),fill:"#b7cfcc",stroke:"#9fbab5","stroke-width":.4,"vector-effect":"non-scaling-stroke"},gWater));
  (geo.waterLines || []).forEach(l=>draw("path",{d:pathData(l.lines,false),fill:"none",stroke:"#8dabaf","stroke-width":.85,opacity:.8,"vector-effect":"non-scaling-stroke"},gWater));

  const mapSize = () => {const b=svg.getBoundingClientRect();return {w:Math.max(220,b.width||900),h:Math.max(180,b.height||540)};};
  let view={cx:0,cy:0,width:1}, currentView="all", selected=null, frame=0, listLimit=45, moved=false;
  let baseWidth=900;
  const ratio=()=>{const {w,h}=mapSize();return w/h;};
  function getBounds(r) {
    const rings = geometry.get(r.key);
    if(!rings?.length) return null;
    let w=Infinity,s=Infinity,e=-Infinity,n=-Infinity;
    rings.forEach(ring=>ring.forEach(([lon,lat])=>{ w=Math.min(w,lon);s=Math.min(s,lat);e=Math.max(e,lon);n=Math.max(n,lat); }));
    return Number.isFinite(w+e+s+n)?[w,s,e,n]:null;
  }
  function sizeBounds(b,padding=1.08) {
    const a=project(b[0],b[3]), c=project(b[2],b[1]);
    return {cx:(a[0]+c[0])/2,cy:(a[1]+c[1])/2,width:Math.max(Math.abs(c[0]-a[0]),Math.abs(c[1]-a[1])*ratio(),2)*padding};
  }
  function frameFor(name) {
    const def=presets.find(p=>p[0]===name) || presets[0];
    const box=[...def[2]];
    if(def[0]==="zhongsha") {
      const f=records.find(r=>r.type==="federal" && geometry.has(r.key));
      const b=f && getBounds(f);
      if(b){const mx=(b[0]+b[2])/2,my=(b[1]+b[3])/2, width=Math.max(b[2]-b[0],.9),height=Math.max(b[3]-b[1],.7);return sizeBounds([mx-width,my-height,mx+width,my+height]);}
    }
    return sizeBounds(box);
  }
  function requestDraw(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint();});}
  function boundsOfView() {const h=view.width/ratio();return [view.cx-view.width/2,view.cy-h/2,view.width,h];}
  function isVisible(r) {const l=sourceLayers[r.type];return !l || enabled.has(l);}
  const labelCenters={"中國本土":[107.6,31.9],"蒙古":[100.3,47.2],"東北":[126.1,47.4],"新疆":[84.7,41.2],"西藏":[89.5,31.55],"臺灣":[121,23.65]};
  const areas = [["太平洋",137,25],["東海",125,28.2],["南海",115.8,13.7],["黃海",123.2,35.4],["日本海",135,39.3],["臺灣海峽",119.35,24.3]];
  const neighbors=[["俄羅斯",106,54.5],["哈薩克",68.4,48.5],["印度",79.5,24.2],["緬甸",95.5,21.4],["越南",107.8,15.6],["大韓民國",127.5,37.6],["日本",138,36.2],["菲律賓",122,16.7]];
  function renderGrid(box,unit) {
    gGrid.replaceChildren();
    if(!enabled.has("grid"))return;
    const [x,y,w,h]=box, left=inverse(x,y+h),right=inverse(x+w,y);
    const scaleStep=[.1,.25,.5,1,2,5,10,20,30].find(s=>s*12>=100*unit)||30;
    const geoText=(x,y,text)=>draw("text",{x,y,fill:"#526c62","font-size":10*unit,"font-family":"Georgia,serif","paint-order":"stroke",stroke:"#e6eee1","stroke-width":2*unit},gGrid,text);
    const lineAttrs={stroke:"#849b88","stroke-opacity":.45,"stroke-width":.55,"stroke-dasharray":"3 4","vector-effect":"non-scaling-stroke"};
    for(let lon=Math.ceil(left[0]/scaleStep)*scaleStep;lon<right[0];lon+=scaleStep){
      const [X]=project(lon,0);draw("line",{x1:X,x2:X,y1:y,y2:y+h,...lineAttrs},gGrid);
      geoText(X+3*unit,y+12*unit,Number(lon.toFixed(2))+"°E");
    }
    for(let lat=Math.ceil(left[1]/scaleStep)*scaleStep;lat<right[1];lat+=scaleStep){
      const Y=project(0,lat)[1];draw("line",{x1:x,x2:x+w,y1:Y,y2:Y,...lineAttrs},gGrid);
      geoText(x+4*unit,Y-3*unit,Number(lat.toFixed(2))+"°N");
    }
  }
  function outsideCoverage(box, unit) {
    gMargin.replaceChildren();
    const extent=geo.coverage || [55,0,153,61];
    const [west,north]=project(extent[0],extent[3]), [east,south]=project(extent[2],extent[1]);
    const [vx,vy,w,h]=box, mx=vx+w,my=vy+h;
    const pieces=[
      [vx,vy,Math.min(west,mx)-vx,h], [Math.max(east,vx),vy,mx-Math.max(east,vx),h],
      [Math.max(west,vx),vy,Math.min(east,mx)-Math.max(west,vx),Math.min(north,my)-vy],
      [Math.max(west,vx),Math.max(south,vy),Math.min(east,mx)-Math.max(west,vx),my-Math.max(south,vy)]
    ];
    pieces.forEach(([x,y,width,height])=>{
      if(width<=0||height<=0)return;
      draw("rect",{x,y,width,height,fill:"#e7e7da"},gMargin);
      if(width>62*unit&&height>40*unit)draw("text",{x:x+width/2,y:y+height/2,fill:"#6f7263","text-anchor":"middle","font-size":11*unit},gMargin,"底圖範圍外");
    });
  }
  function pointEntries(r) {
    if(!r.point) return [];
    if(Array.isArray(r.seats)&&r.seats.length>1 && ["province","region"].includes(r.type)) {
      return r.seats.filter(s=>isPoint(coords(s))).map(s=>({r,point:coords(s),name:s.name || r.seat}));
    }
    return [{r,point:r.point,name:r.name}];
  }
  function annotate(box,unit) {
    const [vx,vy,w,h]=box;
    const pixels=(x,y)=>[(x-vx)/unit,(y-vy)/unit];
    const [W,H]=[w/unit,h/unit], used=[];
    gLabels.replaceChildren();
    const hasRoom = (b) => b[0]>=1 && b[1]>=2 && b[2]<=W-1 && b[3]<=H-1 &&
      !used.some(o=>!(o[2]+2<b[0]||o[0]-2>b[2]||o[3]+1<b[1]||o[1]-1>b[3]));
    const inView = (x,y,pad=6) => x>=vx-pad*unit&&x<=vx+w+pad*unit&&y>=vy-pad*unit&&y<=vy+h+pad*unit;
    const zoom=baseWidth/view.width;
    const detailScale=zoom*W/950;
    function tag(p,text,{r=null,color="#62705b",size=13,bold=false,offsets=[[0,0]],align="middle",isPoint=false}={}) {
      const xy=project(...p);if(!inView(...xy,10))return;
      const [px,py]=pixels(...xy);
      for(const [dx,dy] of offsets) {
        const tw=Array.from(text).map(c=>c.charCodeAt(0)>255?size:size*.6).reduce((a,b)=>a+b,0);
        const tx=px+dx, ty=py+dy;
        const left=align==="middle"?tx-tw/2:align==="end"?tx-tw:tx;
        const bb=[left-1,ty-size,left+tw+1,ty+3];
        if(!hasRoom(bb))continue;
        used.push(bb);
        const group=draw("g",{transform:"translate("+xy[0]+" "+xy[1]+") scale("+unit+")",class:"geo-label","data-key":r?.key,"pointer-events":r?"auto":"none",cursor:r?"pointer":null},gLabels);
        if((Math.abs(dy)>17||Math.abs(dx)>25) && isPoint)draw("line",{x1:0,y1:0,x2:dx+(align==="start"?-2:0),y2:dy-4,stroke:color,opacity:.65,"stroke-width":.8},group);
        draw("text",{x:dx,y:dy,class:"geo-text",fill:color,"font-size":size,"font-weight":bold?700:500,"text-anchor":align},group,text);
        return;
      }
    }
    const pins=[];
    const pushPoint = (e,priority) => {
      const {r,point}=e;
      if(!isVisible(r)||!point) return;
      if(r!==selected && zoom<3 && /三級行政區|三級堂區|填海分區/.test(r.kind || ""))return;
      if(r!==selected && zoom<1.8 && /臺灣附屬島嶼|沿海島嶼/.test(r.kind || ""))return;
      const xy=project(...point);if(!inView(...xy))return;
      pins.push({...e,xy,priority:r===selected?100:priority});
    };
    records.forEach(r=>{
      if(r.type==="capital")pointEntries(r).forEach(e=>pushPoint(e,65));
      else if(r.type==="federal")pointEntries(r).forEach(e=>pushPoint(e,63));
      else if(r.type==="pending")pointEntries(r).forEach(e=>pushPoint(e,52));
      else if(r.type==="island")pointEntries(r).forEach(e=>pushPoint(e,48));
      else if(["province","region","city"].includes(r.type))pointEntries(r).forEach(e=>pushPoint(e,34));
      else if(r.type==="member" && r===selected && !geometry.has(r.key))pointEntries(r).forEach(e=>pushPoint(e,90));
    });
    const sorted=[...pins].sort((a,b)=>a.priority-b.priority);
    sorted.forEach(({r,xy,name})=>{
      const isCap=r.type==="capital", isPending=r.type==="pending", island=r.type==="island", active=r===selected;
      const rad=active?6.0:isCap?4.0:isPending||island?3.15:zoom>4?2.85:2.1;
      const group=draw("g",{transform:"translate("+xy[0]+" "+xy[1]+") scale("+unit+")",class:"map-point"+(active?" is-active":""),"data-key":r.key},gLabels);
      draw("title",{},group,r.name+(name!==r.name?"・"+name:""));
      draw("circle",{r:Math.max(6,rad+2),fill:"transparent"},group);
      if(isPending)draw("path",{d:"M0 -5L4.5 0 0 5 -4.5 0Z",fill:"#fcf6e5",stroke:"#8b557b","stroke-width":active?2.4:1.4},group);
      else if(island)draw("path",{d:"M0 -4.2L4.4 3.3H-4.4Z",fill:"#e6f4e7",stroke:"#387777","stroke-width":active?2.4:1.3},group);
      else {draw("circle",{r:rad,class:"marker-halo"},group);if(isCap||active)draw("circle",{r:rad*.54,fill:"#a24932"},group);}
    });
    if(enabled.has("members") && zoom<12)countryRecords.forEach(r=>{
      const pos=labelCenters[memberKey(r.name)] || r.point;
      if(!pos)return;
      const small=["香港","澳門"].includes(memberKey(r.name));
      if(small&&zoom<7)return;
      tag(pos,r.name,{r,color:"#3c5138",size:zoom<1.15?13.5:15,bold:true,offsets:small?[[0,-10],[0,18]]:[[0,0],[0,15],[0,-12]]});
    });
    sorted.reverse().forEach(({r,name,point})=>{
      const namedProvince=(r.type==="province" || r.type==="region") && /省$|省級自治區/.test(r.kind || "") && geometry.has(r.key);
      const labelThreshold = namedProvince ? 0.8 : (r.type==="pending" || r.type==="island" ? 1.4 : 2.5);
      if(r!==selected && r.type!=="capital" && r.type!=="federal" && detailScale<labelThreshold)return;
      const label=(["province","region"].includes(r.type) && name===r.name && r.seat && zoom>=4 && !normal(r.name).includes(normal(r.seat)))?r.name+" · "+r.seat:name;
      tag(point,label,{r,size:r===selected?13:zoom>3?11.8:11.2,bold:r===selected||r.type==="capital",align:"start",isPoint:true,
        color:r.type==="pending"?"#86506f":r.type==="capital"?"#7d4835":"#425849",offsets:[[7,-4],[7,13],[7,-17],[7,24],[-Math.min(120,label.length*12+7),-4],[-Math.min(120,label.length*12+7),12]]});
    });
    areas.forEach(([t,x,y],i)=>{if(i===5&&zoom<3)return;tag([x,y],t,{color:"#698982",size:zoom>5?12:14,offsets:[[0,0],[0,15]]});});
    if(zoom<4)neighbors.forEach(([t,x,y])=>tag([x,y],t,{color:"#767b68",size:11.5}));
  }
  function paint() {
    const extent=geo.coverage || [55,0,153,61];
    const [west,north]=project(extent[0],extent[3]), [east,south]=project(extent[2],extent[1]);
    view.cx=bound(view.cx,west,east);view.cy=bound(view.cy,north,south);
    const box=boundsOfView(), unit=view.width/mapSize().w;
    svg.setAttribute("viewBox",box.map(v=>+v.toFixed(5)).join(" "));
    const [x,y,w,h]=box;
    Object.entries({x,y,width:w,height:h}).forEach(([k,v])=>sea.setAttribute(k,v));
    gMember.style.display=gMemberLine.style.display=enabled.has("members")?"":"none";
    gProvince.style.display=enabled.has("provinces")?"":"none";
    outsideCoverage(box,unit);renderGrid(box,unit);
    annotate(box,unit);
    const name=presets.find(p=>p[0]===currentView)?.[1]||"自訂視域";
    const status = byId("map-status");
    if(status)status.textContent=(missingData?"部分圖資尚未載入，可重新整理　·　":"")+(selected?"已選取 "+selected.name+"　·　":"")+name+"　·　"+(Math.round(baseWidth/view.width*10)/10)+" 倍";
    const sc=byId("map-scale");
    if(sc){const lat=inverse(view.cx,view.cy)[1];const km=100*unit/12*111.32*Math.cos(lat*Math.PI/180);sc.textContent="圖上 100 px 約 "+(km<5?km.toFixed(1):Math.round(km))+" km";}
  }
  function writeLink(params) {
    const url=new URL(location.href);
    url.hash=params.toString();
    if(url.href!==location.href)history.replaceState(null,"",url);
  }
  function setPreset(name,share=true) {
    currentView=presets.find(p=>p[0]===name)?.[0] || "all";
    selected=null;
    baseWidth=frameFor("all").width;
    view=frameFor(currentView);
    markSelection();
    if(share)writeLink(new URLSearchParams({view:currentView}));
    renderInfo();requestDraw();
  }
  function markSelection() {
    paths.forEach((elements,key)=>elements.forEach(p=>p.classList.toggle("is-active",key===selected?.key)));
    document.querySelectorAll(".map-result[data-key]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.key===selected?.key)));
    document.querySelectorAll(".map-preset[data-view]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.view===currentView)));
  }
  function focusedView(r) {
    let b=getBounds(r);
    if(r.type==="member" && ["香港","澳門"].includes(memberKey(r.name)))b=null;
    if(b && r.type!=="land" && (!r.point || (!["province","region"].includes(r.type)) || (b[2]-b[0]<20 && b[3]-b[1]<16))) {
      if(r.type==="member" && memberKey(r.name)==="臺灣") return frameFor("taiwan");
      return sizeBounds(b,1.25);
    }
    if(!r.point)return null;
    const [lon,lat]=r.point;
    const localRange = r.type==="pending" || r.type==="island";
    const delta = localRange ? .48 : r.type==="member" ? 1.2 : r.type==="capital" ? 1.25 : 1.4;
    return sizeBounds([lon-delta,lat-delta*.58,lon+delta,lat+delta*.58],1.18);
  }
  function select(r,{focus=false,share=true}={}) {
    if(!r)return;
    const layer=sourceLayers[r.type];
    if(layer&&!enabled.has(layer)){enabled.add(layer);syncControls();renderList();}
    selected=r;
    if(focus){const f=focusedView(r);if(f){view=f;currentView="";}}
    markSelection();
    if(share)writeLink(new URLSearchParams({place:r.name,kind:r.type, ...(r.member ? {in:r.member} : {})}));
    renderInfo();requestDraw();
  }
  function renderInfo() {
    const panel=byId("map-info");if(!panel)return;
    panel.replaceChildren();
    const r=selected;
    if(!r) {
      node("span",{class:"info-kind"},panel,"讀圖");
      node("h3",{},panel,"選取地名");
      node("p",{},panel,"點選色塊、圖上的標記或地名索引，可查行政歸屬、治所與原稿節號。");
      return;
    }
    node("span",{class:"info-kind"},panel,[typeLabels[r.type],r.kind].filter((x,i,a)=>x&&a.indexOf(x)===i).join(" · "));
    node("h3",{},panel,r.name);
    const bits=[];
    if(r.member&&r.member!==r.name)bits.push("所屬　"+r.member);
    if(r.capital)bits.push("首都　"+r.capital);
    if(r.seat)bits.push("治所　"+r.seat);
    if(bits.length)node("p",{class:"info-affiliation"},panel,bits.join("　／　"));
    if(r.note)node("p",{},panel,clampNote(r.note));
    if(r.boundaryNote && r.boundaryNote!==r.note)node("p",{class:"info-boundary"},panel,clampNote(r.boundaryNote));
    if(!r.note&&!r.boundaryNote&&!r.seat&&r.type==="land")node("p",{},panel,"周邊陸地作為地理參照。");
    const refs=String(r.ref||"").match(/\d+\.\d+(?:\.\d+)*/g)||[];
    if(refs.length) {
      const links=node("div",{class:"info-links"},panel);
      [...new Set(refs)].forEach((ref,index)=>{
        const parts=ref.split("."),section=parts.slice(0,2).join(".");
        if(index)links.append("　");
        node("a",{class:"info-link",href:"./#chapter/"+parts[0]+"?section="+section},links,"§"+ref+" ↗");
      });
    }
    if(focusedView(r)){const b=node("button",{type:"button",class:"info-zoom"},panel,"定位至此地");b.addEventListener("click",()=>select(r,{focus:true}));}
  }
  function renderList() {
    const list=byId("map-list");if(!list)return;list.replaceChildren();
    const query=normal(byId("map-search")?.value);
    const result=records.filter(r=>r.type!=="land" && isVisible(r) && (!query || r.phrase.includes(query)));
    if(!result.length){node("p",{class:"map-empty"},list,"找不到相符地名。可縮短關鍵字，或開啟相關圖層。");return;}
    node("p",{class:"map-list-count"},list,query?"符合 "+result.length+" 筆":"顯示 "+result.length+" 筆地名");
    result.slice(0,listLimit).forEach(r=>{
      const btn=node("button",{type:"button",class:"map-result","data-key":r.key,"aria-pressed":String(r===selected)},list);
      node("strong",{},btn,r.name);node("small",{},btn,[r.kind||typeLabels[r.type],r.member,r.seat].filter((x,i,a)=>x&&x!==r.name&&a.indexOf(x)===i).join(" · "));
      btn.addEventListener("click",()=>select(r,{focus:true}));
    });
    if(result.length>listLimit){
      const more=node("button",{type:"button",class:"map-more"},list,"再顯示 "+Math.min(45,result.length-listLimit)+" 筆");
      more.addEventListener("click",()=>{listLimit+=45;renderList();});
    }
  }
  function syncControls(){
    document.querySelectorAll("#map-layers input[data-layer]").forEach(n=>{n.checked=enabled.has(n.dataset.layer);});
    const legend=byId("map-legend");if(legend)legend.hidden=!enabled.has("members");
  }
  const layerPanel=byId("map-layers");
  if(layerPanel)toggles.forEach(([key,label,color])=>{
    const row=node("label",{class:"map-layer"},layerPanel);
    const input=node("input",{type:"checkbox","data-layer":key,checked:""},row);
    const swatch=draw("svg",{class:"layer-swatch",viewBox:"0 0 16 16","aria-hidden":"true"},row);
    swatch.style.border="0";
    if(key==="cities"||key==="places"){
      draw("circle",{cx:8,cy:8,r:5,fill:"#f8f3dc",stroke:color,"stroke-width":1.4},swatch);
      if(key==="cities")draw("circle",{cx:8,cy:8,r:2.4,fill:color},swatch);
    } else if(key==="islands"||key==="pending") {
      draw("path",{d:key==="islands"?"M8 2L14 13H2Z":"M8 1L14 8 8 15 2 8Z",fill:"#f7f3dd",stroke:color,"stroke-width":1.5},swatch);
    } else {
      draw("rect",{x:2,y:2,width:12,height:12,fill:key==="grid"?"none":color,"fill-opacity":.38,stroke:color,"stroke-width":1.15,"stroke-dasharray":key==="members"?null:"2 1"},swatch);
    }
    node("span",{},row,label);
    input.addEventListener("change",()=>{
      if(input.checked)enabled.add(key);else enabled.delete(key);
      if(selected && !isVisible(selected)){selected=null;renderInfo();writeLink(new URLSearchParams({view:currentView||"all"}));}
      syncControls();renderList();markSelection();requestDraw();
    });
  });
  const presetsPanel=byId("map-presets");
  if(presetsPanel)presets.forEach(([key,label])=>{
    const b=node("button",{type:"button",class:"map-preset","data-view":key,"aria-pressed":"false"},presetsPanel,label);
    b.addEventListener("click",()=>setPreset(key));
  });
  const legend=byId("map-legend");
  if(legend)countryRecords.forEach(r=>{
    const b=node("button",{type:"button",class:"map-country-key",title:"定位"+r.name},legend);
    const s=node("i",{class:"layer-swatch","aria-hidden":"true"},b);s.style.background=colorFor(r.name);
    node("span",{},b,r.name);b.addEventListener("click",()=>select(r,{focus:true}));
  });
  const credits=byId("map-credits");
  const creditEntries=[...(geo.credits || []),...(window.MemberShapeCredits || []),...(window.ProvinceShapeCredits || [])];
  const seenCredits=new Set();
  if(credits)creditEntries.forEach(c=>{
    if(!c.label)return;
    const identity=(c.url || "")+"|"+c.label;
    if(seenCredits.has(identity))return;
    if(seenCredits.size)credits.append("　·　");
    seenCredits.add(identity);
    if(/^https?:\/\//i.test(c.url||""))node("a",{href:c.url,target:"_blank",rel:"noopener noreferrer"},credits,c.label);
    else node("span",{},credits,c.label);
  });
  byId("map-search")?.addEventListener("input",()=>{listLimit=45;renderList();});
  const screenPoint=(x,y)=>{const p=svg.createSVGPoint();p.x=x;p.y=y;const m=svg.getScreenCTM();return m?p.matrixTransform(m.inverse()):{x:view.cx,y:view.cy};};
  function zoomBy(factor,anchor={x:view.cx,y:view.cy}){
    const width=bound(view.width*factor,.8,baseWidth*1.7),k=width/view.width;
    view={cx:anchor.x+(view.cx-anchor.x)*k,cy:anchor.y+(view.cy-anchor.y)*k,width};
    currentView="";markSelection();requestDraw();
  }
  document.querySelectorAll("[data-map-action]").forEach(b=>b.addEventListener("click",()=>{
    if(b.dataset.mapAction==="reset")setPreset("all");
    else if(b.dataset.mapAction==="zoom-in")zoomBy(1/1.55);
    else if(b.dataset.mapAction==="zoom-out")zoomBy(1.55);
  }));
  svg.setAttribute("tabindex","0");
  svg.setAttribute("role","group");
  svg.setAttribute("aria-label","聯邦全境互動地圖，可用方向鍵平移、加減鍵縮放；地名索引提供等效選取。");
  svg.style.touchAction="none";
  function pan(dx,dy){view.cx+=dx;view.cy+=dy;currentView="";markSelection();requestDraw();}
  svg.addEventListener("keydown",e=>{
    const step=view.width*.07;
    const actions={ArrowLeft:()=>pan(-step,0),ArrowRight:()=>pan(step,0),ArrowUp:()=>pan(0,-step),ArrowDown:()=>pan(0,step),
      "+":()=>zoomBy(.7),"=":()=>zoomBy(.7),"-":()=>zoomBy(1.4),Home:()=>setPreset("all")};
    if(actions[e.key]){e.preventDefault();actions[e.key]();}
  });
  svg.addEventListener("wheel",e=>{e.preventDefault();zoomBy(Math.exp(bound(e.deltaY,-180,180)*.0028),screenPoint(e.clientX,e.clientY));},{passive:false});
  const pointers=new Map();let gesture=null, suppressClick=false;
  const focusKey=(target)=>target?.closest?.("[data-key]")?.getAttribute("data-key");
  function newGesture(){
    const pts=[...pointers.values()], a=pts[0],b=pts[1];
    if(!a){gesture=null;return;}
    const x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y;
    gesture={x,y,anchor:screenPoint(x,y),view:{...view},distance:b?Math.hypot(b.x-a.x,b.y-a.y):0,key:a.key};
  }
  svg.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    if(!pointers.size){suppressClick=false;moved=false;}
    const key=focusKey(e.target);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,key});
    svg.setPointerCapture(e.pointerId);newGesture();
  });
  svg.addEventListener("pointermove",e=>{
    if(!pointers.has(e.pointerId)||!gesture)return;
    const point=pointers.get(e.pointerId);point.x=e.clientX;point.y=e.clientY;
    const pts=[...pointers.values()],a=pts[0],b=pts[1],x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y;
    const dx=x-gesture.x,dy=y-gesture.y;
    if(Math.hypot(dx,dy)<3&&!b&&!moved)return;
    moved=true;suppressClick=true;currentView="";
    let width=gesture.view.width;
    if(b && gesture.distance>0)width=bound(width*gesture.distance/Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),.8,baseWidth*1.7);
    const rect=svg.getBoundingClientRect(),u=width/rect.width;
    view={cx:gesture.anchor.x-(x-rect.left-rect.width/2)*u,cy:gesture.anchor.y-(y-rect.top-rect.height/2)*u,width};
    requestDraw();
  });
  function endGesture(e,cancel){
    const p=pointers.get(e.pointerId);if(!p)return;
    pointers.delete(e.pointerId);
    if(!cancel && !pointers.size&&!moved && p.key){select(registry.get(p.key));suppressClick=true;}
    if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
    newGesture();if(!pointers.size)markSelection();
  }
  svg.addEventListener("pointerup",e=>endGesture(e,false));
  svg.addEventListener("pointercancel",e=>endGesture(e,true));
  svg.addEventListener("click",e=>{
    if(suppressClick){suppressClick=false;return;}
    const key=focusKey(e.target);if(key)select(registry.get(key));
  });
  function applyLink() {
    const params=new URLSearchParams(location.hash.slice(1));
    setPreset(params.get("view") || "all",false);
    if(params.has("place")){
      const choices=byName.get(normal(params.get("place")))||[];
      const rec=choices.find(r=>(!params.get("kind")||r.type===params.get("kind")) && (!params.get("in")||r.member===params.get("in"))) || choices[0];
      if(rec)select(rec,{focus:true,share:false});
    }
  }
  window.addEventListener("hashchange",()=>{if(location.hash!=="#map-workspace")applyLink();});
  renderList();syncControls();applyLink();paint();
  if("ResizeObserver" in window)new ResizeObserver(()=>{
    baseWidth=frameFor("all").width;
    if(currentView)view=frameFor(currentView);
    requestDraw();
  }).observe(svg);
})();
