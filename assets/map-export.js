(() => {
  "use strict";
  const ns = "http://www.w3.org/2000/svg";
  const panel = document.querySelector(".map-console");
  const toggle = document.getElementById("map-wide");
  const exportButton = document.getElementById("export-svg");
  if (!panel || !toggle || !exportButton) return;
  function wide(active) {
    panel.classList.toggle("map-expanded", active);
    document.body.classList.toggle("map-expanded-body", active);
    toggle.setAttribute("aria-pressed", String(active));
    toggle.textContent = active ? "收合地圖" : "展開地圖";
  }
  toggle.addEventListener("click", () => wide(!panel.classList.contains("map-expanded")));
  document.addEventListener("keydown", e => { if (e.key === "Escape" && panel.classList.contains("map-expanded")) {wide(false); toggle.focus();} });
  function element(parent, name, attrs, value) {
    const node = document.createElementNS(ns, name);
    for (const [key,data] of Object.entries(attrs)) node.setAttribute(key,data);
    if (value !== undefined) node.textContent = value;
    parent.append(node);
    return node;
  }
  exportButton.addEventListener("click", () => {
    const source = document.getElementById("map-canvas");
    if (!source?.viewBox.baseVal.width || !window.AtlasGeography?.members?.length) return;
    const rect = source.getBoundingClientRect();
    const width = Math.max(980,Math.round(rect.width));
    const mapHeight = Math.round(rect.height * width / rect.width);
    const legend = Array.from(document.querySelectorAll("#map-legend button")).map(button => ({name:button.textContent.trim(),color:button.querySelector("i,span[style]")?.style.backgroundColor || "#b6be9e"}));
    const labelStyle = {fill:"#344d40","font-family":"Noto Sans CJK TC,Microsoft JhengHei,sans-serif"};
    const credits = [...(window.AtlasGeography.credits||[]), ...(window.MemberShapeCredits||[]), ...(window.ProvinceShapeCredits||[])];
    const out = document.createElementNS(ns,"svg");
    const height = 75 + mapHeight + 136;
    out.setAttribute("width",width);out.setAttribute("height",height);out.setAttribute("viewBox","0 0 "+width+" "+height);
    element(out,"title",{},"中華民國世界觀 · 聯邦行政圖");
    element(out,"metadata",{},JSON.stringify({sources:credits,licenseNotice:"https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt"}));
    element(out,"rect",{width,height,fill:"#f7f5eb"});
    element(out,"text",{x:22,y:35,...labelStyle,"font-size":23,"font-weight":700},"聯邦全境行政圖");
    const view = document.getElementById("map-status").textContent.trim();
    element(out,"text",{x:22,y:58,...labelStyle,"font-size":13},"小說世界 2033 年 · Ver. 4 第 114 輪　｜　"+view);
    const map=source.cloneNode(true);
    map.removeAttribute("id");map.removeAttribute("tabindex");
    map.setAttribute("x",0);map.setAttribute("y",75);map.setAttribute("width",width);map.setAttribute("height",mapHeight);
    out.append(map);
    const y = mapHeight + 98;
    element(out,"text",{x:22,y,...labelStyle,"font-size":13,"font-weight":700},"圖例");
    const step = (width-91) / Math.max(legend.length,1);
    legend.forEach((item,index)=>{
      const x=69+index*step;
      element(out,"rect",{x,y:y-11,width:12,height:12,fill:item.color,stroke:"#6d7765","stroke-width":.6});
      element(out,"text",{x:x+17,y,...labelStyle,"font-size":13},item.name);
    });
    element(out,"text",{x:22,y:y+23,...labelStyle,"font-size":12},"◎ 首都與陪都　　 ○ 行政區與城市　　 △ 離島與邊域　　 ◇ 待定事項");
    element(out,"text",{x:22,y:y+45,...labelStyle,"font-size":12},"各界線依設定重建，待定與資料不足區域詳見地圖條目。海岸為位置參照，示意線不作精密勘界。");
    element(out,"text",{x:22,y:y+67,...labelStyle,"font-size":11},"地理資料：Natural Earth、CTAmap、g0v、蒙古國統計局／UN OCHA、香港民政事務總署、澳門 © OpenStreetMap 貢獻者等。");
    const link=element(out,"a",{href:"https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt"});
    element(link,"text",{x:22,y:y+89,...labelStyle,"font-size":11},"資料來源、署名、授權：https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt");
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml;charset=utf-8"}));
    const a=document.createElement("a"); a.href=url; a.download="聯邦行政圖_"+(view.split("·")[0].trim() || "全境")+".svg"; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  });
})();
