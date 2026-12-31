// Design picker + make-your-own tests: 8 presets, show/hide,
// custom colours/sizes/shape, invalid design fallback, editor schema.
global.HTMLElement = class {
  attachShadow() {
    this.shadowRoot = { innerHTML: "" };
    return this.shadowRoot;
  }
  dispatchEvent(ev) {
    this._lastEvent = ev;
    return true;
  }
};
global.CustomEvent = class {
  constructor(type, init) {
    this.type = type;
    this.detail = init?.detail;
    this.bubbles = init?.bubbles;
    this.composed = init?.composed;
  }
};

const test = require("node:test");
const assert = require("node:assert/strict");
const card = require("../comfort-dot-card.js");
const { ComfortDotCard } = card;

function makeCard(config = {}, temp = "22", hum = "50", dark = true) {
  const c = new ComfortDotCard();
  c.setConfig({
    name: "Living Room",
    temperature_entity: "sensor.temp",
    humidity_entity: "sensor.hum",
    ...config,
  });
  c.hass = {
    config: { unit_system: { temperature: "°C" } },
    themes: { darkMode: dark },
    states: {
      "sensor.temp": {
        entity_id: "sensor.temp", state: temp,
        attributes: { unit_of_measurement: "°C", device_class: "temperature" },
      },
      "sensor.hum": {
        entity_id: "sensor.hum", state: hum,
        attributes: { unit_of_measurement: "%", device_class: "humidity" },
      },
    },
  };
  return c;
}
const html = (config, temp, hum, dark) =>
  makeCard(config, temp, hum, dark).shadowRoot.innerHTML;

test("8 designs are listed, classic is the default", () => {
  assert.deepEqual(card.DESIGNS, [
    "classic", "compact", "minimal", "bars",
    "gauge", "tiles", "circle-big", "row",
  ]);
  assert.equal(card.normalizeConfig({}).design, "classic");
  assert.match(html({}), /wrap design-classic/);
});

test("invalid design falls back to classic, no crash", () => {
  assert.equal(card.normalizeConfig({ design: "banana" }).design, "classic");
  assert.equal(card.normalizeConfig({ design: 42 }).design, "classic");
  assert.match(html({ design: "banana" }), /wrap design-classic/);
  assert.match(html({ design: "banana" }), /Pleasant/);
});

test("compact: ring left, readings right, all readings present", () => {
  const h = html({ design: "compact" });
  assert.match(h, /wrap design-compact/);
  assert.match(h, /compact-ring/);
  assert.match(h, /class="readings"/);
  for (const label of ["Dew point", "Feels like", "Temperature", "Humidity"]) {
    assert.match(h, new RegExp(label));
  }
  assert.match(h, /class="dot"/);
});

test("minimal: dot, comfort word, temp/humidity only", () => {
  const h = html({ design: "minimal" });
  assert.match(h, /wrap design-minimal/);
  assert.match(h, /Pleasant/);
  assert.match(h, /22\.0°C/);
  assert.match(h, /50\.0%/);
  assert.doesNotMatch(h, /Dew point<\/span>/);
  assert.doesNotMatch(h, /Feels like<\/span>/);
  assert.match(h, /class="dot"/);
});

test("bars: no ring, zone and marker inside bars", () => {
  const h = html({ design: "bars" });
  assert.match(h, /wrap design-bars/);
  assert.doesNotMatch(h, /class="ring"/);
  assert.match(h, /barzone/);
  assert.match(h, /barmarker/);
  // humidity 50 on 0-100 scale, zone 40-60
  assert.match(h, /barzone" style="left: 40%; width: 20%;"/);
  assert.match(h, /barmarker" style="left: 50%;"/);
  assert.equal(card.barPosition(150, 0, 100), 100);
  assert.equal(card.barPosition(-5, 0, 100), 0);
  assert.equal(card.barPosition(NaN, 0, 100), null);
  assert.deepEqual(card.barZone(40, 60, 0, 100), { left: 40, width: 20 });
});

test("bars: alert marker outside comfort limits", () => {
  const h = html({ design: "bars" }, "27", "78");
  assert.match(h, /barmarker alert/);
});

test("gauge: needle, zone arc, feels-like value, readings under", () => {
  const h = html({ design: "gauge" });
  assert.match(h, /wrap design-gauge/);
  assert.match(h, /<svg viewBox="0 0 200 118" class="gauge"/);
  assert.match(h, /gauge-value">22\.3°C/);
  assert.match(h, /stroke-dasharray=/);
  assert.match(h, /Temperature/);
  assert.match(h, /Humidity/);
});

test("tiles: grid of reading tiles, no ring", () => {
  const h = html({ design: "tiles" });
  assert.match(h, /wrap design-tiles/);
  assert.doesNotMatch(h, /class="ring"/);
  assert.equal((h.match(/class="tile"/g) || []).length, 4);
  assert.match(h, /Pleasant/);
});

test("circle-big: big ring, comfort and values inside", () => {
  const h = html({ design: "circle-big" });
  assert.match(h, /wrap design-circle-big/);
  assert.match(h, /big-ring/);
  assert.match(h, /big-comfort">Pleasant/);
  assert.match(h, /big-values/);
  assert.match(h, /class="dot"/);
});

test("row: single row with dot, comfort word, readings", () => {
  const h = html({ design: "row" });
  assert.match(h, /wrap design-row/);
  assert.match(h, /row-main/);
  assert.match(h, /row-comfort">Pleasant/);
  assert.match(h, /22\.0°C/);
  assert.match(h, /50\.0%/);
  assert.match(h, /11\.1°C/); // dew point
  assert.match(h, /class="dot"/);
});

test("every design handles unavailable sensors without crashing", () => {
  for (const design of card.DESIGNS) {
    const h = html({ design }, "unavailable", "unavailable");
    assert.match(h, new RegExp(`wrap design-${design}`), design);
    assert.match(h, /Unavailable/, design);
    assert.doesNotMatch(h, /class="dot[ "]/, design);
  }
});

test("every design renders in light theme with dark text", () => {
  for (const design of card.DESIGNS) {
    const h = html({ design }, "22", "50", false);
    assert.match(h, /--cdc-text:#102027/, design);
  }
});

test("show/hide each reading, title and comfort words", () => {
  const h = html({
    show_title: false, show_dewpoint: false, show_feels_like: false,
    show_temperature: false, show_humidity: false,
    show_comfort_words: false, show_axis_labels: false,
  });
  assert.doesNotMatch(h, /class="title"/);
  assert.doesNotMatch(h, /class="comfort"/);
  assert.doesNotMatch(h, /class="corner/);
  assert.doesNotMatch(h, /axis warm/);
  // aria summary still describes the room
  assert.match(h, /aria-label="Living Room air comfort: Pleasant/);
});

test("show/hide combines with presets", () => {
  const h = html({ design: "tiles", show_dewpoint: false, show_feels_like: false });
  assert.equal((h.match(/class="tile"/g) || []).length, 2);
  const r = html({ design: "row", show_dewpoint: false, show_feels_like: false });
  assert.doesNotMatch(r, /Dew point<\/span>/);
  const b = html({ design: "bars", show_humidity: false });
  assert.equal((b.match(/class="bar-row"/g) || []).length, 1);
});

test("custom colours apply, empty means default", () => {
  const h = html({
    background_color: "#123456", ring_color: "#2e7d32",
    inner_circle_color: "#000000", dot_color: "#ff00ff",
    comfort_color: "#00ff00", alert_color: "#ff8800",
    text_color: "#eeeeee",
  });
  assert.match(h, /background: #123456;/);
  assert.match(h, /radial-gradient\(circle, #2e7d32/);
  assert.match(h, /--cdc-dot:#ff00ff/);
  assert.match(h, /--cdc-comfort:#00ff00/);
  assert.match(h, /--cdc-alert:#ff8800/);
  assert.match(h, /--cdc-text:#eeeeee/);
  const bars = html({ design: "bars", comfort_color: "#00ff00" });
  assert.match(bars, /--cdc-comfort:#00ff00/);
});

test("unsafe colour values are dropped, picker arrays accepted", () => {
  assert.equal(card.safeColor("#fff"), "#fff");
  assert.equal(card.safeColor("red"), "red");
  assert.equal(card.safeColor("rgb(1, 2, 3)"), "rgb(1, 2, 3)");
  assert.equal(card.safeColor([255, 0, 128]), "rgb(255, 0, 128)");
  assert.equal(card.safeColor("red; background: url(x)"), "");
  assert.equal(card.safeColor(""), "");
  const cfg = card.normalizeConfig({ dot_color: "x; } evil {" });
  assert.equal(cfg.dot_color, "");
});

test("custom sizes and shape apply and clamp", () => {
  const h = html({
    ring_size: 70, dot_size: 14, font_scale: 1.3,
    ring_thickness: 5, corner_radius: 24,
  });
  assert.match(h, /--cdc-ring-size:70%/);
  assert.match(h, /--cdc-dot-size:14%/);
  assert.match(h, /--cdc-font-scale:1.3/);
  assert.match(h, /--cdc-ring-thickness:5px/);
  assert.match(h, /--cdc-corner-radius:24px/);
  const cfg = card.normalizeConfig({
    ring_size: 500, dot_size: 0, font_scale: 9,
    ring_thickness: -3, corner_radius: 999,
  });
  assert.equal(cfg.ring_size, 80);
  assert.equal(cfg.dot_size, 4);
  assert.equal(cfg.font_scale, 1.5);
  assert.equal(cfg.ring_thickness, 0);
  assert.equal(cfg.corner_radius, 40);
});

test("transparent background toggle", () => {
  assert.match(html({ transparent_background: true }), /background: transparent;/);
  assert.doesNotMatch(html({}), /background: transparent;/);
});

test("existing options still work in a preset", () => {
  const h = html({
    design: "compact", temp_display_unit: "f", decimals: 0,
    feels_like_mode: "humidex", animations: false,
  });
  assert.match(h, /72°F/);
  assert.match(h, /wrap design-compact no-anim/);
  const alias = card.normalizeConfig({
    temperature: "sensor.t", humidity: "sensor.h", design: "row",
  });
  assert.equal(alias.temperature_entity, "sensor.t");
  assert.equal(alias.design, "row");
});

test("card size follows design", () => {
  assert.equal(makeCard({}).getCardSize(), 6);
  assert.equal(makeCard({ design: "row" }).getCardSize(), 2);
  assert.equal(makeCard({ design: "minimal" }).getCardSize(), 3);
  assert.equal(makeCard({ design: "circle-big" }).getCardSize(), 7);
});

test("editor schema includes design picker and custom options", () => {
  const schema = card.editorSchema();
  const names = schema.map((s) => s.name);
  for (const key of [
    "design", "show_title", "show_dewpoint", "show_feels_like",
    "show_temperature", "show_humidity", "show_comfort_words",
    "background_color", "ring_color", "inner_circle_color",
    "dot_color", "comfort_color", "alert_color",
    "ring_size", "dot_size", "font_scale", "ring_thickness",
    "corner_radius", "transparent_background",
  ]) {
    assert.ok(names.includes(key), key);
    assert.ok(card.EDITOR_LABELS[key], `label ${key}`);
  }
  const designField = schema.find((s) => s.name === "design");
  const values = designField.selector.select.options.map((o) => o.value);
  assert.deepEqual(values, card.DESIGNS);
});
