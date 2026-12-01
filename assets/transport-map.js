/* OpenFreeMap / OpenMapTiles transportation. Data © OpenStreetMap contributors.
   https://openfreemap.org/quick_start/ • https://openmaptiles.org/schema/#transportation
   World coordinates match world-map.js (Web Mercator, 256 × 256).
   The renderer is deliberately limited to MVT line features in this single layer. */
(() => {
  "use strict";

  const svgNS = "http://www.w3.org/2000/svg";
  const textDecoder = new TextDecoder();
  const tileBase = "https://tiles.openfreemap.org/planet/latest/";
  const cache = new Map();
  const sessions = new WeakMap();
  const styles = {
    road: { stroke: "#b18443", "stroke-width": 1.15 },
    highway: { stroke: "#b65d23", "stroke-width": 1.8 },
    rail: { stroke: "#663a70", "stroke-width": 2.1 }
  };

  // Only coordinates, lengths and table indices are read as numbers. Unneeded
  // varints (including unsigned 64-bit feature IDs) are skipped byte by byte.
  class Reader {
    constructor(bytes) {
      this.bytes = bytes;
      this.pos = 0;
    }
    uint() {
      let result = 0;
      for (let shift = 0; shift < 35 && this.pos < this.bytes.length; shift += 7) {
        const byte = this.bytes[this.pos++];
        result += (byte & 127) * 2 ** shift;
        if (byte < 128) return result;
      }
      throw new Error("Invalid tile integer");
    }
    block() {
      const size = this.uint(), start = this.pos;
      this.advance(size);
      return this.bytes.subarray(start, this.pos);
    }
    advance(size) {
      this.pos += size;
      if (this.pos > this.bytes.length) throw new Error("Incomplete vector tile");
    }
    skip(wire) {
      if (wire === 2) { this.block(); return; }
      if (wire === 1 || wire === 5) { this.advance(wire === 1 ? 8 : 4); return; }
      if (wire !== 0) throw new Error("Unsupported tile field");
      for (let i = 0; i < 10 && this.pos < this.bytes.length; i++) {
        if (this.bytes[this.pos++] < 128) return;
      }
      throw new Error("Incomplete tile field");
    }
    get more() { return this.pos < this.bytes.length; }
  }

  // Callers return true after consuming a field. Unknown fields are skipped.
  function fields(bytes, read) {
    const r = new Reader(bytes);
    while (r.more) {
      const header = r.uint(), wire = header % 8;
      if (!read(Math.floor(header / 8), wire, r)) r.skip(wire);
    }
  }

  function roadKind(cls, level) {
    if (cls === "rail" || (cls === "transit" && level >= 10)) return "rail";
    if (cls === "motorway" || cls === "trunk") return "highway";
    if (cls === "primary" || (cls === "secondary" && level >= 8) ||
        (cls === "tertiary" && level >= 11)) return "road";
    return null;
  }

  function decodeLine(bytes) {
    const r = new Reader(bytes), parts = [];
    let x = 0, y = 0;
    while (r.more) {
      const command = r.uint(), id = command % 8, count = Math.floor(command / 8);
      if (!count || (id !== 1 && id !== 2)) throw new Error("Invalid line geometry");
      for (let i = 0; i < count; i++) {
        const dx = r.uint(), dy = r.uint();
        x += (dx >>> 1) ^ -(dx & 1);
        y += (dy >>> 1) ^ -(dy & 1);
        parts.push((id === 1 ? "M" : "L") + x + " " + y);
      }
    }
    return parts.join("");
  }

  function readFeature(bytes, classIndex, values, level, paths) {
    let tags, geometry, type;
    fields(bytes, (n, wire, r) => {
      if (n === 2 && wire === 2) tags = r.block();
      else if (n === 3 && wire === 0) type = r.uint();
      else if (n === 4 && wire === 2) geometry = r.block();
      else return false;
      return true;
    });
    if (type !== 2 || !tags || !geometry) return;
    const pairs = new Reader(tags);
    while (pairs.more) {
      const key = pairs.uint(), val = pairs.uint();
      if (key === classIndex) {
        const kind = roadKind(values[val], level);
        if (kind) paths[kind].push(decodeLine(geometry));
        return;
      }
    }
  }

  function readTile(buffer, level) {
    const paths = { road: [], highway: [], rail: [] };
    let extent = 4096;
    fields(new Uint8Array(buffer), (n, wire, r) => {
      if (n !== 3 || wire !== 2) return false;
      const layer = r.block();
      // Other layers can contain thousands of features. Read only the layer
      // name before deciding whether to collect geometry and tag dictionaries.
      let isTransport = false;
      const header = new Reader(layer);
      while (header.more) {
        const tag = header.uint();
        if (tag === 10) { isTransport = textDecoder.decode(header.block()) === "transportation"; break; }
        header.skip(tag % 8);
      }
      if (!isTransport) return true;
      const keys = [], values = [], features = [];
      fields(layer, (k, w, sub) => {
        if (k === 2 && w === 2) features.push(sub.block());
        else if (k === 3 && w === 2) keys.push(textDecoder.decode(sub.block()));
        else if (k === 4 && w === 2) {
          let value = null;
          fields(sub.block(), (f, vw, v) => {
            if (f !== 1 || vw !== 2) return false;
            value = textDecoder.decode(v.block()); return true;
          });
          values.push(value);
        } else if (k === 5 && w === 0) extent = sub.uint();
        else return false;
        return true;
      });
      const classIndex = keys.indexOf("class");
      if (classIndex >= 0) {
        for (const feature of features) readFeature(feature, classIndex, values, level, paths);
      }
      return true;
    });
    if (!extent) throw new Error("Invalid tile extent");
    return { extent, road: paths.road.join(""), highway: paths.highway.join(""), rail: paths.rail.join("") };
  }

  function element(tag, attrs, parent) {
    const node = document.createElementNS(svgNS, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    parent.appendChild(node);
    return node;
  }

  function drawTile(tile, data, group) {
    tile.hasFeatures = Boolean(data.road || data.highway || data.rail);
    if (!tile.hasFeatures) return;
    const span = 256 / 2 ** tile.z;
    tile.node = element("svg", {
      x: tile.x * span, y: tile.y * span, width: span, height: span,
      viewBox: "0 0 " + data.extent + " " + data.extent,
      overflow: "hidden", "pointer-events": "none", "aria-hidden": "true"
    }, group);
    for (const kind of Object.keys(styles)) {
      if (!data[kind]) continue;
      const attrs = {
        d: data[kind], fill: "none", "vector-effect": "non-scaling-stroke",
        "stroke-linejoin": "round", "data-transport-kind": kind
      };
      element("path", { ...attrs, ...styles[kind] }, tile.node);
      if (kind === "rail") element("path", {
        ...attrs, stroke: "#fffdf7", "stroke-width": .8, "stroke-dasharray": "3 4"
      }, tile.node);
    }
  }

  function notify(session) {
    if (!session.active || !session.onStatus) return;
    const tiles = [...session.tiles.values()];
    const loadedTiles = tiles.filter(tile => tile.state === "ready").length;
    const failedTiles = tiles.filter(tile => tile.state === "error").length;
    const featureTiles = tiles.filter(tile => tile.hasFeatures).length;
    const msg = loadedTiles + failedTiles < tiles.length ? "正在載入公路與鐵路…" :
      failedTiles ? "部分交通圖資暫時無法載入" : "";
    session.onStatus(msg, { visibleTiles: tiles.length, loadedTiles, featureTiles, failedTiles });
  }

  async function load(session, tile) {
    tile.state = "loading";
    tile.controller = new AbortController();
    session.pending++;
    const timeout = setTimeout(() => tile.controller.abort(), 14000);
    try {
      const response = await fetch(tileBase + tile.key + ".pbf", {
        signal: tile.controller.signal, credentials: "omit"
      });
      if (!response.ok) throw new Error("Tile HTTP " + response.status);
      const data = readTile(await response.arrayBuffer(), tile.z);
      if (session.tiles.get(tile.key) !== tile || !session.active) return;
      cache.set(tile.key, data);
      if (cache.size > 96) cache.delete(cache.keys().next().value);
      drawTile(tile, data, session.group);
      tile.state = "ready";
    } catch {
      tile.state = "error";
    } finally {
      clearTimeout(timeout);
      session.pending--;
      if (session.active) { notify(session); pump(session); }
    }
  }

  function pump(session) {
    for (const tile of session.tiles.values()) {
      if (session.pending >= 5) break;
      if (tile.state === "queued") load(session, tile);
    }
  }

  function range(box, level) {
    const n = 2 ** level, span = 256 / n, [x, y, w, h] = box;
    return {
      left: Math.max(0, Math.floor(x/span)), right: Math.min(n-1, Math.ceil((x+w)/span)-1),
      top: Math.max(0, Math.floor(y/span)), bottom: Math.min(n-1, Math.ceil((y+h)/span)-1)
    };
  }

  function render(group, box, z, onStatus) {
    let session = sessions.get(group);
    if (!session) {
      session = { group, active: true, pending: 0, tiles: new Map(), signature: "" };
      sessions.set(group, session);
    }
    session.onStatus = onStatus;
    let level = Math.min(14, Math.max(5, Math.floor(z)-1));
    let bounds = range(box, level);
    while (level > 0 && (bounds.right-bounds.left+1)*(bounds.bottom-bounds.top+1) > 32) {
      bounds = range(box, --level);
    }
    const signature = [level,bounds.left,bounds.right,bounds.top,bounds.bottom].join("/");
    if (session.signature === signature) return;
    session.signature = signature;
    const wanted = new Map();
    for (let y = bounds.top; y <= bounds.bottom; y++) {
      for (let x = bounds.left; x <= bounds.right; x++) {
        const key = [level,x,y].join("/");
        const existing = session.tiles.get(key);
        if (existing) { wanted.set(key, existing); continue; }
        const tile = { key, x, y, z: level, state: "queued" };
        wanted.set(key, tile);
        if (cache.has(key)) {
          drawTile(tile, cache.get(key), group);
          tile.state = "ready";
        }
      }
    }
    for (const [key, tile] of session.tiles) {
      if (!wanted.has(key)) { tile.controller?.abort(); tile.node?.remove(); }
    }
    session.tiles = wanted;
    notify(session);
    pump(session);
  }

  function clear(group) {
    const session = sessions.get(group);
    if (!session) return;
    session.active = false;
    for (const tile of session.tiles.values()) { tile.controller?.abort(); tile.node?.remove(); }
    sessions.delete(group);
  }

  window.AtlasTransport = { render, clear };
})();
