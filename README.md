# Design Your EV

A small web game for grade 5–6 students about the tradeoffs in electric vehicle design. In table groups, students first do **two challenges** and then design **their own car**:

- **Challenge 1: Pizza delivery 🍕.** Priya needs a cheap car that uses little energy and has room for pizza bags.
- **Challenge 2: Camping trip 🏕️.** It unlocks after Challenge 1. The Charles family needs 5 seats, room for bags, a long range, and to tow their boat up a mountain.
- **Our own car ⭐.** It unlocks after Challenge 2. It counts as done when they set at least one target and a car hits them all.
- **Guided build.** In each new challenge, the car is built one step at a time:
  - The **Body** and **Power** tabs show the next choice only after the one before it is picked. The middle view shows "Pick a size → type → shape" until there is a body to draw.
  - Seats, suitcases, motors and battery appear in the pictures as they are picked. The seats and battery sliders start at the bottom with a pulsing ring until they are touched.
  - A **readiness button** above "Test our car!" shows whether the car can be tested:
    - Grey "Car not built yet".
    - Orange "View warnings": a target shows ✗, or there is a part problem (the battery can't power the motors, or a battery or large motor is too big for the body).
    - Green "Ready to test!".
  - Clicking the orange button opens the warnings in a pop-up. A new warning makes it pulse orange, in every challenge, until the warnings are opened.
  - Both Test buttons (top bar and bottom right) are grey while the car is unbuilt and orange while there are warnings. Pressing either one then opens a pop-up that explains what is missing or asks "are you sure?".
  - In Challenge 1 only, slowly pulsing buttons show what to click next. The Test button pulses only when the car is ready. Pulses are drawn inside each button's border, so they never cover anything next to it.
- **Saved cars.** The first car that beats a challenge is saved automatically, and Results shows "✓ Saved". Only a car that beats the challenge can be saved. A different winning car gets a **💾 Save this car** button that replaces the saved one. Each challenge keeps its own saved car, which loads when the group switches back to that challenge.
- **🏆 10 bonus challenges.** They unlock after the main activity, one at a time, and get harder from 1 to 10:
  - First car, Construction site, Taxi, Delivery van, Soccer team, Track day, Mountain guide, Horse farm, Road trip, and the Do-it-all car.
  - Their targets are exact numbers (e.g. "≤ $35,000") instead of stars, and some need a certain body (a builder needs a pickup).
  - Each was tuned by testing every possible car. Bonus 1 is won by about 190 cars and Bonus 10 by 6, always in more than one kind of car.

In a challenge, the game gives the customer's story and targets. For their own car, the students choose. Each one has four steps:

1. **Plan:** read the customer's story and targets, or, for their own car, write one sentence about who it is for and give each of 8 targets 0 to 5 stars:
   acceleration, top speed, energy use, range, price, people, suitcases and towing.
   - Each star level shows its real value and a familiar kind of car, e.g. "0–100 km/h in 8 s or less · like a family car".
   - 0 stars means "we don't mind".
   - A car earns stars for each result too, so a target is hit when the car earns at least that many stars.
2. **Build**, in three tabs:
   - **Body:** a size (2-door, mid-size, full-size, cargo), a type (hatchback/coupe, SUV/sedan, van/pickup), a shape (boxy, curvy, sporty) and the number of seats.
   - **Power:** motor size, 1 motor (front-wheel drive) or 2 motors (all-wheel drive), and battery size.
   - **Looks:** main and accent colour (full colour picker) and wheel style. These are looks only.

   The car is shown three ways:
   - from the side;
   - from above, with the seats and suitcases;
   - from below, with the battery modules, the motors (drive units), the orange high-voltage cables and the axles.
3. **Test:** three animated tests:
   - **Speed test:** 0–100 km/h, then on to top speed.
   - **Energy test:** stop signs in a 60 km/h town, then a 100 km/h highway.
   - **Towing test:** up a steep hill with every seat full and every suitcase packed. Heavier loads are added until the car can't climb, or the load is too heavy for the car to control (more than 1.25× the loaded car).
4. **Results:** each target next to their car's result, both as stars and numbers, with ✅ or ❌. There are also "Why?" hints (or cool facts when every target is hit). The buttons along the bottom are: ← Back to plan, Change car, Test again, and Save / Next challenge.

**⚖️ Compare cars** (top right) puts two cars side by side. Each side has a dropdown with the car being built, every saved car (one per challenge), and the four example cars. For each target, the better car is shown in green.

There are four record cars. The **🚗 Examples** button (top right) shows them one at a time, with ◀ ▶ arrows. Each one is the best possible car at one thing:
- the fastest (highest top speed);
- the one that goes the farthest;
- the cheapest;
- the one with the most room (most people, then most suitcases).

Ties go to the cheaper car. Each one is bad at something else, and that is the lesson.

It is plain HTML, CSS and JavaScript. There is no build step, no libraries, no accounts and no tracking. The group's plan and final car are saved in that Chromebook's browser (`localStorage`). **Print** makes a one-page sheet.

The layout scales with the screen. On a Chromebook or laptop each step fits on one screen. On a big monitor everything gets bigger to fill it. On a narrow or portrait screen (a tablet or a half-width window) the columns stack and the page scrolls.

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
| Bodies, shapes, seats, motors, battery, towing loads: mass, cost, power, drag, seat rows, max battery | `js/data.js` (every number is commented) |
| Body shapes, seat positions and suitcase size (sets how many suitcases fit) | `js/layout.js` |
| What each star means (values and example cars), the two challenges (customer story and targets), record-car names and colours, "Why?" hints | `js/goals.js` |
| The energy test drive | `js/cycles.js` |
| The vehicle model and the record-car search | `js/physics.js` |
| Car drawings (side, above, below, trailers, wheels) | `js/carRenderer.js` |
| Test track scenes and animation | `js/testTrack.js` |

**After changing numbers in `js/data.js` or `js/layout.js`:**

```
node tools/make-records.mjs
node --test
```

`make-records.mjs` tests all of the roughly 12,000 possible designs and saves the record cars to `js/records.js`. This takes about a second on a PC, which is too slow to run on a Chromebook every time the page opens. If you forget, a test fails and tells you to run it. Other tests check three things:
- the four record cars are all *different* designs;
- some possible car earns 5 stars for every target;
- each challenge is still fair: between 0.5% and 8% of all cars win it, in at least 8 different body + motor combinations and at least 3 bodies.

If you change numbers and a challenge test fails, adjust that challenge's stars in `js/goals.js`.

## How the model works (for the EcoCAR team)

This is a single point-mass, longitudinal model: a very stripped-down version of a Simulink vehicle model.

**Mass and price**
- **Mass** = body (with its wheels) + seats (20 kg each) + motors + battery (6.5 kg/kWh + 20 kg) + 75 kg driver.
- **Price** = body + shape (boxy +$0, curvy +$1,500, sporty +$9,000) + seats ($500 each) + motors + battery + tight fit.
  - The battery costs $1,500 + $140/kWh, plus $4 × (kWh − 100)² above 100 kWh.
  - **Tight fit:** squeezing big parts into a small body needs special parts and cooling.
    - Battery: each size has a "roomy" size: 2-door 45 kWh, mid-size 70, full-size 110, cargo 160. Above it, the car costs $12 × (kWh over)² more.
    - Large motors: each one costs +$5,000 in a 2-door and +$2,500 in a mid-size car.
    - So the fastest car (sporty coupe, 2 large motors, 100 kWh) costs about $102,000.

**Body choices**
- **Seats and rows:** the first row holds 2. More seats need a second row, and the full-size SUV and the van can add a third. Each extra row lowers the biggest battery that fits and the number of suitcases.
  - 2-door: 2–4 seats; a back row costs a lot of room.
  - Mid-size: 2–5 seats.
  - Full-size: SUV 2–8, sedan 2–5.
  - Cargo: van 2–8, pickup 2–5.
- **Suitcases** are counted from the drawing. Behind the last row, as many suitcases as fit go in an even grid, and empty seat spots in a part-full row (e.g. a 3-seater with 1 back seat) hold suitcases too. The number students see is always what they see in the picture. A hatchback's tall back holds 2 layers of suitcases (`stack` in `js/layout.js`); the top layer is drawn slightly crooked.
- **Drag number (1–10)** = the body's drag + the shape's (curvy −1, boxy +1, sporty −2). It is turned into CdA = 0.35 + 0.1 × drag m² (0.45–1.35 m²).
- **Wheel size is fixed by the body** (17"–20"). It sets the wheel radius, grip, rolling resistance and the wheels' mass and cost, but students never see it as a choice.

**Forces**
- **Drive force** is the smallest of three limits:
  - motor torque × gear ÷ wheel radius;
  - power ÷ speed, where power is the smaller of motor kW and pack kW (pack kW = 4 × kWh);
  - tire grip on the driven wheels: front-wheel drive 50% of the weight, all-wheel drive 100%.
- **Top speed:** no motor has a speed limit. Top speed is where the drive force equals drag plus rolling resistance, so it depends on power (motors and the pack that feeds them) and drag. It ranges from about 140 km/h (a boxy van with a small motor) to over 380 km/h (a sporty coupe with 2 large motors and a 100 kWh pack). A motor speed limit can be added back with `maxKmh` in `js/data.js`.
- **Resistance:** aero drag ½ρ·CdA·v² plus rolling resistance Crr·m·g.
- **Efficiency:** 88% battery-to-wheel, minus 1% for the second motor. Regen braking recovers 50% with 1 motor and 70% with 2 motors (braking on both axles), limited by motor power and half of pack power. There is also a 0.3 kW accessory load.

**The tests**
- **Speed test:** integrated at 0.05 s steps from 0 until the car is almost at top speed.
- **Energy test:** one ~27 km drive at 1 Hz.
  - A stop-and-go town section (60 km/h or less) is followed by a steady highway section (100 km/h or less). The two sections are shaped like the EPA UDDS and HWFET cycles.
  - If the car falls more than 8 km/h behind the trace, it gets flagged.
  - **Range** = 90% of pack kWh ÷ kWh/km.
- **Towing test:** a 15% grade, with every seat filled (75 kg each) and every suitcase packed (18 kg each). For each load (trailer masses in `TOW_LEVELS`), the car must:
  - have 15% more push than it needs to start from a stop on the hill;
  - be able to keep going at 60 km/h up the hill (the minimum speed, `TOW.climbKmh`; shown on a sign in the test);
  - pull a trailer that weighs no more than 1.25× the fully loaded car (`TOW.maxTrailerRatio`). A much heavier trailer pushes the car around, which is why real towing guides use this rule. A heavier car (bigger body, battery or more seats) can tow more; there is no other limit by body.

  The result is the heaviest load it passed.

All results are computed instantly when the students press Test. The animation only plays back the saved speed traces, which keeps it light on low-end Chromebooks.
