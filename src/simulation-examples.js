export const simulationExamples=[
  {
    id:'pendel',title:'Pendel und Modellgrenzen',group:'Physik · Differentialgleichung',library:'ODEX',
    question:'Ab welchem Startwinkel weicht die Kleinwinkelnäherung sichtbar vom Pendelmodell ab?',
    change:'Starte mit 10°. Ändere nur den Startwinkel auf 60° und vergleiche die Periodendauern.',
    check:'Für kleine Winkel sollte die Periodendauer nahe bei 2π√(L/g) liegen. Erhöhe die Rechengenauigkeit und prüfe, ob die Abweichung bestehen bleibt.',
    code:`// Fadenpendel ohne Luftwiderstand: θ'' = −(g/L) sin(θ).
const length = 1.0;           // m
const gravity = 9.81;         // m/s²
const angleDegrees = 10;
const tolerance = 1e-8;

const angle = angleDegrees * Math.PI / 180;
const smallPeriod = 2 * Math.PI * Math.sqrt(length / gravity);
const solver = new ode.Solver(
  (_, [theta, speed]) => [speed, -gravity / length * Math.sin(theta)],
  2,
  { absoluteTolerance: tolerance, relativeTolerance: tolerance }
);
const solution = solver.integrate(0, [angle, 0]);
const points = [];
const crossings = [];

for (let i = 0; i <= 450; i++) {
  const t = i * 0.02;
  const [theta] = solution(t);
  const previous = points.at(-1);
  if (previous && previous[1] > 0 && theta <= 0) {
    // Nullstelle zwischen zwei Abtastpunkten interpolieren.
    crossings.push(t - 0.02 * (-theta) / (previous[1] - theta));
  }
  points.push([t, theta]);
}

const exact = crossings[1] - crossings[0];
chart("Auslenkung", "Zeit (s)", "Winkel (rad)", [
  { label: "Nichtlineares Modell", points },
  { label: "Kleinwinkelnäherung", points: points.map(([t]) =>
    [t, angle * Math.cos(2 * Math.PI * t / smallPeriod)]) }
]);
table("Modellvergleich", ["Startwinkel (°)", "Simulation T (s)", "Kleinwinkel T (s)"],
  [[angleDegrees, Number.isFinite(exact) ? exact : "Mehr Zeit nötig", smallPeriod]]);`
  },
  {
    id:'diffusion',title:'Diffusion selbst simulieren',group:'Physik · Zufallsmodell',library:'seedrandom · Simple Statistics',
    question:'Wie hängt die mittlere quadratische Verschiebung von der Schrittzahl ab?',
    change:'Ändere die Teilchenzahl und wiederhole den Lauf mit einem anderen Seed. Zeichne auf, wann die Simulationskurve stärker schwankt.',
    check:'Im verwendeten Gittermodell gilt ⟨r²⟩ = n · ℓ². Die Streuung einzelner Teilchen ist etwas anderes als die Unsicherheit des Mittelwerts.',
    code:`// Zufallsweg in 2D: pro Schritt geht jedes Teilchen in eine Richtung.
const particleCount = 250;
const steps = 80;
const stepLength = 1;    // frei gewählte Längeneinheit
const seed = "versuch-a";
const random = seedrandom(seed);
const directions = [[1,0], [0,1], [-1,0], [0,-1]];
const particles = Array.from({length: particleCount}, () => [0, 0]);
const mean = [[0, 0]];
let squares = [];

for (let n = 1; n <= steps; n++) {
  squares = particles.map(position => {
    const [dx, dy] = directions[Math.floor(random() * 4)];
    position[0] += dx * stepLength;
    position[1] += dy * stepLength;
    return position[0] ** 2 + position[1] ** 2;
  });
  mean.push([n, stats.mean(squares)]);
}

chart("Ausbreitung der Teilchen", "Schrittzahl", "Mittlere quadratische Verschiebung (LE²)", [
  { label: "Simulation", points: mean },
  { label: "Erwartungswert", points: mean.map(([n]) => [n, n * stepLength ** 2]) }
]);
table("Letzter Schritt", ["Seed", "Teilchen", "Mittelwert (LE²)", "Standardfehler (LE²)"],
  [[seed, particleCount, stats.mean(squares), stats.sampleStandardDeviation(squares) / Math.sqrt(particleCount)]]);`
  },
  {
    id:'schrittweite',title:'Schrittweite und Rechenfehler',group:'Numerik · Modellvalidierung',library:'ODEX',
    question:'Wie verändert eine kleinere Schrittweite den Fehler beim Euler-Verfahren?',
    change:'Probiere weitere Schrittweiten. Verändere danach die Abkühlkonstante k. Wann überschießt das Euler-Verfahren?',
    check:'Vergleiche bei gleicher Endzeit mit der analytischen Lösung. Prüfe, wie sich der Fehler bei Halbierung der Schrittweite ändert.',
    code:`const ambient = 21;       // °C
const initial = 78;       // °C
const k = 0.25;           // 1/min
const end = 16;           // min
const steps = [1, 2, 4, 8, 16, 32, 64, 128];

function rate(_, [temperature]) {
  return [-k * (temperature - ambient)];
}
const exact = ambient + (initial - ambient) * Math.exp(-k * end);
const solver = new ode.Solver(rate, 1).integrate(0, [initial]);
const errors = steps.map(count => {
  const dt = end / count;
  let temperature = initial;
  for (let i = 0; i < count; i++) temperature += dt * rate(0, [temperature])[0];
  return [dt, temperature, Math.abs(temperature - exact)];
}).reverse();

chart("Fehler des Euler-Verfahrens", "Schrittweite (min)", "Absoluter Fehler (°C)", [
  { label: "Endzeit " + end + " min", points: errors.map(([dt, , error]) => [dt, error]) }
]);
table("Schrittweitenversuch", ["Δt (min)", "Euler-Endwert (°C)", "Fehler (°C)"], errors);
log("Analytisch", exact, "ODEX", solver(end)[0]);`
  },
  {
    id:'monte-carlo',title:'Messunsicherheit mit Monte Carlo',group:'Statistik · Unsicherheit',library:'seedrandom · Simple Statistics',
    question:'Wie verändert sich die Unsicherheit einer Dichte, wenn die Volumenmessung ungenauer wird?',
    change:'Variiere nur die Volumenunsicherheit und wiederhole den Lauf für zwei Seeds. Vergleiche die Grenzen des 95-%-Intervalls.',
    check:'Das Beispiel nimmt unabhängige gleichverteilte Abweichungen innerhalb angegebener Grenzen an. Welche Annahmen passen zu eurem Messgerät?',
    code:`const mass = 54.0, massHalfWidth = 0.2;          // g
const volume = 20.0, volumeHalfWidth = 1.0;      // cm³
const draws = 4000;
const random = seedrandom("messung-01");
const deviations = (center, width) => center + (2 * random() - 1) * width;

if (volume - volumeHalfWidth <= 0) throw new Error("Volumen muss positiv sein.");
const densities = Array.from({length: draws}, () =>
  deviations(mass, massHalfWidth) / deviations(volume, volumeHalfWidth));
const minimum = stats.min(densities);
const maximum = stats.max(densities);
const width = (maximum - minimum) / 22;
const bins = width
  ? Array.from({length: 22}, (_, i) => [minimum + (i + 0.5) * width, 0])
  : [[minimum, 0]];
for (const value of densities) {
  const index = width ? Math.min(21, Math.floor((value - minimum) / width)) : 0;
  bins[index][1]++;
}
chart("Simulierte Dichten", "Dichte (g/cm³)", "Häufigkeit", [
  { label: "Monte Carlo", points: bins }
], "bar");
table("Zusammenfassung", ["Mittelwert", "Standardabweichung", "2,5-%-Quantil", "97,5-%-Quantil"],
  [[stats.mean(densities), stats.sampleStandardDeviation(densities),
    stats.quantile(densities, 0.025), stats.quantile(densities, 0.975)]]);`
  },
  {
    id:'kalibrierung',title:'Eigene Messdaten kalibrieren',group:'Datenanalyse · Regression',library:'Simple Statistics',
    question:'Ist eine Gerade als Kalibriermodell geeignet?',
    change:'Lade eine CSV mit zwei numerischen Spalten. Setze xColumn und yColumn auf die passenden Spaltennummern ab 0.',
    check:'Betrachte die Residuen. Ein systematisches Muster kann auf ein unpassendes Modell hindeuten, auch wenn R² hoch ist.',
    code:`// Beispielmessdaten, solange keine eigene CSV gewählt ist.
const demo = [[0,0.12], [10,0.44], [20,0.75], [30,1.08], [40,1.46], [50,1.88]];
const xColumn = 0, yColumn = 1;
const rows = csv.rows.length ? csv.rows : demo;
const points = rows.map(row => [number(row[xColumn]), number(row[yColumn])])
  .filter(pair => pair.every(Number.isFinite));
if (points.length < 3 || new Set(points.map(([x]) => x)).size < 2) {
  throw new Error("Mindestens drei Wertepaare und zwei verschiedene x-Werte nötig.");
}
const {m, b} = stats.linearRegression(points);
const fit = x => m * x + b;
const xs = points.map(([x]) => x);
const range = [stats.min(xs), stats.max(xs)];
const residuals = points.map(([x, y]) => [x, y - fit(x)]);

const xLabel = csv.headers[xColumn] || "Referenzwert";
const yLabel = csv.headers[yColumn] || "Sensorsignal (V)";
chart("Kalibrierkurve", xLabel, yLabel, [
  { label: "Messwerte", points, scatter: true },
  { label: "Lineare Regression", points: range.map(x => [x, fit(x)]) }
]);
chart("Residuen", xLabel, "Messwert − Modell", [
  { label: "Residuen", points: residuals, scatter: true },
  { label: "Nulllinie", points: range.map(x => [x, 0]) }
]);
const r2 = stats.rSquared(points, fit);
table("Modellparameter", ["Wertepaare", "Übersprungen", "Steigung", "Achsenabschnitt", "R²"],
  [[points.length, rows.length - points.length, m, b, Number.isFinite(r2) ? r2 : "Nicht definiert"]]);`
  },
  {
    id:'eigenes-modell',title:'Eigenes Modell starten',group:'Freies Labor · JavaScript',library:'ODEX · Simple Statistics · seedrandom',
    question:'Welche Vorhersage soll euer Modell machen und woran könnt ihr sie überprüfen?',
    change:'Ersetze das Beispiel durch eure Startwerte, Gleichungen und Messgrößen. Für einen ganz neuen Ansatz kannst du den Code vollständig leeren.',
    check:'Dokumentiert Einheiten, Modellannahmen und einen überprüfbaren Referenzfall. Variiert anschließend eine Größe nach der anderen.',
    code:`// Forschungsfrage:
// Annahmen und Einheiten:
// Referenzfall, mit dem ihr die Rechnung überprüft:

// Beispielgerüst: y = a · x + b. Hier setzt ihr euer Modell ein.
const a = 2;
const b = 1;
function model(x) {
  return a * x + b;
}
const points = Array.from({length: 21}, (_, x) => [x, model(x)]);
chart("Vorhersage", "x (LE)", "y (LE)", [{ label: "Modell", points }]);
table("Kontrollwert", ["x", "y"], [[0, model(0)]]);
log("Modellparameter:", a, b);`
  }
]
