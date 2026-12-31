/*
 * Comfort Dot Card for Home Assistant — local redo v0.3.1
 *
 * Clean re-implementation of the Simple Air Comfort design by
 * Chykan (MankiniChykan), originally shared as YAML + Jinja macros:
 * https://community.home-assistant.io/t/simple-air-comfort-card/670656
 *
 * NOTE: MankiniChykan ships his own card of this design as
 * github.com/MankiniChykan/simple-air-comfort-card, type
 * custom:simple-air-comfort-card. This card uses a distinct name
 * and type (Comfort Dot Card, custom:comfort-dot-card) so the two
 * do not collide. No code was copied from his repo.
 *
 * No licence has been chosen for this card yet.
 */

const CDC_VERSION = "0.3.1";

const DESIGNS = ["classic", "compact", "minimal", "bars",
  "gauge", "tiles", "circle-big", "row"];

const DEFAULTS = {
  name: "Living Room",
  feels_like_mode: "bom",
  temp_display_unit: "auto",
  decimals: 1,
  humidity_min: 40,
  humidity_max: 60,
  temperature_min: 20.5,
  temperature_max: 23.5,
  icon: "",
  icon_position: "left",
  show_axis_labels: true,
  animations: true,
  stale_minutes: 0,
  text_color: "",
  default_wind_speed: 0,
  design: "classic",
  show_title: true,
  show_dewpoint: true,
  show_feels_like: true,
  show_temperature: true,
  show_humidity: true,
  show_comfort_words: true,
  background_color: "",
  ring_color: "",
  inner_circle_color: "",
  dot_color: "",
  comfort_color: "",
  alert_color: "",
  ring_size: 52,
  dot_size: 9,
  font_scale: 1,
  ring_thickness: 2.5,
  corner_radius: 12,
  transparent_background: false,
};

/* ------------------------------------------------------------------ */
/* Pure calculations (also exported for the node tests)                */
/* ------------------------------------------------------------------ */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value, decimals = 1) {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function round1(value) {
  return roundTo(value, 1);
}

/** Dew point in °C. Arden Buck constants, same method as the macro. */
function dewPointC(tempC, humidity) {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidity) || humidity <= 0) {
    return null;
  }
  const b = 18.678;
  const c = 257.14;
  const d = 234.5;
  const gamma =
    Math.log(clamp(humidity, 0.1, 100) / 100) +
    ((b - tempC / d) * tempC) / (c + tempC);
  return round1((c * gamma) / (b - gamma));
}

function vapourPressureHpa(tempC, humidity) {
  return (
    (clamp(humidity, 0, 100) / 100) *
    6.105 *
    Math.exp((17.27 * tempC) / (237.7 + tempC))
  );
}

/** Australian apparent temperature ("feels like") in °C. */
function apparentTempC(tempC, humidity, windMs = 0) {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidity)) return null;
  const vapour = vapourPressureHpa(tempC, humidity);
  return round1(tempC + 0.348 * vapour - 0.7 * windMs - 4.25);
}

function windChillC(tempC, windMs = 0) {
  if (!Number.isFinite(tempC)) return null;
  const kmh = Math.max(0, windMs) * 3.6;
  if (tempC > 10 || kmh <= 4.8) return round1(tempC);
  const v = kmh ** 0.16;
  return round1(13.12 + 0.6215 * tempC - 11.37 * v + 0.3965 * tempC * v);
}

function heatIndexC(tempC, humidity) {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidity)) return null;
  const t = (tempC * 9) / 5 + 32;
  const r = clamp(humidity, 0, 100);
  if (t < 80) return round1(tempC);
  const hi =
    -42.379 +
    2.04901523 * t +
    10.14333127 * r -
    0.22475541 * t * r -
    0.00683783 * t * t -
    0.05481717 * r * r +
    0.00122874 * t * t * r +
    0.00085282 * t * r * r -
    0.00000199 * t * t * r * r;
  return round1(((hi - 32) * 5) / 9);
}

function humidexC(tempC, humidity) {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidity)) return null;
  return round1(tempC + 0.5555 * (vapourPressureHpa(tempC, humidity) - 10));
}

/** Feels-like in °C for the chosen mode. Unknown modes fall back to BoM. */
function feelsLikeC(mode, tempC, humidity, windMs = 0) {
  switch (mode) {
    case "wind_chill":
      return windChillC(tempC, windMs);
    case "heat_index":
      return heatIndexC(tempC, humidity);
    case "humidex":
      return humidexC(tempC, humidity);
    case "bom":
    default:
      return apparentTempC(tempC, humidity, windMs);
  }
}

/** Wind speed to m/s from common HA units. Unitless is treated as m/s. */
function windToMs(value, unit) {
  if (!Number.isFinite(value)) return null;
  const u = String(unit || "m/s").toLowerCase();
  if (u.includes("km/h") || u === "kmh") return value / 3.6;
  if (u.includes("mph") || u.includes("mi/h")) return value * 0.44704;
  if (u.includes("kn") || u.includes("knot")) return value * 0.514444;
  return value;
}

/* Comfort bands and colours follow the original macro. Small gaps in
 * the macro bands are closed so every value lands in exactly one. */

function dewpointComfort(dewpointCValue) {
  if (!Number.isFinite(dewpointCValue)) return { text: "Unknown", color: "dimgray" };
  const bands = [
    [5, "Very Dry", "deepskyblue"],
    [10.1, "Dry", "mediumaquamarine"],
    [12.8, "Pleasant", "limegreen"],
    [15.5, "Comfortable", "yellowgreen"],
    [18.4, "Sticky Humid", "yellow"],
    [21.2, "Muggy", "gold"],
    [24, "Sweltering", "orange"],
    [Infinity, "Stifling", "crimson"],
  ];
  for (const [limit, text, color] of bands) {
    if (dewpointCValue < limit) return { text, color };
  }
  return { text: "Stifling", color: "crimson" };
}

function temperatureComfort(tempC) {
  if (!Number.isFinite(tempC)) return { text: "N/A", color: "dimgray" };
  const bands = [
    [3, "FROSTY", "mediumblue"],
    [5, "COLD", "dodgerblue"],
    [9, "CHILLY", "deepskyblue"],
    [14, "COOL", "mediumaquamarine"],
    [20.5, "MILD", "seagreen"],
    [23.5, "PERFECT", "limegreen"],
    [28, "WARM", "gold"],
    [35, "HOT", "orange"],
    [Infinity, "BOILING", "crimson"],
  ];
  for (const [limit, text, color] of bands) {
    if (tempC < limit) return { text, color };
  }
  return { text: "BOILING", color: "crimson" };
}

function humidityComfort(humidity, min = 40, max = 60) {
  if (!Number.isFinite(humidity)) return { text: "N/A" };
  if (humidity < min) return { text: "DRY" };
  if (humidity <= max) return { text: "COMFY" };
  return { text: "HUMID" };
}

function innerCircleColors(tempC, humidity, limits = {}) {
  const hMin = limits.humidity_min ?? DEFAULTS.humidity_min;
  const hMax = limits.humidity_max ?? DEFAULTS.humidity_max;
  const centre = !Number.isFinite(humidity)
    ? "dimgray"
    : humidity < hMin || humidity > hMax
      ? "hotpink"
      : "black";
  const edge = !Number.isFinite(tempC)
    ? "dimgray"
    : tempC > 26.5
      ? "rgba(255, 69, 0, 0.8)"
      : tempC > 19
        ? "dimgray"
        : "rgba(0, 102, 255, 0.8)";
  return { centre, edge };
}

/** Dot position in the ring box (%). Calibrated so the comfort
 *  limits land on the inner circle: humidity_min/max map to its left/
 *  right edges, temperature_min/max to its bottom/top edges. The dot
 *  is then clamped inside the ring at extremes. */
function dotPosition(tempC, humidity, limits = {}) {
  const hMin = limits.humidity_min ?? DEFAULTS.humidity_min;
  const hMax = limits.humidity_max ?? DEFAULTS.humidity_max;
  const tMin = limits.temperature_min ?? DEFAULTS.temperature_min;
  const tMax = limits.temperature_max ?? DEFAULTS.temperature_max;
  const innerHalf = 23.5; // inner circle is 47% of the ring box
  const map = (value, lo, hi) => {
    const mid = (lo + hi) / 2;
    const span = Math.max(hi - lo, 0.1);
    return 50 + ((value - mid) / span) * innerHalf * 2;
  };
  let x = clamp(map(humidity, hMin, hMax), 0, 100);
  let yFromBottom = clamp(map(tempC, tMin, tMax), 0, 100);
  const dx = x - 50;
  const dy = yFromBottom - 50;
  const dist = Math.hypot(dx, dy);
  const maxDist = 46;
  if (dist > maxDist) {
    x = 50 + (dx / dist) * maxDist;
    yFromBottom = 50 + (dy / dist) * maxDist;
  }
  return { x: round1(x), yFromBottom: round1(yFromBottom) };
}

function outsideLimits(tempC, humidity, limits = {}) {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidity)) return false;
  const hMin = limits.humidity_min ?? DEFAULTS.humidity_min;
  const hMax = limits.humidity_max ?? DEFAULTS.humidity_max;
  const tMin = limits.temperature_min ?? DEFAULTS.temperature_min;
  const tMax = limits.temperature_max ?? DEFAULTS.temperature_max;
  return humidity < hMin || humidity > hMax || tempC < tMin || tempC > tMax;
}

function toCelsius(value, unit) {
  if (!Number.isFinite(value)) return null;
  if (unit && unit.includes("F")) return ((value - 32) * 5) / 9;
  return value;
}

function fromCelsius(valueC, unit, decimals = 1) {
  if (!Number.isFinite(valueC)) return null;
  if (unit && unit.includes("F")) return roundTo((valueC * 9) / 5 + 32, decimals);
  return roundTo(valueC, decimals);
}

function numericState(stateObj) {
  if (!stateObj) return null;
  const raw = stateObj.state;
  if (raw === "unknown" || raw === "unavailable" || raw === "" || raw == null) {
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Marker position (%) on a bar, clamped inside the bar. */
function barPosition(value, scaleMin, scaleMax) {
  if (!Number.isFinite(value) || !(scaleMax > scaleMin)) return null;
  return round1(clamp(((value - scaleMin) / (scaleMax - scaleMin)) * 100, 0, 100));
}

/** Comfort-zone segment on a bar: {left, width} in %. */
function barZone(zoneMin, zoneMax, scaleMin, scaleMax) {
  const left = barPosition(zoneMin, scaleMin, scaleMax);
  const right = barPosition(zoneMax, scaleMin, scaleMax);
  if (left == null || right == null) return { left: 0, width: 0 };
  return { left, width: round1(Math.max(0, right - left)) };
}

/** Only plain CSS colours pass (hex, rgb/hsl, named). Anything else
 *  becomes "" = theme/default, so a colour option can never inject
 *  extra CSS. HA colour-picker arrays [r,g,b] become rgb(). */
function safeColor(value) {
  if (Array.isArray(value) && value.length >= 3) {
    const [r, g, b] = value.map((n) => clamp(Math.round(Number(n) || 0), 0, 255));
    return `rgb(${r}, ${g}, ${b})`;
  }
  const s = String(value || "").trim();
  if (!s) return "";
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  if (/^[a-z]+$/i.test(s)) return s.toLowerCase();
  if (/^(rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\)$/i.test(s)) return s;
  return "";
}

/** Accept our keys and MankiniChykan-card keys (temperature/humidity/
 *  windspeed/feels_like) so a config can move across. Clamp numbers. */
function normalizeConfig(config = {}) {
  const cfg = { ...DEFAULTS, ...config };
  cfg.temperature_entity = config.temperature_entity || config.temperature || "";
  cfg.humidity_entity = config.humidity_entity || config.humidity || "";
  cfg.windspeed_entity = config.windspeed_entity || config.windspeed || "";
  cfg.dewpoint_entity = config.dewpoint_entity || "";
  cfg.feels_like_entity = config.feels_like_entity || "";
  if (config.feels_like && !config.feels_like_mode) {
    cfg.feels_like_mode = config.feels_like;
  }
  if (!["bom", "wind_chill", "heat_index", "humidex"].includes(cfg.feels_like_mode)) {
    cfg.feels_like_mode = "bom";
  }
  if (!["auto", "c", "f"].includes(cfg.temp_display_unit)) {
    cfg.temp_display_unit = "auto";
  }
  if (!["left", "right", "bottom", "none"].includes(cfg.icon_position)) {
    cfg.icon_position = "left";
  }
  cfg.decimals = clamp(Math.round(Number(cfg.decimals) || 0), 0, 2);
  for (const key of ["humidity_min", "humidity_max"]) {
    cfg[key] = clamp(Number(cfg[key]), 0, 100);
    if (!Number.isFinite(cfg[key])) cfg[key] = DEFAULTS[key];
  }
  if (cfg.humidity_max <= cfg.humidity_min) {
    cfg.humidity_min = DEFAULTS.humidity_min;
    cfg.humidity_max = DEFAULTS.humidity_max;
  }
  for (const key of ["temperature_min", "temperature_max"]) {
    cfg[key] = clamp(Number(cfg[key]), -20, 50);
    if (!Number.isFinite(cfg[key])) cfg[key] = DEFAULTS[key];
  }
  if (cfg.temperature_max <= cfg.temperature_min) {
    cfg.temperature_min = DEFAULTS.temperature_min;
    cfg.temperature_max = DEFAULTS.temperature_max;
  }
  cfg.stale_minutes = clamp(Number(cfg.stale_minutes) || 0, 0, 10080);
  cfg.default_wind_speed = clamp(Number(cfg.default_wind_speed) || 0, 0, 60);
  cfg.show_axis_labels = cfg.show_axis_labels !== false;
  cfg.animations = cfg.animations !== false;
  if (!DESIGNS.includes(cfg.design)) cfg.design = "classic";
  for (const key of [
    "show_title", "show_dewpoint", "show_feels_like",
    "show_temperature", "show_humidity", "show_comfort_words",
  ]) {
    cfg[key] = cfg[key] !== false;
  }
  for (const key of [
    "text_color", "background_color", "ring_color",
    "inner_circle_color", "dot_color", "comfort_color", "alert_color",
  ]) {
    cfg[key] = safeColor(cfg[key]);
  }
  const size = (key, min, max) => {
    const n = Number(cfg[key]);
    cfg[key] = Number.isFinite(n) ? clamp(n, min, max) : DEFAULTS[key];
  };
  size("ring_size", 30, 80);
  size("dot_size", 4, 20);
  size("font_scale", 0.7, 1.5);
  size("ring_thickness", 0, 10);
  size("corner_radius", 0, 40);
  cfg.transparent_background = cfg.transparent_background === true;
  return cfg;
}

/** Text/label colours that stay readable on light and dark themes.
 *  The tinted background is kept translucent so these hold up. */
function themePalette(dark) {
  return dark
    ? {
        text: "#ffffff",
        muted: "#cfd8dc",
        axis: "#b0bec5",
        ringBorder: "rgba(255,255,255,0.9)",
        dot: "#ffffff",
        cardBase: "#1c1f24",
      }
    : {
        text: "#102027",
        muted: "#37474f",
        axis: "#455a64",
        ringBorder: "rgba(16,32,39,0.75)",
        dot: "#102027",
        cardBase: "#ffffff",
      };
}

/** Minutes since an entity last changed, or null. */
function staleMinutes(stateObj, nowMs = Date.now()) {
  const changed = stateObj?.last_changed || stateObj?.last_updated;
  if (!changed) return null;
  const then = Date.parse(changed);
  if (!Number.isFinite(then)) return null;
  return Math.max(0, Math.floor((nowMs - then) / 60000));
}

function isStale(stateObj, limitMinutes, nowMs = Date.now()) {
  if (!limitMinutes) return false;
  const age = staleMinutes(stateObj, nowMs);
  return age != null && age >= limitMinutes;
}

/** Signature of everything the render depends on. Equal signature =
 *  skip redraw, so unrelated HA state changes cost nothing. */
function renderSignature(cfg, hass) {
  const ids = [
    cfg.temperature_entity,
    cfg.humidity_entity,
    cfg.dewpoint_entity,
    cfg.feels_like_entity,
    cfg.windspeed_entity,
  ].filter(Boolean);
  const parts = ids.map((id) => {
    const s = hass?.states?.[id];
    return s
      ? `${id}=${s.state}|${s.attributes?.unit_of_measurement || ""}|${s.last_changed || ""}`
      : `${id}=missing`;
  });
  return JSON.stringify({
    cfg,
    parts,
    dark: hass?.themes?.darkMode ?? null,
    unit: hass?.config?.unit_system?.temperature || "",
  });
}

function ariaSummary({ name, comfortText, tempText, humText, dewText, feelsText, alert }) {
  return (
    `${name || "Room"} air comfort: ${comfortText}. ` +
    `Temperature ${tempText}, humidity ${humText}, ` +
    `dew point ${dewText}, feels like ${feelsText}.` +
    (alert ? " Outside the comfort limits." : "")
  );
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

const CDC_CSS = `
  :host { display: block; }
  ha-card {
    overflow: hidden;
    border-radius: var(--cdc-corner-radius, var(--ha-card-border-radius, 12px));
    color: var(--cdc-text, var(--primary-text-color, #fff));
  }
  .wrap {
    position: relative;
    aspect-ratio: 1 / 1;
    min-height: 260px;
    padding: 4% 5%;
    box-sizing: border-box;
    container-type: inline-size;
    font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif);
  }
  .title {
    text-align: center;
    color: var(--cdc-muted);
    font-size: calc(clamp(15px, 5.2cqw, 22px) * var(--cdc-font-scale, 1));
    line-height: 1.2;
  }
  .comfort {
    text-align: center;
    font-weight: 700;
    font-size: calc(clamp(17px, 6.4cqw, 27px) * var(--cdc-font-scale, 1));
    line-height: 1.25;
    margin-top: 1%;
  }
  .stale {
    text-align: center;
    color: var(--cdc-muted);
    font-size: calc(clamp(11px, 3.6cqw, 14px) * var(--cdc-font-scale, 1));
  }
  button.corner, button.ringbtn {
    font: inherit;
    color: inherit;
    background: none;
    border: none;
    padding: 2px;
    cursor: pointer;
    border-radius: 8px;
  }
  button.corner:focus-visible, button.ringbtn:focus-visible {
    outline: 3px solid var(--primary-color, #03a9f4);
    outline-offset: 2px;
  }
  .corner {
    position: absolute;
    width: 30%;
    text-align: center;
    z-index: 3;
  }
  .corner .label {
    font-size: calc(clamp(10px, 3.4cqw, 14px) * var(--cdc-font-scale, 1));
    color: var(--cdc-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .corner .value {
    font-size: calc(clamp(16px, 6cqw, 26px) * var(--cdc-font-scale, 1));
    line-height: 1.2;
    white-space: nowrap;
  }
  .corner .word {
    font-size: calc(clamp(12px, 4.4cqw, 18px) * var(--cdc-font-scale, 1));
    font-weight: 600;
  }
  .tl { left: 2%; top: 17%; }
  .tr { right: 2%; top: 17%; }
  .bl { left: 2%; bottom: 4%; }
  .br { right: 2%; bottom: 4%; }
  .ringbox {
    position: absolute;
    left: 50%;
    top: 54%;
    width: var(--cdc-ring-size, 52%);
    aspect-ratio: 1 / 1;
    transform: translate(-50%, -50%);
  }
  button.ringbtn { position: absolute; inset: 0; width: 100%; height: 100%; }
  .ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: var(--cdc-ring-thickness, 2.5px) solid var(--cdc-ring-border);
    box-sizing: border-box;
  }
  .inner {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 47%;
    aspect-ratio: 1 / 1;
    transform: translate(-50%, -50%);
    border-radius: 50%;
  }
  .dot {
    position: absolute;
    width: var(--cdc-dot-size, 9%);
    aspect-ratio: 1 / 1;
    border-radius: 50%;
    background: var(--cdc-dot);
    box-shadow: 0 0 6px rgba(0, 0, 0, 0.55);
    transform: translate(-50%, 50%);
    transition: left 0.8s ease-in-out, bottom 0.8s ease-in-out;
    z-index: 2;
  }
  .dot.alert::before {
    content: "";
    position: absolute;
    left: 50%;
    top: 50%;
    width: 320%;
    aspect-ratio: 1 / 1;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: radial-gradient(circle,
      rgba(255, 0, 0, 0.8) 20%, rgba(255, 0, 0, 0) 100%);
    background: radial-gradient(circle,
      color-mix(in srgb, var(--cdc-alert, #ff0000) 80%, transparent) 20%,
      color-mix(in srgb, var(--cdc-alert, #ff0000) 30%, transparent) 50%,
      color-mix(in srgb, var(--cdc-alert, #ff0000) 10%, transparent) 70%,
      transparent 100%);
    animation: cdc-blink 1s infinite alternate;
    z-index: -1;
  }
  @keyframes cdc-blink {
    from { opacity: 1; }
    to { opacity: 0.3; }
  }
  .axis {
    position: absolute;
    color: var(--cdc-axis);
    font-size: calc(clamp(11px, 4cqw, 16px) * var(--cdc-font-scale, 1));
    z-index: 1;
  }
  .axis.glow { color: #ff5722; font-weight: 700; text-shadow: 0 0 8px rgba(255,87,34,0.8); }
  .axis.warm { left: 50%; top: -9%; transform: translateX(-50%); }
  .axis.cold { left: 50%; bottom: -9%; transform: translateX(-50%); }
  .axis.dry {
    left: -17%; top: 50%;
    transform: translate(-50%, -50%) rotate(180deg);
    writing-mode: vertical-rl;
  }
  .axis.humid {
    right: -17%; top: 50%;
    transform: translate(50%, -50%);
    writing-mode: vertical-rl;
  }
  .puck {
    position: absolute;
    width: 14%;
    aspect-ratio: 1 / 1;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2;
    color: var(--cdc-text);
  }
  .puck ha-icon { --mdc-icon-size: 55%; }
  .puck.left { left: 3%; top: 42%; }
  .puck.right { right: 3%; top: 42%; }
  .puck.bottom { left: 50%; bottom: 15%; transform: translateX(-50%); }
  .setup { padding: 24px; text-align: center; font-size: 16px; }
  /* compact / minimal / bars designs */
  .wrap.design-compact, .wrap.design-minimal, .wrap.design-bars,
  .wrap.design-gauge, .wrap.design-tiles, .wrap.design-circle-big,
  .wrap.design-row {
    aspect-ratio: auto;
    min-height: 0;
  }
  .compact-main {
    display: flex;
    align-items: center;
    gap: 4%;
    margin-top: 2%;
  }
  .compact-ring {
    position: relative;
    flex: 0 0 calc(var(--cdc-ring-size, 52%) * 0.84);
    max-width: 56%;
    aspect-ratio: 1 / 1;
    margin: 6% 7% 6% 8%;
  }
  .design-compact .axis.dry { left: -13%; }
  .design-compact .axis.humid { right: -13%; }
  .readings {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  button.reading {
    font: inherit;
    color: inherit;
    background: none;
    border: none;
    padding: 2px 4px;
    cursor: pointer;
    border-radius: 8px;
    text-align: left;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 4px 8px;
    flex-wrap: wrap;
  }
  button.reading:focus-visible, button.barhead:focus-visible {
    outline: 3px solid var(--primary-color, #03a9f4);
    outline-offset: 2px;
  }
  .reading .label {
    font-size: calc(clamp(10px, 3.4cqw, 14px) * var(--cdc-font-scale, 1));
    color: var(--cdc-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .reading .value {
    font-size: calc(clamp(15px, 5.4cqw, 23px) * var(--cdc-font-scale, 1));
    white-space: nowrap;
  }
  .reading .word {
    font-size: calc(clamp(11px, 3.8cqw, 15px) * var(--cdc-font-scale, 1));
    font-weight: 600;
    color: var(--cdc-muted);
  }
  .minimal-main {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .minimal-ring {
    position: relative;
    width: calc(var(--cdc-ring-size, 52%) * 0.78);
    max-width: 70%;
    aspect-ratio: 1 / 1;
    margin: 2% 0;
  }
  .minimal-values {
    display: flex;
    gap: 18px;
    justify-content: center;
    flex-wrap: wrap;
  }
  .minimal-values .reading { text-align: center; }
  .bar-row { margin: 14px 2% 4px; }
  button.barhead {
    font: inherit;
    color: inherit;
    background: none;
    border: none;
    padding: 2px 4px;
    cursor: pointer;
    border-radius: 8px;
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    box-sizing: border-box;
  }
  .barhead .label {
    font-size: calc(clamp(10px, 3.4cqw, 14px) * var(--cdc-font-scale, 1));
    color: var(--cdc-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .barhead .value {
    font-size: calc(clamp(16px, 5.8cqw, 25px) * var(--cdc-font-scale, 1));
    white-space: nowrap;
  }
  .barhead .word {
    font-size: calc(clamp(11px, 3.8cqw, 15px) * var(--cdc-font-scale, 1));
    font-weight: 600;
    color: var(--cdc-muted);
  }
  .bartrack {
    position: relative;
    height: 16px;
    margin: 6px 4px 2px;
    border-radius: 8px;
    background: rgba(128, 128, 128, 0.28);
  }
  .barzone {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 8px;
    background: var(--cdc-comfort, limegreen);
    opacity: 0.55;
  }
  .barmarker {
    position: absolute;
    top: 50%;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--cdc-dot);
    border: 2px solid rgba(0, 0, 0, 0.45);
    box-sizing: border-box;
    transform: translate(-50%, -50%);
    transition: left 0.8s ease-in-out;
    z-index: 2;
  }
  .barmarker.alert {
    background: var(--cdc-alert, #ff0000);
    animation: cdc-blink 1s infinite alternate;
  }
  .bars-extra {
    display: flex;
    gap: 18px;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: 10px;
  }
  .no-anim .barmarker { transition: none; }
  .no-anim .barmarker.alert { animation: none; }
  /* gauge / tiles / circle-big / row designs */
  .gauge-box { display: flex; justify-content: center; margin-top: 2%; }
  button.gaugebtn {
    font: inherit; color: inherit; background: none; border: none;
    padding: 2px; cursor: pointer; border-radius: 8px;
    width: min(88%, 420px); display: flex; flex-direction: column;
    align-items: center;
  }
  button.gaugebtn:focus-visible, button.tile:focus-visible {
    outline: 3px solid var(--primary-color, #03a9f4); outline-offset: 2px;
  }
  .gauge { width: 100%; height: auto; display: block; }
  .gauge-value {
    font-size: calc(clamp(20px, 7cqw, 30px) * var(--cdc-font-scale, 1));
    line-height: 1.1; margin-top: -12%;
  }
  .gauge-label {
    font-size: calc(clamp(10px, 3.4cqw, 14px) * var(--cdc-font-scale, 1));
    color: var(--cdc-muted); text-transform: uppercase; letter-spacing: 0.04em;
  }
  .tiles {
    display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 4%;
  }
  button.tile {
    font: inherit; color: inherit; cursor: pointer; border-radius: 12px;
    border: 1px solid rgba(128,128,128,0.35);
    background: rgba(128,128,128,0.14);
    padding: 12px 8px; display: flex; flex-direction: column;
    align-items: center; gap: 2px; min-width: 0;
  }
  .tile .label {
    font-size: calc(clamp(10px, 3.4cqw, 14px) * var(--cdc-font-scale, 1));
    color: var(--cdc-muted); text-transform: uppercase; letter-spacing: 0.04em;
  }
  .tile .value {
    font-size: calc(clamp(18px, 6.4cqw, 28px) * var(--cdc-font-scale, 1));
    white-space: nowrap;
  }
  .tile .word {
    font-size: calc(clamp(11px, 3.8cqw, 15px) * var(--cdc-font-scale, 1));
    font-weight: 600; color: var(--cdc-muted);
  }
  .big-ring {
    position: relative;
    width: min(76%, calc(var(--cdc-ring-size, 52%) * 1.45));
    aspect-ratio: 1 / 1;
    margin: 9% auto 8%;
  }
  .design-circle-big .axis.dry { left: -11%; }
  .design-circle-big .axis.humid { right: -11%; }
  .design-circle-big .axis.warm { top: -7%; }
  .design-circle-big .axis.cold { bottom: -7%; }
  .big-centre {
    position: absolute; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 4px;
    pointer-events: none; text-align: center; padding: 18%;
    box-sizing: border-box; z-index: 3;
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.65);
  }
  .big-comfort {
    font-weight: 700;
    font-size: calc(clamp(20px, 7.5cqw, 34px) * var(--cdc-font-scale, 1));
    line-height: 1.15;
  }
  .big-values {
    display: flex; gap: 14px; flex-wrap: wrap; justify-content: center;
    font-size: calc(clamp(16px, 5.8cqw, 25px) * var(--cdc-font-scale, 1));
  }
  .row-main {
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  }
  .row-ring {
    position: relative; flex: 0 0 72px; width: 72px; aspect-ratio: 1 / 1;
  }
  .row-ring .axis { display: none; }
  .row-text { flex: 1 1 110px; min-width: 100px; }
  .row-title {
    color: var(--cdc-muted);
    font-size: calc(clamp(12px, 4cqw, 16px) * var(--cdc-font-scale, 1));
  }
  .row-comfort {
    font-weight: 700;
    font-size: calc(clamp(16px, 5.6cqw, 24px) * var(--cdc-font-scale, 1));
    line-height: 1.2;
  }
  .row-values {
    display: flex; gap: 6px 16px; flex-wrap: wrap; flex: 2 1 220px;
  }
  .row-values .reading { flex-direction: column; align-items: flex-start; gap: 0; }
  .no-anim .dot { transition: none; }
  .no-anim .dot.alert::before { animation: none; opacity: 0.85; }
  @media (prefers-reduced-motion: reduce) {
    .dot { transition: none; }
    .dot.alert::before { animation: none; opacity: 0.85; }
    .barmarker { transition: none; }
    .barmarker.alert { animation: none; }
  }
`;

const HTMLElementBase =
  typeof HTMLElement !== "undefined" ? HTMLElement : class {};

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);

class ComfortDotCard extends HTMLElementBase {
  setConfig(config) {
    this._config = normalizeConfig(config);
    this._lastSignature = null;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return { classic: 6, compact: 4, minimal: 3, bars: 4,
      gauge: 5, tiles: 5, "circle-big": 7, row: 2 }[
      this._config?.design
    ] || 6;
  }

  getGridOptions() {
    const rows = this.getCardSize();
    return { rows, columns: 6, min_rows: Math.min(rows, 3), min_columns: 4 };
  }

  static getConfigElement() {
    return document.createElement("comfort-dot-card-editor");
  }

  static getStubConfig(hass) {
    const states = hass ? Object.values(hass.states) : [];
    const find = (deviceClass) => {
      const matches = states.filter(
        (s) =>
          s.entity_id.startsWith("sensor.") &&
          s.attributes.device_class === deviceClass,
      );
      return (matches.find((s) => numericState(s) != null) || matches[0])
        ?.entity_id;
    };
    return {
      name: "Living Room",
      temperature_entity: find("temperature") || "",
      humidity_entity: find("humidity") || "",
    };
  }

  _entity(entityId) {
    return entityId && this._hass ? this._hass.states[entityId] : undefined;
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  _render() {
    if (!this._config) return;
    const signature = renderSignature(this._config, this._hass);
    if (signature === this._lastSignature && this.shadowRoot) return;
    this._lastSignature = signature;
    this._renderCount = (this._renderCount || 0) + 1;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });

    const cfg = this._config;
    const tempObj = this._entity(cfg.temperature_entity);
    const humObj = this._entity(cfg.humidity_entity);
    const dark = this._hass?.themes?.darkMode !== false;
    const palette = themePalette(dark);
    const textColor = cfg.text_color || palette.text;
    const styleVars =
      `--cdc-text:${textColor};--cdc-muted:${cfg.text_color || palette.muted};` +
      `--cdc-axis:${palette.axis};--cdc-ring-border:${palette.ringBorder};` +
      `--cdc-dot:${cfg.dot_color || palette.dot};` +
      `--cdc-alert:${cfg.alert_color || "#ff0000"};` +
      `--cdc-comfort:${cfg.comfort_color || "limegreen"};` +
      `--cdc-ring-size:${cfg.ring_size}%;--cdc-dot-size:${cfg.dot_size}%;` +
      `--cdc-font-scale:${cfg.font_scale};` +
      `--cdc-ring-thickness:${cfg.ring_thickness}px;` +
      `--cdc-corner-radius:${cfg.corner_radius}px;`;

    if (!cfg.temperature_entity || !cfg.humidity_entity) {
      this.shadowRoot.innerHTML = `
        <style>${CDC_CSS}</style>
        <ha-card style="${styleVars}"><div class="setup">
          Comfort Dot: pick a temperature sensor and a humidity
          sensor in the card editor.
        </div></ha-card>`;
      return;
    }

    const sensorUnit =
      tempObj?.attributes.unit_of_measurement ||
      this._hass?.config?.unit_system?.temperature ||
      "°C";
    const unit =
      cfg.temp_display_unit === "f"
        ? "°F"
        : cfg.temp_display_unit === "c"
          ? "°C"
          : sensorUnit;
    const tempRaw = numericState(tempObj);
    const humidity = numericState(humObj);
    const tempC = tempRaw == null ? null : toCelsius(tempRaw, sensorUnit);

    const windObj = this._entity(cfg.windspeed_entity);
    const windRaw = numericState(windObj);
    const windMs =
      windRaw != null
        ? windToMs(windRaw, windObj?.attributes.unit_of_measurement)
        : cfg.default_wind_speed;

    const dewObj = this._entity(cfg.dewpoint_entity);
    const dewRaw = numericState(dewObj);
    const dewC =
      dewRaw != null
        ? toCelsius(dewRaw, dewObj?.attributes.unit_of_measurement || sensorUnit)
        : tempC != null && humidity != null
          ? dewPointC(tempC, humidity)
          : null;

    const feelsObj = this._entity(cfg.feels_like_entity);
    const feelsRaw = numericState(feelsObj);
    const feelsC =
      feelsRaw != null
        ? toCelsius(feelsRaw, feelsObj?.attributes.unit_of_measurement || sensorUnit)
        : tempC != null && humidity != null
          ? feelsLikeC(cfg.feels_like_mode, tempC, humidity, windMs)
          : null;

    const dew = dewpointComfort(dewC);
    const tempWord = temperatureComfort(tempC);
    const humWord = humidityComfort(humidity, cfg.humidity_min, cfg.humidity_max);
    const inner = innerCircleColors(tempC, humidity, cfg);
    const dot =
      tempC != null && humidity != null ? dotPosition(tempC, humidity, cfg) : null;
    const alert =
      tempC != null && humidity != null && outsideLimits(tempC, humidity, cfg);
    const stale =
      isStale(tempObj, cfg.stale_minutes) || isStale(humObj, cfg.stale_minutes);

    const fmtTemp = (valueC) =>
      valueC == null
        ? "—"
        : `${fromCelsius(valueC, unit, cfg.decimals).toFixed(cfg.decimals)}${unit}`;
    const fmtHum =
      humidity == null ? "—" : `${roundTo(humidity, cfg.decimals).toFixed(cfg.decimals)}%`;
    const comfortText =
      dewC != null
        ? dew.text
        : [tempObj, humObj].some((o) => !o || o.state === "unavailable")
          ? "Unavailable"
          : "Unknown";
    const summary = ariaSummary({
      name: cfg.name,
      comfortText,
      tempText: fmtTemp(tempC),
      humText: fmtHum,
      dewText: fmtTemp(dewC),
      feelsText: fmtTemp(feelsC),
      alert,
    });

    const word = (w) => (cfg.show_comfort_words ? w : "");
    const corner = (cls, label, value, w, entityId) => `
      <button type="button" class="corner ${cls}" data-entity="${esc(entityId || "")}"
        aria-label="${esc(label)} ${esc(value)}${w ? `, ${esc(w)}` : ""}. Open history.">
        <div class="label">${esc(label)}</div>
        <div class="value">${esc(value)}</div>
        ${w ? `<div class="word">${esc(w)}</div>` : ""}
      </button>`;
    const reading = (label, value, w, entityId) => `
      <button type="button" class="reading" data-entity="${esc(entityId || "")}"
        aria-label="${esc(label)} ${esc(value)}${w ? `, ${esc(w)}` : ""}. Open history.">
        <span class="label">${esc(label)}</span>
        <span class="value">${esc(value)}</span>
        ${w ? `<span class="word">${esc(w)}</span>` : ""}
      </button>`;

    const axisGlow = {
      warm: tempC != null && tempC > cfg.temperature_max,
      cold: tempC != null && tempC < cfg.temperature_min,
      dry: humidity != null && humidity < cfg.humidity_min,
      humid: humidity != null && humidity > cfg.humidity_max,
    };
    const axis = (cls, label) =>
      cfg.show_axis_labels
        ? `<div class="axis ${cls}${axisGlow[cls] ? " glow" : ""}" aria-hidden="true">${label}</div>`
        : "";
    const axisLabels = axis("warm", "Warm") + axis("cold", "Cold") +
      axis("dry", "Dry") + axis("humid", "Humid");

    const puck =
      cfg.icon && cfg.icon_position !== "none"
        ? `<div class="puck ${cfg.icon_position}" aria-hidden="true"
             style="background: radial-gradient(circle, ${tempWord.color}, transparent 70%);">
             <ha-icon icon="${esc(cfg.icon)}"></ha-icon>
           </div>`
        : "";

    const ringBg = cfg.ring_color
      ? `radial-gradient(circle, ${cfg.ring_color}, 55%, rgba(100,100,100,0.15))`
      : `radial-gradient(circle, ${dew.color}, 55%, rgba(100,100,100,0.15), rgba(100,100,100,0.15))`;
    const innerBg = cfg.inner_circle_color
      ? `radial-gradient(circle, ${cfg.inner_circle_color} 0%, ${cfg.inner_circle_color} 70%)`
      : `radial-gradient(circle, ${inner.centre} 0%, black, ${inner.edge} 70%)`;
    const ringButton = `
            <button type="button" class="ringbtn" data-entity="${esc(cfg.temperature_entity)}"
              aria-label="${esc(summary)} Open temperature history.">
              <span class="ring" style="background: ${ringBg};"></span>
              <span class="inner" style="background: ${innerBg};"></span>
              ${dot ? `<span class="dot${alert ? " alert" : ""}"
                  style="left: ${dot.x}%; bottom: ${dot.yFromBottom}%;"></span>` : ""}
            </button>`;

    const header = `
          ${cfg.show_title ? `<div class="title">${esc(cfg.name || "")}</div>` : ""}
          ${cfg.show_comfort_words ? `<div class="comfort">${esc(comfortText)}</div>` : ""}
          ${stale ? `<div class="stale">Sensor data may be stale</div>` : ""}`;

    const dewReading = cfg.show_dewpoint
      ? reading("Dew point", fmtTemp(dewC), "", cfg.dewpoint_entity || cfg.temperature_entity) : "";
    const feelsReading = cfg.show_feels_like
      ? reading("Feels like", fmtTemp(feelsC), "", cfg.feels_like_entity || cfg.temperature_entity) : "";
    const tempReading = cfg.show_temperature
      ? reading("Temperature", fmtTemp(tempC), word(tempWord.text), cfg.temperature_entity) : "";
    const humReading = cfg.show_humidity
      ? reading("Humidity", fmtHum, word(humWord.text), cfg.humidity_entity) : "";
    const allReadings = dewReading + feelsReading + tempReading + humReading;

    const barRow = (label, value, w, entityId, pos, zone, isAlert) => `
          <div class="bar-row">
            <button type="button" class="barhead" data-entity="${esc(entityId)}"
              aria-label="${esc(label)} ${esc(value)}${w ? `, ${esc(w)}` : ""}. Open history.">
              <span class="label">${esc(label)}</span>
              ${w ? `<span class="word">${esc(w)}</span>` : ""}
              <span class="value">${esc(value)}</span>
            </button>
            <div class="bartrack" aria-hidden="true">
              <span class="barzone" style="left: ${zone.left}%; width: ${zone.width}%;"></span>
              ${pos != null ? `<span class="barmarker${isAlert ? " alert" : ""}" style="left: ${pos}%;"></span>` : ""}
            </div>
          </div>`;

    let body = "";
    if (cfg.design === "compact") {
      body = `${header}
          <div class="compact-main">
            <div class="compact-ring">${ringButton}${axisLabels}</div>
            <div class="readings">${allReadings}</div>
          </div>`;
    } else if (cfg.design === "minimal") {
      body = `${header}
          <div class="minimal-main">
            <div class="minimal-ring">${ringButton}</div>
            <div class="minimal-values">${tempReading}${humReading}</div>
          </div>`;
    } else if (cfg.design === "bars") {
      const tScaleMin = cfg.temperature_min - 10;
      const tScaleMax = cfg.temperature_max + 10;
      body = `${header}
          ${cfg.show_temperature ? barRow("Temperature", fmtTemp(tempC), word(tempWord.text),
            cfg.temperature_entity, barPosition(tempC, tScaleMin, tScaleMax),
            barZone(cfg.temperature_min, cfg.temperature_max, tScaleMin, tScaleMax),
            tempC != null && (tempC < cfg.temperature_min || tempC > cfg.temperature_max)) : ""}
          ${cfg.show_humidity ? barRow("Humidity", fmtHum, word(humWord.text),
            cfg.humidity_entity, barPosition(humidity, 0, 100),
            barZone(cfg.humidity_min, cfg.humidity_max, 0, 100),
            humidity != null && (humidity < cfg.humidity_min || humidity > cfg.humidity_max)) : ""}
          ${(dewReading || feelsReading) ? `<div class="bars-extra">${dewReading}${feelsReading}</div>` : ""}`;
    } else if (cfg.design === "gauge") {
      const gMin = cfg.temperature_min - 10;
      const gMax = cfg.temperature_max + 10;
      const frac = feelsC == null ? null
        : clamp((feelsC - gMin) / (gMax - gMin), 0, 1);
      const angle = frac == null ? -90 : -90 + 180 * frac;
      const rad = (angle * Math.PI) / 180;
      const nx = round1(100 + 62 * Math.sin(rad));
      const ny = round1(100 - 62 * Math.cos(rad));
      const zone = barZone(cfg.temperature_min, cfg.temperature_max, gMin, gMax);
      const arcLen = 251.3;
      const zoneDash = `${round1((zone.width / 100) * arcLen)} ${arcLen}`;
      const zoneOffset = round1(-(zone.left / 100) * arcLen);
      body = `${header}
          <div class="gauge-box">
            <button type="button" class="gaugebtn" data-entity="${esc(cfg.feels_like_entity || cfg.temperature_entity)}"
              aria-label="${esc(summary)} Open history.">
              <svg viewBox="0 0 200 118" class="gauge" aria-hidden="true">
                <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none"
                  stroke="rgba(128,128,128,0.35)" stroke-width="16" stroke-linecap="round"/>
                <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none"
                  stroke="${esc(cfg.comfort_color || "limegreen")}" stroke-width="16"
                  stroke-dasharray="${zoneDash}" stroke-dashoffset="${zoneOffset}" opacity="0.6"/>
                ${frac != null ? `<line x1="100" y1="100" x2="${nx}" y2="${ny}"
                  stroke="${esc(cfg.dot_color || palette.dot)}" stroke-width="4" stroke-linecap="round"/>
                <circle cx="${nx}" cy="${ny}" r="${clamp(cfg.dot_size, 4, 20) * 0.7}"
                  fill="${alert ? esc(cfg.alert_color || "#ff0000") : esc(cfg.dot_color || palette.dot)}"/>` : ""}
                <circle cx="100" cy="100" r="7" fill="${esc(cfg.dot_color || palette.dot)}"/>
              </svg>
              <span class="gauge-value">${esc(fmtTemp(feelsC))}</span>
              <span class="gauge-label">Feels like</span>
            </button>
          </div>
          <div class="bars-extra">${tempReading}${humReading}${dewReading}</div>`;
    } else if (cfg.design === "tiles") {
      const tile = (label, value, w, entityId) => `
            <button type="button" class="tile" data-entity="${esc(entityId || "")}"
              aria-label="${esc(label)} ${esc(value)}${w ? `, ${esc(w)}` : ""}. Open history.">
              <span class="label">${esc(label)}</span>
              <span class="value">${esc(value)}</span>
              ${w ? `<span class="word">${esc(w)}</span>` : ""}
            </button>`;
      body = `${header}
          <div class="tiles">
            ${cfg.show_temperature ? tile("Temperature", fmtTemp(tempC), word(tempWord.text), cfg.temperature_entity) : ""}
            ${cfg.show_humidity ? tile("Humidity", fmtHum, word(humWord.text), cfg.humidity_entity) : ""}
            ${cfg.show_dewpoint ? tile("Dew point", fmtTemp(dewC), "", cfg.dewpoint_entity || cfg.temperature_entity) : ""}
            ${cfg.show_feels_like ? tile("Feels like", fmtTemp(feelsC), "", cfg.feels_like_entity || cfg.temperature_entity) : ""}
          </div>`;
    } else if (cfg.design === "circle-big") {
      body = `
          ${cfg.show_title ? `<div class="title">${esc(cfg.name || "")}</div>` : ""}
          ${stale ? `<div class="stale">Sensor data may be stale</div>` : ""}
          <div class="big-ring">${ringButton}${axisLabels}
            <div class="big-centre" aria-hidden="true">
              ${cfg.show_comfort_words ? `<div class="big-comfort">${esc(comfortText)}</div>` : ""}
              <div class="big-values">
                ${cfg.show_temperature ? `<span>${esc(fmtTemp(tempC))}</span>` : ""}
                ${cfg.show_humidity ? `<span>${esc(fmtHum)}</span>` : ""}
              </div>
            </div>
          </div>
          ${(dewReading || feelsReading) ? `<div class="bars-extra">${dewReading}${feelsReading}</div>` : ""}`;
    } else if (cfg.design === "row") {
      body = `
          <div class="row-main">
            <div class="row-ring">${ringButton}</div>
            <div class="row-text">
              ${cfg.show_title ? `<div class="row-title">${esc(cfg.name || "")}</div>` : ""}
              ${cfg.show_comfort_words ? `<div class="row-comfort">${esc(comfortText)}</div>` : ""}
              ${stale ? `<div class="stale">Sensor data may be stale</div>` : ""}
            </div>
            <div class="row-values">
              ${cfg.show_temperature ? reading("Temp", fmtTemp(tempC), "", cfg.temperature_entity) : ""}
              ${cfg.show_humidity ? reading("Humidity", fmtHum, "", cfg.humidity_entity) : ""}
              ${cfg.show_dewpoint ? reading("Dew point", fmtTemp(dewC), "", cfg.dewpoint_entity || cfg.temperature_entity) : ""}
              ${cfg.show_feels_like ? reading("Feels like", fmtTemp(feelsC), "", cfg.feels_like_entity || cfg.temperature_entity) : ""}
            </div>
          </div>`;
    } else {
      body = `${header}
          ${cfg.show_dewpoint ? corner("tl", "Dew point", fmtTemp(dewC), "", cfg.dewpoint_entity || cfg.temperature_entity) : ""}
          ${cfg.show_feels_like ? corner("tr", "Feels like", fmtTemp(feelsC), "", cfg.feels_like_entity || cfg.temperature_entity) : ""}
          ${cfg.show_temperature ? corner("bl", "Temperature", fmtTemp(tempC), word(tempWord.text), cfg.temperature_entity) : ""}
          ${cfg.show_humidity ? corner("br", "Humidity", fmtHum, word(humWord.text), cfg.humidity_entity) : ""}
          ${puck}
          <div class="ringbox">${ringButton}${axisLabels}</div>`;
    }

    const cardBackground = cfg.transparent_background
      ? "transparent"
      : cfg.background_color
        ? cfg.background_color
        : `radial-gradient(circle, ${palette.cardBase} 55%, ${tempWord.color}55)`;

    this.shadowRoot.innerHTML = `
      <style>${CDC_CSS}</style>
      <ha-card style="${styleVars} background: ${cardBackground};"
        role="group" aria-label="${esc(summary)}">
        <div class="wrap design-${cfg.design}${cfg.animations ? "" : " no-anim"}">
          ${body}
        </div>
      </ha-card>`;

    if (this.shadowRoot.querySelectorAll) {
      for (const el of this.shadowRoot.querySelectorAll("[data-entity]")) {
        el.addEventListener("click", () => this._moreInfo(el.dataset.entity));
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Visual editor                                                       */
/* ------------------------------------------------------------------ */

function editorSchema() {
  const entity = (deviceClass) => ({
    selector: { entity: { domain: "sensor", device_class: deviceClass } },
  });
  return [
    { name: "name", selector: { text: {} } },
    { name: "temperature_entity", ...entity("temperature") },
    { name: "humidity_entity", ...entity("humidity") },
    { name: "dewpoint_entity", ...entity("temperature") },
    { name: "feels_like_entity", ...entity("temperature") },
    { name: "windspeed_entity", ...entity("wind_speed") },
    {
      name: "feels_like_mode",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "bom", label: "Australian apparent temperature" },
            { value: "wind_chill", label: "Wind chill" },
            { value: "heat_index", label: "Heat index" },
            { value: "humidex", label: "Humidex" },
          ],
        },
      },
    },
    {
      name: "temp_display_unit",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "auto", label: "Auto (sensor unit)" },
            { value: "c", label: "°C" },
            { value: "f", label: "°F" },
          ],
        },
      },
    },
    {
      name: "decimals",
      selector: { number: { min: 0, max: 2, step: 1, mode: "box" } },
    },
    {
      name: "humidity_min",
      selector: { number: { min: 0, max: 100, step: 1, mode: "box", unit_of_measurement: "%" } },
    },
    {
      name: "humidity_max",
      selector: { number: { min: 0, max: 100, step: 1, mode: "box", unit_of_measurement: "%" } },
    },
    {
      name: "temperature_min",
      selector: { number: { min: -20, max: 50, step: 0.1, mode: "box", unit_of_measurement: "°C" } },
    },
    {
      name: "temperature_max",
      selector: { number: { min: -20, max: 50, step: 0.1, mode: "box", unit_of_measurement: "°C" } },
    },
    { name: "icon", selector: { icon: {} } },
    {
      name: "icon_position",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "left", label: "Left" },
            { value: "right", label: "Right" },
            { value: "bottom", label: "Bottom" },
            { value: "none", label: "Hidden" },
          ],
        },
      },
    },
    { name: "text_color", selector: { text: {} } },
    {
      name: "stale_minutes",
      selector: { number: { min: 0, max: 10080, step: 5, mode: "box", unit_of_measurement: "min" } },
    },
    { name: "show_axis_labels", selector: { boolean: {} } },
    { name: "animations", selector: { boolean: {} } },
    {
      name: "design",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "classic", label: "Classic (ring and readings)" },
            { value: "compact", label: "Compact (ring left, readings right)" },
            { value: "minimal", label: "Minimal (dot and comfort word)" },
            { value: "bars", label: "Bars (temperature and humidity bars)" },
            { value: "gauge", label: "Gauge (feels-like gauge)" },
            { value: "tiles", label: "Tiles (reading tiles)" },
            { value: "circle-big", label: "Circle big (wall panel)" },
            { value: "row", label: "Row (single row, for lists)" },
          ],
        },
      },
    },
    { name: "show_title", selector: { boolean: {} } },
    { name: "show_dewpoint", selector: { boolean: {} } },
    { name: "show_feels_like", selector: { boolean: {} } },
    { name: "show_temperature", selector: { boolean: {} } },
    { name: "show_humidity", selector: { boolean: {} } },
    { name: "show_comfort_words", selector: { boolean: {} } },
    { name: "background_color", selector: { text: {} } },
    { name: "ring_color", selector: { text: {} } },
    { name: "inner_circle_color", selector: { text: {} } },
    { name: "dot_color", selector: { text: {} } },
    { name: "comfort_color", selector: { text: {} } },
    { name: "alert_color", selector: { text: {} } },
    {
      name: "ring_size",
      selector: { number: { min: 30, max: 80, step: 1, mode: "slider", unit_of_measurement: "%" } },
    },
    {
      name: "dot_size",
      selector: { number: { min: 4, max: 20, step: 0.5, mode: "slider", unit_of_measurement: "%" } },
    },
    {
      name: "font_scale",
      selector: { number: { min: 0.7, max: 1.5, step: 0.05, mode: "slider" } },
    },
    {
      name: "ring_thickness",
      selector: { number: { min: 0, max: 10, step: 0.5, mode: "slider", unit_of_measurement: "px" } },
    },
    {
      name: "corner_radius",
      selector: { number: { min: 0, max: 40, step: 1, mode: "slider", unit_of_measurement: "px" } },
    },
    { name: "transparent_background", selector: { boolean: {} } },
  ];
}

const EDITOR_LABELS = {
  name: "Name",
  temperature_entity: "Temperature sensor",
  humidity_entity: "Humidity sensor",
  dewpoint_entity: "Dew point sensor (optional, calculated if empty)",
  feels_like_entity: "Feels like sensor (optional, calculated if empty)",
  windspeed_entity: "Wind speed sensor (optional, improves feels-like)",
  feels_like_mode: "Feels-like formula",
  temp_display_unit: "Temperature display unit",
  decimals: "Decimal places",
  humidity_min: "Comfort humidity minimum",
  humidity_max: "Comfort humidity maximum",
  temperature_min: "Comfort temperature minimum (°C)",
  temperature_max: "Comfort temperature maximum (°C)",
  icon: "Icon (optional)",
  icon_position: "Icon position",
  text_color: "Text colour (optional, e.g. #ffffff)",
  stale_minutes: "Warn when sensor data is older than (0 = off)",
  show_axis_labels: "Show Warm/Cold/Dry/Humid labels",
  animations: "Animations (dot movement and alert pulse)",
  design: "Design (pick a card layout)",
  show_title: "Show title",
  show_dewpoint: "Show dew point reading",
  show_feels_like: "Show feels-like reading",
  show_temperature: "Show temperature reading",
  show_humidity: "Show humidity reading",
  show_comfort_words: "Show comfort words",
  background_color: "Background colour (optional, e.g. #1c1f24)",
  ring_color: "Ring colour (optional, e.g. #2e7d32)",
  inner_circle_color: "Inner circle colour (optional)",
  dot_color: "Dot colour (optional)",
  comfort_color: "Comfort zone colour (bars/gauge, optional)",
  alert_color: "Alert colour (optional, default red)",
  ring_size: "Ring size",
  dot_size: "Dot size",
  font_scale: "Font scale",
  ring_thickness: "Ring thickness",
  corner_radius: "Card corner radius",
  transparent_background: "Transparent background",
};

class ComfortDotCardEditor extends HTMLElementBase {
  setConfig(config) {
    this._config = normalizeConfig(config);
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _render() {
    if (!this._config || !this._hass) return;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this.shadowRoot.appendChild(this._form);
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        this.dispatchEvent(
          new CustomEvent("config-changed", {
            detail: { config: { type: "custom:comfort-dot-card", ...ev.detail.value } },
            bubbles: true,
            composed: true,
          }),
        );
      });
    }
    this._form.hass = this._hass;
    this._form.data = this._config;
    this._form.schema = editorSchema();
    this._form.computeLabel = (schema) => EDITOR_LABELS[schema.name] || schema.name;
  }
}

if (typeof window !== "undefined" && window.customElements) {
  if (!customElements.get("comfort-dot-card")) {
    customElements.define("comfort-dot-card", ComfortDotCard);
  }
  if (!customElements.get("comfort-dot-card-editor")) {
    customElements.define(
      "comfort-dot-card-editor",
      ComfortDotCardEditor,
    );
  }
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "comfort-dot-card")) {
    window.customCards.push({
      type: "comfort-dot-card",
      name: "Comfort Dot",
      description:
        "Temperature and humidity comfort ring with dew point, feels-like and comfort words. Pick two sensors, done.",
      preview: true,
    });
  }
  console.info(
    `%c COMFORT-DOT-CARD %c v${CDC_VERSION} `,
    "color: white; background: seagreen; font-weight: 700;",
    "color: seagreen; background: white; font-weight: 700;",
  );
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    CDC_VERSION,
    DESIGNS,
    DEFAULTS,
    clamp,
    round1,
    roundTo,
    dewPointC,
    apparentTempC,
    windChillC,
    heatIndexC,
    humidexC,
    feelsLikeC,
    windToMs,
    dewpointComfort,
    temperatureComfort,
    humidityComfort,
    innerCircleColors,
    dotPosition,
    outsideLimits,
    toCelsius,
    fromCelsius,
    numericState,
    barPosition,
    barZone,
    safeColor,
    normalizeConfig,
    themePalette,
    staleMinutes,
    isStale,
    renderSignature,
    ariaSummary,
    editorSchema,
    EDITOR_LABELS,
    CDC_CSS,
    ComfortDotCard,
    ComfortDotCardEditor,
  };
}
