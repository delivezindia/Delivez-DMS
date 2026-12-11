// Network master data used by the header scope filters (sample values).
export const BUSINESSES = [
  ['', 'All businesses'],
  ['biz', 'Delivez Biz · B2B'],
  ['exp', 'Delivez Express · E-commerce'],
  ['one', 'Delivez One · D2C'],
  ['ful', 'Delivez Fulfilment · transfers'],
]

export const CITIES = {
  BLR: 'Bengaluru',
  BOM: 'Mumbai',
  DEL: 'Delhi NCR',
  HYD: 'Hyderabad',
  MAA: 'Chennai',
  CCU: 'Kolkata',
  NAG: 'Nagpur',
}

export const REGIONS = {
  N: { name: 'North', cities: ['DEL'] },
  W: { name: 'West', cities: ['BOM'] },
  S: { name: 'South', cities: ['BLR', 'HYD', 'MAA'] },
  E: { name: 'East', cities: ['CCU'] },
  C: { name: 'Central', cities: ['NAG'] },
}

// Fulfilment centres (FC) and delivery stations (DS), keyed by code; `city` is the gateway city.
export const FULFILMENT_CENTRES = {
  'BLR-FC1': { name: 'Bengaluru FC · Hoskote', city: 'BLR' },
  'BOM-FC1': { name: 'Mumbai FC · Bhiwandi', city: 'BOM' },
  'DEL-FC1': { name: 'Delhi NCR FC · Gurugram', city: 'DEL' },
  'HYD-FC1': { name: 'Hyderabad FC · Shamshabad', city: 'HYD' },
}

export const STATIONS = {
  'BLR-KRM': { name: 'Koramangala DS', city: 'BLR', cn: 'Bengaluru', area: 'Koramangala 5th Block', pins: ['560034', '560095'] },
  'BLR-WFD': { name: 'Whitefield DS', city: 'BLR', cn: 'Bengaluru', area: 'Whitefield', pins: ['560066', '560048'] },
  'BOM-ADH': { name: 'Andheri DS', city: 'BOM', cn: 'Mumbai', area: 'Andheri East', pins: ['400069', '400093'] },
  'BOM-PWI': { name: 'Powai DS', city: 'BOM', cn: 'Mumbai', area: 'Powai', pins: ['400076', '400072'] },
  'DEL-SKT': { name: 'Saket DS', city: 'DEL', cn: 'New Delhi', area: 'Saket', pins: ['110017', '110030'] },
  'DEL-NOI': { name: 'Noida DS', city: 'DEL', cn: 'Noida', area: 'Sector 62', pins: ['201301', '201309'] },
  'HYD-MDP': { name: 'Madhapur DS', city: 'HYD', cn: 'Hyderabad', area: 'Madhapur', pins: ['500081', '500084'] },
  'MAA-GND': { name: 'Guindy DS', city: 'MAA', cn: 'Chennai', area: 'Guindy', pins: ['600032', '600016'] },
  'CCU-SLT': { name: 'Salt Lake DS', city: 'CCU', cn: 'Kolkata', area: 'Salt Lake Sector V', pins: ['700091', '700064'] },
  'NAG-DHM': { name: 'Dharampeth DS', city: 'NAG', cn: 'Nagpur', area: 'Dharampeth', pins: ['440010', '440012'] },
}

export const stationOfPin = (pin) => Object.keys(STATIONS).find((k) => STATIONS[k].pins.includes(String(pin).trim()))

export const DATE_RANGES = [
  ['today', 'Today'],
  ['yday', 'Yesterday'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['all', 'All time'],
]

export const DEFAULT_SCOPE = { biz: '', reg: '', city: 'BLR', hub: '', rng: '7d' }

export const hubName = (code) => FULFILMENT_CENTRES[code]?.name ?? STATIONS[code]?.name ?? code

export const hubsForCity = (city) => [
  ...Object.entries(FULFILMENT_CENTRES).filter(([, v]) => v.city === city).map(([k, v]) => [k, `${v.name} (FC)`]),
  ...Object.entries(STATIONS).filter(([, v]) => v.city === city).map(([k, v]) => [k, v.name]),
]
