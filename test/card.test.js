const test = require("node:test");
const assert = require("node:assert/strict");
const card = require("../comfort-dot-card.js");

test("dew point: 22C / 50% is about 11.1C", () => {
  assert.equal(card.dewPointC(22, 50), 11.1);
});

test("dew point: saturated air dew point equals temperature", () => {
  assert.ok(Math.abs(card.dewPointC(20, 100) - 20) < 0.15);
});

test("dew point: invalid humidity gives null", () => {
  assert.equal(card.dewPointC(22, 0), null);
  assert.equal(card.dewPointC(NaN, 50), null);
  assert.equal(card.dewPointC(22, NaN), null);
});

test("feels like: 22C / 50% indoor", () => {
  // vapour = 0.5*6.105*exp(17.27*22/259.7) = 13.2; AT = 22+0.348*13.2-4.25
  assert.equal(card.apparentTempC(22, 50), 22.3);
});

test("feels like: hot humid feels hotter than air", () => {
  assert.ok(card.apparentTempC(32, 80) > 32);
});

test("dewpoint comfort bands", () => {
  assert.equal(card.dewpointComfort(4.9).text, "Very Dry");
  assert.equal(card.dewpointComfort(5).text, "Dry");
  assert.equal(card.dewpointComfort(10).text, "Dry");
  assert.equal(card.dewpointComfort(11.1).text, "Pleasant");
  assert.equal(card.dewpointComfort(14).text, "Comfortable");
  assert.equal(card.dewpointComfort(17).text, "Sticky Humid");
  assert.equal(card.dewpointComfort(20).text, "Muggy");
  assert.equal(card.dewpointComfort(22.5).text, "Sweltering");
  assert.equal(card.dewpointComfort(26).text, "Stifling");
  assert.equal(card.dewpointComfort(null).text, "Unknown");
});

test("dewpoint comfort colours match original macro", () => {
  assert.equal(card.dewpointComfort(0).color, "deepskyblue");
  assert.equal(card.dewpointComfort(11).color, "limegreen");
  assert.equal(card.dewpointComfort(14).color, "yellowgreen");
  assert.equal(card.dewpointComfort(30).color, "crimson");
});

test("temperature comfort bands, gaps closed", () => {
  assert.equal(card.temperatureComfort(2.9).text, "FROSTY");
  assert.equal(card.temperatureComfort(3).text, "COLD");
  assert.equal(card.temperatureComfort(3.05).text, "COLD");
  assert.equal(card.temperatureComfort(7).text, "CHILLY");
  assert.equal(card.temperatureComfort(12).text, "COOL");
  assert.equal(card.temperatureComfort(17).text, "MILD");
  assert.equal(card.temperatureComfort(22).text, "PERFECT");
  assert.equal(card.temperatureComfort(26).text, "WARM");
  assert.equal(card.temperatureComfort(30).text, "HOT");
  assert.equal(card.temperatureComfort(36).text, "BOILING");
  assert.equal(card.temperatureComfort(NaN).text, "N/A");
});

test("humidity comfort bands", () => {
  assert.equal(card.humidityComfort(39).text, "DRY");
  assert.equal(card.humidityComfort(40).text, "COMFY");
  assert.equal(card.humidityComfort(60).text, "COMFY");
  assert.equal(card.humidityComfort(61).text, "HUMID");
  assert.equal(card.humidityComfort(null).text, "N/A");
});

test("inner circle colours", () => {
  assert.equal(card.innerCircleColors(22, 50).centre, "black");
  assert.equal(card.innerCircleColors(22, 70).centre, "hotpink");
  assert.equal(card.innerCircleColors(22, 30).centre, "hotpink");
  assert.equal(card.innerCircleColors(30, 50).edge, "rgba(255, 69, 0, 0.8)");
  assert.equal(card.innerCircleColors(10, 50).edge, "rgba(0, 102, 255, 0.8)");
  assert.equal(card.innerCircleColors(22, 50).edge, "dimgray");
});

test("dot position: comfortable room is centred", () => {
  assert.deepEqual(card.dotPosition(22, 50), { x: 50, yFromBottom: 50 });
});

test("dot position: dry cold goes bottom-left, humid warm top-right", () => {
  const a = card.dotPosition(16, 30);
  assert.ok(a.x < 50 && a.yFromBottom < 50);
  const b = card.dotPosition(28, 70);
  assert.ok(b.x > 50 && b.yFromBottom > 50);
});

test("dot position clamps at extremes, stays inside ring", () => {
  for (const [t, h] of [[-10, 0], [45, 100], [27, 78], [4, 85]]) {
    const p = card.dotPosition(t, h);
    const dist = Math.hypot(p.x - 50, p.yFromBottom - 50);
    assert.ok(dist <= 46.1, `${t}/${h} dist ${dist}`);
    assert.ok(p.x >= 0 && p.x <= 100 && p.yFromBottom >= 0 && p.yFromBottom <= 100);
  }
});

test("outside limits alert", () => {
  assert.equal(card.outsideLimits(22, 50), false);
  assert.equal(card.outsideLimits(22, 65), true);
  assert.equal(card.outsideLimits(22, 35), true);
  assert.equal(card.outsideLimits(17, 50), true);
  assert.equal(card.outsideLimits(27, 50), true);
  assert.equal(card.outsideLimits(NaN, 50), false);
});

test("fahrenheit conversion round trip", () => {
  assert.equal(card.toCelsius(32, "°F"), 0);
  assert.equal(card.toCelsius(212, "°F"), 100);
  assert.equal(card.fromCelsius(0, "°F"), 32);
  assert.equal(card.fromCelsius(22, "°C"), 22);
  assert.equal(card.toCelsius(22, "°C"), 22);
});

test("numeric state parsing handles unavailable/unknown/garbage", () => {
  assert.equal(card.numericState({ state: "22.5" }), 22.5);
  assert.equal(card.numericState({ state: "unavailable" }), null);
  assert.equal(card.numericState({ state: "unknown" }), null);
  assert.equal(card.numericState({ state: "banana" }), null);
  assert.equal(card.numericState(undefined), null);
});
