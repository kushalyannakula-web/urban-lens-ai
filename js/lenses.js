// UrbanLens: five science lenses (urban heat, air pollution, environmental sustainability,
// biodiversity, walkability), a redesign plan checked against physical placement rules,
// a to-scale sketch on the photo, and projected scores.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;
const r0 = x => Number.isFinite(x) ? Math.round(x) : "–";
const r1 = x => Number.isFinite(x) ? (Math.round(x * 10) / 10).toString() : "–";
const r2 = x => Number.isFinite(x) ? x.toFixed(2) : "–";
const safeUrl = u => /^https:\/\//i.test(String(u || "")) ? String(u) : "";

// ---------- Published data ----------
const SRC = {
  epaTrees: ["US EPA: Using trees and vegetation to reduce heat islands", "https://www.epa.gov/heatislands/using-trees-and-vegetation-reduce-heat-islands"],
  epaPave: ["US EPA: Using cool pavements to reduce heat islands", "https://www.epa.gov/heatislands/using-cool-pavements-reduce-heat-islands"],
  epaRoof: ["US EPA: Using green roofs to reduce heat islands", "https://www.epa.gov/heatislands/using-green-roofs-reduce-heat-islands"],
  lbnl: ["Pomerantz & Akbari (Lawrence Berkeley National Laboratory): cooler reflective pavements", "https://escholarship.org/uc/item/85f4j7pj"],
  albedo: ["Caltrans cool pavements review (pavement albedo table from the American Concrete Pavement Association)", "https://dot.ca.gov/-/media/dot-media/programs/research-innovation-system-information/documents/preliminary-investigations/cool-pavements-pi-a11y.pdf"],
  baf: ["Berlin Senate Department: Calculating the Biotope Area Factor", "https://www.berlin.de/sen/uvk/en/nature-and-green/landscape-planning/baf-biotope-area-factor/calculating-the-baf/"],
  bafT: ["Berlin Senate Department: BAF target values by type of use", "https://www.berlin.de/sen/uvk/en/nature-and-green/landscape-planning/baf-biotope-area-factor/areas-of-application/"],
  tree: ["MIT Senseable City Lab: Treepedia Green View Index", "https://senseable.mit.edu/treepedia"],
  treeV: ["World Economic Forum: Treepedia Green View Index by city", "https://www.weforum.org/stories/2017/07/these-global-cities-have-the-most-trees/"],
  maps: ["Sallis et al. (2015), MAPS-Mini streetscape audit, Preventing Chronic Disease (CDC)", "https://www.cdc.gov/pcd/issues/2015/15_0098.htm"],
  mapsF: ["MAPS-Mini audit form and scoring (Stanford, revised 2016)", "https://yeah.gatech.edu/wp-content/uploads/2020/01/MAPS.pdf"],
  who: ["WHO Global Air Quality Guidelines (2021)", "https://www.who.int/news-room/q-a-detail/who-global-air-quality-guidelines"],
  whoT: ["WHO 2021 guideline levels and interim targets (table)", "https://www.airclim.org/who-air-quality-guidelines"],
  irc: ["IRC:103-2012 Guidelines for Pedestrian Facilities, via ITDP's footpath design handout", "https://www.itdp.in/wp-content/uploads/2014/04/11.-Footpath-Design_Handout.pdf"],
  irc86: ["Minimum kerbed urban road width 5.5 m (IRC 86), via the CCMC street design guidebook", "https://changing-transport.org/wp-content/uploads/Vol-4_CCMC_Quick-reference-guidebook-for-street-design.pdf"],
};
const link = k => `<a href="${esc(SRC[k][1])}" target="_blank" rel="noopener">${esc(SRC[k][0])}</a>`;

// Ground surfaces: solar reflectance (albedo) and Berlin BAF weighting factor
const MAT = {
  asphalt:       {n: "Asphalt", baf: 0},
  concrete:      {n: "Concrete", alb: 0.25, baf: 0},
  sealed_paving: {n: "Slabs or pavers set in concrete", alb: 0.25, baf: 0},
  loose_paving:  {n: "Pavers on sand (partly sealed)", alb: 0.25, baf: 0.1},
  gravel_soil:   {n: "Gravel, sand or bare earth", alb: 0.25, baf: 0.2},
  grass_paving:  {n: "Grass pavers", alb: 0.25, baf: 0.4, half: true},
  planted:       {n: "Grass, shrubs, planted soil", baf: 1.0, veg: true},
  water:         {n: "Water", baf: 0.5, veg: true},
};
const MKEYS = Object.keys(MAT);
const ALB_ASPH = {new: 0.075, weathered: 0.125}; // 0.05-0.10 new, 0.10-0.15 weathered
const T_MAX = 67;      // EPA: conventional paving reaches 48-67 °C at peak
const SLOPE = 40;      // LBNL: about 4 °C cooler per 0.1 more albedo
const T_VEG = 36;      // EPA: green roofs up to 31 °C (56 °F) cooler than conventional ones: 67 - 31
const SHADE = 18;      // EPA: shaded surfaces 11-25 °C cooler; midpoint
const tSun = a => T_MAX - SLOPE * (a - 0.05);
const matT = (k, age) => {
  const m = MAT[k];
  if (m.veg) return T_VEG;
  const a = k === "asphalt" ? ALB_ASPH[age] ?? ALB_ASPH.weathered : m.alb;
  return m.half ? (tSun(a) + T_VEG) / 2 : tSun(a);
};
const BAF_TARGET = 0.30;  // Berlin target for technical infrastructure, commercial use and key areas
const GVI_BEST = 29.3;    // Singapore, top of Treepedia's list
const GVI_CITIES = [["Paris", 8.8], ["Los Angeles", 15.2], ["Boston", 18.2], ["Amsterdam", 20.6], ["Sydney", 25.9], ["Singapore", 29.3]];

// WHO 2021: AQG level and interim targets for 24-hour means, µg/m³ -> score
const AIR = {
  pm25: {n: "PM2.5", pts: [[15, 100], [25, 80], [37.5, 60], [50, 40], [75, 20], [150, 0]], aqg: 15},
  pm10: {n: "PM10", pts: [[45, 100], [50, 80], [75, 60], [100, 40], [150, 20], [300, 0]], aqg: 45},
  no2:  {n: "NO2",  pts: [[25, 100], [50, 60], [120, 20], [240, 0]], aqg: 25},
};
const band = (c, pts) => {
  if (c <= pts[0][0]) return 100;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (c <= x1) return y0 + (y1 - y0) * (c - x0) / (x1 - x0);
  }
  return 0;
};

// MAPS-Mini: 12 segment items + 3 crossing items, 21 points in all
const MAPS = [["commercial", "Commercial street", 1], ["parks", "Public parks", 2], ["transit", "Transit stops", 2], ["benches", "Benches or seating", 1],
  ["lights", "Street lights", 2], ["maintained", "Buildings well kept", 1], ["no_graffiti", "No graffiti", 1], ["bike", "Bike path", 2],
  ["sidewalk", "Footpath present", 1], ["no_hazards", "No major trip hazards", 1], ["buffer", "Buffer between footpath and traffic", 1],
  ["cover", "Trees or awnings over the footpath", 2], ["signal", "Pedestrian walk signal", 1], ["ramps", "Kerb ramps", 2], ["crosswalk", "Marked crosswalk", 1]];
const MAPS_MAX = MAPS.reduce((a, m) => a + m[2], 0); // 21

const LENSES = [
  {k: "heat", n: "Urban heat", c: "#ff8a5c", s: "US EPA heat-island data"},
  {k: "air", n: "Air pollution", c: "#9cc2ff", s: "WHO 2021 air-quality guidelines"},
  {k: "sus", n: "Environmental sustainability", c: "#e6d36a", s: "Berlin Biotope Area Factor"},
  {k: "bio", n: "Biodiversity", c: "#7fe09a", s: "MIT Treepedia Green View Index"},
  {k: "walk", n: "Walkability", c: "#d7a6ff", s: "MAPS-Mini walking audit"},
];

// Redesign parts and their real sizes (metres)
const PARTS = {
  tree: {n: "Street tree", pt: 1, h: 6, w: 4},
  bench: {n: "Bench", pt: 1, h: 0.8, w: 1.8},
  light: {n: "Street light", pt: 1, h: 7, w: 0.3},
  bollard: {n: "Bollard", pt: 1, h: 0.9, w: 0.2, road: 1},
  bin: {n: "Litter bin", pt: 1, h: 1, w: 0.6},
  bike_rack: {n: "Bike rack", pt: 1, h: 0.8, w: 1.5},
  bus_shelter: {n: "Bus shelter", pt: 1, h: 2.6, w: 4},
  kerb_ramp: {n: "Kerb ramp with tactile paving", pt: 1, h: 0, w: 1.2, road: 1},
  walk_signal: {n: "Pedestrian signal", pt: 1, h: 3, w: 0.3},
  footpath: {n: "New or wider footpath", mat: "sealed_paving", take: 1},
  planting: {n: "Planting strip", mat: "planted", take: 1, hold: 1},
  rain_garden: {n: "Rain garden", mat: "planted", take: 1, hold: 1},
  permeable: {n: "Permeable paving", mat: "loose_paving"},
  grass_pavers: {n: "Grass pavers", mat: "grass_paving"},
  cycle_lane: {n: "Cycle lane", take: 1},
  zebra: {n: "Zebra crossing"},
  refuge: {n: "Pedestrian refuge island", mat: "sealed_paving", take: 1, hold: 1},
};
const HOLDERS = new Set(["footpath", "planting", "rain_garden", "refuge"]);

// ---------- Claude prompts ----------
const MAPS_RULES = `commercial: 0 residential, 1 commercial; parks: 0, 1, or 2 for two or more; transit: stops visible 0, 1, 2; benches 0/1; lights 0 none, 1 some, 2 ample; maintained: 1 if all buildings are well maintained, else 0; no_graffiti: 1 if no graffiti or tagging (murals don't count), else 0; bike: 0 none, 1 painted lane, 2 physically separated; sidewalk: 1 if a footpath is present; no_hazards: 1 if the footpath has no major trip hazards (heaves, big cracks, missing sections, overgrowth), 0 if it has any or there is no footpath; buffer: 1 if there is a strip (planting, trees, parking) between the footpath and moving traffic; cover: 0 for 0-25% of the footpath under trees or awnings (or no footpath), 1 for 26-75%, 2 for 76-100%; signal: 1 if a pedestrian walk signal is visible; ramps: 0 none, 1 at one kerb, 2 at both kerbs of a crossing; crosswalk: 1 if a marked crosswalk is visible.`;

const SURVEY_PROMPT = `You are the survey step of UrbanLens, a street-audit tool. Measure what is visible in this street photo. Do not judge it or redesign it; only estimate.

Return only JSON in exactly this shape:
{"scene":"one sentence describing the place",
"city":"city, country if signs, vehicles, scripts or landmarks make it clear, else empty string",
"camera_height_m":1.6,
"horizon_y":0.45,
"ground_polygon":[[0,1],[0,0.6],[1,0.6],[1,1]],
"carriageway_polygon":[[0.3,1],[0.45,0.5],[0.55,0.5],[0.7,1]],
"footpath_polygons":[[[0,1],[0.4,0.5],[0.45,0.5],[0.3,1]]],
"ground_cover_pct":{"asphalt":0,"concrete":0,"sealed_paving":0,"loose_paving":0,"gravel_soil":0,"grass_paving":0,"planted":0,"water":0},
"asphalt_condition":"new or weathered",
"ground_shaded_pct":0,
"green_view_pct":0,
"trees":0,"shrubs":false,"ground_plants":false,"vertical_green":false,
"traffic":"none, light, moderate or heavy","moving_vehicles":0,"parked_vehicles":0,
"litter":"none, some or lots",
"footpath_width_m":{"left":0,"right":0},
"carriageway_width_m":0,
"maps":{"commercial":0,"parks":0,"transit":0,"benches":0,"lights":0,"maintained":0,"no_graffiti":0,"bike":0,"sidewalk":0,"no_hazards":0,"buffer":0,"cover":0,"signal":0,"ramps":0,"crosswalk":0}}

Rules:
- Coordinates are fractions of the image: x from 0 (left) to 1 (right), y from 0 (top) to 1 (bottom). Polygons have 4 to 12 points and follow the real edges as closely as you can.
- horizon_y: the height of the eye-level horizon, where the edges of the road would meet in the distance. For a camera looking down it can be above the top of the image (below 0).
- camera_height_m: about 1.6 for a photo taken standing on the street; higher for a bridge, bus or building.
- ground_polygon: all visible ground (roads, footpaths, verges, plazas, medians, ground under parked cars). Not buildings, walls, sky.
- carriageway_polygon: the part of the ground vehicles use, including parking lanes. [] if none.
- footpath_polygons: each footpath or pedestrian area. [] if none.
- ground_cover_pct: percent of the visible ground in each class, summing to 100. sealed_paving = slabs, tiles or pavers set in concrete or with closed joints; loose_paving = pavers or bricks with open sand joints; gravel_soil = gravel, sand or bare earth; grass_paving = grass-filled pavers; planted = grass, shrubs, flower beds, tree pits with soil; water = ponds, fountains, canals.
- ground_shaded_pct: percent of the visible ground in shade in this photo.
- green_view_pct: percent of the whole image covered by living plants (trees, shrubs, grass), as in MIT Treepedia's Green View Index.
- footpath_width_m and carriageway_width_m in metres (0 if absent), estimated from lane widths (about 3 m), cars (about 1.8 m wide) and people.
- maps is the MAPS-Mini streetscape audit for the street segment in view and its nearest crossing: ${MAPS_RULES}`;

const PLAN_PROMPT = survey => `You are the planning step of UrbanLens. Redesign the street in this photo for people and sustainability (less heat, more plants and permeable ground, better walking), using only the parts below, each placed where it can physically go in THIS photo. Keep the buildings.

The survey of the photo (coordinates are fractions of image width and height):
${JSON.stringify(survey)}

Point parts (give x, y where its base touches the ground): tree, bench, light, bollard, bin, bike_rack, bus_shelter, kerb_ramp, walk_signal.
Area parts (give a ground polygon): footpath (new or wider footpath; say "permeable":true for pavers on sand), planting (planting strip with soil, grass and shrubs; trees can stand in it), rain_garden, permeable (replace sealed paving with pavers on sand), grass_pavers, cycle_lane (say "protected":true if separated from traffic), zebra (across the carriageway), refuge (pedestrian island in the middle of the road).

UrbanLens rejects any part that breaks these rules:
1. It sits on the visible ground (inside ground_polygon), below the horizon.
2. Trees, benches, lights, bins, bike racks, shelters and signals never stand in the carriageway unless inside a footpath, planting, rain garden or refuge area you add.
3. A footpath you add is at least 1.8 m wide (IRC:103 clear walking zone).
4. A tree on an existing footpath needs that footpath to be at least 2.8 m wide (1.8 m walking zone + 1 m planting zone); otherwise put it in a planting strip at least 1 m wide.
5. Trees are at least 5 m apart.
6. A zebra crossing lies across the carriageway.
7. Unless you close the street to cars ("car_free":true), at least 5.5 m of carriageway stays (minimum kerbed urban road).
Use 6 to 16 parts. Put each tree's base at its own point, along the street on both sides where there is room. Polygons have 4 to 10 points. Areas you add for the street edges should follow the edge of the existing carriageway.

Return only JSON:
{"summary":"two sentences on the idea","car_free":false,
 "parts":[{"type":"tree","x":0.2,"y":0.8,"why":"short reason"},{"type":"planting","polygon":[[0.1,1],[0.4,0.55],[0.42,0.55],[0.2,1]],"why":"short reason"}]}`;

const AIR_PROMPT = city => `Find the most recent measured outdoor air quality in ${city}: PM2.5, PM10 and NO2 as 24-hour average concentrations in µg/m³, from an official monitoring network or a reputable source that publishes station measurements (for example a national pollution control board, AQICN, IQAir or OpenAQ). Prefer today's or yesterday's 24-hour average. If a source only gives an AQI number, leave that pollutant null rather than converting it. Return only JSON:
{"city":"","station":"station or area","date":"YYYY-MM-DD","pm25":null,"pm10":null,"no2":null,"averaging":"24-hour, hourly, monthly or annual","source_name":"","source_url":"https://..."}`;

// ---------- State ----------
const L = {img: null, blob: null, name: "", survey: null, air: null, plan: null, res: null, view: "plan"};
let sampler = null, busy = false;
const status = (t, err) => { $("lStatus").textContent = t; $("lStatus").className = err ? "err" : ""; };

async function getSample() {
  if (sampler !== null) return sampler;
  sampler = async (prompt, opts = {}) => {
    const images = opts.images || [];
    const encoded = await Promise.all(images.map(blob => new Promise((resolve, reject) => {
      const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob);
    })));
    const response = await fetch("/api/analyze", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({prompt, images:encoded, maxTokens:2200})});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `AI request failed (${response.status})`);
    return {text:data.response};
  };
  sampler.limits = async () => ({webSearch:false, images:true});
  return sampler;
}
async function prep(blob, max = 1280) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const out = await new Promise(r => c.toBlob(r, "image/jpeg", 0.9));
  const img = new Image(); img.src = URL.createObjectURL(out); await img.decode();
  return {blob: out, img};
}

// ---------- Cleaning Claude's answers ----------
const pt = p => Array.isArray(p) && p.length >= 2 ? [clamp(num(p[0]), -0.2, 1.2), clamp(num(p[1]), -0.5, 1.2)] : null;
const poly = a => Array.isArray(a) ? a.map(pt).filter(Boolean) : [];
function cleanSurvey(v) {
  const g = v.ground_cover_pct || {};
  const tot = MKEYS.reduce((a, k) => a + Math.max(0, num(g[k])), 0);
  const cover = Object.fromEntries(MKEYS.map(k => [k, tot ? Math.max(0, num(g[k])) / tot * 100 : (k === "asphalt" ? 100 : 0)]));
  const m = v.maps || {};
  const maps = Object.fromEntries(MAPS.map(([k, , mx]) => [k, clamp(Math.round(num(m[k])), 0, mx)]));
  const fw = v.footpath_width_m || {};
  return {
    scene: String(v.scene || ""), city: String(v.city || ""),
    camera_height_m: clamp(num(v.camera_height_m, 1.6), 1, 40), horizon_y: clamp(num(v.horizon_y, 0.45), -2, 0.95),
    ground_polygon: poly(v.ground_polygon), carriageway_polygon: poly(v.carriageway_polygon),
    footpath_polygons: (Array.isArray(v.footpath_polygons) ? v.footpath_polygons : []).map(poly).filter(p => p.length >= 3),
    ground_cover_pct: cover, asphalt_condition: /new/i.test(v.asphalt_condition) ? "new" : "weathered",
    ground_shaded_pct: clamp(num(v.ground_shaded_pct), 0, 100), green_view_pct: clamp(num(v.green_view_pct), 0, 100),
    trees: Math.max(0, Math.round(num(v.trees))), shrubs: !!v.shrubs, ground_plants: !!v.ground_plants, vertical_green: !!v.vertical_green,
    traffic: (String(v.traffic || "").match(/none|light|moderate|heavy/i) || ["moderate"])[0].toLowerCase(),
    moving_vehicles: Math.max(0, Math.round(num(v.moving_vehicles))), parked_vehicles: Math.max(0, Math.round(num(v.parked_vehicles))),
    litter: (String(v.litter || "").match(/none|some|lots/i) || ["some"])[0].toLowerCase(),
    footpath_width_m: {left: Math.max(0, num(fw.left)), right: Math.max(0, num(fw.right))},
    carriageway_width_m: Math.max(0, num(v.carriageway_width_m)), maps,
  };
}
function cleanPlan(v) {
  const parts = (Array.isArray(v.parts) ? v.parts : []).slice(0, 20).map((p, i) => {
    const type = String(p.type || "").toLowerCase().replace(/[\s-]+/g, "_");
    if (!PARTS[type]) return null;
    const o = {id: i + 1, type, why: String(p.why || ""), protected: !!p.protected, permeable: !!p.permeable};
    if (PARTS[type].pt) { const q = pt([p.x, p.y]); if (!q) return null; o.x = q[0]; o.y = q[1]; }
    else { o.polygon = poly(p.polygon); if (o.polygon.length < 3) return null; }
    return o;
  }).filter(Boolean);
  parts.forEach((p, i) => p.id = i + 1);
  return {summary: String(v.summary || ""), car_free: !!v.car_free, parts};
}
function cleanAir(v) {
  const n = x => x === null || x === undefined || x === "" || !Number.isFinite(+x) || +x < 0 || +x > 2000 ? null : +x;
  return {city: String(v.city || ""), station: String(v.station || ""), date: String(v.date || ""),
    pm25: n(v.pm25), pm10: n(v.pm10), no2: n(v.no2), averaging: String(v.averaging || ""),
    source_name: String(v.source_name || ""), source_url: safeUrl(v.source_url)};
}

// ---------- Geometry and masks (analysis size) ----------
function geom(survey, W, H) {
  const yH = survey.horizon_y * H, h = survey.camera_height_m;
  const f = (W / 2) / Math.tan(32.5 * Math.PI / 180); // assume a 65° horizontal field of view (phone main camera)
  const below = y => Math.max(1, y - yH);
  return {W, H, yH, h, f,
    pxPerM: y => below(y) / h,                 // lateral pixels per metre on the ground at row y
    ground: (x, y) => { const Z = f * h / below(y); return [(x - W / 2) * h / below(y), Z]; }};
}
function mask(W, H, draw) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; draw(x);
  const d = x.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  return m;
}
const polyPath = (x, p, W, H) => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a * W, b * H) : x.moveTo(a * W, b * H)); x.closePath(); };
const polyMask = (p, W, H) => mask(W, H, x => { if (p.length >= 3) { polyPath(x, p, W, H); x.fill(); } });
const count = m => { let n = 0; for (let i = 0; i < m.length; i++) n += m[i]; return n; };
const andCount = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i] & b[i]; return n; };
function rowSpan(m, W, y) { let n = 0; const o = Math.round(y) * W; for (let x = 0; x < W; x++) n += m[o + x]; return n; }
function rowsOf(m, W, H) { let a = H, b = -1; for (let y = 0; y < H; y++) if (rowSpan(m, W, y)) { if (y < a) a = y; b = y; } return [a, b]; }

// ---------- Placement checks ----------
function checkPlan(plan, survey, W, H) {
  const G = geom(survey, W, H);
  const gm = survey.ground_polygon.length >= 3 ? polyMask(survey.ground_polygon, W, H) : mask(W, H, x => x.fillRect(0, Math.max(0, G.yH), W, H));
  const cm = polyMask(survey.carriageway_polygon, W, H);
  const fm = mask(W, H, x => survey.footpath_polygons.forEach(p => { polyPath(x, p, W, H); x.fill(); }));
  const accepted = [], out = [];
  const taken = new Uint8Array(W * H); // road space given to other uses
  const holder = new Uint8Array(W * H);
  const newAreas = [];
  // carriageway width before, at three rows between the horizon and the bottom
  const [ca, cb] = rowsOf(cm, W, H);
  const rows = ca <= cb ? [0.35, 0.6, 0.85].map(t => Math.round(ca + (cb - ca) * t)).filter(y => y > G.yH + 2) : [];
  const roadW = y => rowSpan(cm, W, y) / G.pxPerM(y);
  const roadAfter = y => { let n = 0; const o = y * W; for (let x = 0; x < W; x++) n += cm[o + x] & !taken[o + x]; return n / G.pxPerM(y); };
  const minRoad0 = rows.length ? Math.min(...rows.map(roadW)) : 0;
  const trees = [];
  const areas = plan.parts.filter(p => !PARTS[p.type].pt), points = plan.parts.filter(p => PARTS[p.type].pt);
  for (const p of areas) {
    const pm = polyMask(p.polygon, W, H), n = count(pm), onG = andCount(pm, gm);
    const [ra, rb] = rowsOf(pm, W, H);
    const mid = Math.round((ra + rb) / 2);
    p.width_m = rb >= 0 && mid > G.yH ? rowSpan(pm, W, mid) / G.pxPerM(mid) : 0;
    p.depth_rows = [ra, rb];
    let bad = "";
    if (!n) bad = "Its outline is empty.";
    else if (ra < G.yH) bad = "Part of it is above the horizon, so it isn't on the ground.";
    else if (onG / n < 0.7) bad = `Only ${r0(onG / n * 100)}% of it is on the visible ground.`;
    else if (p.type === "zebra" && andCount(pm, cm) / n < 0.5) bad = "A zebra crossing has to lie across the carriageway, and this one mostly doesn't.";
    else if (p.type === "footpath" && p.width_m < 1.8) bad = `About ${r1(p.width_m)} m wide; a footpath needs at least 1.8 m of clear walking width (IRC:103).`;
    else if ((p.type === "planting" || p.type === "rain_garden") && p.width_m < 1.0) bad = `About ${r1(p.width_m)} m wide; a planting strip needs at least 1 m.`;
    if (!bad && PARTS[p.type].take && !plan.car_free && rows.length) {
      const save = taken.slice();
      for (let i = 0; i < pm.length; i++) if (pm[i] && cm[i]) taken[i] = 1;
      const after = Math.min(...rows.map(roadAfter));
      if (after < 5.5 && after < minRoad0 - 0.3) { taken.set(save); bad = `It would leave only about ${r1(after)} m of carriageway; a kerbed urban road needs at least 5.5 m.`; }
    }
    p.ok = !bad; p.check = bad || (p.width_m ? `Fits: about ${r1(p.width_m)} m wide, on the ground.` : "Fits on the ground.");
    p.mask = pm;
    if (p.ok) { accepted.push(p); newAreas.push(p); if (HOLDERS.has(p.type)) for (let i = 0; i < pm.length; i++) holder[i] |= pm[i]; }
    out.push(p);
  }
  for (const p of points) {
    const x = Math.round(p.x * W), y = Math.round(p.y * H), i = clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1);
    const inside = x >= 0 && x < W && y >= 0 && y < H;
    let bad = "";
    if (!inside) bad = "Its base is outside the photo.";
    else if (y <= G.yH + 2) bad = "Its base is at or above the horizon, so it would float.";
    else if (!gm[i]) bad = "Its base isn't on the ground (it would stand on a building, a wall or the sky).";
    else if (!PARTS[p.type].road && cm[i] && !holder[i]) bad = "It would stand in the carriageway, in the way of traffic.";
    else if (p.type === "tree") {
      const inArea = newAreas.filter(a => a.mask[i]);
      const soil = inArea.some(a => a.type === "planting" || a.type === "rain_garden" || a.type === "refuge");
      const fp = inArea.find(a => a.type === "footpath");
      if (!soil && fp && fp.width_m < 2.8) bad = `The new footpath here is about ${r1(fp.width_m)} m wide; a tree in it needs 2.8 m (1.8 m walking zone + 1 m planting zone).`;
      else if (!soil && !fp && fm[i]) {
        const side = x < W / 2 ? "left" : "right", w = survey.footpath_width_m[side];
        if (w < 2.8) bad = `The ${side} footpath is about ${r1(w)} m wide; a tree there needs 2.8 m (1.8 m walking zone + 1 m planting zone).`;
      }
      if (!bad) {
        const g = G.ground(x, y);
        const near = trees.find(t => Math.hypot(t[0] - g[0], t[1] - g[1]) < 5);
        if (near) bad = "It is less than 5 m from another new tree.";
        else trees.push(g);
      }
    }
    p.ok = !bad; p.check = bad || "Fits: on the ground, out of the traffic lanes.";
    if (p.ok) accepted.push(p);
    out.push(p);
  }
  out.sort((a, b) => a.id - b.id);
  return {G, gm, cm, fm, accepted, parts: out, minRoad0};
}

// ---------- Lenses ----------
function lensScores(st, air) {
  const cov = st.cover, age = st.age;
  const tSunMean = MKEYS.reduce((a, k) => a + cov[k] / 100 * matT(k, age), 0);
  const T = Math.max(30, tSunMean - st.shade / 100 * SHADE);
  const heat = clamp((T_MAX - T) / (T_MAX - T_VEG) * 100, 0, 100);
  const baf = MKEYS.reduce((a, k) => a + cov[k] / 100 * MAT[k].baf, 0);
  const sus = clamp(baf / BAF_TARGET * 100, 0, 100);
  const bio = clamp(st.gvi / GVI_BEST * 100, 0, 100);
  const pts = MAPS.reduce((a, [k]) => a + (st.maps[k] || 0), 0);
  const walk = pts / MAPS_MAX * 100;
  let airS = null, airBy = null;
  if (air) for (const k of Object.keys(AIR)) if (air[k] !== null) { const s = band(air[k], AIR[k].pts); if (airS === null || s < airS) { airS = s; airBy = k; } }
  const vals = [heat, airS, sus, bio, walk].filter(v => v !== null);
  return {T, tSunMean, heat, baf, sus, bio, gvi: st.gvi, pts, walk, air: airS, airBy, total: vals.reduce((a, b) => a + b, 0) / vals.length};
}
function stateFromSurvey(s) {
  return {cover: {...s.ground_cover_pct}, age: s.asphalt_condition, shade: s.ground_shaded_pct, gvi: s.green_view_pct, maps: {...s.maps}};
}
function project(s, chk, W, H) {
  const st = stateFromSurvey(s), G = chk.G, gm = chk.gm, gN = count(gm) || 1;
  const used = new Uint8Array(W * H);
  const notes = [];
  const takeFrom = (share, overRoad) => {
    const order = overRoad ? ["asphalt", "concrete", "sealed_paving", "gravel_soil", "loose_paving"] : ["gravel_soil", "concrete", "sealed_paving", "asphalt", "loose_paving"];
    let left = share;
    for (const k of order) { const d = Math.min(left, st.cover[k]); st.cover[k] -= d; left -= d; if (left <= 1e-9) break; }
    return share - left;
  };
  for (const p of chk.accepted.filter(p => !PARTS[p.type].pt)) {
    const mat = p.type === "footpath" && p.permeable ? "loose_paving" : PARTS[p.type].mat;
    if (!mat) continue;
    let n = 0, road = 0;
    for (let i = 0; i < p.mask.length; i++) if (p.mask[i] && gm[i] && !used[i]) { n++; used[i] = 1; road += chk.cm[i]; }
    const share = n / gN * 100;
    const moved = takeFrom(share, road > n / 2);
    st.cover[mat] += moved;
  }
  // tree crowns: shade footprint on the ground and green pixels in the view
  const trees = chk.accepted.filter(p => p.type === "tree");
  const shadeM = mask(W, H, x => trees.forEach(t => {
    const X = t.x * W, Y = t.y * H, k = G.pxPerM(Y), rx = 2 * k, ry = Math.max(1, rx * (Y - G.yH) / G.f);
    x.beginPath(); x.ellipse(X, Y, rx, ry, 0, 0, Math.PI * 2); x.fill();
  }));
  const vegM = mask(W, H, x => {
    trees.forEach(t => { const X = t.x * W, Y = t.y * H, k = G.pxPerM(Y); x.beginPath(); x.ellipse(X, Y - 4 * k, 2 * k, 1.8 * k, 0, 0, Math.PI * 2); x.fill(); });
    chk.accepted.filter(p => p.type === "planting" || p.type === "rain_garden").forEach(p => { polyPath(x, p.polygon, W, H); x.fill(); });
  });
  st.shade = Math.min(100, st.shade + andCount(shadeM, gm) / gN * 100);
  st.gvi = Math.min(100, st.gvi + count(vegM) / (W * H) * 100);
  // MAPS-Mini items the plan changes
  const has = t => chk.accepted.filter(p => p.type === t).length;
  const m = st.maps;
  if (has("bench")) m.benches = 1;
  if (has("light")) m.lights = Math.max(m.lights, has("light") >= 3 ? 2 : 1);
  if (has("cycle_lane")) m.bike = Math.max(m.bike, chk.accepted.some(p => p.type === "cycle_lane" && p.protected) ? 2 : 1);
  if (has("footpath")) { m.sidewalk = 1; m.no_hazards = 1; }
  if (has("planting") || has("rain_garden") || (has("tree") && m.sidewalk)) m.buffer = m.sidewalk ? 1 : m.buffer;
  if (has("tree") >= 3 && m.sidewalk) m.cover = Math.min(2, m.cover + (has("tree") >= 6 ? 2 : 1));
  if (has("zebra")) m.crosswalk = 1;
  if (has("kerb_ramp")) m.ramps = Math.max(m.ramps, has("kerb_ramp") >= 2 ? 2 : 1);
  if (has("walk_signal")) m.signal = 1;
  if (has("bus_shelter")) m.transit = Math.min(2, m.transit + 1);
  return st;
}

// ---------- Drawing the to-scale sketch ----------
const FILL = {footpath: "#d6cfc1", planting: "#4f9a3a", rain_garden: "#3f8a63", permeable: "#c2b393", grass_pavers: "#8fae6a", cycle_lane: "#2f8f5b", refuge: "#cbc4b6"};
function drawSketch(cv, img, chk, s, showPlan) {
  const Wd = img.naturalWidth, Hd = img.naturalHeight;
  cv.width = Wd; cv.height = Hd;
  const x = cv.getContext("2d");
  x.drawImage(img, 0, 0);
  if (!showPlan || !chk) return;
  const k = Wd / chk.G.W, G = chk.G;
  const P = ([a, b]) => [a * Wd, b * Hd];
  const sc = yd => G.pxPerM(yd / k) * k; // display pixels per metre at display row yd
  const areas = chk.parts.filter(p => !PARTS[p.type].pt && p.ok);
  for (const p of areas) {
    x.save(); x.beginPath(); p.polygon.map(P).forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath();
    if (p.type === "zebra") {
      x.clip(); x.fillStyle = "rgba(40,40,40,.25)"; x.fill();
      const ys = p.polygon.map(q => q[1] * Hd), y0 = Math.min(...ys), y1 = Math.max(...ys), my = (y0 + y1) / 2, st = Math.max(3, 0.5 * sc(my));
      const xs = p.polygon.map(q => q[0] * Wd), x0 = Math.min(...xs), x1 = Math.max(...xs);
      x.fillStyle = "rgba(255,255,255,.92)";
      for (let a = x0; a < x1; a += 2 * st) x.fillRect(a, y0, st, y1 - y0);
    } else {
      x.fillStyle = (p.type === "footpath" && p.permeable ? FILL.permeable : FILL[p.type]) || "#ccc"; x.globalAlpha = 0.86; x.fill(); x.globalAlpha = 1;
      x.clip();
      if (p.type === "footpath" || p.type === "refuge" || p.type === "permeable" || p.type === "grass_pavers") {
        x.strokeStyle = "rgba(0,0,0,.18)"; x.lineWidth = 1;
        const ys = p.polygon.map(q => q[1] * Hd), y0 = Math.min(...ys), y1 = Math.max(...ys);
        for (let y = y1; y > y0;) { const st = Math.max(3, 0.6 * sc(y)); x.beginPath(); x.moveTo(0, y); x.lineTo(Wd, y); x.stroke(); y -= st * (y - G.yH * k) / (G.f * k) * 3 + 2; }
      }
      if (p.type === "planting" || p.type === "rain_garden") {
        x.fillStyle = "rgba(20,70,20,.55)";
        const xs = p.polygon.map(q => q[0] * Wd), ys = p.polygon.map(q => q[1] * Hd);
        for (let i = 0; i < 260; i++) { const a = Math.min(...xs) + Math.random() * (Math.max(...xs) - Math.min(...xs)), b = Math.min(...ys) + Math.random() * (Math.max(...ys) - Math.min(...ys)); const r = Math.max(1.5, 0.25 * sc(b)); x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
      }
      if (p.type === "cycle_lane") {
        const ys = p.polygon.map(q => q[1] * Hd), xs = p.polygon.map(q => q[0] * Wd), cy = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.7, cx = xs.reduce((a, b) => a + b) / xs.length, r = Math.max(4, 0.35 * sc(cy));
        x.strokeStyle = "#fff"; x.lineWidth = Math.max(1.5, r / 4);
        x.beginPath(); x.arc(cx - r, cy, r * 0.7, 0, 7); x.stroke(); x.beginPath(); x.arc(cx + r, cy, r * 0.7, 0, 7); x.stroke();
        x.beginPath(); x.moveTo(cx - r, cy); x.lineTo(cx, cy - r * 0.8); x.lineTo(cx + r, cy); x.stroke();
      }
    }
    x.restore();
    x.save(); x.beginPath(); p.polygon.map(P).forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath();
    x.strokeStyle = p.type === "zebra" ? "rgba(255,255,255,.9)" : "#1d2a1d"; x.lineWidth = Math.max(2, Wd / 500); x.stroke(); x.restore();
  }
  // point parts, far ones first
  const pts = chk.parts.filter(p => PARTS[p.type].pt && p.ok).sort((a, b) => a.y - b.y);
  for (const p of pts) {
    const X = p.x * Wd, Y = p.y * Hd, m = sc(Y);
    x.save(); x.lineWidth = Math.max(1, m * 0.05);
    const T = p.type;
    if (T === "tree") {
      const ry = Math.max(1, 2 * m * (Y - G.yH * k) / (G.f * k));
      x.fillStyle = "rgba(0,0,0,.28)"; x.beginPath(); x.ellipse(X, Y, 2 * m, ry, 0, 0, 7); x.fill();
      x.fillStyle = "#6b4a2b"; x.fillRect(X - 0.15 * m, Y - 2.6 * m, 0.3 * m, 2.6 * m);
      x.fillStyle = "rgba(62,142,47,.62)"; x.strokeStyle = "#1f5a17"; x.lineWidth = Math.max(1.5, 0.06 * m);
      x.beginPath(); x.ellipse(X, Y - 4 * m, 2 * m, 1.8 * m, 0, 0, 7); x.fill(); x.stroke();
      x.fillStyle = "rgba(31,90,23,.35)";
      for (const [dx, dy, r] of [[-0.9, -0.3, 0.8], [0.8, -0.5, 0.9], [0, 0.6, 0.9], [-0.3, -1, 0.7], [0.9, 0.5, 0.6]]) { x.beginPath(); x.arc(X + dx * m, Y - 4 * m + dy * m, r * m, 0, 7); x.fill(); }
    } else if (T === "light") {
      x.strokeStyle = "#2d3236"; x.lineWidth = Math.max(1.5, 0.15 * m); x.beginPath(); x.moveTo(X, Y); x.lineTo(X, Y - 7 * m); x.lineTo(X + 1.2 * m, Y - 7 * m); x.stroke();
      x.fillStyle = "#ffe07a"; x.fillRect(X + 0.8 * m, Y - 7 * m, 0.8 * m, 0.25 * m);
    } else if (T === "bench") {
      x.fillStyle = "#8a5a32"; x.fillRect(X - 0.9 * m, Y - 0.5 * m, 1.8 * m, 0.12 * m); x.fillRect(X - 0.9 * m, Y - 0.85 * m, 1.8 * m, 0.1 * m);
      x.fillStyle = "#333"; x.fillRect(X - 0.8 * m, Y - 0.5 * m, 0.08 * m, 0.5 * m); x.fillRect(X + 0.72 * m, Y - 0.5 * m, 0.08 * m, 0.5 * m);
    } else if (T === "bollard") {
      x.fillStyle = "#2d3236"; x.fillRect(X - 0.1 * m, Y - 0.9 * m, 0.2 * m, 0.9 * m); x.fillStyle = "#f0c419"; x.fillRect(X - 0.1 * m, Y - 0.8 * m, 0.2 * m, 0.08 * m);
    } else if (T === "bin") {
      x.fillStyle = "#2e5e3a"; x.fillRect(X - 0.3 * m, Y - 1 * m, 0.6 * m, 1 * m);
    } else if (T === "bike_rack") {
      x.strokeStyle = "#9aa1a6"; x.lineWidth = Math.max(1.5, 0.08 * m);
      for (let i = -1; i <= 1; i++) { x.beginPath(); x.arc(X + i * 0.5 * m, Y - 0.5 * m, 0.3 * m, Math.PI, 0); x.lineTo(X + i * 0.5 * m + 0.3 * m, Y); x.moveTo(X + i * 0.5 * m - 0.3 * m, Y - 0.5 * m); x.lineTo(X + i * 0.5 * m - 0.3 * m, Y); x.stroke(); }
    } else if (T === "bus_shelter") {
      x.fillStyle = "rgba(170,210,230,.55)"; x.fillRect(X - 2 * m, Y - 2.4 * m, 4 * m, 2.4 * m);
      x.fillStyle = "#2d3236"; x.fillRect(X - 2.1 * m, Y - 2.6 * m, 4.2 * m, 0.2 * m); x.fillRect(X - 2 * m, Y - 2.4 * m, 0.1 * m, 2.4 * m); x.fillRect(X + 1.9 * m, Y - 2.4 * m, 0.1 * m, 2.4 * m);
    } else if (T === "kerb_ramp") {
      const ry = Math.max(1, 0.6 * m * (Y - G.yH * k) / (G.f * k));
      x.fillStyle = "#f0c419"; x.fillRect(X - 0.6 * m, Y - ry, 1.2 * m, ry * 2);
    } else if (T === "walk_signal") {
      x.fillStyle = "#2d3236"; x.fillRect(X - 0.06 * m, Y - 3 * m, 0.12 * m, 3 * m); x.fillRect(X - 0.2 * m, Y - 3 * m, 0.4 * m, 0.6 * m);
      x.fillStyle = "#4cd964"; x.beginPath(); x.arc(X, Y - 2.6 * m, 0.1 * m, 0, 7); x.fill();
    }
    x.restore();
  }
  // number tags
  x.font = `700 ${Math.max(12, Math.round(Wd / 55))}px Barlow, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
  for (const p of chk.parts) {
    let X, Y;
    if (PARTS[p.type].pt) { X = p.x * Wd; Y = p.y * Hd - (p.type === "tree" ? 6.4 : p.type === "light" ? 7.6 : (PARTS[p.type].h + 0.6)) * sc(p.y * Hd); }
    else { const c = p.polygon.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]); X = c[0] / p.polygon.length * Wd; Y = c[1] / p.polygon.length * Hd; }
    X = clamp(X, 14, Wd - 14); Y = clamp(Y, 14, Hd - 14);
    const r = Math.max(10, Wd / 90);
    x.fillStyle = p.ok ? "#15181b" : "#d9480f"; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill();
    x.fillStyle = "#fff"; x.fillText(p.ok ? String(p.id) : "✕", X, Y + 1);
  }
}

// ---------- Rendering ----------
function render() {
  const R = L.res;
  if (!R) return;
  const b = R.before, a = R.after;
  $("lNow").textContent = r0(b.total);
  $("lAfter").textContent = a ? `→ ${r0(a.total)} with the redesign` : "";
  const val = (o, k) => k === "air" ? o.air : o[k];
  $("lBars").innerHTML = LENSES.map(L2 => {
    const vb = val(b, L2.k), va = a ? val(a, L2.k) : null;
    return `<div><div class="lab"><span>${esc(L2.n)}</span><span>${vb === null ? "no air data" : r0(vb)}${va !== null && va !== undefined && vb !== null ? " → " + r0(va) : ""}</span></div><div class="ltrack">${va !== null && va !== undefined ? `<i class="af" style="width:${clamp(va, 0, 100)}%"></i>` : ""}<i class="bf" style="width:${clamp(vb ?? 0, 0, 100)}%"></i></div></div>`;
  }).join("");
  const s = L.survey, sb = R.stB, sa = R.stA, air = L.air;
  const cov = st => MKEYS.filter(k => st.cover[k] > 0.05).map(k => `<tr><td>${esc(MAT[k].n)}</td><td>${r1(st.cover[k])}%</td><td>${MAT[k].veg ? "plants" : k === "asphalt" ? r2(ALB_ASPH[st.age]) : r2(MAT[k].alb)}</td><td>${r0(matT(k, st.age))} °C</td><td>${MAT[k].baf}</td></tr>`).join("");
  const scoreLine = (vb, va) => `<div class="sc">${vb === null ? "–" : r0(vb)}${va !== null && va !== undefined && vb !== null ? `<span>→ ${r0(va)}</span>` : ""}</div>`;
  const airRows = air ? Object.entries(AIR).map(([k, d]) => `<tr><td>${d.n}</td><td>${air[k] === null ? "not found" : r1(air[k]) + " µg/m³"}</td><td>${d.aqg} µg/m³</td><td>${air[k] === null ? "–" : r0(band(air[k], d.pts))}</td></tr>`).join("") : "";
  const mapsRows = MAPS.map(([k, n, mx]) => `<tr><td>${esc(n)}</td><td>${sb.maps[k]} / ${mx}</td><td>${sa ? sa.maps[k] + " / " + mx : ""}</td></tr>`).join("");
  const cities = GVI_CITIES.map(([c, v]) => `${c} ${v}%`).join(", ");
  const cards = [
    {k: "heat", meas: `Peak ground surface on a hot afternoon: about <b>${r0(b.T)} °C</b>${a ? ` → <b>${r0(a.T)} °C</b>` : ""}. Ground in shade: ${r0(sb.shade)}%${sa ? ` → ${r0(sa.shade)}%` : ""}.`,
     how: `<p>Each visible ground surface gets the peak temperature it reaches in full sun: conventional paving reaches up to 67 °C (EPA), each 0.1 more solar reflectance (albedo) makes a pavement about 4 °C cooler (LBNL), and planted ground stays about 31 °C cooler than conventional surfaces (EPA, green roofs). Shade lowers surface temperature by 11–25 °C (EPA); UrbanLens uses the midpoint, 18 °C, times the shaded share.</p>
       <table><tr><th>Surface</th><th>Share</th><th>Albedo</th><th>Sun</th><th>BAF</th></tr>${cov(sb)}</table>
       <p>Temperature = Σ share × sun temperature − shaded share × 18 °C. Score = (67 − T) ÷ (67 − 36) × 100.</p><p>${link("epaPave")}<br>${link("epaTrees")}<br>${link("epaRoof")}<br>${link("lbnl")}<br>${link("albedo")}</p>`},
    {k: "air", meas: air ? `Latest measured air in <b>${esc(air.city || $("lCity").value)}</b>${air.station ? " (" + esc(air.station) + ")" : ""}${air.date ? ", " + esc(air.date) : ""}: worst against WHO is <b>${b.airBy ? AIR[b.airBy].n : "–"}</b>. A street redesign doesn't change a city's air, so this score stays the same after.` : "No air data yet: type the city and run again.",
     how: `<p>Each pollutant's 24-hour level is compared with the WHO 2021 guideline and its interim targets: meeting the guideline scores 100, interim target 4 scores 80, target 3 scores 60, target 2 scores 40, target 1 scores 20, and twice target 1 scores 0, with straight lines between. The lens takes the worst pollutant, like an air-quality index.</p>
       ${air ? `<table><tr><th>Pollutant</th><th>Measured</th><th>WHO 24 h</th><th>Score</th></tr>${airRows}</table><p>Averaging: ${esc(air.averaging || "not stated")}. Source: ${air.source_url ? `<a href="${esc(air.source_url)}" target="_blank" rel="noopener">${esc(air.source_name || air.source_url)}</a>` : esc(air.source_name || "not given")} (found by Claude's web search).</p>` : ""}
       <p>${link("who")}<br>${link("whoT")}</p>`},
    {k: "sus", meas: `Biotope Area Factor <b>${r2(b.baf)}</b>${a ? ` → <b>${r2(a.baf)}</b>` : ""}; Berlin's target for infrastructure and commercial areas is 0.30.`,
     how: `<p>BAF = ecologically effective area ÷ total area. Each ground surface is weighted by how much it does for soil, water, plants and animals: sealed asphalt, concrete and slabs 0, pavers on sand 0.1, gravel or bare earth 0.2, grass pavers 0.4, water 0.5, vegetation on real soil 1.0 (see the BAF column under Urban heat).</p><p>Score = BAF ÷ 0.30 × 100, capped at 100.</p><p>${link("baf")}<br>${link("bafT")}</p>`},
    {k: "bio", meas: `Green View Index <b>${r1(b.gvi)}%</b>${a ? ` → <b>${r1(a.gvi)}%</b>` : ""} of the view is living plants. For comparison: ${cities}.`,
     how: `<p>Treepedia measures the share of a street-level view covered by vegetation. Green, layered vegetation is the habitat a street can offer birds and insects, so UrbanLens scores it against the greenest city on Treepedia's list, Singapore (29.3%).</p><p>Score = GVI ÷ 29.3 × 100, capped at 100. Plants seen now: ${s.trees} trees${s.shrubs ? ", shrubs" : ""}${s.ground_plants ? ", grass or ground plants" : ""}${s.vertical_green ? ", green walls" : ""}.</p><p>${link("tree")}<br>${link("treeV")}</p>`},
    {k: "walk", meas: `MAPS-Mini <b>${b.pts} of 21</b> points${a ? ` → <b>${a.pts} of 21</b>` : ""}. In the study, routes in the top fifth for adults averaged 59% of the points.`,
     how: `<p>The 15 MAPS-Mini items (12 for the street segment, 3 for the crossing), each scored 0–1 or 0–2 as on the audit form; total ÷ 21 × 100.</p><table><tr><th>Item</th><th>Now</th><th>After</th></tr>${mapsRows}</table><p>${link("maps")}<br>${link("mapsF")}</p>`},
  ];
  $("lCards").innerHTML = cards.map(c => {
    const L2 = LENSES.find(x => x.k === c.k), vb = c.k === "air" ? b.air : b[c.k], va = a ? (c.k === "air" ? a.air : a[c.k]) : null;
    return `<article class="lcard" style="--c:${L2.c}"><h3>${esc(L2.n)}</h3><p class="src">${esc(L2.s)}</p>${scoreLine(vb, va)}<p class="meas">${c.meas}</p><details><summary>How it's calculated</summary>${c.how}</details></article>`;
  }).join("");
  // plan
  if (L.plan && R.chk) {
    $("lPlan").hidden = false;
    $("lPlanSum").textContent = L.plan.summary + (L.plan.car_free ? " (Street closed to cars.)" : "");
    $("lParts").innerHTML = R.chk.parts.map(p => `<li class="${p.ok ? "" : "no"}"><span class="n">${p.ok ? p.id : "✕"}</span><div><b>${esc(PARTS[p.type].n)}${p.type === "cycle_lane" && p.protected ? " (protected)" : ""}${p.type === "footpath" && p.permeable ? " (permeable pavers)" : ""}</b> <span class="why">${esc(p.why)}</span><div class="chk">${p.ok ? "Placed. " : "Rejected. "}${esc(p.check)}</div></div></li>`).join("");
  } else $("lPlan").hidden = true;
  // what was measured
  $("lSaw").hidden = false;
  const row = (k, v) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`;
  $("lSawCols").innerHTML = `<div><h4>Ground and plants</h4><table>${MKEYS.filter(k => s.ground_cover_pct[k] > 0.05).map(k => row(MAT[k].n, r0(s.ground_cover_pct[k]) + "%")).join("")}${row("Asphalt condition", s.asphalt_condition)}${row("Ground in shade", r0(s.ground_shaded_pct) + "%")}${row("Green View Index", r1(s.green_view_pct) + "%")}${row("Trees", s.trees)}</table></div>
    <div><h4>Traffic, litter, footpaths</h4><table>${row("Traffic", s.traffic)}${row("Moving vehicles", s.moving_vehicles)}${row("Parked vehicles", s.parked_vehicles)}${row("Litter", s.litter)}${row("Left footpath", s.footpath_width_m.left ? r1(s.footpath_width_m.left) + " m" : "none")}${row("Right footpath", s.footpath_width_m.right ? r1(s.footpath_width_m.right) + " m" : "none")}${row("Carriageway", s.carriageway_width_m ? r1(s.carriageway_width_m) + " m" : "–")}${row("Camera height (assumed)", r1(s.camera_height_m) + " m")}</table></div>
    <div><h4>Scene</h4><p>${esc(s.scene)}</p><p class="note" style="color:#a8aba6">These are the AI's estimates from one photo, not survey measurements. The sketch uses the camera height and horizon above to work out each part's size in pixels: an object of height H standing at image row y is drawn (y − horizon) × H ÷ camera height pixels tall.</p></div>`;
  drawStage();
}
function drawStage() {
  const st = $("lStage");
  if (!L.img) return;
  let cv = st.querySelector("canvas");
  if (!cv) { st.innerHTML = ""; cv = document.createElement("canvas"); cv.setAttribute("role", "img"); st.appendChild(cv); }
  cv.setAttribute("aria-label", L.view === "plan" && L.res?.chk ? "Street photo with the redesign sketched on it to scale" : "Street photo");
  drawSketch(cv, L.img, L.res?.chk, L.survey, L.view === "plan");
  $("lView").hidden = !L.res?.chk;
  $("lvB").setAttribute("aria-pressed", String(L.view !== "plan")); $("lvP").setAttribute("aria-pressed", String(L.view === "plan"));
}
function compute() {
  const s = L.survey; if (!s) return;
  const W = 480, H = Math.round(480 * L.img.naturalHeight / L.img.naturalWidth);
  const chk = L.plan ? checkPlan(L.plan, s, W, H) : null;
  const stB = stateFromSurvey(s);
  const before = lensScores(stB, L.air);
  let stA = null, after = null;
  if (chk) { stA = project(s, chk, W, H); after = lensScores(stA, L.air); }
  L.res = {chk, stB, stA, before, after};
  render();
}

// ---------- Flow ----------
async function setPhoto(blob, name) {
  try {
    const {blob: b, img} = await prep(blob);
    L.blob = b; L.img = img; L.name = name || "photo"; L.survey = L.air = L.plan = L.res = null; L.view = "plan";
    $("lStage").innerHTML = ""; drawStage();
    ["lCards", "lBars"].forEach(i => $(i).innerHTML = ""); $("lNow").textContent = "–"; $("lAfter").textContent = ""; $("lPlan").hidden = $("lSaw").hidden = true;
    $("lGo").disabled = false;
    status(`Photo ready (${name || "upload"}). Check the city, then press Run the five lenses.`);
  } catch (e) { status("Couldn't read that image: " + (e.message || e), true); }
}
function pickJSON(t) {
  t = String(t || "").replace(/```(json)?/gi, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("the AI's answer had no JSON in it");
  return JSON.parse(t.slice(a, b + 1).replace(/,\s*([}\]])/g, "$1"));
}
async function ask(sample, prompt, opts, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await sample(prompt + "\n\nAnswer with the JSON object only, no other text.", {...opts, cache: false});
      return pickJSON(r.text);
    } catch (e) { last = e; if (e?.code === "not_granted" || e?.code === "rate_limited") throw e; }
  }
  throw last;
}
async function run() {
  if (busy || !L.blob) return;
  const sample = await getSample();
  if (!sample) { status("The AI service is unavailable. Check the Cloudflare Workers AI binding.", true); return; }
  busy = true; $("lGo").disabled = true;
  try {
    const lim = await sample.limits?.().catch(() => null);
    status("Step 1 of 3: the AI is surveying the photo (surfaces, shade, plants, traffic, litter, footpaths)…");
    const sv = await ask(sample, SURVEY_PROMPT, {images: [L.blob], modelTier: "complex"});
    L.survey = cleanSurvey(sv);
    if (!$("lCity").value.trim() && L.survey.city) $("lCity").value = L.survey.city;
    const city = $("lCity").value.trim();
    status("Step 2 of 3: drafting a redesign plan…");
    const airP = Promise.resolve(null);
    const planP = ask(sample, PLAN_PROMPT(L.survey), {images: [L.blob], modelTier: "complex"}).then(cleanPlan).catch(e => { console.warn(e); return {summary: "The AI's plan couldn't be read this time, so only today's scores are shown. Press Run again to retry the plan.", car_free: false, parts: []}; });
    const [air, plan] = await Promise.all([airP, planP]);
    L.air = air && (air.pm25 !== null || air.pm10 !== null || air.no2 !== null) ? air : null; L.plan = plan;
    status("Step 3 of 3: checking each change against where it can physically go and sketching it to scale…");
    compute();
    const ok = L.res.chk.parts.filter(p => p.ok).length, no = L.res.chk.parts.length - ok;
    status(`Done. ${ok} changes placed${no ? `, ${no} rejected by the placement checks` : ""}. Air quality is not inferred from photos; add verified monitoring data when available.`);
    saveRun(city);
  } catch (e) {
    status("The live run didn't finish (" + (e?.message || e?.code || e) + "). Check the Cloudflare AI setup and try again.", true);
  } finally { busy = false; $("lGo").disabled = !L.blob; }
}

async function saveRun(city) {
  try {
    const saved = {name:L.name, city, when:new Date().toLocaleDateString(), survey:L.survey, plan:L.plan ? {summary:L.plan.summary, car_free:L.plan.car_free, parts:L.plan.parts.map(({mask,...q})=>q)} : null, air:L.air};
    localStorage.setItem("urbanlens-latest-lens-run", JSON.stringify(saved));
  } catch (e) {}
}

const PICKS = [["King Koti Road, Hyderabad", "data/hyd/king-koti-road.jpg", "Hyderabad, India"], ["Abids, Hyderabad", "data/hyd/abids.jpg", "Hyderabad, India"], ["Main road, Hyderabad", "data/hyd/street-morning.jpg", "Hyderabad, India"], ["Market street (your photo)", "data/user/street-1.png", ""]];
$("lPicks").insertAdjacentHTML("beforeend", PICKS.map(([n], i) => `<button class="ghost" data-pick="${i}">${esc(n)}</button>`).join(""));
$("lPicks").addEventListener("click", async e => {
  const b = e.target.closest("button[data-pick]"); if (!b) return;
  const [n, u, c] = PICKS[+b.dataset.pick];
  if (+b.dataset.pick === 0 && await loadSaved()) return;
  try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); $("lCity").value = c; await setPhoto(await r.blob(), n); } catch (err) { status("Couldn't load that photo.", true); }
});
$("lFile").addEventListener("change", e => { const f = e.target.files?.[0]; if (f) { $("lCity").value = ""; setPhoto(f, f.name); } e.target.value = ""; });
$("lGo").addEventListener("click", run);
$("lvB").addEventListener("click", () => { L.view = "photo"; drawStage(); });
$("lvP").addEventListener("click", () => { L.view = "plan"; drawStage(); });
$("lSrc").innerHTML = Object.keys(SRC).map(k => `<li>${link(k)}</li>`).join("");

// A saved run, so the section isn't empty before anyone runs it
async function loadSaved() {
  try {
    const r = await fetch("data/lens-sample.json"); if (!r.ok) return;
    const j = await r.json();
    const img = await fetch(j.photo); if (!img.ok) return;
    await setPhoto(await img.blob(), j.name);
    $("lCity").value = j.city || "";
    L.survey = cleanSurvey(j.survey); L.plan = j.plan ? cleanPlan(j.plan) : null; L.air = j.air ? cleanAir(j.air) : null;
    compute();
    status(`Showing a saved run for ${j.name}${j.when ? " (" + j.when + ")" : ""}. Press Run the five lenses to run it live, or pick another photo.`);
    return true;
  } catch (e) { return false; }
}
loadSaved();
window.__ulLenses = L; // lets the tester read the last run
}
