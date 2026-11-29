/**
 * Built-in list of places a project can be in: country -> state -> city, each city with map coordinates.
 * Users pick from these lists, so every project's location is spelled the same way and can be put on the map
 * without anyone typing latitude and longitude.
 *
 * Coordinates are each city's centre, rounded to two decimals (about 1 km), which is all a city-level map needs.
 * `aliases` are old names, other spellings and well-known areas inside the city; they are used only to suggest a
 * city from an older project's free-text site.
 *
 * To add a country, append it to COUNTRIES with its states and cities. To add a city, add it to its state.
 *
 * KEEP IN SYNC: apps/api/src/projects/places.ts is an exact copy (the API cannot import web files when it is built),
 * and an API test fails if the two differ.
 */

export interface City {
  name: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export interface State {
  name: string;
  cities: City[];
}

export interface Country {
  name: string;
  /** Where the map opens before any project is placed. */
  center: [lat: number, lng: number];
  zoom: number;
  states: State[];
}

type Row = [name: string, lat: number, lng: number, ...aliases: string[]];
const state = (name: string, rows: Row[]): State => ({
  name,
  cities: rows.map(([n, lat, lng, ...aliases]) => (aliases.length ? { name: n, lat, lng, aliases } : { name: n, lat, lng })),
});

export const DEFAULT_COUNTRY = "India";

export const COUNTRIES: Country[] = [
  {
    name: "India",
    center: [22.6, 79.0],
    zoom: 5,
    states: [
      state("Andaman and Nicobar Islands", [["Port Blair", 11.62, 92.73, "Sri Vijaya Puram"]]),
      state("Andhra Pradesh", [
        ["Amaravati", 16.51, 80.52],
        ["Anantapur", 14.68, 77.6, "Anantapuramu"],
        ["Guntur", 16.31, 80.44],
        ["Kadapa", 14.47, 78.82, "Cuddapah"],
        ["Kakinada", 16.99, 82.25],
        ["Kurnool", 15.83, 78.04],
        ["Nellore", 14.44, 79.99],
        ["Rajahmundry", 17.0, 81.8, "Rajamahendravaram"],
        ["Tirupati", 13.63, 79.42],
        ["Vijayawada", 16.51, 80.65],
        ["Visakhapatnam", 17.69, 83.22, "Vizag", "Vishakhapatnam"],
      ]),
      state("Arunachal Pradesh", [["Itanagar", 27.08, 93.61]]),
      state("Assam", [
        ["Dibrugarh", 27.47, 94.91],
        ["Guwahati", 26.14, 91.74, "Gauhati"],
        ["Jorhat", 26.75, 94.2],
        ["Silchar", 24.83, 92.78],
      ]),
      state("Bihar", [
        ["Bhagalpur", 25.24, 86.97],
        ["Gaya", 24.79, 85.0],
        ["Muzaffarpur", 26.12, 85.39],
        ["Patna", 25.59, 85.14],
      ]),
      state("Chandigarh", [["Chandigarh", 30.73, 76.78]]),
      state("Chhattisgarh", [
        ["Bhilai", 21.21, 81.38],
        ["Bilaspur", 22.08, 82.15],
        ["Durg", 21.19, 81.28],
        ["Korba", 22.36, 82.68],
        ["Raipur", 21.25, 81.63],
      ]),
      state("Dadra and Nagar Haveli and Daman and Diu", [
        ["Daman", 20.4, 72.83],
        ["Diu", 20.71, 70.98],
        ["Silvassa", 20.27, 73.01],
      ]),
      state("Delhi", [["Delhi", 28.61, 77.21, "New Delhi", "Okhla", "Aerocity", "Connaught Place"]]),
      state("Goa", [
        ["Mapusa", 15.59, 73.81],
        ["Margao", 15.27, 73.96, "Madgaon"],
        ["Panaji", 15.49, 73.83, "Panjim"],
        ["Vasco da Gama", 15.4, 73.81, "Vasco"],
      ]),
      state("Gujarat", [
        ["Ahmedabad", 23.02, 72.57, "Amdavad"],
        ["Anand", 22.56, 72.95],
        ["Ankleshwar", 21.63, 73.0],
        ["Bharuch", 21.71, 72.98],
        ["Bhavnagar", 21.76, 72.15],
        ["Gandhidham", 23.08, 70.13],
        ["Gandhinagar", 23.22, 72.65, "GIFT City"],
        ["Jamnagar", 22.47, 70.06],
        ["Junagadh", 21.52, 70.46],
        ["Mehsana", 23.6, 72.38, "Mahesana"],
        ["Morbi", 22.82, 70.84],
        ["Rajkot", 22.3, 70.8],
        ["Sanand", 22.99, 72.38],
        ["Surat", 21.17, 72.83],
        ["Vadodara", 22.31, 73.18, "Baroda"],
        ["Vapi", 20.37, 72.9],
      ]),
      state("Haryana", [
        ["Ambala", 30.38, 76.78],
        ["Bahadurgarh", 28.69, 76.92],
        ["Faridabad", 28.41, 77.32],
        ["Gurugram", 28.46, 77.03, "Gurgaon"],
        ["Hisar", 29.15, 75.72],
        ["Karnal", 29.69, 76.99],
        ["Manesar", 28.36, 76.94],
        ["Panchkula", 30.69, 76.86],
        ["Panipat", 29.39, 76.97],
        ["Rohtak", 28.9, 76.61],
        ["Sonipat", 28.99, 77.02, "Sonepat"],
      ]),
      state("Himachal Pradesh", [
        ["Baddi", 30.96, 76.79],
        ["Dharamshala", 32.22, 76.32, "Dharamsala"],
        ["Mandi", 31.71, 76.93],
        ["Shimla", 31.1, 77.17, "Simla"],
        ["Solan", 30.91, 77.1],
      ]),
      state("Jammu and Kashmir", [
        ["Jammu", 32.73, 74.86],
        ["Kathua", 32.39, 75.52],
        ["Srinagar", 34.08, 74.8],
      ]),
      state("Jharkhand", [
        ["Bokaro Steel City", 23.67, 86.15, "Bokaro"],
        ["Dhanbad", 23.8, 86.43],
        ["Jamshedpur", 22.8, 86.2, "Tatanagar"],
        ["Ranchi", 23.34, 85.31],
      ]),
      state("Karnataka", [
        ["Ballari", 15.14, 76.92, "Bellary"],
        ["Belagavi", 15.85, 74.5, "Belgaum"],
        ["Bengaluru", 12.97, 77.59, "Bangalore", "Whitefield", "Electronic City", "Koramangala"],
        ["Davanagere", 14.46, 75.92, "Davangere"],
        ["Dharwad", 15.46, 75.01],
        ["Hubballi", 15.36, 75.12, "Hubli"],
        ["Kalaburagi", 17.33, 76.83, "Gulbarga"],
        ["Mangaluru", 12.91, 74.86, "Mangalore"],
        ["Mysuru", 12.3, 76.64, "Mysore"],
        ["Shivamogga", 13.93, 75.57, "Shimoga"],
        ["Tumakuru", 13.34, 77.1, "Tumkur"],
        ["Udupi", 13.34, 74.75],
      ]),
      state("Kerala", [
        ["Alappuzha", 9.5, 76.34, "Alleppey"],
        ["Kannur", 11.87, 75.37, "Cannanore"],
        ["Kochi", 9.93, 76.27, "Cochin", "Ernakulam", "Kakkanad"],
        ["Kollam", 8.89, 76.61, "Quilon"],
        ["Kottayam", 9.59, 76.52],
        ["Kozhikode", 11.26, 75.78, "Calicut"],
        ["Palakkad", 10.78, 76.65, "Palghat"],
        ["Thiruvananthapuram", 8.52, 76.94, "Trivandrum", "Technopark"],
        ["Thrissur", 10.53, 76.21, "Trichur"],
      ]),
      state("Ladakh", [["Leh", 34.15, 77.58]]),
      state("Lakshadweep", [["Kavaratti", 10.57, 72.64]]),
      state("Madhya Pradesh", [
        ["Bhopal", 23.26, 77.41],
        ["Dewas", 22.97, 76.05],
        ["Gwalior", 26.22, 78.18],
        ["Indore", 22.72, 75.86],
        ["Jabalpur", 23.18, 79.99],
        ["Pithampur", 22.61, 75.68],
        ["Ratlam", 23.33, 75.04],
        ["Rewa", 24.53, 81.3],
        ["Sagar", 23.84, 78.74],
        ["Satna", 24.6, 80.83],
        ["Ujjain", 23.18, 75.78],
      ]),
      state("Maharashtra", [
        ["Ahilyanagar", 19.09, 74.74, "Ahmednagar"],
        ["Akola", 20.7, 77.0],
        ["Amravati", 20.93, 77.75],
        ["Baramati", 18.15, 74.58],
        ["Boisar", 19.8, 72.75, "Tarapur"],
        ["Chakan", 18.76, 73.86],
        ["Chandrapur", 19.96, 79.3],
        ["Chhatrapati Sambhajinagar", 19.88, 75.34, "Aurangabad", "Waluj", "Shendra"],
        ["Dhule", 20.9, 74.77],
        ["Jalgaon", 21.0, 75.56],
        ["Jalna", 19.84, 75.88],
        ["Kalyan-Dombivli", 19.24, 73.13, "Kalyan", "Dombivli"],
        ["Kolhapur", 16.7, 74.24],
        ["Latur", 18.41, 76.56],
        ["Lonavala", 18.75, 73.41, "Khandala"],
        ["Mumbai", 19.08, 72.88, "Bombay", "BKC", "Bandra", "Andheri", "Powai", "Worli", "Lower Parel", "Goregaon", "Malad", "Vikhroli", "Chembur", "Nariman Point", "Colaba"],
        ["Nagpur", 21.15, 79.09, "Butibori", "MIHAN"],
        ["Nanded", 19.15, 77.31],
        ["Nashik", 20.0, 73.79, "Nasik", "Satpur", "Ambad", "Sinnar"],
        ["Navi Mumbai", 19.03, 73.03, "Vashi", "Mahape", "Airoli", "Belapur", "Nerul", "Kharghar", "Ghansoli", "Turbhe", "Rabale"],
        ["Palghar", 19.7, 72.77],
        ["Panvel", 18.99, 73.12, "Taloja"],
        ["Pimpri-Chinchwad", 18.63, 73.8, "Pimpri", "Chinchwad", "Bhosari", "PCMC", "Akurdi", "Nigdi"],
        [
          "Pune", 18.52, 73.86,
          "Poona", "Hinjewadi", "Hinjawadi", "Kharadi", "Magarpatta", "Hadapsar", "Baner", "Wakad", "Viman Nagar",
          "Koregaon Park", "Kothrud", "Shivajinagar", "Aundh", "Yerawada", "Kalyani Nagar", "Balewadi",
        ],
        ["Ranjangaon", 18.76, 74.24],
        ["Ratnagiri", 16.99, 73.31],
        ["Sangli", 16.85, 74.58],
        ["Satara", 17.68, 74.02],
        ["Shirur", 18.83, 74.37],
        ["Solapur", 17.66, 75.91, "Sholapur"],
        ["Talegaon Dabhade", 18.73, 73.68, "Talegaon"],
        ["Thane", 19.22, 72.98, "Wagle Estate", "Ghodbunder Road"],
        ["Vasai-Virar", 19.39, 72.84, "Vasai", "Virar"],
        ["Bhiwandi", 19.3, 73.06],
        ["Wardha", 20.75, 78.6],
      ]),
      state("Manipur", [["Imphal", 24.82, 93.94]]),
      state("Meghalaya", [["Shillong", 25.58, 91.89]]),
      state("Mizoram", [["Aizawl", 23.73, 92.72]]),
      state("Nagaland", [
        ["Dimapur", 25.91, 93.73],
        ["Kohima", 25.67, 94.11],
      ]),
      state("Odisha", [
        ["Angul", 20.84, 85.1],
        ["Berhampur", 19.31, 84.79, "Brahmapur"],
        ["Bhubaneswar", 20.3, 85.82, "Bhubaneshwar"],
        ["Cuttack", 20.46, 85.88],
        ["Jharsuguda", 21.86, 84.01],
        ["Puri", 19.81, 85.83],
        ["Rourkela", 22.26, 84.85],
        ["Sambalpur", 21.47, 83.97],
      ]),
      state("Puducherry", [["Puducherry", 11.94, 79.81, "Pondicherry", "Pondy"]]),
      state("Punjab", [
        ["Amritsar", 31.63, 74.87],
        ["Bathinda", 30.21, 74.95, "Bhatinda"],
        ["Jalandhar", 31.33, 75.58, "Jullundur"],
        ["Ludhiana", 30.9, 75.86],
        ["Mohali", 30.7, 76.72, "SAS Nagar"],
        ["Patiala", 30.34, 76.39],
        ["Rajpura", 30.48, 76.59],
      ]),
      state("Rajasthan", [
        ["Ajmer", 26.45, 74.64],
        ["Alwar", 27.55, 76.63],
        ["Bhilwara", 25.35, 74.63],
        ["Bhiwadi", 28.21, 76.86],
        ["Bikaner", 28.02, 73.31],
        ["Jaipur", 26.91, 75.79, "Sitapura"],
        ["Jodhpur", 26.24, 73.02],
        ["Kota", 25.21, 75.86],
        ["Neemrana", 27.99, 76.39],
        ["Udaipur", 24.59, 73.71],
      ]),
      state("Sikkim", [["Gangtok", 27.33, 88.61]]),
      state("Tamil Nadu", [
        ["Chengalpattu", 12.69, 79.98],
        ["Chennai", 13.08, 80.27, "Madras", "Guindy", "Ambattur", "OMR", "Siruseri", "Sholinganallur"],
        ["Coimbatore", 11.02, 76.96, "Kovai"],
        ["Erode", 11.34, 77.72],
        ["Hosur", 12.74, 77.83],
        ["Kanchipuram", 12.83, 79.7, "Kancheepuram"],
        ["Madurai", 9.93, 78.12],
        ["Salem", 11.66, 78.15],
        ["Sriperumbudur", 12.97, 79.95, "Oragadam"],
        ["Thanjavur", 10.79, 79.14, "Tanjore"],
        ["Thoothukudi", 8.76, 78.13, "Tuticorin"],
        ["Tiruchirappalli", 10.79, 78.7, "Trichy"],
        ["Tirunelveli", 8.73, 77.7],
        ["Tiruppur", 11.11, 77.34, "Tirupur"],
        ["Vellore", 12.92, 79.13],
      ]),
      state("Telangana", [
        ["Hyderabad", 17.39, 78.49, "Secunderabad", "HITEC City", "Hitech City", "Gachibowli", "Madhapur", "Kondapur"],
        ["Karimnagar", 18.44, 79.13],
        ["Khammam", 17.25, 80.15],
        ["Nizamabad", 18.67, 78.09],
        ["Warangal", 17.97, 79.59],
      ]),
      state("Tripura", [["Agartala", 23.83, 91.29]]),
      state("Uttar Pradesh", [
        ["Agra", 27.18, 78.01],
        ["Aligarh", 27.88, 78.08],
        ["Ayodhya", 26.8, 82.2],
        ["Bareilly", 28.37, 79.43],
        ["Ghaziabad", 28.67, 77.45],
        ["Gorakhpur", 26.76, 83.37],
        ["Greater Noida", 28.47, 77.5],
        ["Jhansi", 25.45, 78.57],
        ["Kanpur", 26.45, 80.33],
        ["Lucknow", 26.85, 80.95],
        ["Mathura", 27.49, 77.67],
        ["Meerut", 28.98, 77.71],
        ["Moradabad", 28.84, 78.77],
        ["Noida", 28.54, 77.39],
        ["Prayagraj", 25.44, 81.85, "Allahabad"],
        ["Varanasi", 25.32, 82.97, "Banaras", "Benares"],
      ]),
      state("Uttarakhand", [
        ["Dehradun", 30.32, 78.03],
        ["Haldwani", 29.22, 79.51],
        ["Haridwar", 29.95, 78.16, "SIDCUL"],
        ["Kashipur", 29.21, 78.96],
        ["Rishikesh", 30.09, 78.27],
        ["Roorkee", 29.85, 77.89],
        ["Rudrapur", 28.98, 79.4],
      ]),
      state("West Bengal", [
        ["Asansol", 23.68, 86.98],
        ["Durgapur", 23.52, 87.31],
        ["Haldia", 22.03, 88.06],
        ["Howrah", 22.59, 88.31],
        ["Kharagpur", 22.35, 87.23],
        ["Kolkata", 22.57, 88.36, "Calcutta", "Salt Lake", "New Town", "Rajarhat"],
        ["Siliguri", 26.73, 88.4],
      ]),
    ],
  },
];

for (const c of COUNTRIES) for (const s of c.states) s.cities.sort((a, b) => a.name.localeCompare(b.name));

export function findCountry(name: string | null | undefined): Country | undefined {
  return COUNTRIES.find((c) => c.name === name);
}

export function findState(country: string | null | undefined, stateName: string | null | undefined): State | undefined {
  return findCountry(country)?.states.find((s) => s.name === stateName);
}

/** The city exactly as listed, or undefined when the country, state or city is not in the list. */
export function findCity(country: string | null | undefined, stateName: string | null | undefined, city: string | null | undefined): City | undefined {
  return findState(country, stateName)?.cities.find((c) => c.name === city);
}

export interface PlaceMatch {
  country: string;
  state: string;
  city: string;
  /** The words in the old text that matched, e.g. "Bangalore" for Bengaluru. */
  matched: string;
}

const words = (s: string) =>
  ` ${s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

let index: Array<{ key: string; label: string; match: Omit<PlaceMatch, "matched"> }> | null = null;
function placeIndex() {
  if (index) return index;
  index = [];
  for (const c of COUNTRIES)
    for (const s of c.states)
      for (const city of s.cities)
        for (const label of [city.name, ...(city.aliases ?? [])]) index.push({ key: words(label), label, match: { country: c.name, state: s.name, city: city.name } });
  // Longest names first, so "Navi Mumbai" wins over "Mumbai" and "Greater Noida" over "Noida".
  index.sort((a, b) => b.key.length - a.key.length);
  return index;
}

/**
 * Suggests a listed city for an older project's free-text site, e.g. "Hinjewadi Phase 2, Pune" -> Pune and
 * "Mahape, Navi Mumbai" -> Navi Mumbai. The text is read from its last comma-separated part backwards, because
 * people usually write the city last ("Jalna Road, Aurangabad" is in Aurangabad). Returns null when nothing matches.
 */
export function suggestCity(text: string | null | undefined): PlaceMatch | null {
  if (!text?.trim()) return null;
  const parts = text.split(/[,;/|()]+/).map(words).filter((p) => p.trim()).reverse();
  for (const part of parts) {
    const hit = placeIndex().find((e) => part.includes(e.key));
    if (hit) return { ...hit.match, matched: hit.label };
  }
  return null;
}
