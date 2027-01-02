export function countLabel(count: number, singular: string, plural: string) {
  return count + " " + (count === 1 ? singular : plural);
}

export function countDate(date: string | null) {
  return date?.split("-").reverse().join("/") ?? "—";
}

export const movementTypes: Record<string,string> = {
  INITIAL:"Inventario inicial", ADJUSTMENT_IN:"Ajuste de entrada",
  ADJUSTMENT_OUT:"Ajuste de salida", TRANSFER:"Transferencia",
};

const movementDateTime = new Intl.DateTimeFormat("es-CO", {
  timeZone:"America/Bogota", year:"numeric",month:"2-digit",day:"2-digit",
  hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",
});

export function colombianDateTime(value:string) {
  const parts = Object.fromEntries(movementDateTime.formatToParts(new Date(value)).map(part=>[part.type,part.value]));
  return {date:[parts.day,parts.month,parts.year].join("/"),time:[parts.hour,parts.minute,parts.second].join(":")};
}

export function csvDecimal(value:string|null) {
  return value?.replace(".",",") ?? null;
}

export function formatQuantity(value:string|null|undefined) {
  if (value == null) return "—";
  const [integer,fraction] = value.split(".");
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g,".")+(fraction?","+fraction:"");
}

export function formatMoney(amount: string, currency: string, decimalPlaces = 2) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: Math.min(decimalPlaces, 100),
  }).format(amount as unknown as number).replace(/^(\D+?)\s+(?=\d)/,"$1") + " " + currency;
}
