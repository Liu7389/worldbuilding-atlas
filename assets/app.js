(() => {
  "use strict";

  function start() {
    const app = document.getElementById("app");
    const home = document.getElementById("home-view");
    const data = window.ATLAS;
    if (!app || !home || !data) return;

    const { chapters, timeline, members, questions, sections } = data;
    const homeTitle = document.title;
    const chinese = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四"];
    let manuscript = null;
    let sourceRequest = 0;
    let dialog = null;

    function el(tag, attrs = {}, ...children) {
      const node = document.createElement(tag);
      for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === "class") node.className = value;
        else if (key.startsWith("on") && typeof value === "function") {
          node.addEventListener(key.slice(2), value);
        } else node.setAttribute(key, value === true ? "" : String(value));
      }
      for (const child of children.flat(Infinity)) {
        if (child !== null && child !== undefined && child !== false) node.append(child);
      }
      return node;
    }

    function link(href, text, css = "") {
      return el("a", { href, class: css }, text);
    }

    const chapterLabel = (id) => "第 " + id + " 章";
    const pad = (n) => String(n).padStart(2, "0");
    const asText = (v) => Array.isArray(v) ? v.join("、") : String(v ?? "");
    const sourceLabel = (ref) => asText(ref).trim();

    function refButton(ref) {
      const label = sourceLabel(ref);
      if (!label) return null;
      return el("button", {
        type: "button", class: "source-ref", title: "核對設定稿原文",
        "aria-label": "核對原文 " + label,
        onclick: () => openSource(label),
      }, label);
    }

    function shell(title, kicker, intro, parent) {
      const nav = el("nav", { class: "breadcrumbs", "aria-label": "所在位置" },
        link("#overview", "世界總覽"), el("span", { "aria-hidden": true }, "／"));
      if (parent) nav.append(link(parent.href, parent.text), el("span", { "aria-hidden": true }, "／"));
      nav.append(el("span", { "aria-current": "page" }, title));
      return el("section", { class: "atlas-page" }, nav,
        el("header", { class: "view-head" }, el("p", { class: "view-kicker" }, kicker),
          el("h1", { tabindex: "-1" }, title), intro && el("p", { class: "view-intro" }, intro)));
    }

    function localStatus() {
      return manuscript ? "已載入「" + manuscript.name + "」，可核對 " + manuscript.sections.size + " 個節號。" : "選取自己的 Markdown 設定稿，即可按節號查看原文。檔案僅在此分頁讀取。";
    }

    function sourcePanel() {
      return el("details", { class: "source-panel" },
        el("summary", {}, "核對設定稿原文"),
        el("p", { class: "source-status" }, localStatus()),
        el("button", { type: "button", class: "filter-chip", onclick: () => openSource("") }, "管理本機設定稿"));
    }

    function numericRefs(ref) {
      return [...new Set(sourceLabel(ref).match(/\d+(?:\.\d+)+/g) || [])];
    }

    function readSections(text) {
      const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
      const headings = [];
      let fence = "";
      lines.forEach((line, i) => {
        const code = /^\s*([`~]{3,})/.exec(line);
        if (code) {
          if (!fence) fence = code[1];
          else if (code[1][0] === fence[0] && code[1].length >= fence.length) fence = "";
          return;
        }
        if (fence) return;
        const h = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
        if (h) headings.push({ level: h[1].length, name: h[2], line: i });
      });
      const sections = new Map();
      const stack = [];
      function finish(nextLine, level) {
        while (stack.length && stack[stack.length - 1].level >= level) {
          stack.pop().end = nextLine;
        }
      }
      for (const h of headings) {
        finish(h.line, h.level);
        const number = /^(?:§\s*)?(\d+(?:\.\d+)+)(?=\s|[：:、]|$)/.exec(h.name);
        if (number && !sections.has(number[1])) sections.set(number[1], h);
        const chapter = /^([零一二三四五六七八九十]+)、/.exec(h.name);
        if (chapter && chinese.includes(chapter[1])) sections.set(String(chinese.indexOf(chapter[1])), h);
        stack.push(h);
      }
      finish(lines.length, 0);
      return { sections, lines };
    }

    function openSource(label) {
      if (dialog) dialog.close();
      const modal = el("dialog", { class: "source-dialog", "aria-labelledby": "source-dialog-title" });
      document.body.append(modal);
      dialog = modal;
      const message = el("p", { class: "source-message", role: "status", "aria-live": "polite" });
      const reader = el("div", { class: "source-reader" });
      const close = el("button", { type: "button", class: "filter-chip", onclick: () => modal.close() }, "關閉");
      const input = el("input", { type: "file", accept: ".md,.markdown,.txt,text/plain,text/markdown", "aria-label": "選取本機設定稿" });
      const clear = el("button", { type: "button", class: "filter-chip" }, "清除已載入檔案");
      const controls = el("div", { class: "source-controls" }, input, clear);
      const requested = numericRefs(label);
      const chapterOnly = !requested.length && /第\s*(\d+)\s*章/.exec(label);
      if (chapterOnly) requested.push(chapterOnly[1]);

      function refresh() {
        document.querySelectorAll(".source-status").forEach((n) => { n.textContent = localStatus(); });
        message.textContent = localStatus();
        clear.disabled = !manuscript;
        reader.replaceChildren();
        if (!manuscript || !label) return;
        const found = requested.filter((id) => manuscript.sections.has(id));
        const missing = requested.filter((id) => !manuscript.sections.has(id));
        if (missing.length || !requested.length) {
          reader.append(el("p", { class: "source-message" }, "這份檔案找不到" + (missing.length ? " §" + missing.join("、§") : "「" + label + "」的編號標題") + "，請核對設定稿的版本。"));
        }
        if (!found.length) return;
        const excerpt = el("pre", { class: "source-excerpt", tabindex: 0 });
        function show(id) {
          const section = manuscript.sections.get(id);
          excerpt.textContent = manuscript.lines.slice(section.line, section.end).join("\n").trim();
        }
        if (found.length > 1) {
          const select = el("select", { "aria-label": "選擇來源節號" }, found.map((id) => el("option", { value: id }, "§" + id)));
          select.addEventListener("change", () => show(select.value));
          reader.append(select);
        }
        show(found[0]);
        reader.append(excerpt);
      }

      input.addEventListener("change", async () => {
        const file = input.files[0];
        if (!file) return;
        const request = ++sourceRequest;
        message.textContent = "正在讀取設定稿…";
        try {
          const contents = readSections(await file.text());
          if (request !== sourceRequest || !modal.isConnected) return;
          if (!contents.sections.size) throw new Error("找不到編號標題，例如「### 8.2 人口」。請選取 Markdown 版設定稿。");
          manuscript = { ...contents, name: file.name };
          refresh();
        } catch (err) {
          if (request === sourceRequest && modal.isConnected) message.textContent = err.message || "無法讀取檔案。";
        }
        input.value = "";
      });
      clear.addEventListener("click", () => {
        sourceRequest++;
        manuscript = null;
        input.value = "";
        refresh();
      });
      modal.addEventListener("close", () => {
        modal.remove();
        if (dialog === modal) dialog = null;
      }, { once: true });
      modal.addEventListener("click", (event) => { if (event.target === modal) modal.close(); });
      modal.append(el("div", { class: "dialog-head" },
        el("h2", { id: "source-dialog-title" }, label ? "來源 " + label : "本機設定稿"), close),
        message, controls, reader);
      refresh();
      modal.showModal();
    }

    function chapterList() {
      const page = shell("章節索引", "CHAPTER INDEX", "從使用說明到敘事原則，逐章查看設定摘要與來源節號。");
      const cards = chapters.map((ch) => el("a", { href: "#chapter/" + ch.id, class: "chapter-card" },
        el("div", { class: "card-meta" }, el("span", { class: "chapter-no" }, "CH. " + pad(ch.id)),
          el("span", { class: "card-arrow", "aria-hidden": true }, "↗")),
        el("h2", {}, ch.title), el("p", {}, ch.summary)));
      page.append(el("div", { class: "chapter-grid" }, cards), sourcePanel());
      return page;
    }

    const figures = [
      { chapter: 2, key: "capitals", title: "正都、陪都與緊急繼承順位", ref: "§1.5.5、§2.2、§2.6",
        text: "南京是正都。十一座陪都中，七個構成國首都依序列入緊急繼承名單。北京、長安、廣州、重慶保有陪都地位。" },
      { chapter: 13, key: "basin", title: "臺中盆地的兩種面積口徑", ref: "§12.3、§13.1、§13.8.2",
        text: "比較原稿所列的「主世界兩倍」與地貌表的約 900 平方公里。地貌表另列全島平地占比約 62.5%。" },
    ];

    function capitalDiagram() {
      const ordered = [
        ["臺北", "臺灣"], ["香港", "香港"], ["澳門", "澳門"], ["拉薩", "西藏"],
        ["長春", "東北"], ["哈拉和林", "蒙古"], ["迪化／烏魯木齊", "新疆"],
      ];
      const description = el("p", { class: "fig-choice", role: "status" });
      const buttons = [];
      function select(i) {
        buttons.forEach((button, n) => button.setAttribute("aria-pressed", String(n === i)));
        const [city, member] = ordered[i];
        description.textContent = "第 " + (i + 1) + " 順位 · " + city + "（" + member + "構成國首都）。" +
          (i ? "前面順位的城市經認定無法使用時，才輪到此地。" : "緊急程序啟動後，優先認定此地是否可用。");
      }
      const ranked = el("ol", { class: "rank-list" }, ordered.map(([city], i) => {
        const button = el("button", { type: "button", "aria-label": "第 " + (i + 1) + " 順位 " + city,
          onclick: () => select(i) }, el("b", { "aria-hidden": true }, String(i + 1)), city);
        buttons.push(button);
        return el("li", {}, button);
      }));
      select(0);
      return el("div", { class: "capital-diagram" },
        el("div", { class: "capital-figure-top" }, el("small", {}, "聯邦正都"), el("strong", {}, "南京")),
        el("div", { class: "capital-figure-total" }, "十一座陪都"),
        el("div", { class: "capital-branches" },
          el("section", {}, el("h3", {}, "七座列入緊急繼承"), el("p", {}, "依序點選城市，查看順位。"), ranked, description),
          el("section", {}, el("h3", {}, "四座參與陪都儀典"), el("p", {}, "位於中國本土，列在繼承名單之外。"),
            el("ul", { class: "ceremony-list" }, ["北京", "長安", "廣州", "重慶"].map((city) => el("li", {}, city))))),
        el("p", { class: "fig-note" }, "臨時會議地點按《首都法》認定，南京的法定首都地位照常有效。"));
    }

    function basinDiagram() {
      const scenarios = [
        { label: "按主世界兩倍", area: 380 * 2, areaText: "約 380 km² × 2", share: null },
        { label: "按現行地貌表", area: 900, areaText: "約 900 km²", share: 62.5 },
      ];
      const plot = el("div", { class: "basin-plot", "aria-live": "polite" });
      const buttons = [];
      function setMetric(type) {
        const isArea = type === "area";
        buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === (isArea ? 0 : 1))));
        const scale = isArea ? ["0", "250", "500", "750", "1,000 km²"] : ["0", "25", "50", "75", "100%"];
        plot.replaceChildren(el("div", { class: "fig-scale", "aria-hidden": true }, scale.map((t) => el("span", {}, t))));
        scenarios.forEach((s, i) => {
          const n = isArea ? s.area : s.share;
          const fill = el("i", { class: "fig-fill fill-" + i });
          const detail = s.share === null ? "原稿未列此口徑的全島平地占比。" : "表列全島平地約 24,240 km²，占本島約 62.5%。";
          if (n !== null) fill.style.width = (isArea ? n / 10 : n) + "%";
          plot.append(el("div", { class: "basin-row" },
            el("div", { class: "basin-label" }, el("b", {}, s.label), el("strong", {}, isArea ? s.areaText : n === null ? "原稿未列" : "約 " + n + "%")),
            n === null ? null : el("div", { class: "fig-track", "aria-hidden": true }, fill),
            el("small", {}, detail)));
        });
      }
      const switches = el("div", { class: "figure-switches", role: "group", "aria-label": "比較指標" },
        [["area", "盆地面積"], ["share", "全島平地占比"]].map(([value, label]) => {
          const button = el("button", { type: "button", onclick: () => setMetric(value) }, label);
          buttons.push(button);
          return button;
        }));
      setMetric("area");
      return el("div", { class: "basin-diagram" }, switches, plot, el("p", { class: "fig-note" },
        "§13.8.2 以主世界的兩倍描述臺中盆地，§13.1.1 的地貌表另列約 900 km²。兩處口徑待作者確認。"));
    }

    function chapterFigure(f) {
      return el("figure", { class: "atlas-figure", id: "figure-" + f.key, tabindex: "-1" },
        el("figcaption", {}, el("div", {}, el("p", { class: "fig-eyebrow" }, "設定圖解"), el("h2", {}, f.title)), refButton(f.ref)),
        f.key === "capitals" ? capitalDiagram() : basinDiagram());
    }

    function populationTable(label, rows) {
      const fmt = new Intl.NumberFormat("zh-Hant-TW");
      return el("table", {class:"member-table"},
        el("caption", {}, label),
        el("thead", {}, el("tr", {}, el("th", {scope:"col"}, "行政區"), el("th", {scope:"col"}, "人口（萬人）"))),
        el("tbody", {}, rows.map(([name, value]) =>
          el("tr", {id:"population-" + name, tabindex:"-1"}, el("th", {scope:"row"}, name), el("td", {}, fmt.format(value))))));
    }

    function chapterPage(ch) {
      const page = shell(ch.title, "CHAPTER " + pad(ch.id) + " ／ " + chapterLabel(ch.id), ch.summary,
        { href: "#chapters", text: "章節索引" });
      const figure = figures.find((f) => f.chapter === ch.id);
      if (figure) page.append(chapterFigure(figure));
      page.append(el("div", { class: "chapter-details" }, ch.details.map((detail, i) =>
        el("article", { class: "detail-card", id: "entry-" + i, tabindex: "-1" },
          el("span", { class: "detail-no" }, pad(i + 1)), el("h2", {}, detail.label),
          el("p", {}, detail.text), refButton(detail.ref)))));
      if (ch.id === 3) {
        page.append(el("section", {class:"section-index"}, el("h2", {}, "省區與直轄市人口"),
          el("p", {}, "以 2020 年第七次人口普查為底，按改組後轄域重算。上海 2,000 萬、南京 800 萬為指定值，其餘按約 0.47 倍縮放。重慶納入江津、璧山後約 590 萬。渝東南六地分歸四川與湖南，四川約 4,700 萬、湖南約 2,850 萬。中國本土人口表已無待歸屬地區。"),
          el("div", {class:"population-tables"}, populationTable("中國本土 28 個省及自治區", data.population.provinces),
            populationTable("中國本土 11 個直轄市及聯邦直轄中沙市", data.population.cities)), refButton("§3.6")));
      }
      const chapterSections = sections.filter((section) => section.chapterId === ch.id);
      page.append(el("section", { class: "section-index" }, el("h2", {}, "本章完整目錄"),
        el("ol", { class: "section-list" }, chapterSections.map((section) =>
          el("li", { class: "section-row", id: "section-" + section.ref.slice(1), tabindex: "-1" },
            el("span", { class: "section-title" }, section.title), refButton(section.ref))))));
      const index = chapters.indexOf(ch);
      const pager = el("nav", { class: "chapter-pager", "aria-label": "切換章節" });
      if (index > 0) pager.append(link("#chapter/" + chapters[index - 1].id, "← " + chapters[index - 1].title, "pager-link"));
      if (index < chapters.length - 1) pager.append(link("#chapter/" + chapters[index + 1].id, chapters[index + 1].title + " →", "pager-link"));
      page.append(pager, sourcePanel());
      return page;
    }

    function filterBar(name, route, key, selected, options) {
      return el("nav", { class: "filter-bar", "aria-label": name }, options.map(([value, label]) =>
        el("a", { class: "filter-chip" + (selected === value ? " is-active" : ""),
          "aria-current": selected === value ? "true" : null,
          href: "#" + route + (value ? "?" + key + "=" + encodeURIComponent(value) : "") }, label)));
    }

    function timelinePage(params) {
      const allowed = ["before", "opening", "after"];
      const requested = params.get("period");
      const period = allowed.includes(requested) ? requested : "";
      const page = shell("世界年表", "CHRONOLOGY", "以 2033 年小說開篇為界，沿著年份回看已發生的事件，也可查看後續預期。");
      page.append(filterBar("篩選年表", "timeline", "period", period,
        [["", "全部年份"], ["before", "開篇以前"], ["opening", "2033 開篇"], ["after", "開篇以後"]]));
      const list = el("div", { class: "year-list" });
      timeline.forEach((entry, index) => {
        const years = asText(entry.year).match(/(?:19|20|21)\d{2}/g)?.map(Number) ?? [];
        const start = years[0], end = years[years.length - 1];
        if ((period === "before" && !(start < 2033)) || (period === "opening" && !(start <= 2033 && end >= 2033)) || (period === "after" && !(end > 2033))) return;
        list.append(el("article", { class: "year-row", id: "entry-" + index, tabindex: "-1" },
          el("div", { class: "year-mark" }, asText(entry.year)), el("div", { class: "year-body" },
            entry.status && el("span", { class: "result-kind" }, entry.status),
            el("h2", {}, entry.label), el("p", {}, entry.text), refButton(entry.ref))));
      });
      if (!list.childElementCount) list.append(el("p", { class: "empty-state" }, "這個時段尚無收錄事件。"));
      page.append(list, sourcePanel());
      return page;
    }

    function populationValue(value) {
      const normalized = asText(value).normalize("NFKC").replace(/[,，\s]/g, "");
      const m = /([\d.]+)(億|萬|千)?/.exec(normalized);
      return m ? Number(m[1]) * ({ "億": 1e8, "萬": 1e4, "千": 1000 }[m[2]] || 1) : 0;
    }

    function membersPage(params) {
      const page = shell("八個構成國", "FEDERAL MEMBERS", "對照各構成國的首都與表列人口，並查看地方制度。中沙市直屬聯邦，其人口另計於中國本土之外。");
      const sort = params.get("sort") === "population" ? "population" : "";
      page.append(filterBar("構成國排序", "members", "sort", sort, [["", "設定稿順序"], ["population", "依人口排序"]]));
      const table = el("table", { class: "member-table", "aria-label": "構成國首都與人口比較" },
        el("thead", {}, el("tr", {}, ["構成國", "首都", "表列人口", "地方設定"].map((label) => el("th", { scope: "col" }, label)))));
      const body = el("tbody");
      const arranged = members.map((member, index) => ({ member, index, pop: populationValue(member.population) }));
      const peak = Math.max(1, ...arranged.map((row) => row.pop));
      if (sort) arranged.sort((a, b) => b.pop - a.pop);
      arranged.forEach(({ member, index, pop }) => {
        const fill = el("i");
        fill.style.width = (pop / peak * 100).toFixed(2) + "%";
        body.append(el("tr", { id: "entry-" + index, tabindex: "-1" }, el("th", { scope: "row" }, member.name),
          el("td", {}, member.capital), el("td", { class: "member-pop" }, asText(member.population),
            el("span", { class: "pop-bar", "aria-hidden": true }, fill)),
          el("td", {}, el("p", {}, member.note), refButton(member.ref))));
      });
      table.append(body);
      page.append(el("div", { class: "member-table-wrap", tabindex: 0, role: "region", "aria-label": "構成國比較表，可橫向捲動" }, table), sourcePanel());
      return page;
    }

    function questionsPage(entryId) {
      const page = shell("待裁定事項", "OPEN QUESTIONS", "展開每一項，對照設定稿保留的數字、方案與影響。");
      const list = el("div", { class: "question-list" }, questions.map((item, i) =>
        el("details", { class: "question-item", id: "entry-" + i, tabindex: "-1", open: String(i) === entryId },
          el("summary", {}, el("span", { class: "question-index" }, pad(i + 1)),
            el("span", { class: "question-title" }, item.title), el("span", { class: "disclosure-mark", "aria-hidden": true }, "展開／收合")),
          el("div", { class: "question-body" }, el("p", {}, item.text),
            el("div", { class: "option-grid" }, item.options.map((opt) => el("div", { class: "option-card" },
              el("h3", {}, opt.label), el("p", {}, opt.text)))), refButton(item.ref)))));
      page.append(list, sourcePanel());
      return page;
    }

    function norm(value) {
      return asText(value).normalize("NFKC").toLocaleLowerCase("zh-TW").replace(/台/g, "臺").replace(/\s/g, "");
    }

    function makeIndex() {
      const entries = [];
      function add(kind, title, text, ref, href, extra = "") {
        entries.push({ kind, title, text, ref, href, titleKey: norm(title),
          terms: norm([kind, title, text, sourceLabel(ref), extra].join(" ")) });
      }
      chapters.forEach((ch) => {
        const terms = chapterLabel(ch.id) + " 第" + chinese[ch.id] + "章";
        add("章節", ch.title, ch.summary, "", "#chapter/" + ch.id, terms);
        ch.details.forEach((detail, i) =>
          add("章節條目", detail.label, detail.text, detail.ref, "#chapter/" + ch.id + "?entry=" + i, ch.title + terms));
        sections.filter((s) => s.chapterId === ch.id).forEach((s) =>
          add("主節目錄", s.title, chapterLabel(ch.id) + " · " + ch.title, s.ref,
            "#chapter/" + ch.id + "?section=" + encodeURIComponent(s.ref.slice(1)), terms));
      });
      for (const [name, value] of [...data.population.provinces, ...data.population.cities]) {
        add("人口估計", name + "人口", value.toLocaleString("zh-Hant-TW") + " 萬人", "§3.6", "#chapter/3?population=" + encodeURIComponent(name), name + " 七普");
      }
      timeline.forEach((e, i) => add("年表", e.year + " · " + e.label, e.text, e.ref, "#timeline?entry=" + i));
      members.forEach((m, i) => add("構成國", m.name, "首都 " + m.capital + "。表列人口 " + m.population + "。" + m.note,
        m.ref, "#members?entry=" + i));
      questions.forEach((q, i) => add("待裁定", q.title, q.text, q.ref, "#questions?entry=" + i, q.options.map((o) => o.label + o.text).join(" ")));
      figures.forEach((f) => add("設定圖解", f.title, f.text, f.ref, "#chapter/" + f.chapter + "?figure=" + f.key));
      return entries;
    }

    const index = makeIndex();
    const searchHref = (q) => "#search" + (q.trim() ? "?q=" + encodeURIComponent(q.trim()) : "");
    function searchPage(params) {
      const page = shell("搜尋世界觀", "SEARCH THE ATLAS", "搜尋章名、地名、年份或節號。臺、台兩種寫法都能找到相同的結果。");
      const field = el("input", { type: "search", id: "atlas-query", placeholder: "輸入關鍵字或 § 節號", "aria-label": "搜尋世界觀", autocomplete: "off" });
      field.value = params.get("q") || "";
      const count = el("p", { class: "result-count", role: "status", "aria-live": "polite" });
      const list = el("div", { class: "result-list" });
      const tags = el("div", { class: "filter-bar", "aria-label": "搜尋範例" }, ["中沙", "陪都", "臺中盆地", "2033"].map((q) =>
        link(searchHref(q), q, "filter-chip")));
      function showResults() {
        const query = field.value.trim();
        const words = query.split(/\s+/).map(norm).filter(Boolean);
        list.replaceChildren();
        tags.hidden = Boolean(words.length);
        if (!words.length) {
          count.textContent = "可從這些關鍵字開始";
          return;
        }
        const hits = index.filter((x) => words.every((word) => x.terms.includes(word)));
        hits.sort((a, b) => Number(words.every((w) => b.titleKey.includes(w))) - Number(words.every((w) => a.titleKey.includes(w))));
        count.textContent = "「" + query + "」找到 " + hits.length + " 筆結果";
        if (!hits.length) list.append(el("p", { class: "empty-state" }, "請試試較短的詞，例如「盆地」、「陪都」，或直接輸入節號。"));
        hits.forEach((hit) => list.append(el("article", { class: "result-card" },
          el("span", { class: "result-kind" }, hit.kind),
          el("h2", {}, link(hit.href, hit.title, "result-title")), el("p", {}, hit.text), refButton(hit.ref))));
      }
      function update() {
        const hash = searchHref(field.value);
        if (location.hash !== hash) history.replaceState(null, "", hash);
        showResults();
      }
      const form = el("form", { class: "search-box", role: "search", onsubmit: (e) => { e.preventDefault(); update(); } },
        field, el("button", { type: "submit", class: "filter-chip" }, "搜尋"));
      field.addEventListener("input", update);
      page.append(form, count, tags, list, sourcePanel());
      showResults();
      return page;
    }

    function noPage() {
      const page = shell("找不到這一頁", "ATLAS", "這個網址對應的頁面或章節不存在。");
      page.append(link("#chapters", "前往章節索引", "filter-chip"));
      return page;
    }

    function render(shouldFocus = false) {
      const hash = location.hash.slice(1);
      const pos = hash.indexOf("?");
      const route = pos < 0 ? hash : hash.slice(0, pos);
      const params = new URLSearchParams(pos < 0 ? "" : hash.slice(pos + 1));
      const part = !route || route === "main-content" ? "overview" : route;
      const chapterRoute = /^chapter\/(\d+)$/.exec(part);
      const nav = chapterRoute ? "chapters" : part;
      document.querySelectorAll("[data-nav]").forEach((item) => {
        const active = item.dataset.nav === nav;
        if (active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
        item.classList.toggle("is-active", active);
      });
      if (dialog && dialog.open) dialog.close();
      home.hidden = part !== "overview";
      app.hidden = !home.hidden;
      const entryId = params.get("entry");
      let content;
      if (chapterRoute) {
        const ch = chapters.find((item) => String(item.id) === chapterRoute[1]);
        content = ch ? chapterPage(ch) : noPage();
      } else {
        switch (part) {
          case "overview": break;
          case "chapters": content = chapterList(); break;
          case "timeline": content = timelinePage(params); break;
          case "members": content = membersPage(params); break;
          case "questions": content = questionsPage(entryId); break;
          case "search": content = searchPage(params); break;
          default: content = noPage();
        }
      }
      app.replaceChildren(...(content ? [content] : []));
      document.title = content ? content.querySelector("h1").textContent + "｜" + homeTitle : homeTitle;
      const sectionId = params.get("section");
      const figureKey = params.get("figure");
      const populationName = params.get("population");
      const target = (entryId !== null && /^\d+$/.test(entryId) && document.getElementById("entry-" + entryId)) ||
        (populationName && document.getElementById("population-" + populationName)) ||
        (sectionId && /^\d+(?:\.\d+)+$/.test(sectionId) && document.getElementById("section-" + sectionId)) ||
        (figureKey && figures.some((f) => f.key === figureKey) && document.getElementById("figure-" + figureKey));
      if (target) {
        target.classList.add("is-target");
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center" });
      } else {
        if (shouldFocus) {
          const heading = content ? content.querySelector("h1") : home.querySelector("h1");
          if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
        }
        if (shouldFocus && part === "search") document.getElementById("atlas-query")?.focus({ preventScroll: true });
        if (shouldFocus) window.scrollTo(0, 0);
      }
    }

    function searchFromAnywhere() {
      if (location.hash.split("?")[0] === "#search") document.getElementById("atlas-query")?.focus();
      else location.hash = "search";
    }

    document.querySelectorAll("[data-open-search]").forEach((n) => n.addEventListener("click", (event) => {
      event.preventDefault(); searchFromAnywhere();
    }));
    document.querySelector('a[href="#main-content"]')?.addEventListener("click", (event) => {
      event.preventDefault();
      const heading = (home.hidden ? app : home).querySelector("h1");
      if (heading) { heading.tabIndex = -1; heading.focus(); }
    });
    document.getElementById("search-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      location.hash = searchHref(document.getElementById("search-input")?.value || "");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || dialog?.open) return;
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest("input, textarea, select"))) return;
      e.preventDefault(); searchFromAnywhere();
    });
    window.addEventListener("hashchange", () => render(true));
    render(false);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
