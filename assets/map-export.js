(() => {
  "use strict";
  const ns = "http://www.w3.org/2000/svg";
  const panel = document.querySelector(".map-console");
  const toggle = document.getElementById("map-wide");
  const exportButton = document.getElementById("export-svg");
  if (!panel || !exportButton) return;
  function wide(active) {
    panel.classList.toggle("map-expanded", active);
    document.body.classList.toggle("map-expanded-body", active);
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(active));
      const label = toggle.querySelector("[data-toggle-label]");
      if (label) label.textContent = active ? "收合地圖" : "展開地圖";
      else toggle.textContent = active ? "收合地圖" : "展開地圖";
    }
  }
  toggle?.addEventListener("click", () => wide(!panel.classList.contains("map-expanded")));
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && panel.classList.contains("map-expanded")) {
      wide(false);
      toggle?.focus();
    }
  });
  function add(parent, name, attrs = {}, text) {
    const el = document.createElementNS(ns, name);
    Object.entries(attrs).forEach(([key,value]) => el.setAttribute(key,String(value)));
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }
  function offlineMap(source, mode) {
    const copy = source.cloneNode(true);
    const thematic = mode === "terrain" || mode === "transport";
    const originals = [source,...source.querySelectorAll("*")];
    const clones = [copy,...copy.querySelectorAll("*")];
    const presentation = ["fill","fill-opacity","stroke","stroke-width","stroke-opacity","stroke-dasharray","stroke-linecap","stroke-linejoin","paint-order","font-family","font-size","font-weight","text-anchor","dominant-baseline","vector-effect","opacity","display","visibility"];
    const styles = new WeakMap();
    const localOnly = new Set(["vector-effect","opacity","display"]);
    originals.forEach((el,index) => {
      const out = clones[index];
      if (el.closest("[data-osm-tiles],image,defs,title,desc")) return;
      const style = getComputedStyle(el);
      const parentStyle = styles.get(el.parentElement);
      styles.set(el,style);
      presentation.forEach(property => {
        const value = style.getPropertyValue(property);
        if (!value || property === "display" && value === "inline" || property === "opacity" && value === "1") return;
        if (!localOnly.has(property) && parentStyle?.getPropertyValue(property) === value && !out.hasAttribute(property)) return;
        if (property === "vector-effect" && value === "none" && !out.hasAttribute(property)) return;
        out.setAttribute(property,value);
      });
      out.removeAttribute("tabindex");
    });
    copy.querySelectorAll("foreignObject,script").forEach(el => el.remove());
    if (mode !== "terrain") copy.querySelectorAll("[data-osm-tiles],image").forEach(el => el.remove());
    else copy.querySelectorAll("image:not([data-terrain-overview])").forEach(el => {
      const box=source.viewBox.baseVal;
      const x=el.x.baseVal.value, y=el.y.baseVal.value, w=el.width.baseVal.value, h=el.height.baseVal.value;
      if (!el.closest("[data-osm-tiles]") || el.dataset.state !== "ready" || el.style.display === "none" ||
        x >= box.x + box.width || y >= box.y + box.height || x+w <= box.x || y+h <= box.y) el.remove();
    });
    copy.querySelectorAll("[data-export-basemap]").forEach(el => {
      el.removeAttribute("display");
      el.removeAttribute("visibility");
      el.style.removeProperty("display");
      el.style.removeProperty("visibility");
    });
    if (!thematic) copy.querySelectorAll("[data-country-overlay],[data-federation-overlay],[data-province-overlay]").forEach(el => {
      el.removeAttribute("opacity");
      el.style.removeProperty("opacity");
    });
    if (!thematic) copy.querySelectorAll("[data-vector-fill-opacity]").forEach(el => {
      el.style.removeProperty("fill-opacity");
      el.style.removeProperty("stroke-opacity");
      el.setAttribute("fill-opacity",el.getAttribute("data-vector-fill-opacity"));
      const lineOpacity = el.getAttribute("data-vector-stroke-opacity");
      if (lineOpacity !== null) el.setAttribute("stroke-opacity",lineOpacity);
    });
    copy.removeAttribute("style");
    copy.removeAttribute("id");
    copy.removeAttribute("class");
    return copy;
  }
  async function imageData(response,type) {
    if (!response.ok) throw new Error("Image unavailable");
    const blob = await response.blob();
    if (!blob.size || blob.type.startsWith("text/")) throw new Error("Invalid image");
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([blob], {type}));
    });
  }
  async function embedRelief(map) {
    const image = map.querySelector("image[data-terrain-overview]");
    if (!image) return false;
    const src = image.getAttribute("href");
    try {
      if (!src) throw new Error("Missing relief");
      const url = new URL(src, document.baseURI);
      if (url.origin !== location.origin) throw new Error("Remote relief");
      const response = await fetch(url, {cache:"force-cache",signal:AbortSignal.timeout(3000)});
      const data = await imageData(response,"image/webp");
      image.setAttribute("href",data);
      image.removeAttribute("display");
      image.removeAttribute("visibility");
      image.style.removeProperty("display");
      image.style.removeProperty("visibility");
      return true;
    } catch {
      image.remove();
      return false;
    }
  }
  async function embedTerrainTiles(map) {
    const images=Array.from(map.querySelectorAll("[data-osm-tiles] image"));
    const signal=AbortSignal.timeout(3000);
    let index=0, count=0, stopped=false;
    async function worker() {
      while (!stopped && !signal.aborted && index<images.length) {
        const image=images[index++];
        const url=image.getAttribute("href") || "";
        if (!/^https:\/\/(?:[abc]\.)?tile\.opentopomap\.org\/\d+\/\d+\/\d+\.png$/.test(url)) continue;
        try {
          const response=await fetch(url,{mode:"cors",credentials:"omit",cache:"force-cache",signal});
          const data=await imageData(response,"image/png");
          image.setAttribute("href",data);
          count++;
        } catch {
          stopped=true;
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(4,images.length)},worker));
    for (const image of images) if (!image.getAttribute("href")?.startsWith("data:image/")) image.remove();
    return count;
  }
  const sourceURL = "https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt";
  const font = {"font-family":"Microsoft JhengHei, PingFang TC, Noto Sans CJK TC, sans-serif",fill:"#223f3b"};
  function label(parent,x,y,text,size,extra={}) {
    return add(parent,"text",{x,y,...font,"font-size":size,...extra},text);
  }
  function credit(parent,name,url) {
    const link=add(parent,"a",{href:url,fill:"#356c68"});
    add(link,"tspan",{},name);
  }
  exportButton.addEventListener("click", async () => {
    const source = document.getElementById("map-canvas");
    const rect = source?.getBoundingClientRect();
    if (!rect?.width || !rect?.height || !source.querySelector("path")) return;
    const width = Math.max(980,Math.round(rect.width));
    const ratio = width/rect.width;
    const mapHeight = Math.round(rect.height*ratio);
    const margin = 25, header = 81;
    const view = document.getElementById("map-status")?.textContent.trim() || "目前視圖";
    const state = window.AtlasWorldMap?.getView?.();
    const mode = state?.basemap || "atlas";
    const keys = Array.from(document.querySelectorAll("#map-legend button")).map(button => {
      const swatch = button.querySelector("i,span[style],.legend-swatch");
      return {name:button.textContent.trim(),color:swatch ? getComputedStyle(swatch).backgroundColor : "#abc2a9"};
    }).filter(item => item.name);
    const cols = Math.max(4,Math.floor((width-margin*2)/115));
    const rows = Math.ceil(keys.length/cols);
    const height = header+mapHeight+148+rows*22;
    const out = document.createElementNS(ns,"svg");
    out.setAttribute("width",width);out.setAttribute("height",height);out.setAttribute("viewBox",`0 0 ${width} ${height}`);
    add(out,"title",{},"世界觀圖誌｜"+view);
    const credited = [window.AtlasWorldBoundaries,window.AtlasGeography,window.AtlasCountyDetail,window.AtlasMemberDetail,window.AtlasInlandDetail,window.AtlasNortheastBoundaries,window.AtlasMemberBorders,window.AtlasKoreaAdmin];
    const sources = credited.flatMap(dataset => dataset?.credits || []).concat(window.MemberShapeCredits||[],window.ProvinceShapeCredits||[]);
    const map = offlineMap(source,mode);
    const [hasRelief,terrainTiles] = mode === "terrain" ? await Promise.all([embedRelief(map),embedTerrainTiles(map)]) : [false,0];
    if (hasRelief) sources.push("NOAA ETOPO1 (Amante & Eakins, 2009), oce topoWorld, 0.5°");
    if (terrainTiles) sources.push("Map data © OpenStreetMap contributors, SRTM / Sonny DEM; cartography © OpenTopoMap, CC BY-SA 3.0");
    if (mode === "transport") sources.push("Natural Earth","交通部運輸資料流通服務（TDX），臺鐵、高鐵路線","OpenFreeMap / © OpenMapTiles / © OpenStreetMap contributors");
    add(out,"metadata",{},JSON.stringify({basemap:mode,projection:"EPSG:3857",center:state?.center,zoom:state?.zoom,metresPerPixel:state?.metresPerPixel,licenseNotice:sourceURL,sources}));
    add(out,"rect",{width,height,fill:"#f8f6ed"});
    add(out,"rect",{x:0,y:0,width:8,height:header,fill:"#377c73"});
    label(out,margin,25,"世界觀圖誌　／　2033 年",13,{"font-weight":700,"letter-spacing":1.3,fill:"#63736a"});
    label(out,margin,58,view,25,{"font-weight":700});
    label(out,width-margin,54,"網路麥卡托投影　EPSG:3857",13,{"text-anchor":"end",fill:"#63736a"});
    map.setAttribute("x",0);map.setAttribute("y",header);map.setAttribute("width",width);map.setAttribute("height",mapHeight);
    out.append(map);
    const base=header+mapHeight;
    add(out,"path",{d:`M0 ${base}H${width}`,stroke:"#728c7e","stroke-width":1});
    label(out,margin,base+23,"構成國圖例",13,{"font-weight":700});
    if(state?.scaleMetres && state.scalePixels) {
      const len=state.scalePixels*ratio, end=width-margin;
      const text=state.scaleMetres>=1000?state.scaleMetres/1000+" km":state.scaleMetres+" m";
      add(out,"path",{d:`M${end-len} ${base+13}v5h${len}v-5`,fill:"none",stroke:"#294e48","stroke-width":1.8});
      label(out,end-len-8,base+21,text,12,{"text-anchor":"end"});
    }
    keys.forEach((item,index) => {
      const x=margin+(index%cols)*(width-2*margin)/cols;
      const y=base+48+Math.floor(index/cols)*22;
      add(out,"rect",{x,y:y-10,width:13,height:9,fill:item.color,stroke:"#647267","stroke-width":0.65});
      label(out,x+19,y,item.name,12);
    });
    const y=base+47+rows*22;
    label(out,margin,y,"◎ 首都與陪都　　 ○ 城市與治所　　 △ 離島　　 ◇ 待定事項",12);
    if (mode === "transport") {
      let x=margin;
      for (const [name,color,dash] of [["高速與快速幹道","#b65d23",false],["主要道路","#b18443",false],["鐵路","#663a70",true]]) {
        const d="M"+x+" "+(y+15)+"h24";
        add(out,"path",{d,stroke:color,"stroke-width":dash?3:2});
        if (dash) add(out,"path",{d,stroke:"#fffdf7","stroke-width":1,"stroke-dasharray":"3 4"});
        label(out,x+31,y+19,name,12);
        x+=155;
      }
    } else if (terrainTiles) {
      const note=label(out,margin,y+19,"地形細圖　",12);
      credit(note,"© OpenTopoMap","https://opentopomap.org/");
      note.append("（");
      credit(note,"CC BY-SA 3.0","https://creativecommons.org/licenses/by-sa/3.0/");
      note.append("）· SRTM / ");
      credit(note,"Sonny DEM","https://sonny.4lima.de/");
      note.append(" · ");
      credit(note,"© OpenStreetMap contributors","https://www.openstreetmap.org/copyright");
    } else {
      label(out,margin,y+19,"世界圖以不同色塊區分登錄國家，點位表示地名及細小地域。",12);
    }
    if (mode === "transport") {
      const note=label(out,margin,y+39,"交通路網　",12);
      credit(note,"Natural Earth","https://www.naturalearthdata.com/");
      note.append(" · ");
      credit(note,"交通部 TDX（臺鐵、高鐵）","https://tdx.transportdata.tw/");
      note.append(" · ");
      credit(note,"OpenFreeMap","https://openfreemap.org/");
      note.append(" · ");
      credit(note,"© OpenMapTiles","https://openmaptiles.org/");
      note.append(" · ");
      credit(note,"© OpenStreetMap contributors","https://www.openstreetmap.org/copyright");
    } else if (hasRelief) {
      const note=label(out,margin,y+39,"全球地形概覽　陸地高程與海底深度採 ",12);
      credit(note,"NOAA ETOPO1","https://www.ncei.noaa.gov/products/etopo-global-relief-model");
      note.append("，使用 ");
      credit(note,"oce topoWorld","https://dankelley.github.io/oce/reference/topoWorld.html");
      note.append(" 的 0.5° 網格。");
    } else if (!terrainTiles) {
      const note=mode === "terrain" ? "匯出時未能讀取地形概覽，本圖保留設定疆域與地名。" : "街道細節可在線上 OpenStreetMap 圖層查閱。此向量圖保留設定疆域、地名與地理參照。";
      label(out,margin,y+39,note,12);
    }
    label(out,margin,y+59,"圖資：Natural Earth、內政部國土測繪中心、g0v、CTAmap、香港民政事務總署、蒙古國統計局／UN OCHA、© OpenStreetMap contributors 等。",11,{fill:"#586e63"});
    const link=add(out,"a",{href:sourceURL});
    label(link,margin,y+79,"來源與授權　"+sourceURL,11,{fill:"#356c68"});
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="世界觀地圖_"+view.replace(/[\\/:*?"<>|]/g,"_").slice(0,60)+".svg";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  });
})();
