// Render test with a minimal DOM shim: checks the card produces the
// right words/values/dot for mock hass data. Real layout in a browser
// is covered by preview/preview.html (not run in node).
global.HTMLElement = class {
  attachShadow() {
    this.shadowRoot = { innerHTML: "" };
    return this.shadowRoot;
  }
};

const test = require("node:test");
const assert = require("node:assert/strict");
const { ComfortDotCard } = require("../comfort-dot-card.js");

function render(temp, hum, unit = "°C", extra = {}) {
  const card = new ComfortDotCard();
  card.setConfig({
    name: "Living Room",
    temperature_entity: "sensor.temp",
    humidity_entity: "sensor.hum",
    ...extra.config,
  });
  card.hass = {
    config: { unit_system: { temperature: unit } },
    states: {
      "sensor.temp": {
        entity_id: "sensor.temp",
        state: String(temp),
        attributes: { unit_of_measurement: unit, device_class: "temperature" },
      },
      "sensor.hum": {
        entity_id: "sensor.hum",
        state: String(hum),
        attributes: { unit_of_measurement: "%", device_class: "humidity" },
      },
      ...(extra.states || {}),
    },
  };
  return card.shadowRoot.innerHTML;
}

test("comfortable room renders Pleasant, centred dot, no alert", () => {
  const html = render(22, 50);
  assert.match(html, /Living Room/);
  assert.match(html, /Pleasant/);
  assert.match(html, /11\.1°C/); // dew point
  assert.match(html, /22\.3°C/); // feels like
  assert.match(html, /PERFECT/);
  assert.match(html, /COMFY/);
  assert.match(html, /left: 50%; bottom: 50%/);
  assert.doesNotMatch(html, /dot alert/);
  for (const label of ["Warm", "Cold", "Dry", "Humid"]) {
    assert.match(html, new RegExp(label));
  }
});

test("warm humid room renders Muggy/Sticky, alert dot", () => {
  const html = render(27, 78);
  assert.match(html, /dot alert/);
  assert.match(html, /WARM/);
  assert.match(html, /HUMID/);
});

test("unavailable sensors render dashes, no dot, no crash", () => {
  const html = render("unavailable", "unavailable");
  assert.match(html, /Unavailable/);
  assert.doesNotMatch(html, /class="dot/);
});

test("fahrenheit sensor is converted for bands, shown in F", () => {
  const html = render(73.4, 45, "°F");
  assert.match(html, /73\.4°F/);
  assert.match(html, /PERFECT/); // 23C
});

test("optional dewpoint entity overrides calculation", () => {
  const html = render(22, 50, "°C", {
    config: { dewpoint_entity: "sensor.dew" },
    states: {
      "sensor.dew": {
        entity_id: "sensor.dew",
        state: "17.0",
        attributes: { unit_of_measurement: "°C" },
      },
    },
  });
  assert.match(html, /17\.0°C/);
  assert.match(html, /Sticky Humid/);
});

test("missing entities shows setup prompt", () => {
  const card = new ComfortDotCard();
  card.setConfig({ name: "X" });
  assert.match(card.shadowRoot.innerHTML, /pick a temperature sensor/);
});

test("stub config finds temperature and humidity sensors", () => {
  const stub = ComfortDotCard.getStubConfig({
    states: {
      "sensor.a": { entity_id: "sensor.a", attributes: { device_class: "temperature" } },
      "sensor.b": { entity_id: "sensor.b", attributes: { device_class: "humidity" } },
    },
  });
  assert.equal(stub.temperature_entity, "sensor.a");
  assert.equal(stub.humidity_entity, "sensor.b");
});
