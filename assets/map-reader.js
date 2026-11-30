(() => {
  const places = [
    { name: "南京", text: "聯邦唯一正都，也是中國本土的首都。遇到遷駐情境，法定首都與機關實際辦公地點要分開記錄。", ref: "§2.2", route: "#chapter/2" },
    { name: "北京", text: "中國本土的四座陪都之一，也是直轄市。北京市政與陪都儀典各有職掌，七座緊急繼承地另依《首都法》排序。", ref: "§2.2", route: "#chapter/2" },
    { name: "臺北", text: "臺灣構成國首都，兼具陪都身分，列在七座緊急繼承地的第一順位。市界與首都圈的人口統計各有範圍。", ref: "§2.2、§13.2.3", route: "#chapter/13" },
    { name: "香港", text: "香港構成國首都兼陪都，緊急繼承順位排在臺北之後。2030 年起，構成國間停止常設人員邊檢。", ref: "§2.2、§0.3", route: "#members" }
  ];
  const dialog = document.getElementById("map-dialog");
  const tabs = dialog.querySelector(".city-tabs");
  const pins = dialog.querySelector(".map-pins");
  const positions = [[342.9, 289.3], [300.4, 132.2], [392.2, 429.9], [260.8, 484.4]];
  const excerpt = document.getElementById("city-excerpt");
  function selectCity(index) {
    const city = places[index];
    Array.from(tabs.children).forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
    Array.from(pins.children).forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
    const paragraph = document.createElement("p");
    paragraph.textContent = city.text;
    const link = document.createElement("a");
    link.href = city.route;
    link.textContent = "查閱設定 " + city.ref + " →";
    link.addEventListener("click", () => dialog.close());
    excerpt.replaceChildren(paragraph, link);
  }
  places.forEach((city, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = city.name;
    button.addEventListener("click", () => selectCity(index));
    tabs.appendChild(button);
    const pin = document.createElement("button");
    const [x,y] = positions[index];
    pin.type = "button";
    pin.className = "city-pin";
    pin.setAttribute("aria-label", "地圖上的" + city.name);
    pin.title = city.name;
    pin.style.left = (x / 800 * 100) + "%";
    pin.style.top = (y / 575 * 100) + "%";
    pin.addEventListener("click", () => selectCity(index));
    pins.appendChild(pin);
  });
  selectCity(0);
  document.querySelector("[data-read-map]").addEventListener("click", () => dialog.showModal());
  document.getElementById("map-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  window.addEventListener("hashchange", () => { if (dialog.open) dialog.close(); });
})();
