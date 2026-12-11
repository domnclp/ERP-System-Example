// MAINT-13. The order here is the dropdown order.
export const categories = [
  "Passenger car", "Motorcycle", "Utility vehicle", "Computer", "Printer", "Air conditioner", "Generator set", "Welding machine",
] as const;
export type Category = (typeof categories)[number];
export const categoryGroups: { label: string; categories: Category[] }[] = [
  { label: "Vehicles", categories: ["Passenger car", "Motorcycle", "Utility vehicle"] },
  { label: "Office equipment", categories: ["Computer", "Printer", "Air conditioner"] },
  { label: "Field equipment", categories: ["Generator set", "Welding machine"] },
];
export const isVehicle = (category: string) => categoryGroups[0].categories.includes(category as Category);

export const fuelTypes = ["Gasoline", "Diesel"] as const;
export type FuelType = (typeof fuelTypes)[number];
export const marks = ["Done", "Not done", "Found a problem", "Not applicable"] as const;
export type Mark = (typeof marks)[number];
export type PmsTask = { task: string; action: "Check" | "Replace" | "Rotate" | "Drain" };
export const pmsStep = 5_000;

// MAINT-18. Each task lists its actions with the strongest first; the first whose interval divides the PMS mileage is due.
const schedule: { task: string; steps: [PmsTask["action"], number][]; fuel?: FuelType }[] = [
  { task: "Engine oil", steps: [["Replace", 5_000]] },
  { task: "Oil filter", steps: [["Replace", 5_000]] },
  { task: "Air filter", steps: [["Replace", 20_000], ["Check", 5_000]] },
  { task: "Cabin (aircon) filter", steps: [["Replace", 20_000], ["Check", 5_000]] },
  { task: "Battery and terminals", steps: [["Check", 5_000]] },
  { task: "Coolant", steps: [["Replace", 40_000], ["Check", 5_000]] },
  { task: "Lights and signals", steps: [["Check", 5_000]] },
  { task: "Wipers and washer fluid", steps: [["Check", 5_000]] },
  { task: "Tire pressure and tread", steps: [["Check", 5_000]] },
  { task: "Water separator", steps: [["Drain", 5_000]], fuel: "Diesel" },
  { task: "Tires", steps: [["Rotate", 10_000]] },
  { task: "Brake pads and discs", steps: [["Check", 10_000]] },
  { task: "Suspension and steering", steps: [["Check", 10_000]] },
  { task: "Transmission and power steering fluid", steps: [["Replace", 40_000], ["Check", 10_000]] },
  { task: "Brake fluid", steps: [["Replace", 40_000], ["Check", 10_000]] },
  { task: "Belts and hoses", steps: [["Check", 20_000]] },
  { task: "Spark plugs", steps: [["Replace", 40_000], ["Check", 20_000]], fuel: "Gasoline" },
  { task: "Fuel filter", steps: [["Replace", 40_000]], fuel: "Gasoline" },
  { task: "Fuel filter", steps: [["Replace", 20_000]], fuel: "Diesel" },
];

export function pmsTasks(fuel: FuelType, km: number): PmsTask[] {
  if (!Number.isInteger(km) || km <= 0 || km % pmsStep) return [];
  return schedule.flatMap(({ task, steps, fuel: only }) => {
    const step = only && only !== fuel ? undefined : steps.find(([, every]) => km % every === 0);
    return step ? [{ task, action: step[0] }] : [];
  });
}

// MAINT-16: the step after the last PMS, or the step at or above the latest reading.
export function nextPmsKm(lastPms: number | null, reading: number | null) {
  if (lastPms) return lastPms + pmsStep;
  return Math.max(pmsStep, Math.ceil((reading ?? 0) / pmsStep) * pmsStep);
}

// MAINT-15.
export function mileageStatus(nextKm: number | null, reading: number | null) {
  if (nextKm === null || reading === null) return "";
  if (reading >= nextKm) return "Overdue";
  return nextKm - reading <= 1_000 ? "Due soon" : "";
}

export const formatKm = (km: number) => `${km.toLocaleString("en-PH")} km`;

export function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

export const workTypes = ["Repair", "Scheduled maintenance"] as const;
export const fileExtensions = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
} as const;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
export const fileSizeLimit = 6 * 1024 * 1024;

export type Receipt = { id: string; name: string; path: string };
export type Service = {
  id: string;
  type: (typeof workTypes)[number];
  date: string;
  description: string;
  shop: string | null;
  cost: string | null;
  km: number | null;
  pmsKm: number | null;
  checklist: (PmsTask & { position: number; mark: Mark; problem: string | null })[];
  receipts: Receipt[];
};
export type Equipment = {
  id: string;
  name: string;
  category: Category;
  fuel: FuelType | null;
  latestKm: number | null;
  nextKm: number | null;
  lastPmsKm: number | null;
  model: string | null;
  identifier: string | null;
  location: string | null;
  due: string | null;
  photoPath: string | null;
  unavailable: boolean;
  archived: boolean;
  needsRepair: boolean;
  lastRepair: string | null;
};

export type EquipmentHistory = {
  problems: { id: string; description: string; closed: string | null }[];
  service: Service[];
};

export function dueStatus(due: string | null, today: string) {
  if (!due) return "Not scheduled";
  if (due < today) return "Overdue";
  if (due === today) return "Due today";
  const days = (Date.parse(due) - Date.parse(today)) / 86_400_000;
  return days <= 30 ? "Due soon" : "";
}

const urgency = ["Overdue", "Due today", "Due soon", "", "Not scheduled"];

// The more urgent of the date and mileage flags. A unit with a next-due mileage is scheduled.
function dueLabel(item: Equipment, today: string) {
  const date = dueStatus(item.due, today);
  const mileage = mileageStatus(item.nextKm, item.latestKm);
  const label = mileage && urgency.indexOf(mileage) < urgency.indexOf(date) ? mileage : date;
  return label === "Not scheduled" && item.nextKm !== null ? "" : label;
}

export function equipmentStatuses(item: Equipment, today: string) {
  return [item.needsRepair ? "Needs repair" : "", dueLabel(item, today), item.unavailable ? "Out of service" : "In service"];
}

export function attention(item: Equipment, today: string) {
  const due = dueLabel(item, today);
  if (item.needsRepair || due === "Overdue") return 0;
  if (due === "Due today") return 1;
  if (due === "Due soon") return 2;
  return 3;
}

export function maintenanceFileUrl(path: string) {
  return `/maintenance/files/${path.split("/").map(encodeURIComponent).join("/")}`;
}
