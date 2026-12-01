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
  // Keep input coordinates fixed while the compositor moves the rendered map underneath.
  const viewport = node("div",{class:"map-viewport"});
  const motionPlane = node("div",{class:"map-motion-plane"},viewport);
  svg.before(viewport);
  motionPlane.append(svg);
  const geo = window.AtlasGeography || {};
  const globe = window.AtlasWorldBoundaries || {};
  const canon = window.AtlasCountryRegister || {};
  const territories = window.TerritoryRegister || {};
  const provinces = window.ProvinceRegister || [];
  const shapes = [...(window.ProvinceShapes || []), ...(window.MemberShapes || [])];
  const localAdmin=window.AtlasLocalAdministration || {};
  const uncertainLines={
    partial:{line:"#567980",dash:"6 2 1 2",width:1.45,tint:"#d8e4df"},
    pending:{line:"#865c80",dash:"7 3 1 3",width:1.6,tint:"#e4cadb"},
    approximate:{line:"#89674e",dash:"4 3",width:1.4,tint:"#e5d9bd"}
  };
  const segmentStyles={...uncertainLines,confirmed:{line:"#536e70",width:1.35,dash:null}};
  function boundaryStyle(record,detail=false) {
    if(record.boundarySegments?.length)return {line:detail?"#738578":"#84876e",dash:null,width:detail?.64:1.12,tint:"#e4dfc6"};
    if(uncertainLines[record.boundaryStatus])return uncertainLines[record.boundaryStatus];
    const q=String(record.quality || "");
    if(record.referenceOnly)return {line:"#78868d",dash:"2 3",width:.75,tint:"#cdd4d9"};
    if(/待定|待裁|未定/.test(q+" "+(record.parent||"")))
      return {line:"#8c6481",dash:"7 3 1 3",width:detail?1:1.45,tint:"#e4cadb"};
    if(/聚落|歷史|測繪前|示意|粗略|地州分界參照/.test(q))
      return {line:"#96765d",dash:"3 3",width:detail?.82:1.18,tint:"#e5d9bd"};
    if(/局部|部分|位置參照|參照範圍/.test(q))
      return {line:"#708788",dash:"6 2 1 2",width:detail?.75:1.15,tint:"#d8e4df"};
    return {line:detail?"#738578":"#84876e",dash:null,width:detail?.64:1.12,tint:"#e4dfc6"};
  }
  const missingData = !geo.members || !territories.members || !Array.isArray(window.ProvinceShapes) || !Array.isArray(window.MemberShapes) || !window.AtlasKoreaAdmin?.features?.length;
  const departments = [...provinces, ...(territories.regions || [])];
  const normal = value => String(value || "").replace(/台/g, "臺").replace(/\s+/g, "").toLowerCase();
  const memberKey = n => normal(n).replace(/構成國|聯邦直轄市/g, "");
  const memberColors = { "中國本土":"#d4bb84", "東北":"#b6bf86", "蒙古":"#b1c7a0", "新疆":"#dbc298", "西藏":"#c7adbb", "臺灣":"#80b1a0", "香港":"#c79478", "澳門":"#999fb8" };
  const colorFor = name => memberColors[memberKey(name)] || "#c2bd99";
  const toggles = [
    ["countries","設定中的國家","#557e87"], ["history","歷史與其他地理參照","#897263"],
    ["members","構成國與聯邦直轄","#5c7251"],
    ["provinces","省區與地方行政區","#9a7956"],
    ["koreaAdmin","韓國一級行政區","#728592"],
    ["detail","縣市與鄉鎮細界","#788679"],["localReference","現實地方行政參照","#87939c"],
    ["cities","首都與陪都","#9d4837"],
    ["places","城市、條約與省界地名","#837052"],
    ["islands","離島與邊域","#38757b"],
    ["pending","待定界線及歸屬","#95628a"],
    ["grid","經緯網","#8fa396"]
  ];
  const enabled = new Set(toggles.map(t => t[0]));
  enabled.delete("history");
  enabled.delete("localReference");
  const presets = [
    ["all","聯邦全境",[70,6.9,138,55.3]], ["world","世界全圖",[-177,-54,177,77]],
    ["northeast","東北與哈桑",[116,39,136,53.9]],
    ["korea","韓國全境",[124.0,32.9,131.15,43.1]],
    ["southtibet","藏南邊界",[91.3,26.90,97.6,29.65]], ["tsangpo","墨金、都登與河谷國界",[94.62,28.65,95.01,29.09]],
    ["west","西部邊疆",[70,26,100.3,50.8]], ["nanjing","南京與江淮",[115.8,29.6,122.5,33.8]],
    ["taiwan","臺澎金馬",[117.7,21.2,123.1,26.9]], ["hkmo","港澳",[113.33,21.95,114.62,22.66]],
    ["zhongsha","中沙",[112.5,14.7,115.2,17.4]], ["southsea","南海諸島",[109,7,119,21.5]]
  ];
  const bound = (v,min,max) => Math.max(min,Math.min(max,v));
  const WORLD = 256, MAX_LAT = 85.0511287798066, EARTH = 2*Math.PI*6378137;
  const radians = Math.PI / 180;
  function project(lon,lat) {
    const latitude = bound(lat,-MAX_LAT,MAX_LAT)*radians;
    return [WORLD*(lon+180)/360, WORLD*(1-Math.asinh(Math.tan(latitude))/Math.PI)/2];
  }
  function inverse(x,y) {
    return [360*x/WORLD-180, Math.atan(Math.sinh(Math.PI*(1-2*y/WORLD)))/radians];
  }
  const coords = data => [data.lon, data.lat].map(v => v == null || v === "" ? NaN : Number(v));
  const isPoint = (point) => point && point.length >=2 && point.every(Number.isFinite);
  const members = [...(territories.members || [])];
  const sourceLayers = { country:"countries", historical:"history", member:"members",federal:"members",province:"provinces",region:"provinces",capital:"cities",city:"places",island:"islands",pending:"pending",land:null };
  const typeLabels = { country:"設定所載國家", historical:"歷史參照",member:"構成國", federal:"聯邦直轄", province:"本土行政區",region:"地方行政",capital:"首都／陪都",city:"城市",island:"離島與邊域",pending:"待定",land:"周邊地理" };
  sourceLayers.detail="detail";
  sourceLayers.countryAdmin="koreaAdmin";
  typeLabels.countryAdmin="韓國一級行政區";
  typeLabels.detail="地方行政";
  const records=[], registry = new Map(), byName = new Map();
  function indexValue(index,key,value){
    if(!key)return;
    const entries=index.get(key);
    if(entries){if(!entries.includes(value))entries.push(value);}
    else index.set(key,[value]);
  }
  const clampNote = data => Array.isArray(data) ? data.join("、") : String(data || "");
  function addRecord(type, data, extra = {}) {
    const name = clampNote(data.name || data.capital);
    if (!name) return null;
    const rec = {...data, ...extra, name, type, key: type + "_" + records.length};
    rec.point = isPoint(coords(rec)) ? coords(rec) : null;
    records.push(rec);registry.set(rec.key,rec);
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
  const scenario = globe.scenarioFeatures || globe.features || [];
  const worldFeatures = new Map(scenario.map(f=>[f.id,f]));
  const nationRecords = new Map(), historyRecords = [];
  function registerCountry(data, type) {
    const feature = worldFeatures.get(data.id);
    const pt = data.anchor || data.center || data.point || feature?.center;
    const rec = addRecord(type,{...data, lon:data.lon ?? pt?.[0], lat:data.lat ?? pt?.[1],
      ref: data.ref || (data.refs || []).join("、")});
    if(!rec)return;
    if(type==="country")nationRecords.set(data.id,rec);
    else historyRecords.push(rec);
  }
  (canon.countries || []).forEach(row=>registerCountry(row,"country"));
  const korea=nationRecords.get("KOR");
  const koreanDivisions=(window.AtlasKoreaAdmin?.features || []).map(f=>addRecord("countryAdmin",{
    ...f,parent:korea?.name || "大韓民國",ref:f.ref || "§12.4、§12.7.4",
    aliases:["韓國",...(f.aliases || [])]
  }));
  const kaesong=koreanDivisions.find(r=>r.name==="開城特別市") || korea;
  (canon.historical || []).forEach(row=>registerCountry(row,"historical"));
  for(const [type,rows] of [["territory",canon.territories || []],["organization",canon.organizations || []]]) {
    sourceLayers[type]="history";
    typeLabels[type]= type==="territory"?"地區參照":"國際組織";
    rows.forEach(row=>registerCountry(row,type));
  }
  const details=[];
  for(const dataset of [window.AtlasCountyDetail,window.AtlasMemberDetail,window.AtlasInlandDetail]) {
    for(const feature of dataset?.features || []) {
      if(feature.pointOnly && isPoint(coords(feature))) {
        addRecord("detail",feature);
        continue;
      }
      if(!feature.bbox || !feature.rings?.length)continue;
      const [w,s,e,n]=feature.bbox;
      const anchor=isPoint(coords(feature)) ? coords(feature) : feature.center || [(w+e)/2,(s+n)/2];
      const northeastParent=feature.member==="東北" && window.AtlasNortheastBoundaries?.countyParents?.[feature.adcode];
      const evidence=localAdmin.northeastCounties?.[feature.id];
      const province=evidence?evidence.province || "":feature.province || (northeastParent && northeastParent.endsWith("省") ? northeastParent : "");
      const parent=feature.parent==="東北構成國" && province?province:feature.parent;
      const r=addRecord("detail",{...feature,parent,province,provinceEvidence:evidence,lon:anchor[0],lat:anchor[1],
        kind:feature.kind || "地方行政區", note:evidence?.featureNote || feature.note || "", ref:feature.ref || ""});
      if(r)details.push(r);
    }
  }
  const scopedName=(member,name)=>memberKey(member)+"/"+normal(name);
  const detailNames=new Map();
  for(const r of details)indexValue(detailNames,scopedName(r.member,r.name),r);
  for(const unit of localAdmin.units || []){
    const key=scopedName(unit.member,unit.name);
    // A municipal register entry and a polygon can describe the same jurisdiction.
    const existing=divisions.get(key) || (detailNames.get(key)||[]).find(r=>!r.referenceOnly &&
      (r.id===unit.id || r.parent===unit.parent && r.province===unit.province));
    if(existing){
      const aliases=[...new Set([...(existing.aliases||[]),...(unit.aliases||[])])];
      const legacyIds=[...new Set([existing.id,...(existing.legacyIds||[]),...(unit.legacyIds||[])].filter(Boolean))];
      Object.assign(existing,unit,{aliases,legacyIds});
      if(isPoint(coords(existing)))existing.point=coords(existing);
    }else{
      const r=addRecord("detail",unit);
      if(r?.rings?.length && r.bbox)details.push(r);
    }
    if(unit.provinceJurisdiction===false){
      const marker=cities.find(c=>c.member===unit.member && c.name+"市"===unit.name);
      if(marker)Object.assign(marker,{parent:unit.parent,province:unit.province,administrativeAffiliation:unit.administrativeAffiliation,
        authority:unit.authority,provinceJurisdiction:false,governmentName:unit.name+"政府",ref:unit.ref});
    }
  }
  const namedDistricts = [];
  sourceLayers.districtName = "provinces";
  typeLabels.districtName = "下轄行政區";
  for(const [member,parent,names,ref] of [
    ["聯邦直轄","中沙島（中沙市）",["北區","中沙區","南區","西區","東區","中沙太空港區","中沙港區"],"§3.7.2、§5.2"],
    ["臺灣","嘉義市",["東區","西區","南區","北區"],"§13.2.2、§13.8.1"],
    ["臺灣","屏東市",["中區","東區","西區","南區","北區"],"§13.2.2"]
  ]) {
    for(const name of names) {
      namedDistricts.push(addRecord("districtName",{name,member,parent,ref,kind:"區名已定",
        note:"原稿已列出這一區。選取時顯示所屬城市，區界與各里歸屬仍待定。"}));
    }
  }
  const root = draw("g",{},svg);
  const defs = draw("defs",{},root);
  draw("style",{},defs, `
    .area-shape{cursor:pointer;stroke-linejoin:round;vector-effect:non-scaling-stroke}
    .area-shape.is-hovered{stroke:#78513e;stroke-width:1.65}
    .area-shape.is-active{stroke:#a24725;stroke-width:2.7}
    .national-boundary{stroke:#b8bbaa;stroke-width:.65;stroke-linejoin:round;vector-effect:non-scaling-stroke}
    .map-point{cursor:pointer}.map-point text,.geo-text{paint-order:stroke;stroke:#fbf9e9;stroke-linejoin:round}
    .map-point text{stroke-width:3.3px;font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;fill:#263f34;font-size:12px}
    .map-point:hover text,.map-point.is-active text{fill:#792e1c;font-weight:bold}
    .marker-halo{fill:#f8f3dc;stroke:#4d6453;stroke-width:1.1}
    .map-point.is-active .marker-halo{stroke:#963e26;stroke-width:2.5}
    .geo-text{font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;stroke-width:3.6px}
  `);
  const sea = draw("rect",{fill:"#c5dce1","pointer-events":"all"},root);
  const gLand = draw("g",{"aria-label":"地理底圖","data-export-basemap":""},root);
  const relief=draw("image",{x:0,y:0,width:256,height:256,preserveAspectRatio:"none",
    "data-terrain-overview":"","pointer-events":"none","aria-label":"全球地勢與海底地形"},root);
  relief.style.display="none";
  const gTiles=draw("g",{"data-osm-tiles":"","pointer-events":"none","aria-hidden":"true"},root);
  const gCountries=draw("g",{"data-country-overlay":"","aria-label":"設定中的國家"},root);
  const gKorea=draw("g",{"data-korea-admin":"","aria-label":"大韓民國一級行政區"},root);
  const gHistorical=draw("g",{"aria-label":"設定所及地區"},root);
  const gJoint=draw("g",{"aria-label":"共管島嶼"},root);
  const gMember = draw("g",{"data-federation-overlay":"","aria-label":"構成國色塊"},root);
  const gProvince = draw("g",{"data-province-overlay":"","aria-label":"省域示意"},root);
  const gDetail=draw("g",{"aria-label":"縣市與鄉鎮細界"},root);
  const gWater = draw("g",{"pointer-events":"none"},root);
  const routeOverview=draw("g",{"data-transport-overview":"","pointer-events":"none","aria-label":"主要交通路網概覽"},root);
  const routeDetails=draw("g",{"data-transport-lines":"","pointer-events":"none","aria-label":"交通細圖"},root);
  const gMemberLine = draw("g",{"pointer-events":"none"},root);
  const gTreaties = draw("g",{"pointer-events":"none","aria-label":"藏南推定國界"},root);
  const gGrid = draw("g",{"pointer-events":"none"},root);
  const gPins = draw("g",{},root);
  const gLabels = draw("g",{},root);
  const geometry = new Map(), paths = new Map(), clipIds = new Map();
  const secondaryFeatures=new Map([...scenario,...(globe.jointFeatures || [])].map(f=>[f.id,f]));
  function pathData(rings=[],closed=true) {
    return rings.filter(r => r && r.length>1).map(r => {
      const points = r.filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map(p => project(p[0],p[1]).map(x=>+x.toFixed(7)).join(" "));
      return points.length ? "M"+points.join("L")+(closed?"Z":"") : "";
    }).join("");
  }
  function drawSegments(parent,segments){
    if(!segments?.length)return null;
    const group=draw("g",{"pointer-events":"none","aria-label":"部分界線的精度"},parent);
    for(const segment of segments){
      const style=segmentStyles[segment.status];
      if(!style || !Array.isArray(segment.points) || segment.points.length<2)continue;
      const line=draw("path",{d:pathData([segment.points],false),fill:"none",stroke:style.line,
        "stroke-width":style.width,"stroke-dasharray":style.dash,"vector-effect":"non-scaling-stroke"},group);
      if(segment.note)draw("title",{},line,segment.note);
    }
    return group;
  }
  for (const points of geo.treatyBoundaries || []) {
    const d = pathData([points], false);
    const attrs = {d, fill:"none", "vector-effect":"non-scaling-stroke"};
    draw("path",{...attrs,stroke:"#f8f4de","stroke-width":2.8},gTreaties);
    draw("path",{...attrs,stroke:"#80513d","stroke-width":1.65,"stroke-dasharray":"5 3"},gTreaties);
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
  const countryPalette=["#b7c8bf","#e5c7a4","#bdcfd7","#c8c7ae","#c4c2d3","#d4bcb5"];
  const worldLabels=[];
  const koreanColors=["#cfdfdf","#dfd1de","#d7dbbf","#c3d6e2","#e7d6bf","#d1cddd"];
  koreanDivisions.forEach((r,i)=>{
    if(!r.rings?.length)return;
    storeRings(r,r.rings);
    shape(gKorea,r,pathData(r.rings),{fill:koreanColors[i%koreanColors.length],
      "fill-opacity":.92,"fill-rule":"evenodd",stroke:"#677b80","stroke-width":.96});
  });
  const showKorea = z => enabled.has("koreaAdmin") && (z>=4.8 || currentView==="korea" || selected?.type==="countryAdmin" || selected===korea);
  // This approximate area only allocates label space; canonical areas come from the register.
  function labelArea(rings) {
    let total=0;
    for(const ring of rings || []) {
      let cross=0,lat=0;
      for(let i=0;i<ring.length;i++){
        const [x,y]=ring[i],[nx,ny]=ring[(i+1)%ring.length];
        cross+=x*ny-nx*y;lat+=y;
      }
      total+=Math.abs(cross)*.5*111.32**2*Math.cos(lat/ring.length*radians);
    }
    return total;
  }
  for(const f of scenario) {
    const d=pathData(f.rings);
    const r=nationRecords.get(f.id);
    if(d) {
      draw("path",{d,fill:"#eae9d9",stroke:"#bcbfb0","stroke-width":.55,
        class:"national-boundary","fill-rule":"evenodd"},gLand);
      if(r) {
        storeRings(r,f.rings);
        r.labelArea=labelArea(f.rings);
        const paletteIndex=[...f.id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%countryPalette.length;
        shape(gCountries,r,d,{fill:countryPalette[paletteIndex],"fill-rule":"evenodd",
          stroke:"#7a8a80","stroke-width":.95});
      }
    }
    if(r && r.point && f.id!=="ROC") worldLabels.push(r);
  }
  for(const r of nationRecords.values()) {
    if(r.point && r.id!=="ROC" && !worldLabels.includes(r))worldLabels.push(r);
  }
  for(const r of historyRecords.filter(r=>r.type==="territory")){
    const f=secondaryFeatures.get(r.id);
    if(!f?.rings?.length)continue;
    storeRings(r,f.rings);
    const shared=r.id.startsWith("J-");
    if(shared)r.individualLayer="islands";
    shape(shared?gJoint:gHistorical,r,pathData(f.rings),{fill:"#decdbb","fill-opacity":.5,"fill-rule":"evenodd",
      stroke:"#876d62","stroke-width":1.05,"stroke-dasharray":"2.5 1.8"});
  }
  (geo.members || []).forEach((m,index) => {
    let r=countryRecords.get(memberKey(m.name));
    if(!r){r=addRecord("member",m);if(r)countryRecords.set(memberKey(m.name),r);}
    const d=pathData(m.rings);
    if(!r || !d) return;
    const id="member-clip-"+index;
    clipIds.set(memberKey(m.name),id);
    draw("path",{d,"clip-rule":"evenodd","fill-rule":"evenodd"},draw("clipPath",{id},defs));
    shape(gMember,r,d,{fill:colorFor(m.name),"fill-rule":"evenodd",stroke:"#596d52","stroke-width":1.05});
    draw("path",{d,fill:"none",stroke:"#5d715e","stroke-width":1.55, "vector-effect":"non-scaling-stroke"},gMemberLine);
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
  // Reuse one clip per member. Clipping the same long outline separately for
  // every province or county makes a settled pan needlessly expensive to paint.
  const provinceGroups=new Map(), detailGroups=new Map();
  function clippedGroup(layer,groups,clip){
    if(!clip)return layer;
    if(!groups.has(clip))groups.set(clip,draw("g",{"clip-path":"url(#"+clip+")"},layer));
    return groups.get(clip);
  }
  shapes.forEach((s,i) => {
    const clip=clipIds.get(memberKey(s.member || "中國本土"));
    const d=pathData(s.rings);
    if(!clip || !d) return;
    const r=divisionOf(s) || addRecord("province",s);
    if(!r) return;
    storeRings(r,s.rings);
    r.boundaryNote=[s.quality,s.note].filter(Boolean).join("。");
    if(s.boundarySegments?.length)r.boundarySegments=s.boundarySegments;
    const style=boundaryStyle(s);
    const group=clippedGroup(gProvince,provinceGroups,clip);
    shape(group,r,d,{fill:divisionColor(s,i),"fill-opacity":.72,"fill-rule":"evenodd",
      stroke:style.line,"stroke-opacity":.87,"stroke-width":style.width,"stroke-dasharray":style.dash});
  });
  const provinceLineGroups=new Map();
  const provinceLines=draw("g",{"pointer-events":"none"},gProvince);
  for(const s of shapes){
    const clip=clipIds.get(memberKey(s.member || "中國本土"));
    if(clip && s.boundarySegments?.length)drawSegments(clippedGroup(provinceLines,provinceLineGroups,clip),s.boundarySegments);
  }
  (geo.lakes || []).forEach(l=>draw("path",{d:pathData(l.rings),fill:"#b7cfcc",stroke:"#9fbab5","stroke-width":.4,"vector-effect":"non-scaling-stroke"},gWater));
  (geo.waterLines || []).forEach(l=>{
    const valley=l.name==="雅魯藏布江下游（西昂河）";
    draw("path",{d:pathData(l.lines,false),fill:"none",stroke:valley?"#517e89":"#8dabaf","stroke-width":valley?1.45:.85,opacity:.8,"vector-effect":"non-scaling-stroke"},gWater);
  });

  const measureMap = () => ({w:viewport.clientWidth || 900,h:viewport.clientHeight || 540});
  const byIdValue=new Map(), directoryNames=new Map(), adminChildren=new Map(), adminParent=new Map();
  const adminTypes=new Set(["member","province","region","federal","detail","districtName","countryAdmin"]);
  const directoryRecords=records.filter(r=>adminTypes.has(r.type));
  for(const r of records){
    for(const value of [r.id,...(r.legacyIds||[])])if(value!=null)indexValue(byIdValue,String(value),r);
    for(const value of [r.name,r.sourceName,...(r.aliases||[])]){
      if(r.type!=="countryAdmin" || value!=="韓國")indexValue(byName,normal(value),r);
    }
    if(r.referenceOnly)r.individualLayer="localReference";
  }
  for(const r of directoryRecords)indexValue(directoryNames,scopedName(r.member,r.name),r);
  function directoryLookup(r,name){
    const choices=(directoryNames.get(scopedName(r.member,name))||[]).filter(p=>p!==r && !p.referenceOnly && p.type!=="districtName");
    if(choices.length===1)return choices[0];
    return choices.find(p=>r.province && (p.province===r.province || p.name===r.province))
      || choices.find(p=>divided.includes(p)) || null;
  }
  function pendingCounty(r){
    return /縣轄市/.test(r.kind||"") && (r.parentPending || !r.parent || r.parent===r.province || /待定|待裁|未定|未明/.test(r.parent));
  }
  for(const r of directoryRecords){
    if(r.type==="member" || r.type==="federal")continue;
    if(r.kind==="特別市" && r.member==="中國本土" && ["石家莊市","幽州市"].includes(r.name))r.province="河北省";
    let parent=r.type==="countryAdmin"?korea:null;
    if(!parent && r.parentId)parent=(byIdValue.get(String(r.parentId))||[]).find(p=>p!==r && memberKey(r.member)===memberKey(p.member));
    if(!parent && r.parent && r.parent!==r.name)parent=directoryLookup(r,r.parent);
    if(!parent || pendingCounty(r)){
      const nearest=[...(r.ancestorNames||[])].reverse().map(name=>directoryLookup(r,name)).find(p=>p && p.name!==r.province);
      if(nearest)parent=nearest;
    }
    if(!parent && r.province && r.province!==r.name)parent=directoryLookup(r,r.province);
    if(!parent && r.type==="districtName")parent=records.find(p=>p.type==="federal" && p.name===r.parent);
    if(!parent && (r.parentPending || ["province","region"].includes(r.type) || r.parent && memberKey(r.parent)===memberKey(r.member)))parent=countryRecords.get(memberKey(r.member));
    if(parent){indexValue(adminChildren,parent,r);adminParent.set(r,parent);}
  }
  function ancestry(r){
    const seen=new Set([r]), parents=[];
    let p=adminParent.get(r);
    while(p && !seen.has(p)){parents.unshift(p);seen.add(p);p=adminParent.get(p);}
    return parents;
  }
  for(const r of records){
    const names=ancestry(r).map(p=>p.name);
    r.address=[...new Set([r.member,...names,r.province,...(r.ancestorNames||[]),
      r.parent!==r.name && !pendingCounty(r)?r.parent:null,r.name].filter(Boolean))];
    const prefix=r.address.slice(0,-1).join("");
    const routes=[r.name,r.sourceName,...(r.aliases||[])].filter(Boolean).map(name=>prefix+name);
    r.phrase=normal([...routes, ...r.address, r.name,r.mapLabel,r.capital,r.seat,r.kind,r.ref,r.note,r.id,r.sourceName,r.authority,
      r.quality,r.provinceEvidence && localAdmin.basisNotes?.[r.provinceEvidence.basis],
      ...(r.aliases||[]),...(r.legacyIds||[]),...(r.legacyParents||[])].join(" "));
  }
  const selectedAreas=new Set();
  const childBounds=new Map();
  for(const area of details){
    if(!area.bbox || area.referenceOnly)continue;
    for(const p of ancestry(area)){
      if(p.type!=="detail" && p.kind!=="特別市")continue;
      const [w,s,e,n]=area.bbox, b=childBounds.get(p);
      childBounds.set(p,b?[Math.min(w,b[0]),Math.min(s,b[1]),Math.max(e,b[2]),Math.max(n,b[3])]:[w,s,e,n]);
    }
  }
  function collectAreas(unit){
    selectedAreas.clear();
    if(!unit || unit.referenceOnly)return;
    const group=unit.type==="detail" || unit.kind==="特別市";
    if(!group || unit.rings?.length)return;
    const seen=new Set([unit]), stack=[unit];
    while(stack.length){
      for(const child of adminChildren.get(stack.pop())||[]){
        if(seen.has(child) || child.referenceOnly)continue;
        seen.add(child);
        if(child.rings?.length)selectedAreas.add(child);
        else stack.push(child);
      }
    }
  }
  let dimensions=measureMap();
  const mapSize = () => dimensions;
  let view={cx:0,cy:0,width:1}, currentView="all", selected=null, frame=0, listLimit=45, moved=false;
  let paintedView=null, settleTimer=0, previewFrame=0;
  let basemapOverride=null, lastView=null;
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
    return {cx:(a[0]+c[0])/2,cy:(a[1]+c[1])/2,width:Math.max(Math.abs(c[0]-a[0]),Math.abs(c[1]-a[1])*ratio(),.003)*padding};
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
  function clearPreview(){
    clearTimeout(settleTimer);
    cancelAnimationFrame(previewFrame);
    settleTimer=previewFrame=0;
  }
  function requestDraw(){
    clearPreview();
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function clampView(){
    view.width=boundedWidth(view.width);
    view.cx=bound(view.cx,0,WORLD);
    view.cy=bound(view.cy,0,WORLD);
  }
  function moveCamera(){
    clampView();
    clearTimeout(hoverTimer);
    if(currentView){
      currentView="";
      document.querySelector(".map-preset[aria-pressed=true]")?.setAttribute("aria-pressed","false");
    }
    clearTimeout(settleTimer);
    // Draw sharp vectors and redo label placement only after a burst of navigation.
    settleTimer=setTimeout(requestDraw,120);
    if(frame || previewFrame)return;
    previewFrame=requestAnimationFrame(()=>{
      previewFrame=0;
      if(!paintedView){paint();return;}
      const {w,h}=mapSize(), pixels=w/view.width;
      const scale=paintedView.width/view.width;
      const dx=(paintedView.cx-view.cx)*pixels, dy=(paintedView.cy-view.cy)*pixels;
      // Rebase when the buffered image can no longer cover the viewport or stay legible.
      if(scale>2.4 || Math.abs(dx)+w/2>w*.75*scale || Math.abs(dy)+h/2>h*.75*scale){
        paint();
        return;
      }
      motionPlane.style.transform=`translate3d(${dx}px,${dy}px,0) scale(${scale})`;
    });
  }
  function boundsOfView() {const h=view.width/ratio();return [view.cx-view.width/2,view.cy-h/2,view.width,h];}
  function isVisible(r) {const l=r.individualLayer || sourceLayers[r.type];return !l || enabled.has(l);}
  const labelCenters={"中國本土":[107.6,31.9],"蒙古":[100.3,47.2],"東北":[126.1,47.4],"新疆":[84.7,41.2],"西藏":[89.5,31.55],"臺灣":[121,23.65]};
  const areas = [["太平洋",137,25],["東海",125,28.2],["南海",115.8,13.7],["黃海",123.2,35.4],["日本海",135,39.3],["臺灣海峽",119.35,24.3]];
  function renderGrid(box,unit) {
    gGrid.replaceChildren();
    if(!enabled.has("grid") || zoomLevel()>=13)return;
    const [x,y,w,h]=box, left=inverse(x,y+h),right=inverse(x+w,y);
    const scaleStep=[.005,.01,.025,.05,.1,.25,.5,1,2,5,10,20,30,45,60,90].find(s=>s*WORLD/360>=130*unit)||90;
    const geoText=(x,y,text)=>draw("text",{x,y,fill:"#526c62","font-size":10*unit,"font-family":"Georgia,serif","paint-order":"stroke",stroke:"#e6eee1","stroke-width":2*unit},gGrid,text);
    const lineAttrs={stroke:"#849b88","stroke-opacity":.45,"stroke-width":.55,"stroke-dasharray":"3 4","vector-effect":"non-scaling-stroke"};
    for(let lon=Math.ceil(left[0]/scaleStep)*scaleStep;lon<right[0];lon+=scaleStep){
      const [X]=project(lon,0);draw("line",{x1:X,x2:X,y1:y,y2:y+h,...lineAttrs},gGrid);
      if(Math.abs(lon)<=180)geoText(X+3*unit,y+12*unit,Math.abs(Number(lon.toFixed(3)))+"°"+(lon<0?"W":lon>0?"E":""));
    }
    for(let lat=Math.ceil(left[1]/scaleStep)*scaleStep;lat<right[1];lat+=scaleStep){
      const Y=project(0,lat)[1];draw("line",{x1:x,x2:x+w,y1:Y,y2:Y,...lineAttrs},gGrid);
      geoText(x+4*unit,Y-3*unit,Math.abs(Number(lat.toFixed(3)))+"°"+(lat<0?"S":lat>0?"N":""));
    }
  }
  const visibleDetail = new Map();
  const visibleSegments = new Map();
  const detailLineGroups=new Map();
  const detailLines=draw("g",{"pointer-events":"none"},gDetail);
  const detailPaths = new Map();
  function drawDetails(box,z) {
    const [x,y,w,h]=box;
    const [west,north]=inverse(x,y), [east,south]=inverse(x+w,y+h);
    const show=(enabled.has("detail") || enabled.has("localReference")) &&
      (z>=6 || selected?.type==="detail" || selectedAreas.size);
    const hits=show?details.filter(r=>{
      const b=r.bbox;
      return isVisible(r) && (r===selected || selectedAreas.has(r) || z>=(r.minZoom || 6)) &&
        b[0]<=east && b[2]>=west && b[1]<=north && b[3]>=south;
    }):[];
    const keep=new Set(hits);
    for(const [r,element] of visibleDetail) {
      if(!keep.has(r)){
        element.remove();visibleDetail.delete(r);
        visibleSegments.get(r)?.remove();visibleSegments.delete(r);
      }
    }
    for(const r of hits) {
      let element=visibleDetail.get(r);
      if(!element) {
        if(!detailPaths.has(r))detailPaths.set(r,pathData(r.rings));
        const clip=clipIds.get(memberKey(r.member));
        const style=boundaryStyle(r,true);
        element=draw("path",{d:detailPaths.get(r),"data-key":r.key,class:"area-shape",
          fill:style.tint,"fill-opacity":.017,"fill-rule":"evenodd",stroke:style.line,"stroke-opacity":.72,
          "stroke-width":style.width,"stroke-dasharray":style.dash},clippedGroup(gDetail,detailGroups,clip));
        draw("title",{},element,[r.parent,r.mapLabel||r.name].filter(Boolean).join(" · "));
        if(r.boundarySegments?.length){
          visibleSegments.set(r,drawSegments(clippedGroup(detailLines,detailLineGroups,clip),r.boundarySegments));
        }
        visibleDetail.set(r,element);
      }
      element.classList.toggle("is-active",r===selected || selectedAreas.has(r));
    }
    if(visibleSegments.size && gDetail.lastElementChild!==detailLines)gDetail.append(detailLines);
    return hits;
  }
  function zoomLevel(){return Math.log2(mapSize().w/view.width);}
  function boundedWidth(width){return bound(width,mapSize().w/2**19,WORLD*1.14);}
  function basemap(){return basemapOverride || (currentView!=="tsangpo" && zoomLevel()>=10?"osm":"atlas");}
  const tileImages=new Map();
  const basemapNames=["atlas","osm","terrain","transport"];
  let tileTimer=0, tileSignature="", currentBasemap="", translucent=false;
  let routeStatus="", detailedRoutes=false;
  let overviewState="idle", routeFailures=0;
  function loadRouteOverview() {
    if(window.AtlasTransportOverview || overviewState!=="idle")return;
    overviewState="loading";
    const script=document.createElement("script");
    script.src=byId("transport-overview-source").content;
    script.onload=script.onerror=()=>{
      overviewState=window.AtlasTransportOverview?"ready":"error";
      script.remove();
      if(currentBasemap==="transport" && basemap()==="transport")requestDraw();
    };
    document.head.append(script);
  }
  const overlayStyles=[
    [gCountries,.07,.65], [gKorea,.12,.8], [gMember,.085,.68], [gProvince,.14,.72]
  ];
  for(const [group] of overlayStyles)for(const el of group.querySelectorAll(".area-shape")) {
    el.dataset.vectorFillOpacity=el.getAttribute("fill-opacity") || "1";
    el.dataset.vectorStrokeOpacity=el.getAttribute("stroke-opacity") || "1";
  }
  function tileStatus() {
    const values=[...tileImages.values()];
    const loaded=values.some(i=>i.dataset.state==="ready");
    const failed=values.some(i=>i.dataset.state==="error");
    const status=byId("map-tiles-status");
    if(status){
      let message="";
      if(currentBasemap==="transport"){
        if(routeFailures && window.AtlasTransportOverview)message="部分交通細圖無法載入，缺圖處顯示幹線概覽。";
        else if(!window.AtlasTransportOverview && (!detailedRoutes || routeFailures))message=overviewState==="error"?"幹線概覽無法載入，請再點一次交通圖重試。":"正在載入交通幹線概覽…";
        else message=routeStatus;
      }
      else if(failed)message=currentBasemap==="terrain"?"部分地形細圖無法載入，缺圖處顯示全球地形。":"部分街道圖磚無法載入，缺圖處顯示向量底圖。";
      else if(values.length && !loaded)message=currentBasemap==="terrain"?"載入地形細圖…":"載入街道圖…";
      if(status.textContent!==message)status.textContent=message;
      status.hidden=!message;
    }
    const soften=currentBasemap==="terrain" || currentBasemap==="transport" || (currentBasemap==="osm" && loaded);
    if(soften!==translucent) {
      translucent=soften;
      for(const [group,fill,stroke] of overlayStyles)for(const el of group.querySelectorAll(".area-shape")) {
        el.setAttribute("fill-opacity",soften?fill:el.dataset.vectorFillOpacity);
        el.setAttribute("stroke-opacity",soften?stroke:el.dataset.vectorStrokeOpacity);
      }
      gWater.setAttribute("opacity",soften?".2":"1");
    }
  }
  function clearTiles(){
    clearTimeout(tileTimer);tileSignature="";
    gTiles.replaceChildren();tileImages.clear();
  }
  function updateRouteStatus(message,stats){
    if(currentBasemap!=="transport" || !detailedRoutes)return;
    routeOverview.style.display=stats.loadedTiles && stats.loadedTiles===stats.visibleTiles?"none":"";
    routeStatus=message;
    routeFailures=stats.failedTiles;
    tileStatus();
  }
  function requestTiles(box,z) {
    const mode=basemap();
    if(mode!==currentBasemap){
      clearTiles();
      if(currentBasemap==="transport"){
        window.AtlasTransport?.clear(routeDetails);
        detailedRoutes=false;routeStatus="";routeFailures=0;
        if(overviewState==="error")overviewState="idle";
      }
      currentBasemap=mode;
      for(const button of document.querySelectorAll("[data-basemap]"))
        button.setAttribute("aria-pressed",String(button.dataset.basemap===mode));
      for(const credit of document.querySelectorAll("[data-credits-for]"))credit.hidden=credit.dataset.creditsFor!==mode;
      for(const [id,on] of [["transport-legend","transport"],["terrain-legend","terrain"]]){
        const legend=byId(id);if(legend)legend.hidden=mode!==on;
      }
      if(mode==="terrain" && !relief.hasAttribute("href"))relief.setAttribute("href","./assets/terrain-overview.webp");
      relief.style.display=mode==="terrain"?"":"none";
      routeOverview.style.display=routeDetails.style.display=mode==="transport"?"":"none";
      tileStatus();
    }
    if(mode==="transport"){
      loadRouteOverview();
      window.AtlasTransportOverview?.render(routeOverview,box,z);
      if(z>=6 && window.AtlasTransport){
        detailedRoutes=true;window.AtlasTransport.render(routeDetails,box,z,updateRouteStatus);
      }else{
        if(detailedRoutes)window.AtlasTransport.clear(routeDetails);
        detailedRoutes=false;routeOverview.style.display="";
        routeStatus="";routeFailures=0;tileStatus();
      }
      return;
    }
    if(mode==="atlas")return;
    if(mode==="terrain" && z<5){
      if(tileSignature){clearTiles();tileStatus();}
      return;
    }
    const level=bound(Math.round(z),0,mode==="terrain"?17:19);
    const count=2**level, span=WORLD/count;
    const [x,y,w,h]=box;
    const left=Math.max(0,Math.floor(x/span)), right=Math.min(count-1,Math.ceil((x+w)/span)-1);
    const top=Math.max(0,Math.floor(y/span)), bottom=Math.min(count-1,Math.ceil((y+h)/span)-1);
    const signature=[mode,level,left,right,top,bottom].join(":");
    if(signature===tileSignature)return;
    tileSignature=signature;clearTimeout(tileTimer);
    tileTimer=setTimeout(()=>{
      if(signature!==tileSignature)return;
      const next=new Set();
      for(let col=left;col<=right;col++)for(let row=top;row<=bottom;row++) {
        const key=level+"/"+col+"/"+row;
        next.add(key);
        if(tileImages.has(key))continue;
        const img=draw("image",{x:col*span,y:row*span,width:span,height:span,
          preserveAspectRatio:"none","data-state":"loading"},gTiles);
        img.addEventListener("load",()=>{img.dataset.state="ready";tileStatus();});
        img.addEventListener("error",()=>{img.dataset.state="error";img.style.display="none";tileStatus();});
        tileImages.set(key,img);
        const host=mode==="terrain"?"https://tile.opentopomap.org/":"https://tile.openstreetmap.org/";
        img.setAttribute("href",host+key+".png");
      }
      for(const [key,img] of tileImages) {
        if(!next.has(key)){img.remove();tileImages.delete(key);}
      }
      tileStatus();
    },140);
  }
  function updateScale(unit,z) {
    const center=inverse(view.cx,view.cy);
    const metresPerPixel=EARTH/WORLD*unit*Math.cos(center[1]*radians);
    const target=metresPerPixel*Math.min(110,mapSize().w*.23);
    const base=10**Math.floor(Math.log10(target));
    const metres=([5,2,1].find(m=>m*base<=target)||1)*base;
    const px=metres/metresPerPixel;
    const sc=byId("map-scale");
    if(sc) {
      let label=sc.querySelector(".scale-distance"),bar=sc.querySelector(".scale-line");
      if(!label||!bar){sc.replaceChildren();label=node("span",{class:"scale-distance"},sc);bar=node("i",{class:"scale-line"},sc);}
      label.textContent=metres>=1000?(metres/1000).toLocaleString("zh-TW")+" 公里":metres+" 公尺";
      bar.style.width=px.toFixed(2)+"px";
      bar.setAttribute("aria-hidden","true");
      sc.title="依地圖中心緯度換算 · "+metresPerPixel.toPrecision(3)+" 公尺／像素";
    }
    lastView={center,zoom:z,metresPerPixel,scaleMetres:metres,scalePixels:px,basemap:basemap(),activeView:currentView};
  }
  function pointEntries(r) {
    if(!r.point) return [];
    if(Array.isArray(r.seats)&&r.seats.length>1 && ["province","region"].includes(r.type)) {
      return r.seats.filter(s=>isPoint(coords(s))).map(s=>({r,point:coords(s),name:s.name || r.seat}));
    }
    return [{r,point:r.point,name:r.name}];
  }
  const pinPriorities={capital:65,federal:63,pending:52,island:48,province:34,region:34,city:34,member:90};
  const fixedPins=records.filter(r=>r.type in pinPriorities)
    .flatMap(r=>pointEntries(r).map(e=>({...e,xy:project(...e.point),priority:pinPriorities[r.type]})));
  const localLabels=directoryRecords.filter(r=>r.type==="detail" && !r.rings?.length && !r.referenceOnly).flatMap(r=>{
    const bounds=r.bbox || childBounds.get(r);
    const point=r.point || (bounds?[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2]:null);
    return point?[{r,point,xy:project(...point)}]:[];
  });
  const authorityGroups = window.AtlasCityAuthorities?.groups || [];
  const authorityCities = new Map(authorityGroups.map(group => [group.name, []]));
  const authorityIndex = new Set();
  const allAuthorityCities = [];
  for (const record of directoryRecords) {
    const groups = window.AtlasCityAuthorities?.classify(record) || [];
    const identity = scopedName(record.member,record.name);
    if (!groups.length || authorityIndex.has(identity)) continue;
    const bbox = record.bbox || childBounds.get(record);
    const point = record.point || (bbox && [(bbox[0]+bbox[2])/2, (bbox[1]+bbox[3])/2]);
    authorityIndex.add(identity);
    const entry={record, point};
    allAuthorityCities.push(entry);
    for (const group of groups) authorityCities.get(group).push(entry);
  }
  authorityCities.set("all-cities",allAuthorityCities);
  const authorityColors = new Map(authorityGroups.map(group=>[group.name,group.color]));
  function markerColor(record) {
    if (authorityFilter!=="all-cities") return authorityColors.get(authorityFilter);
    const groups=window.AtlasCityAuthorities.classify(record);
    const rank=["特別市","政令指定都市","中核市","省轄市"].find(group=>groups.includes(group));
    return authorityColors.get(rank);
  }
  let authorityFilter = "";
  let markedCities = new Set();
  function hasAuthorityPin(record) {
    const city = record.name.replace(/市$/, "") + "市";
    return markedCities.has(scopedName(record.member,city));
  }
  const pinNodes=new Map();
  function annotate(box,unit,z,localDetails) {
    const [vx,vy,w,h]=box;
    const pixels=(x,y)=>[(x-vx)/unit,(y-vy)/unit];
    const [W,H]=[w/unit,h/unit], used=[];
    gLabels.replaceChildren();
    const hasRoom = (b) => b[0]>=1 && b[1]>=2 && b[2]<=W-1 && b[3]<=H-1 &&
      !used.some(o=>!(o[2]+2<b[0]||o[0]-2>b[2]||o[3]+1<b[1]||o[1]-1>b[3]));
    const inView = (x,y,pad=6) => x>=vx-pad*unit&&x<=vx+w+pad*unit&&y>=vy-pad*unit&&y<=vy+h+pad*unit;
    const zoom=baseWidth/view.width;
    const detailScale=zoom*W/950;
    const domesticView=currentView==="all" || view.width < WORLD*.34;
    function tag(p,text,{r=null,color="#62705b",size=13,bold=false,offsets=[[0,0]],align="middle",isPoint=false}={}) {
      const xy=project(...p);if(!inView(...xy,10))return;
      const [px,py]=pixels(...xy);
      let tw=0;
      for(const c of text)tw+=c.charCodeAt(0)>255?size:size*.6;
      for(const [dx,dy] of offsets) {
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
    if (authorityFilter) {
      for (const {record, point} of authorityCities.get(authorityFilter)) {
        if (!point) continue;
        const [cx,cy] = project(...point);
        if (!inView(cx,cy)) continue;
        const color = markerColor(record);
        const pin = draw("circle", {cx,cy,r:4.4*unit,fill:color,stroke:"#fffaf0","stroke-width":1.5,
          "vector-effect":"non-scaling-stroke","data-key":record.key,cursor:"pointer"}, gLabels);
        draw("title", {}, pin, record.name+" · "+record.kind);
        tag(point,record.name,{r:record,color,bold:true,size:12,offsets:[[0,-7],[0,16],[0,27]]});
      }
    }
    const pins=[];
    fixedPins.forEach(e=>{
      const {r,xy}=e;
      if (authorityFilter && hasAuthorityPin(r)) return;
      if(!isVisible(r) || !inView(...xy) || (r.type==="member" && (r!==selected || geometry.has(r.key))))return;
      if(z<3.5 && !domesticView && r!==selected && r.type!=="federal")return;
      if(z<4.2 && r!==selected && !["capital","federal"].includes(r.type) && (!domesticView||W<620))return;
      if(r!==selected && zoom<3 && /三級行政區|三級堂區|填海分區/.test(r.kind || ""))return;
      if(r!==selected && zoom<1.8 && /臺灣附屬島嶼|沿海島嶼/.test(r.kind || ""))return;
      pins.push(r===selected?{...e,priority:100}:e);
    });
    const sorted=[...pins].sort((a,b)=>a.priority-b.priority);
    if(selected?.mapLabel && selected.point && isVisible(selected)){
      tag(selected.point,selected.mapLabel,{r:selected,color:"#824a32",size:12,bold:true,offsets:[[0,0],[0,-14],[0,14]]});
    }
    if(enabled.has("detail"))for(const {r,point,xy} of localLabels){
      if (authorityFilter && hasAuthorityPin(r)) continue;
      if((r===selected || z>=(r.labelZoom||8)) && inView(...xy)){
        if(r.pointOnly)draw("circle",{cx:xy[0],cy:xy[1],r:2.5*unit,fill:"#526d62",stroke:"#fffaf0","stroke-width":1,
          "vector-effect":"non-scaling-stroke","data-key":r.key,cursor:"pointer"},gLabels);
        tag(point,r.name,{r,size:r===selected?13:11.5,bold:r===selected,color:r===selected?"#a04725":"#556a5c",
          offsets:r.pointOnly?[[0,-6],[0,16]]:[[0,0],[0,14],[0,-13]]});
      }
    }
    if(showKorea(z)){
      if(korea?.point && inView(...project(...korea.point))){
        const [cx,cy]=project(...korea.point);
        draw("circle",{cx,cy,r:4*unit,fill:"#994f38",stroke:"#fff9e8","stroke-width":1.7,
          "vector-effect":"non-scaling-stroke","data-key":kaesong.key,cursor:"pointer"},gLabels);
        tag(korea.point,"開城（首都）",{r:kaesong,size:12,bold:true,color:"#78402e",align:"start",offsets:[[7,-4],[7,13]]});
      }
      for(const r of koreanDivisions){
        if(!r.point)continue;
        tag(r.point,r.name,{r,size:r===selected?13:11,bold:r===selected,color:"#41545b",
          offsets:[[0,0],[0,13],[0,-12]]});
      }
    }
    const visiblePins=new Set(sorted.map(e=>e.xy));
    for(const [point,entry] of pinNodes){
      if(!visiblePins.has(point)){entry.group.remove();pinNodes.delete(point);}
    }
    let nextPin=gPins.firstChild;
    sorted.forEach(({r,xy,name})=>{
      const isCap=r.type==="capital", isPending=r.type==="pending", island=r.type==="island", active=r===selected;
      const rad=active?6.0:isCap?4.0:isPending||island?3.15:zoom>4?2.85:2.1;
      let entry=pinNodes.get(xy);
      if(!entry){
        entry={group:draw("g",{"data-key":r.key}),rad:null,unit:null};
        pinNodes.set(xy,entry);
      }
      const group=entry.group;
      if(entry.rad!==rad){
        group.setAttribute("class","map-point"+(active?" is-active":""));
        group.replaceChildren();
        draw("title",{},group,r.name+(name!==r.name?"・"+name:""));
        draw("circle",{r:Math.max(6,rad+2),fill:"transparent"},group);
        if(isPending)draw("path",{d:"M0 -5L4.5 0 0 5 -4.5 0Z",fill:"#fcf6e5",stroke:"#8b557b","stroke-width":active?2.4:1.4},group);
        else if(island)draw("path",{d:"M0 -4.2L4.4 3.3H-4.4Z",fill:"#e6f4e7",stroke:"#387777","stroke-width":active?2.4:1.3},group);
        else {draw("circle",{r:rad,class:"marker-halo"},group);if(isCap||active)draw("circle",{r:rad*.54,fill:"#a24932"},group);}
        entry.rad=rad;
      }
      if(entry.unit!==unit){
        group.setAttribute("transform","translate("+xy[0]+" "+xy[1]+") scale("+unit+")");entry.unit=unit;
      }
      if(group!==nextPin)gPins.insertBefore(group,nextPin);
      nextPin=group.nextSibling;
    });
    if(enabled.has("countries")) {
      const federal=nationRecords.get("ROC");
      if(z<3.5 && !domesticView && federal)tag([104.2,36.1],federal.name,{r:federal,color:"#304f42",size:15,bold:true,
        offsets:[[0,0],[0,-14],[0,14]]});
      const priority=["ROC","RUS","USA","CAN","BRA","AUS","IND","KOR","JPN","DEU","GBR","FRA","ZAF","ARG","IDN","MEX","EGY","HSP"];
      const contextPoints={RUS:[[101,58],[151,64]],USA:[[-151,65],[-157.9,21.4]],CAN:[[-124,63]],AUS:[[120,-24]]};
      const visibleLabel=new Map();
      for(const r of worldLabels) {
        const pt=[r.point,...(contextPoints[r.id]||[])].find(p=>inView(...project(...p),10));
        if(pt)visibleLabel.set(r,pt);
      }
      const candidates=[...visibleLabel.keys()];
      const rank=r=>priority.includes(r.id)?priority.indexOf(r.id):200;
      candidates.sort((a,b)=>rank(a)-rank(b) || (b.labelArea || 0)-(a.labelArea || 0));
      const shortNames={HSP:"伊斯帕尼奧拉",ESH:"西撒哈拉",ARE:"阿聯",COD:"剛果（金）"};
      for(const r of candidates){
        if(r===korea && showKorea(z))continue;
        if(z>8 && r!==selected)continue;
        const hasArea=geometry.has(r.key);
        const small = !hasArea || ["HKG","MAC","SGP","VAT","MCO","LIE","XKX","KOS","ABK","SOS","TRN","CYP","AND","SMR","LUX","BHR","MLT"].includes(r.id);
        if(small && z<3.8 && r!==selected)continue;
        if(r!==selected && rank(r)===200 && r.labelArea && (
          (z<2.7 && r.labelArea<160000) || (z<3.8 && r.labelArea<16000)))continue;
        const labelPoint=visibleLabel.get(r),xy=project(...labelPoint);
        if(small || !hasArea)draw("circle",{cx:xy[0],cy:xy[1],r:(r===selected?4.5:2.7)*unit,
          fill:"#e6f1ea",stroke:"#496c72","stroke-width":1.25,"vector-effect":"non-scaling-stroke","data-key":r.key,cursor:"pointer"},gLabels);
        const text=z<4.5 && r!==selected?shortNames[r.id] || r.name:r.name;
        tag(labelPoint,text,{r,color:r===selected?"#a04725":"#455c63",size:r===selected?15:small?11:12.5,
          bold:r===selected,offsets:small?[[0,-7],[0,15]]:[[0,0],[0,-12],[0,13]]});
        if(!hasArea && z>=5)for(const a of worldFeatures.get(r.id)?.anchors || []) {
          if(!isPoint(a.center))continue;
          const [cx,cy]=project(...a.center);
          if(!inView(cx,cy))continue;
          draw("circle",{cx,cy,r:4*unit,fill:"none",stroke:"#7d6477","stroke-dasharray":"2 1",
            "stroke-width":1.4,"vector-effect":"non-scaling-stroke","data-key":r.key,cursor:"pointer"},gLabels);
          tag(a.center,a.name,{r,color:"#73586b",size:11,offsets:[[0,15],[0,-8]]});
        }
      }
    }
    historyRecords.forEach(r=>{
      if(!isVisible(r) || (r.individualLayer==="islands" && z<6.5))return;
      if(!r.point || !inView(...project(...r.point)) || (r!==selected && z<3))return;
      const xy=project(...r.point);
      draw("circle",{cx:xy[0],cy:xy[1],r:3.2*unit,fill:"#e9dbca",stroke:"#876d62",
        "stroke-width":1.3,"vector-effect":"non-scaling-stroke","data-key":r.key,cursor:"pointer"},gLabels);
      tag(r.point,r.name,{r,color:"#7b5b4d",size:11.5,offsets:[[0,-7],[0,15]]});
    });
    if(enabled.has("members") && (domesticView || z>=3.5) && zoom<12)countryRecords.forEach(r=>{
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
    if(z>=9)for(const r of localDetails) {
      if(r===selected && r.mapLabel)continue;
      if(z>=(r.labelZoom || 9) || r===selected)tag(r.point,r.mapLabel||r.name,{r,color:"#637368",size:11,offsets:[[0,0],[0,13]]});
    }
    if(currentView==="tsangpo" || currentView==="southtibet"){
      const valley=currentView==="tsangpo";
      if(enabled.has("members") || enabled.has("countries"))tag(valley?[94.70,29.025]:[92.70,28.95],"中華民國・西藏",{color:"#61445e",size:13,bold:true});
      if(enabled.has("countries"))tag(valley?[94.97,28.704]:[93.72,26.94],"印度",{color:"#535944",size:13,bold:true});
    }
    if(z>=8)tag([94.91543,28.82099],"雅魯藏布江（西昂河）",{color:"#356774",size:11,offsets:[[0,-8],[0,16],[0,-22]]});
    if(z>=3 && z<9)areas.forEach(([t,x,y],i)=>{if(i===5&&zoom<3)return;tag([x,y],t,{color:"#638691",size:zoom>5?12:14,offsets:[[0,0],[0,15]]});});
  }
  function paint() {
    clampView();
    paintedView={...view};
    motionPlane.style.removeProperty("transform");
    const box=boundsOfView(), unit=view.width/mapSize().w;
    const z=zoomLevel();
    svg.setAttribute("viewBox",box.map(v=>+v.toFixed(10)).join(" "));
    const [x,y,w,h]=box;
    Object.entries({x:x-w/4,y:y-h/4,width:1.5*w,height:1.5*h}).forEach(([k,v])=>sea.setAttribute(k,v));
    gCountries.style.display=enabled.has("countries")?"":"none";
    gKorea.style.display=showKorea(z)?"":"none";
    gHistorical.style.display=enabled.has("history")?"":"none";
    gJoint.style.display=enabled.has("islands")?"":"none";
    gMember.style.display=gMemberLine.style.display=enabled.has("members")?"":"none";
    gMember.style.pointerEvents=z<3.5 && currentView==="world"?"none":"";
    gProvince.style.display=enabled.has("provinces") && z>=3.6?"":"none";
    gTreaties.style.display=enabled.has("countries") || enabled.has("members") || (z>=3.6 && enabled.has("provinces")) ? "" : "none";
    requestTiles(box,z);renderGrid(box,unit);
    annotate(box,unit,z,drawDetails(box,z));
    const name=presets.find(p=>p[0]===currentView)?.[1]||"自訂視域";
    const status = byId("map-status");
    if(status)status.textContent=(missingData?"部分圖資尚未載入　·　":"")+(selected?(selected.mapLabel||selected.name)+"　·　":"")+name+"　·　縮放 "+z.toFixed(1);
    updateScale(unit,z);
    if(mousePoint && !pointers.size)queueHover();
  }
  function writeLink(params) {
    const url=new URL(location.href);
    if(basemapOverride)params.set("basemap",basemapOverride);
    else params.delete("basemap");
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
    collectAreas(selected);
    paths.forEach((elements,key)=>elements.forEach(p=>p.classList.toggle("is-active",key===selected?.key)));
    document.querySelectorAll(".map-result[data-key]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.key===selected?.key)));
    document.querySelectorAll(".map-preset[data-view]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.view===currentView)));
    document.querySelectorAll("#map-countries [data-key]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.key===selected?.key)));
  }
  function focusedView(r) {
    if(r.type==="territory" && r.bbox)return sizeBounds(r.bbox,1.2);
    const localBbox=r.bbox || childBounds.get(r);
    if((r.type==="detail" || r.kind==="特別市") && localBbox)return sizeBounds(localBbox,1.32);
    if((r.type==="detail" || r.type==="districtName") && !r.bbox && !r.point){
      const parent=ancestry(r).reverse().find(p=>p.bbox || p.point || geometry.has(p.key));
      return parent?focusedView(parent):null;
    }
    if(r.type==="country") {
      if(r.id==="ROC")return frameFor("all");
      const f=worldFeatures.get(r.id);
      const local={
        USA:[-127,23,-65,50], FRA:[-5.5,41,9.8,51.5], GBR:[-9.5,49.5,2.3,59.2],
        NOR:[3.5,57.2,31.7,71.5], RUS:[29,42,174,71.8], NZL:[165,-48,179,-33.6],
        FJI:[176.2,-19.7,180,-15.4], AUS:[112,-44.2,154,-10.2]
      };
      const anchorBounds=f?.anchors?.length?[
        Math.min(...f.anchors.map(a=>a.center[0])),Math.min(...f.anchors.map(a=>a.center[1])),
        Math.max(...f.anchors.map(a=>a.center[0])),Math.max(...f.anchors.map(a=>a.center[1]))
      ]:null;
      const bbox=f?.focus || f?.focusBounds || local[r.id] || getBounds(r) || anchorBounds;
      if(Array.isArray(bbox) && bbox.length===4)return sizeBounds(bbox,1.2);
    }
    if (r.focusBounds) return sizeBounds(r.focusBounds,1.12);
    let b=getBounds(r);
    if(r.type==="member" && ["香港","澳門"].includes(memberKey(r.name)))b=null;
    const xinjiangDivision=memberKey(r.member)==="新疆" && ["province","region"].includes(r.type);
    if(b && r.type!=="land" && (xinjiangDivision || !r.point || !["province","region"].includes(r.type) || (b[2]-b[0]<20 && b[3]-b[1]<16))) {
      if(r.type==="member" && memberKey(r.name)==="臺灣") return frameFor("taiwan");
      return sizeBounds(b,1.25);
    }
    if(!r.point)return null;
    const [lon,lat]=r.point;
    // A district represented by a place marker should open at town scale.
    // Keep the documented boundary or focus extent when either is available.
    if (r.type === "detail" && r.id?.startsWith("district-")) {
      return sizeBounds([lon - .07, lat - .045, lon + .07, lat + .045], 1.18);
    }
    const localRange = r.type==="pending" || r.type==="island";
    const delta = localRange ? .48 : r.type==="member" ? 1.2 : r.type==="capital" ? .32 : 1.4;
    return sizeBounds([lon-delta,lat-delta*.58,lon+delta,lat+delta*.58],1.18);
  }
  function select(r,{focus=false,share=true}={}) {
    if(!r)return;
    const layer=r.individualLayer || sourceLayers[r.type];
    if(layer&&!enabled.has(layer)){enabled.add(layer);syncControls();renderList();}
    selected=r;
    if(focus){const f=focusedView(r);if(f){view=f;currentView="";}}
    markSelection();
    if(share)writeLink(new URLSearchParams({place:r.name,kind:r.type, ...(r.member ? {in:r.member} : {}),...(r.parent?{parent:r.parent}:{}),...(r.province?{province:r.province}:{}),...(r.id?{id:r.id}:{})}));
    renderInfo();requestDraw();
  }
  function renderInfo() {
    const panel=byId("map-info");if(!panel)return;
    panel.replaceChildren();
    const r=selected;
    if(!r) {
      node("span",{class:"info-kind"},panel,"讀圖");
      node("h3",{},panel,"選取地名");
      node("p",{},panel,"點選國家、省域或地名，查閱設定與原稿節號。放大後可查看縣界與街道。");
      return;
    }
    node("span",{class:"info-kind"},panel,[r.kind==="推定國界" || r.kind==="藏南界線定位地名" ? null : typeLabels[r.type],r.kind].filter((x,i,a)=>x&&a.indexOf(x)===i).join(" · "));
    node("h3",{},panel,r.name);
    const bits=[];
    if(r.member&&r.member!==r.name)bits.push("所屬　"+r.member);
    if(adminTypes.has(r.type) && r.address.length>1)bits.push("地理位置　"+r.address.filter(n=>n!==r.member).join(" → "));
    if(r.provinceJurisdiction===false){
      bits.push("上級（所屬省）　"+r.province,"隸屬位階　"+r.administrativeAffiliation,"權限　"+r.authority,
        "省級職權　由"+(r.governmentName||r.name+"政府")+"自行行使，省政府不行使管轄權");
    }else if(r.provinceEvidence && !r.province)bits.push("所屬省　待作者確認");
    else if(pendingCounty(r))bits.push("直屬縣　待定");
    else if(r.parentPending)bits.push("上級　待作者確認");
    else if(r.parent && r.parent!==r.member && r.parent!==r.name && !r.referenceOnly)bits.push("上級　"+r.parent);
    if(r.seatOf)bits.push("省會　"+r.seatOf);
    if(r.period)bits.push("年代　"+r.period);
    if(r.capital)bits.push("首都　"+r.capital);
    if(r.seat)bits.push("治所　"+r.seat);
    if(bits.length)node("p",{class:"info-affiliation"},panel,bits.join("　／　"));
    if(r.note)node("p",{},panel,clampNote(r.note));
    if(r.districtNames?.length)node("p",{},panel,"全市 "+r.districtNames.length+" 區　"+r.districtNames.join("、"));
    if(r.provinceEvidence){
      const e=r.provinceEvidence;
      node("p",{class:"info-boundary"},panel,[localAdmin.basisNotes?.[e.basis],e.note].filter(Boolean).join(""));
      const links=node("div",{class:"info-links"},panel);
      for(const key of e.sources||["gazette"]){
        const source=localAdmin.sources?.[key];
        if(source)node("a",{class:"info-link",href:source.url,target:"_blank",rel:"noopener noreferrer"},links,source.label+" ↗");
      }
    }
    if(r.referenceOnly)node("p",{class:"info-boundary"},panel,"現實地方行政參照。此圖形供地理對照，設定轄區請依行政名錄。");
    if(r.sourceName && normal(r.sourceName)!==normal(r.name))node("p",{},panel,"圖資原名　"+r.sourceName);
    if(r.quality && r.type==="detail")node("p",{class:"info-boundary"},panel,r.quality);
    for(const note of new Set((r.boundarySegments||[]).map(segment=>segment.note).filter(Boolean))){
      node("p",{class:"info-boundary"},panel,note);
    }
    if(r.type==="countryAdmin"){
      if(r.quality)node("p",{class:"info-boundary"},panel,r.quality);
      if(korea){
        const back=node("button",{type:"button",class:"info-zoom"},panel,"查看大韓民國全境");
        back.addEventListener("click",()=>select(korea,{focus:true}));
      }
    }
    if(r.type==="country" && worldFeatures.get(r.id)?.note)node("p",{class:"info-boundary"},panel,worldFeatures.get(r.id).note);
    if(r.type==="detail"||r.type==="districtName") {
      const parent=adminParent.get(r);
      const member=countryRecords.get(memberKey(r.member));
      const links=node("div",{class:"info-links"},panel);
      for(const destination of new Set([parent,member].filter(Boolean))) {
        const b=node("button",{type:"button",class:"info-zoom","data-parent-key":destination.key},links,"查看"+destination.name);
        b.addEventListener("click",()=>select(destination,{focus:true}));
      }
    }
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
    const words=(byId("map-search")?.value||"").split(/[\s、／/→>·]+/).map(normal).filter(Boolean);
    const query=words.join("");
    const pool=authorityFilter ? authorityCities.get(authorityFilter).map(entry=>entry.record) : records;
    const result=pool.filter(r=>r.type!=="land" && (query ? words.every(w=>r.phrase.includes(w)) : authorityFilter || isVisible(r)));
    if(query)result.sort((a,b)=>{
      const rank=r=>normal(r.name)===query?0:(r.aliases||[]).some(s=>normal(s)===query)?1:
        normal(r.address.join("")).endsWith(query)?2:normal(r.name).startsWith(query)?3:normal(r.name).includes(query)?4:r.referenceOnly?6:5;
      return rank(a)-rank(b);
    });
    if(!result.length){node("p",{class:"map-empty"},list,"找不到相符地名。可縮短關鍵字，或開啟相關圖層。");return;}
    node("p",{class:"map-list-count"},list,query?"符合 "+result.length+" 筆":"顯示 "+result.length+" 筆地名");
    result.slice(0,listLimit).forEach(r=>{
      const btn=node("button",{type:"button",class:"map-result","data-key":r.key,"aria-pressed":String(r===selected)},list);
      node("strong",{},btn,r.name);node("small",{},btn,[r.kind||typeLabels[r.type],r.address.slice(0,-1).join(" → "),pendingCounty(r)?"直屬縣待定":null,r.referenceOnly?"現實參照":null,r.seat].filter((x,i,a)=>x&&x!==r.name&&a.indexOf(x)===i).join(" · "));
      btn.addEventListener("click",()=>select(r,{focus:true}));
    });
    if(result.length>listLimit){
      const more=node("button",{type:"button",class:"map-more"},list,"再顯示 "+Math.min(45,result.length-listLimit)+" 筆");
      more.addEventListener("click",()=>{listLimit+=45;renderList();});
    }
  }
  const adminDirectory=byId("admin-directory");
  if(adminDirectory) {
    const ordered=new Intl.Collator("zh-Hant-TW",{numeric:true});
    const appendSelector=(choices,label,level,onPick)=>{
      const field=node("label",{class:"admin-picker","data-level":level},adminDirectory);
      node("span",{},field,label);
      const box=node("select",{"aria-label":label},field);
      node("option",{value:""},box,"請選擇");
      const groups=new Map();
      for(const unit of choices){
        const group=unit.referenceOnly?"現實地理參照":pendingCounty(unit)?"所屬縣待定":
          unit.parentPending || unit.provinceEvidence && !unit.province?"省屬待作者確認":null;
        if(group && !groups.has(group))groups.set(group,node("optgroup",{label:group},box));
        const title=unit.provinceJurisdiction===false?unit.name+"（特別市）":unit.mapLabel||unit.name;
        node("option",{value:unit.key},group?groups.get(group):box,title);
      }
      box.addEventListener("change",()=>{
        for(const extra of adminDirectory.querySelectorAll("[data-level]")) {
          if(Number(extra.dataset.level)>level)extra.remove();
        }
        const unit=registry.get(box.value);
        if(unit){select(unit,{focus:true});onPick(unit,level+1);}
      });
    };
    function addChildren(unit,level) {
      let children=[...(adminChildren.get(unit)||[])];
      // Some cities have named districts but no village-to-district assignment.
      // Keep the village references searchable without implying direct governance.
      const named=children.filter(c=>c.type==="districtName");
      if(named.length)children=named;
      if(!children.length)return;
      children.sort((a,b)=>ordered.compare(a.name,b.name));
      appendSelector(children,unit===korea?"韓國一級行政區":level===1?"省區、直轄市或地方單位":"行政區與地理名錄",level,addChildren);
    }
    const top=directoryRecords.filter(r=>r.type==="member"||r.type==="federal");
    if(korea && koreanDivisions.length)top.push(korea);
    appendSelector(top,"構成國、聯邦直轄或國家",0,addChildren);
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
  const searchField=byId("map-search")?.closest(".search-field");
  if (searchField && authorityGroups.length) {
    const label=node("label",{class:"admin-picker",for:"city-authority-filter"});
    node("span",{},label,"城市隸屬與權限");
    const control=node("select",{id:"city-authority-filter"},label);
    node("option",{value:""},control,"全部地名");
    node("option",{value:"all-cities"},control,"所有分級城市（"+allAuthorityCities.length+"）");
    for (const group of authorityGroups) {
      node("option",{value:group.name},control,group.name+"（"+authorityCities.get(group.name).length+"）");
    }
    const colors=node("div",{class:"authority-key",hidden:"", "aria-label":"城市位階圖例"});
    for (const group of authorityGroups) {
      const legend=node("span",{class:"map-country-key"},colors);
      const swatch=node("i",{class:"layer-swatch","aria-hidden":"true"},legend);
      swatch.style.background=group.color;
      node("span",{},legend,group.name);
    }
    searchField.before(label, colors);
    control.addEventListener("change",()=>{
      authorityFilter=control.value;
      colors.hidden=authorityFilter!=="all-cities";
      markedCities=new Set((authorityCities.get(authorityFilter) || []).map(({record})=>scopedName(record.member,record.name)));
      listLimit=45;
      renderList();
      requestDraw();
    });
  }
  const countriesPanel=byId("map-countries");
  if(countriesPanel)for(const r of nationRecords.values()) {
    const b=node("button",{type:"button",class:"country-index-entry","data-key":r.key,"aria-pressed":"false"},countriesPanel,r.name);
    b.addEventListener("click",()=>select(r,{focus:true}));
  }
  document.querySelectorAll("[data-basemap]").forEach(b=>b.addEventListener("click",()=>{
    if(!basemapNames.includes(b.dataset.basemap))return;
    if(b.dataset.basemap==="transport" && overviewState==="error")overviewState="idle";
    basemapOverride=b.dataset.basemap;
    const params=new URLSearchParams(location.hash.slice(1));
    if(!params.has("place") && !params.has("id") && !params.has("view"))params.set("view",currentView);
    writeLink(params);requestDraw();
  }));
  const credits=byId("map-credits");
  const creditEntries=[...(globe.credits || []),...(geo.credits || []),...(window.MemberShapeCredits || []),...(window.ProvinceShapeCredits || []),...(window.AtlasNortheastBoundaries?.credits || []),...(window.AtlasCountyDetail?.credits || []),...(window.AtlasMemberDetail?.credits || []),...(window.AtlasInlandDetail?.credits || [])];
  creditEntries.push(...(window.AtlasKoreaAdmin?.credits || []),...(window.AtlasLocalAdministration?.credits || []));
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
  function screenPoint(x,y,rect=viewport.getBoundingClientRect()){
    const unit=view.width/rect.width;
    return {x:view.cx+(x-rect.left-rect.width/2)*unit,y:view.cy+(y-rect.top-rect.height/2)*unit};
  }
  function zoomBy(factor,anchor={x:view.cx,y:view.cy}){
    const width=boundedWidth(view.width*factor),k=width/view.width;
    view={cx:anchor.x+(view.cx-anchor.x)*k,cy:anchor.y+(view.cy-anchor.y)*k,width};
    moveCamera();
  }
  document.querySelectorAll("[data-map-action]").forEach(b=>b.addEventListener("click",()=>{
    if(b.dataset.mapAction==="reset"){basemapOverride=null;setPreset("all");}
    else if(b.dataset.mapAction==="zoom-in")zoomBy(.5);
    else if(b.dataset.mapAction==="zoom-out")zoomBy(2);
  }));
  svg.setAttribute("tabindex","0");
  svg.setAttribute("role","group");
  svg.setAttribute("aria-label","世界觀互動地圖，可用方向鍵平移、加減鍵縮放；地名索引提供等效選取。");
  svg.style.touchAction="none";
  function pan(dx,dy){view.cx+=dx;view.cy+=dy;moveCamera();}
  svg.addEventListener("keydown",e=>{
    const step=view.width*.07;
    const actions={ArrowLeft:()=>pan(-step,0),ArrowRight:()=>pan(step,0),ArrowUp:()=>pan(0,-step),ArrowDown:()=>pan(0,step),
      "+":()=>zoomBy(.5),"=":()=>zoomBy(.5),"-":()=>zoomBy(2),Home:()=>{basemapOverride=null;setPreset("all");}};
    if(actions[e.key]){e.preventDefault();actions[e.key]();}
  });
  viewport.addEventListener("wheel",e=>{
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?dimensions.h:1);
    zoomBy(Math.exp(bound(delta,-180,180)*.0028),screenPoint(e.clientX,e.clientY));
  },{passive:false});
  viewport.addEventListener("dblclick",e=>{e.preventDefault();zoomBy(e.shiftKey?2:.5,screenPoint(e.clientX,e.clientY));});
  const pointers=new Map();let gesture=null, suppressClick=false;
  const focusKey=(target)=>target?.closest?.("[data-key]")?.getAttribute("data-key");
  // Pointer capture changes native :hover during the first move, forcing the
  // browser to rasterize the same large polygon twice. Keep its stroke stable
  // while navigating, and refresh it when the pointer rests on a new shape.
  let hoverTimer=0, hoverPath=null, mousePoint=null;
  function markHover(path){
    if(path===hoverPath)return;
    hoverPath?.classList.remove("is-hovered");
    hoverPath=path;
    hoverPath?.classList.add("is-hovered");
  }
  function queueHover(){
    clearTimeout(hoverTimer);
    hoverTimer=setTimeout(()=>{
      const path=mousePoint && document.elementFromPoint(mousePoint.x,mousePoint.y)?.closest(".area-shape");
      markHover(path && svg.contains(path)?path:null);
    },85);
  }
  viewport.addEventListener("pointerover",e=>{
    if(e.pointerType!=="mouse" || e.buttons)return;
    mousePoint={x:e.clientX,y:e.clientY};queueHover();
  });
  viewport.addEventListener("pointerleave",e=>{
    if(e.pointerType!=="mouse" || e.buttons)return;
    mousePoint=null;queueHover();
  });
  function newGesture(){
    const pts=[...pointers.values()], a=pts[0],b=pts[1];
    if(!a){gesture=null;return;}
    const x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y;
    gesture={x,y,anchor:screenPoint(x,y),view:{...view},distance:b?Math.hypot(b.x-a.x,b.y-a.y):0,key:a.key};
  }
  viewport.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    clearTimeout(hoverTimer);
    if(!pointers.size){suppressClick=false;moved=false;}
    const key=focusKey(e.target);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,key});
    viewport.setPointerCapture(e.pointerId);newGesture();
  });
  viewport.addEventListener("pointermove",e=>{
    if(e.pointerType==="mouse")mousePoint={x:e.clientX,y:e.clientY};
    if(!pointers.has(e.pointerId)||!gesture)return;
    const point=pointers.get(e.pointerId);point.x=e.clientX;point.y=e.clientY;
    const pts=[...pointers.values()],a=pts[0],b=pts[1],x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y;
    const dx=x-gesture.x,dy=y-gesture.y;
    if(Math.hypot(dx,dy)<3&&!b&&!moved)return;
    moved=true;suppressClick=true;
    let width=gesture.view.width;
    if(b && gesture.distance>0)width=boundedWidth(width*gesture.distance/Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)));
    const rect=viewport.getBoundingClientRect(),u=width/rect.width;
    view={cx:gesture.anchor.x-(x-rect.left-rect.width/2)*u,cy:gesture.anchor.y-(y-rect.top-rect.height/2)*u,width};
    moveCamera();
  });
  function endGesture(e,cancel){
    const p=pointers.get(e.pointerId);if(!p)return;
    pointers.delete(e.pointerId);
    if(!cancel && !pointers.size&&!moved && p.key){select(registry.get(p.key));suppressClick=true;}
    if(viewport.hasPointerCapture(e.pointerId))viewport.releasePointerCapture(e.pointerId);
    newGesture();
    if(!pointers.size && moved)requestDraw();
    if(!pointers.size && e.pointerType==="mouse"){
      mousePoint={x:e.clientX,y:e.clientY};queueHover();
    }
  }
  viewport.addEventListener("pointerup",e=>endGesture(e,false));
  viewport.addEventListener("pointercancel",e=>endGesture(e,true));
  viewport.addEventListener("lostpointercapture",e=>endGesture(e,true));
  viewport.addEventListener("click",e=>{
    if(suppressClick){suppressClick=false;return;}
    const key=focusKey(e.target);if(key)select(registry.get(key));
  });
  function applyLink() {
    const params=new URLSearchParams(location.hash.slice(1));
    basemapOverride=basemapNames.includes(params.get("basemap"))?params.get("basemap"):null;
    setPreset(params.get("view") || "all",false);
    const place=normal(params.get("place")), id=params.get("id");
    if(!place && !id)return;
    const member=params.get("in"), parent=normal(params.get("parent")), province=normal(params.get("province")), kind=params.get("kind");
    const scope=r=>(!member || memberKey(r.member)===memberKey(member)) &&
      (!province || normal(r.province)===province || r.address.some(n=>normal(n)===province));
    const exactId=id?(byIdValue.get(id)||[]).filter(r=>!member || memberKey(r.member)===memberKey(member)):[];
    let matches=exactId.length?exactId:(byName.get(place)||[]).filter(scope);
    // A stable ID survives renamed units and changed parents. For old links
    // without an ID, require matching context before choosing between homonyms.
    if(matches.length!==1 || !exactId.length){
      matches=matches.filter(r=>(!kind || r.type===kind) &&
        (!parent || [r.parent,...(r.legacyParents||[])].some(p=>normal(p)===parent)));
      if(matches.length>1){
        const exact=matches.filter(r=>normal(r.name)===place);
        if(exact.length)matches=exact;
      }
    }
    if(matches.length===1)select(matches[0],{focus:true,share:false});
  }
  window.addEventListener("hashchange",()=>{
    if(!location.hash || /^#(?:place|view|id|basemap)=/.test(location.hash))applyLink();
  });
  window.AtlasWorldMap={getView:()=>lastView && {...lastView,center:[...lastView.center]}};
  // Export clones the SVG. Commit an in-flight camera move before it reads the SVG and scale.
  byId("export-svg")?.addEventListener("click",()=>{
    clearTimeout(hoverTimer);markHover(null);
    if(!frame && !settleTimer && !previewFrame)return;
    clearPreview();
    cancelAnimationFrame(frame);frame=0;
    paint();
  },true);
  renderList();syncControls();applyLink();paint();
  function resize(){
    const measured=measureMap();
    if(measured.w===dimensions.w && measured.h===dimensions.h)return;
    dimensions=measured;
    baseWidth=frameFor("all").width;
    if(currentView)view=frameFor(currentView);
    requestDraw();
  }
  if("ResizeObserver" in window)new ResizeObserver(resize).observe(viewport);
  else window.addEventListener("resize",resize);
})();
