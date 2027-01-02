<div align="center">

# Comfort Dot Card

### How comfortable a room feels, from temperature and humidity sensors

[![Home Assistant Card](https://img.shields.io/badge/HOME%20ASSISTANT-CARD-41BDF5?style=for-the-badge&logo=home-assistant&logoColor=white&labelColor=555555)](https://www.home-assistant.io/)
[![Latest release](https://img.shields.io/github/v/release/krisrice1990-alt/comfort-dot-card?style=for-the-badge&logo=github&logoColor=white&label=RELEASE&labelColor=555555&color=22C55E)](https://github.com/krisrice1990-alt/comfort-dot-card/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/krisrice1990-alt/comfort-dot-card/total?style=for-the-badge&logo=github&logoColor=white&label=DOWNLOADS&labelColor=555555&color=8A2BE2)](https://github.com/krisrice1990-alt/comfort-dot-card/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/krisrice1990-alt/comfort-dot-card/validate.yml?branch=main&style=for-the-badge&label=BUILD&labelColor=555555)](https://github.com/krisrice1990-alt/comfort-dot-card/actions/workflows/validate.yml)
[![License](https://img.shields.io/github/license/krisrice1990-alt/comfort-dot-card?style=for-the-badge&labelColor=555555)](LICENSE)

<!-- ha-marketplace:exclude-start -->
[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=krisrice1990-alt&repository=comfort-dot-card&category=plugin)
[![Support](https://img.shields.io/badge/support-PayPal-00457C?logo=paypal&logoColor=white)](https://paypal.me/ricearoni420)
<!-- ha-marketplace:exclude-end -->

</div>

A Home Assistant dashboard card that shows how comfortable a room
feels, from just a temperature sensor and a humidity sensor.

![All 8 designs, dark theme](preview/preview-designs.png)
![Customised example](preview/preview-custom.png)
![Preview, dark theme](preview/preview-dark.png)
![Preview, light theme](preview/preview-light.png)

> **Distinct name, on purpose:** MankiniChykan ships his own card
> of this design as `MankiniChykan/simple-air-comfort-card` on
> GitHub, type `custom:simple-air-comfort-card`. This card uses a
> different name and type (**Comfort Dot Card**,
> `custom:comfort-dot-card`) so the two do not collide.

It is a clean re-implementation of the **Simple Air Comfort**
design by **Chykan (MankiniChykan)**, originally shared as a YAML
paste with Jinja macros, button-card and card-mod:
https://community.home-assistant.io/t/simple-air-comfort-card/670656

No code was copied from his repository. This version needs no
macros, template sensors, button-card or card-mod. Install it,
pick two sensors in the visual editor, done. The card works out
the rest itself:

- Dew point (Arden Buck method, same as the original macro)
- Feels like: Australian apparent temperature, wind chill, heat
  index or humidex, with an optional wind speed sensor
- Dew point comfort word: Very Dry, Dry, Pleasant, Comfortable,
  Sticky Humid, Muggy, Sweltering, Stifling
- Temperature comfort word: FROSTY, COLD, CHILLY, COOL, MILD,
  PERFECT, WARM, HOT, BOILING
- Humidity comfort word: DRY, COMFY, HUMID
- Comfort ring coloured by dew point, inner comfort-zone circle,
  floating dot calibrated so your comfort limits land on the
  inner circle, Warm/Cold/Dry/Humid labels that glow on breach
- Dot pulses red when outside the comfort limits (defaults:
  humidity 40–60 %, temperature 20.5–23.5 °C, all adjustable)
- Tap any reading, or the ring, to open that sensor's history
  (more-info). Readings are real buttons: keyboard focus works,
  and the card carries a spoken summary for screen readers
- Light and dark themes both stay readable; optional text colour
  override
- Respects reduced-motion, and animations can be turned off
- Only redraws when its own sensors or config change, not on
  every Home Assistant state change
- Optional stale-data warning when a sensor stops updating
- Optional room icon in a tinted puck (left, right or bottom)
- °C or °F, following the sensor or forced in the editor;
  decimal places adjustable
- Unavailable or unknown sensors show dashes instead of breaking
- Config keys from MankiniChykan's card (`temperature`,
  `humidity`, `windspeed`, `feels_like`) are accepted, so a
  config can move across
- **Pick a design, or make your own:** 8 layouts in the editor,
  plus show/hide for every reading, your own colours, sizes and
  shape — custom options combine with any design (see below)

If you already have dew point or feels-like sensors (for example
from the Thermal Comfort integration), point the card at them in
the editor and it will use those instead of calculating.

Not included, on purpose: history charts, CO2/air-quality suite,
multi-room views. Tap a reading for history instead.

## Designs — pick the card you want

Choose in the visual editor (**Design**) or with `design:` in YAML.
Default is `classic`, so existing dashboards do not change. An
unknown design name falls back to `classic`.

| Design | Look | Good for |
| --- | --- | --- |
| `classic` | Ring and dot, readings in the corners | The original look |
| `compact` | Small ring left, readings right | Narrow columns |
| `minimal` | Dot, comfort word, temperature and humidity only | Clean wall panels |
| `bars` | Temperature and humidity bars, comfort zone marked, marker for now | People who do not like the dot |
| `gauge` | Semicircular feels-like gauge with needle, readings under | At-a-glance feels-like |
| `tiles` | Grid of reading tiles, no ring | Big tap targets |
| `circle-big` | Large ring, big comfort word and values inside | Wall panels, across the room |
| `row` | Single horizontal row: dot, comfort word, readings | Lists, several rooms stacked |

![All 8 designs](preview/preview-designs.png)

## Make your own

Every option below is in the visual editor and combines with any
design. Colours left empty use the theme/default. Colours accept
hex (`#2e7d32`), named colours, or `rgb()`/`hsl()`.

![Customised example](preview/preview-custom.png)

```yaml
type: custom:comfort-dot-card
name: Bedroom
temperature_entity: sensor.bedroom_temperature
humidity_entity: sensor.bedroom_humidity
design: classic          # or compact, minimal, bars, gauge, tiles, circle-big, row
show_dewpoint: false     # hide readings you do not want
show_feels_like: false
background_color: "#121840"
ring_color: "#7c4dff"
inner_circle_color: "#1e1446"
dot_color: "#ffd54f"
alert_color: "#ff8800"
ring_size: 62            # % of card width, 30-80
dot_size: 12             # % of ring, 4-20
font_scale: 1.1          # 0.7-1.5
ring_thickness: 4        # px, 0-10
corner_radius: 24        # px, 0-40
# transparent_background: true
```

## Install

### Marketplace (custom repository)

1. In Home Assistant, go to **Settings → Marketplace**.
2. Open the menu in the top right and choose **Add from link**
   (custom repository).
3. Enter this repository's address and choose type **Dashboard**.
4. Install **Comfort Dot Card**, then refresh your browser.

### Manual

1. Copy `comfort-dot-card.js` into your Home Assistant
   `config/www/` folder.
2. Go to **Settings → Dashboards → ⋮ → Resources** and add
   `/local/comfort-dot-card.js` as a JavaScript module.
3. Refresh your browser.

## Use

Add the card from the card picker (**Comfort Dot**) and
pick your temperature and humidity sensors in the visual editor.
Every option below is in the editor.

YAML equivalent:

```yaml
type: custom:comfort-dot-card
name: Living Room
temperature_entity: sensor.living_room_temperature
humidity_entity: sensor.living_room_humidity
# Optional - calculated by the card if left out:
# dewpoint_entity: sensor.living_room_dew_point
# feels_like_entity: sensor.living_room_feels_like
# windspeed_entity: sensor.living_room_wind_speed
# feels_like_mode: bom        # bom | wind_chill | heat_index | humidex
# temp_display_unit: auto     # auto | c | f
# decimals: 1
# humidity_min: 40
# humidity_max: 60
# temperature_min: 20.5       # °C
# temperature_max: 23.5       # °C
# icon: mdi:sofa
# icon_position: left         # left | right | bottom | none
# text_color: "#ffffff"
# stale_minutes: 0            # 0 = off
# show_axis_labels: true
# animations: true
# design: classic       # classic|compact|minimal|bars|gauge|tiles|circle-big|row
```

| Option | Required | Description |
| --- | --- | --- |
| `name` | No | Card title, e.g. the room name |
| `temperature_entity` | Yes | Temperature sensor |
| `humidity_entity` | Yes | Humidity sensor (%) |
| `dewpoint_entity` | No | Dew point sensor to use instead of calculating |
| `feels_like_entity` | No | Feels-like sensor to use instead of calculating |
| `windspeed_entity` | No | Wind speed sensor, improves feels-like |
| `feels_like_mode` | No | `bom`, `wind_chill`, `heat_index`, `humidex` |
| `temp_display_unit` | No | `auto`, `c` or `f` |
| `decimals` | No | Decimal places, 0–2 |
| `humidity_min` / `humidity_max` | No | Comfort humidity limits (%) |
| `temperature_min` / `temperature_max` | No | Comfort temperature limits (°C) |
| `icon` / `icon_position` | No | Room icon and where it sits |
| `text_color` | No | Text colour override, e.g. `#ffffff` |
| `stale_minutes` | No | Warn when sensor data is older than this (0 = off) |
| `show_axis_labels` | No | Show Warm/Cold/Dry/Humid labels |
| `animations` | No | Dot movement and alert pulse |
| `design` | No | `classic` (default), `compact`, `minimal`, `bars`, `gauge`, `tiles`, `circle-big`, `row` |
| `show_title` | No | Show/hide the title |
| `show_dewpoint` / `show_feels_like` | No | Show/hide those readings |
| `show_temperature` / `show_humidity` | No | Show/hide those readings |
| `show_comfort_words` | No | Show/hide comfort words |
| `background_color` | No | Card background colour (empty = theme tint) |
| `ring_color` / `inner_circle_color` | No | Ring / inner circle colour |
| `dot_color` | No | Dot (and gauge needle/marker) colour |
| `comfort_color` | No | Comfort-zone colour on bars/gauge |
| `alert_color` | No | Outside-limits alert colour (default red) |
| `ring_size` | No | Ring size, % of card width (30–80) |
| `dot_size` | No | Dot size, % of ring (4–20) |
| `font_scale` | No | Text size multiplier (0.7–1.5) |
| `ring_thickness` | No | Ring border thickness in px (0–10) |
| `corner_radius` | No | Card corner radius in px (0–40) |
| `transparent_background` | No | Transparent card background |

## Credits

Original Simple Air Comfort design, comfort bands and colours:
**Chykan (MankiniChykan)** on the Home Assistant Community forum,
who also ships his own card of this design. This card is a clean
re-implementation; no code was copied from his repository.

## Licence

MIT — see [LICENSE](LICENSE).
