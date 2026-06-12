// Link de verificación/compra en Google Flights.
// Decisión consciente: aunque los precios vienen de Amadeus, el link de compra
// apunta a Google Flights para que el usuario verifique el precio real de venta
// (el sandbox de Amadeus puede diferir). Registrado en ARCHITECTURE.md.
export function googleFlightsLink(
  origin: string,
  dest: string,
  departDate: string,
  returnDate: string | null
): string {
  const q = returnDate
    ? `flights from ${origin} to ${dest} on ${departDate} through ${returnDate}`
    : `one way flights from ${origin} to ${dest} on ${departDate}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}&curr=COP`;
}
