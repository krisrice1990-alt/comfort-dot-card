// v0.2.0 "redo it better" tests: features his card has (feels-like
// modes, wind, display unit, decimals, icon, configurable limits,
// config aliases) plus gaps it lacks (tap more-info, reduced motion,
// render guard, light theme, stale warning, variable text colour).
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

function makeCard(config = {}, states = {}, hassExtra = {}) {
  const card = new ComfortDotCard();
  card.setConfig({
    name: "Living Room",
    temperature_entity: "sensor.temp",
    humidity_entity: "sensor.hum",
    ...config,
  });
  card.hass = {
    config: { unit_system: { temperature: "°C" } },
    themes: { darkMode: true },
    states: {
      "sensor.temp": {
        entity_id: "sensor.temp", state: "22",
        attributes: { unit_of_measurement: "°C", device_class: "temperature" },
      },
      "sensor.hum": {
        entity_id: "sensor.hum", state: "50",
        attributes: { unit_of_measurement: "%", device_class: "humidity" },
      },
      ...states,
    },
    ...hassExtra,
  };
  return card;
}

test("feels-like modes: wind chill, heat index, humidex, fallback", () => {
  assert.ok(card.feelsLikeC("wind_chill", -5, 50, 10) < -5);
  assert.equal(card.feelsLikeC("wind_chill", 20, 50, 10), 20);
  assert.ok(card.feelsLikeC("heat_index", 32, 80) > 32);
  assert.ok(card.feelsLikeC("humidex", 30, 70) > 30);
  assert.equal(card.feelsLikeC("nonsense", 22, 50), card.apparentTempC(22, 50));
});

test("wind units convert to m/s", () => {
  assert.equal(card.windToMs(36, "km/h"), 10);
  assert.ok(Math.abs(card.windToMs(10, "mph") - 4.4704) < 0.001);
  assert.ok(Math.abs(card.windToMs(10, "kn") - 5.14444) < 0.001);
  assert.equal(card.windToMs(5, "m/s"), 5);
  assert.equal(card.windToMs(NaN, "km/h"), null);
});

test("wind sensor feeds feels-like", () => {
  const card = makeCard(
    { windspeed_entity: "sensor.wind", feels_like_mode: "wind_chill" },
    {
      "sensor.temp": {
        entity_id: "sensor.temp", state: "-5",
        attributes: { unit_of_measurement: "°C" },
      },
      "sensor.wind": {
        entity_id: "sensor.wind", state: "36",
        attributes: { unit_of_measurement: "km/h" },
      },
    },
  );
  assert.match(card.shadowRoot.innerHTML, /FROSTY/);
  assert.match(card.shadowRoot.innerHTML, /Feels like -1[0-9.]+°C/);
});

test("config aliases from his card are accepted", () => {
  const cfg = card.normalizeConfig({
    temperature: "sensor.t", humidity: "sensor.h",
    windspeed: "sensor.w", feels_like: "humidex",
  });
  assert.equal(cfg.temperature_entity, "sensor.t");
  assert.equal(cfg.humidity_entity, "sensor.h");
  assert.equal(cfg.windspeed_entity, "sensor.w");
  assert.equal(cfg.feels_like_mode, "humidex");
});

test("normalizeConfig clamps and repairs bad values", () => {
  const cfg = card.normalizeConfig({
    decimals: 9, humidity_min: 80, humidity_max: 20,
    temperature_min: 30, temperature_max: 10,
    feels_like_mode: "bogus", temp_display_unit: "kelvin",
  });
  assert.equal(cfg.decimals, 2);
  assert.equal(cfg.humidity_min, 40);
  assert.equal(cfg.humidity_max, 60);
  assert.equal(cfg.temperature_min, 20.5);
  assert.equal(cfg.temperature_max, 23.5);
  assert.equal(cfg.feels_like_mode, "bom");
  assert.equal(cfg.temp_display_unit, "auto");
});

test("configurable comfort limits drive alert, words and dot", () => {
  const limits = { humidity_min: 30, humidity_max: 70, temperature_min: 18, temperature_max: 26 };
  assert.equal(card.outsideLimits(22, 65, limits), false);
  assert.equal(card.outsideLimits(22, 65), true);
  assert.equal(card.humidityComfort(65, 30, 70).text, "COMFY");
  // limits land on inner-circle edges (26.5 / 73.5)
  assert.equal(card.dotPosition(22, 30, limits).x, 26.5);
  assert.equal(card.dotPosition(22, 70, limits).x, 73.5);
  assert.equal(card.dotPosition(18, 50, limits).yFromBottom, 26.5);
  assert.equal(card.dotPosition(26, 50, limits).yFromBottom, 73.5);
});

test("dot stays inside ring at extremes with default limits", () => {
  for (const [t, h] of [[-20, 0], [50, 100], [50, 0], [-20, 100]]) {
    const p = card.dotPosition(t, h);
    assert.ok(Math.hypot(p.x - 50, p.yFromBottom - 50) <= 46.1, `${t}/${h}`);
  }
});

test("display unit can be forced, decimals honoured", () => {
  const card = makeCard({ temp_display_unit: "f", decimals: 0 });
  assert.match(card.shadowRoot.innerHTML, /72°F/); // 22C
  const card2 = makeCard({ decimals: 2 });
  assert.match(card2.shadowRoot.innerHTML, /22\.00°C/);
});

test("tap targets are buttons with more-info entity and labels", () => {
  const html = makeCard().shadowRoot.innerHTML;
  assert.match(html, /<button type="button" class="corner bl" data-entity="sensor\.temp"/);
  assert.match(html, /<button type="button" class="corner br" data-entity="sensor\.hum"/);
  assert.match(html, /class="ringbtn" data-entity="sensor\.temp"/);
  assert.match(html, /aria-label="Living Room air comfort: Pleasant/);
  assert.match(html, /Open history/);
});

test("more-info event is dispatched composed and bubbling", () => {
  const card = makeCard();
  card._moreInfo("sensor.temp");
  assert.equal(card._lastEvent.type, "hass-more-info");
  assert.equal(card._lastEvent.detail.entityId, "sensor.temp");
  assert.equal(card._lastEvent.bubbles, true);
  assert.equal(card._lastEvent.composed, true);
});

test("reduced motion and animations-off are respected in CSS", () => {
  assert.match(card.CDC_CSS, /prefers-reduced-motion: reduce/);
  assert.match(card.CDC_CSS, /\.no-anim \.dot/);
  assert.match(makeCard({ animations: false }).shadowRoot.innerHTML, /wrap design-classic no-anim/);
});

test("light theme palette has dark text, dark theme light text", () => {
  assert.equal(card.themePalette(false).text, "#102027");
  assert.equal(card.themePalette(true).text, "#ffffff");
  const light = makeCard({}, {}, { themes: { darkMode: false } });
  assert.match(light.shadowRoot.innerHTML, /--cdc-text:#102027/);
  const dark = makeCard();
  assert.match(dark.shadowRoot.innerHTML, /--cdc-text:#ffffff/);
});

test("variable text colour overrides palette (his issue #8)", () => {
  const card = makeCard({ text_color: "#ff00ff" });
  assert.match(card.shadowRoot.innerHTML, /--cdc-text:#ff00ff/);
});

test("render guard: unrelated hass change does not redraw", () => {
  const card = makeCard();
  const count = card._renderCount;
  const hass = { ...card._hass, states: { ...card._hass.states } };
  hass.states["sensor.other"] = { entity_id: "sensor.other", state: "1", attributes: {} };
  card.hass = hass;
  assert.equal(card._renderCount, count);
  hass.states["sensor.temp"] = {
    entity_id: "sensor.temp", state: "23",
    attributes: { unit_of_measurement: "°C" },
  };
  card.hass = hass;
  assert.equal(card._renderCount, count + 1);
  assert.match(card.shadowRoot.innerHTML, /23\.0°C/);
});

test("stale sensor warning shows only when configured and old", () => {
  const old = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  const states = {
    "sensor.temp": {
      entity_id: "sensor.temp", state: "22", last_changed: old,
      attributes: { unit_of_measurement: "°C" },
    },
  };
  assert.match(
    makeCard({ stale_minutes: 60 }, states).shadowRoot.innerHTML,
    /Sensor data may be stale/,
  );
  assert.doesNotMatch(makeCard({}, states).shadowRoot.innerHTML, /Sensor data may be stale/);
  assert.equal(card.isStale({ last_changed: old }, 60), true);
  assert.equal(card.isStale({ last_changed: old }, 0), false);
});

test("axis labels glow on breach and can be hidden", () => {
  const hot = makeCard({}, {
    "sensor.temp": {
      entity_id: "sensor.temp", state: "30",
      attributes: { unit_of_measurement: "°C" },
    },
  });
  assert.match(hot.shadowRoot.innerHTML, /axis warm glow/);
  assert.doesNotMatch(
    makeCard({ show_axis_labels: false }).shadowRoot.innerHTML,
    /axis warm/,
  );
});

test("icon puck renders when icon set, hidden when position none", () => {
  assert.match(
    makeCard({ icon: "mdi:sofa", icon_position: "right" }).shadowRoot.innerHTML,
    /puck right[\s\S]*ha-icon icon="mdi:sofa"/,
  );
  assert.doesNotMatch(
    makeCard({ icon: "mdi:sofa", icon_position: "none" }).shadowRoot.innerHTML,
    /class="puck/,
  );
});

test("editor schema exposes every option with a label", () => {
  const schema = card.editorSchema();
  const names = schema.map((s) => s.name);
  for (const key of [
    "name", "temperature_entity", "humidity_entity", "dewpoint_entity",
    "feels_like_entity", "windspeed_entity", "feels_like_mode",
    "temp_display_unit", "decimals", "humidity_min", "humidity_max",
    "temperature_min", "temperature_max", "icon", "icon_position",
    "text_color", "stale_minutes", "show_axis_labels", "animations",
  ]) {
    assert.ok(names.includes(key), key);
    assert.ok(card.EDITOR_LABELS[key], `label ${key}`);
  }
});

test("unavailable humidity still shows temperature, no dot", () => {
  const card = makeCard({}, {
    "sensor.hum": {
      entity_id: "sensor.hum", state: "unavailable",
      attributes: { unit_of_measurement: "%" },
    },
  });
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /22\.0°C/);
  assert.doesNotMatch(html, /class="dot/);
});
