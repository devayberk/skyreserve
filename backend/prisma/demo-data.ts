export const airports = [
  { iataCode: "IST", name: "Istanbul Airport", city: "Istanbul", country: "Turkey", timezone: "Europe/Istanbul" },
  { iataCode: "SAW", name: "Sabiha Gokcen Airport", city: "Istanbul", country: "Turkey", timezone: "Europe/Istanbul" },
  { iataCode: "ESB", name: "Esenboga Airport", city: "Ankara", country: "Turkey", timezone: "Europe/Istanbul" },
  { iataCode: "ADB", name: "Adnan Menderes Airport", city: "Izmir", country: "Turkey", timezone: "Europe/Istanbul" },
  { iataCode: "AYT", name: "Antalya Airport", city: "Antalya", country: "Turkey", timezone: "Europe/Istanbul" },
  { iataCode: "LHR", name: "Heathrow Airport", city: "London", country: "United Kingdom", timezone: "Europe/London" },
  { iataCode: "CDG", name: "Charles de Gaulle Airport", city: "Paris", country: "France", timezone: "Europe/Paris" },
  { iataCode: "BER", name: "Brandenburg Airport", city: "Berlin", country: "Germany", timezone: "Europe/Berlin" },
  { iataCode: "AMS", name: "Schiphol Airport", city: "Amsterdam", country: "Netherlands", timezone: "Europe/Amsterdam" },
  { iataCode: "FCO", name: "Fiumicino Airport", city: "Rome", country: "Italy", timezone: "Europe/Rome" },
  { iataCode: "LIS", name: "Humberto Delgado Airport", city: "Lisbon", country: "Portugal", timezone: "Europe/Lisbon" },
  { iataCode: "MAD", name: "Barajas Airport", city: "Madrid", country: "Spain", timezone: "Europe/Madrid" }
];

export const airlines = [
  { iataCode: "TK", name: "Turkish Airlines", country: "Turkey" },
  { iataCode: "PC", name: "Pegasus Airlines", country: "Turkey" },
  { iataCode: "VF", name: "AJet", country: "Turkey" },
  { iataCode: "LH", name: "Lufthansa", country: "Germany" },
  { iataCode: "BA", name: "British Airways", country: "United Kingdom" },
  { iataCode: "AF", name: "Air France", country: "France" },
  { iataCode: "KL", name: "KLM", country: "Netherlands" },
  { iataCode: "TP", name: "TAP Air Portugal", country: "Portugal" }
];

export const aircraft = [
  {
    code: "A320",
    manufacturer: "Airbus",
    model: "A320",
    economySeats: 156,
    businessSeats: 12
  },
  {
    code: "A321",
    manufacturer: "Airbus",
    model: "A321",
    economySeats: 180,
    businessSeats: 16
  },
  {
    code: "B738",
    manufacturer: "Boeing",
    model: "737-800",
    economySeats: 162,
    businessSeats: 12
  },
  {
    code: "B789",
    manufacturer: "Boeing",
    model: "787-9",
    economySeats: 270,
    businessSeats: 30
  }
];

export const routes = [
  {
    to: "LHR", airline: "TK", aircraft: "A321",
    number: 9001, duration: 240,
    economy: 549000, business: 1499000
  },
  {
    to: "BER", airline: "TK", aircraft: "A320",
    number: 9003, duration: 180,
    economy: 399000, business: 1099000
  },
  {
    to: "CDG", airline: "TK", aircraft: "A321",
    number: 9005, duration: 220,
    economy: 449000, business: 1299000
  },
  {
    to: "ADB", airline: "TK", aircraft: "B738",
    number: 9007, duration: 75,
    economy: 129000, business: 349000
  },
  {
    to: "LHR", airline: "BA", aircraft: "A320",
    number: 9009, duration: 250,
    economy: 629000, business: 1699000
  }
];
