# Design Your EV

A small web game for grade 5–6 students about the tradeoffs in electric vehicle design. In table groups, students work through four steps:

1. **Plan:** write one sentence about who their car is for, then set targets with sliders for speed (0–100 km/h time), energy use (kWh/km), range (km) and price.
2. **Build:** pick a body (Sedan, SUV or Pickup), a motor size, 1 motor (front-wheel drive) or 2 motors (all-wheel drive), and a battery size.
3. **Test:** watch the car do a 0–100 km/h run and an energy test drive.
4. **Results:** see which targets they hit, and compare their car with the four **record cars**.

Each record car is the best possible car for one thing: fastest, least energy, farthest, or cheapest. The game finds them by testing every possible design when the page loads, so they stay correct if you change any numbers. Each one is bad at something else, and that is the lesson.

It is plain HTML, CSS and JavaScript. There is no build step, no libraries, no accounts and no tracking. The group's plan and final car are saved in that Chromebook's browser (`localStorage`). **Print** makes a one-page sheet.

## Run it locally

ES modules don't load from `file://`, so you need a local web server. Pick one:

- **VS Code**: install the *Live Server* extension, right-click `index.html`, then choose **Open with Live Server**.
- **Node**: `npx serve .` then open the URL it prints.
- **Python**: `python -m http.server 8000` then open http://localhost:8000

## Run the physics tests

```
node --test
```

## Put it online for free (GitHub Pages)

1. Create a **public** repository on GitHub, e.g. `ev-designer`.
2. In this folder:
   ```
   git init
   git add .
   git commit -m "Design Your EV"
   git branch -M main
   git remote add origin https://github.com/<you>/ev-designer.git
   git push -u origin main
   ```
3. On GitHub, open **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, Branch to **main** and folder to **/ (root)**, then Save.
4. After about a minute the site is live at `https://<you>.github.io/ev-designer/`. Every later `git push` updates it.

**Before the school visit**, open the link on one of the school's Chromebooks. Some school networks block sites, so check yours first. Backup options: Netlify or Cloudflare Pages (both free; drag and drop this folder), or bring the folder on a USB stick and run it with a local server.

## Changing parts and numbers

| What | Where |
|---|---|
| Bodies, motors, battery: mass, cost, power, drag, max battery, wheel size | `js/data.js` (every number is commented) |
| Target slider ranges, record-car names, "Why?" hints | `js/goals.js` |
| The energy test drive | `js/cycles.js` |
| The vehicle model and the record-car search | `js/physics.js` |
| Car drawings | `js/carRenderer.js` |
| Test track scenes and animation | `js/testTrack.js` |

After changing numbers, run `node --test`. One test checks that the four record cars are still four *different* designs.

## How the model works (for the EcoCAR team)

This is a single point-mass, longitudinal model: a very stripped-down version of a Simulink vehicle model.

- **Mass**: body (including its wheels) + motors + battery (6.5 kg/kWh + 20 kg) + 75 kg driver.
- **Wheel size is fixed by the body**: Sedan 18", SUV 19", Pickup 20". It sets the wheel radius, grip, rolling resistance and the wheels' mass and cost, but students never see it as a choice.
- **Drive force** is the smallest of three limits:
  - motor torque × gear ÷ wheel radius;
  - power ÷ speed, where power is the smaller of motor kW and pack kW (pack kW = 3 × kWh);
  - tire grip on the driven wheels: front-wheel drive 50% of the weight, all-wheel drive 100%.
- **Resistance**: aero drag ½ρ·CdA·v² (drag rating Low/Med/High = CdA 0.55/0.75/1.10 m²) plus rolling resistance Crr·m·g.
- **Efficiency**: 88% battery-to-wheel, minus 1% for the second motor. Regen braking recovers 50% with 1 motor and 70% with 2 motors (braking on both axles), limited by motor power and half of pack power. There is also a 0.3 kW accessory load.
- **0–100 km/h**: integrated at 0.05 s steps.
- **Energy test**: one ~29 km, 1 Hz drive made of a stop-and-go section followed by a steady fast section. The two sections are shaped like the EPA UDDS and HWFET cycles. If the car falls more than 8 km/h behind the trace, it gets flagged.
- **Range** = 90% of pack kWh ÷ kWh/km.
- **Price** = body + motors + battery ($1,500 + $140/kWh, plus $6 × (kWh − 80)² above 80 kWh).

All results are computed instantly when the students press Test. The animation only plays back the saved speed traces, which keeps it light on low-end Chromebooks.
