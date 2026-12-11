// Shelf against record, for one item. Turn parts of the system on and off.
const WEEK = [
  { part: "opening", change: 500 },
  { part: "base", change: 200 }, // receipt
  { part: "base", change: -100 }, // release
  { part: "returns", change: 30 }, // return from job
  { part: "returns", change: -50 }, // write-off
  { part: null, change: -10 }, // taken, never recorded
];

function drift(on) {
  const total = (list) => list.reduce((sum, e) => sum + e.change, 0);
  const shelf = total(WEEK);
  const before = total(WEEK.filter((e) => e.part === "base" || on[e.part]));
  const adjustment = on.count ? shelf - before : 0;
  return { shelf, record: before + adjustment, adjustment };
}

console.assert(drift({}).shelf === 570 && drift({}).record === 100, "drift: receipts and releases only");
console.assert(drift({ opening: true, returns: true }).record === 580, "drift: all movements");
console.assert(drift({ count: true }).adjustment === 470, "drift: count only");

const sim = document.querySelector("#drift");
if (sim) {
  const show = () => {
    const on = Object.fromEntries([...sim.querySelectorAll("input")].map((i) => [i.name, i.checked]));
    const r = drift(on);
    sim.querySelector("[data-record]").textContent = r.record + " ft";
    sim.querySelector("[data-shelf]").textContent = r.shelf + " ft";
    sim.querySelector("[data-gap]").textContent = r.shelf - r.record + " ft";
    sim.querySelector("[data-adjustment]").textContent = on.count ? (r.adjustment > 0 ? "+" : "") + r.adjustment + " ft" : "no count";
  };
  sim.addEventListener("change", show);
  show();
}
