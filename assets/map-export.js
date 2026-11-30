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
  function offlineMap(source) {
    const copy = source.cloneNode(true);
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
    copy.querySelectorAll("[data-osm-tiles],image,foreignObject,script").forEach(el => el.remove());
    copy.querySelectorAll("[data-export-basemap]").forEach(el => {
      el.removeAttribute("display");
      el.removeAttribute("visibility");
      el.style.removeProperty("display");
      el.style.removeProperty("visibility");
    });
    copy.querySelectorAll("[data-country-overlay],[data-federation-overlay],[data-province-overlay]").forEach(el => {
      el.removeAttribute("opacity");
      el.style.removeProperty("opacity");
    });
    copy.querySelectorAll("[data-vector-fill-opacity]").forEach(el => {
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
  const sourceURL = "https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt";
  const font = {"font-family":"Microsoft JhengHei, PingFang TC, Noto Sans CJK TC, sans-serif",fill:"#223f3b"};
  function label(parent,x,y,text,size,extra={}) {
    return add(parent,"text",{x,y,...font,"font-size":size,...extra},text);
  }
  exportButton.addEventListener("click", () => {
    const source = document.getElementById("map-canvas");
    const rect = source?.getBoundingClientRect();
    if (!rect?.width || !rect?.height || !source.querySelector("path")) return;
    const width = Math.max(980,Math.round(rect.width));
    const ratio = width/rect.width;
    const mapHeight = Math.round(rect.height*ratio);
    const margin = 25, header = 81;
    const view = document.getElementById("map-status")?.textContent.trim() || "目前視圖";
    const state = window.AtlasWorldMap?.getView?.();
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
    add(out,"metadata",{},JSON.stringify({projection:"EPSG:3857",center:state?.center,zoom:state?.zoom,metresPerPixel:state?.metresPerPixel,licenseNotice:sourceURL,sources}));
    add(out,"rect",{width,height,fill:"#f8f6ed"});
    add(out,"rect",{x:0,y:0,width:8,height:header,fill:"#377c73"});
    label(out,margin,25,"世界觀圖誌　／　2033 年",13,{"font-weight":700,"letter-spacing":1.3,fill:"#63736a"});
    label(out,margin,58,view,25,{"font-weight":700});
    label(out,width-margin,54,"網路麥卡托投影　EPSG:3857",13,{"text-anchor":"end",fill:"#63736a"});
    const map=offlineMap(source);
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
    label(out,margin,y+19,"世界圖以不同色塊區分登錄國家，點位表示地名及細小地域。",12);
    label(out,margin,y+39,"街道細節可在線上 OpenStreetMap 圖層查閱。此向量圖保留設定疆域、地名與地理參照。",12);
    label(out,margin,y+59,"圖資：Natural Earth、內政部國土測繪中心、g0v、CTAmap、香港民政事務總署、蒙古國統計局／UN OCHA、© OpenStreetMap contributors 等。",11,{fill:"#586e63"});
    const link=add(out,"a",{href:sourceURL});
    label(link,margin,y+79,"來源與授權　"+sourceURL,11,{fill:"#356c68"});
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="世界觀地圖_"+view.replace(/[\\/:*?"<>|]/g,"_").slice(0,60)+".svg";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  });
})();
