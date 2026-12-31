/**
 * Canonical metadata for all 28 Indian States and 8 Union Territories.
 * Bounding boxes match /public/data/india-states.geojson (Survey-of-India / LGD aligned).
 */

export interface IndiaStateMeta {
  code: string;
  lgdCode: string;
  name: string;
  type: 'State' | 'Union Territory';
  capital: string;
  region: 'North' | 'South' | 'East' | 'West' | 'Central' | 'Northeast' | 'Islands';
  bbox: [number, number, number, number]; // [west, south, east, north]
  aliases?: string[];
}

export const INDIA_BOUNDS: [number, number, number, number] = [68.0, 6.5, 97.5, 37.2];

export const INDIA_STATES_AND_UTS: IndiaStateMeta[] = [
  // 28 States
  { code: 'AP', lgdCode: '37', name: 'Andhra Pradesh', type: 'State', capital: 'Amaravati', region: 'South', bbox: [76.761, 12.624, 84.765, 19.168], aliases: ['ap'] },
  { code: 'AR', lgdCode: '12', name: 'Arunachal Pradesh', type: 'State', capital: 'Itanagar', region: 'Northeast', bbox: [91.546, 26.651, 97.412, 29.462], aliases: ['arunachal'] },
  { code: 'AS', lgdCode: '18', name: 'Assam', type: 'State', capital: 'Dispur', region: 'Northeast', bbox: [89.699, 24.136, 96.018, 27.972] },
  { code: 'BR', lgdCode: '10', name: 'Bihar', type: 'State', capital: 'Patna', region: 'East', bbox: [83.32, 24.286, 88.3, 27.522] },
  { code: 'CG', lgdCode: '22', name: 'Chhattisgarh', type: 'State', capital: 'Raipur', region: 'Central', bbox: [80.244, 17.781, 84.395, 24.117], aliases: ['chattisgarh', 'cg'] },
  { code: 'GA', lgdCode: '30', name: 'Goa', type: 'State', capital: 'Panaji', region: 'West', bbox: [73.681, 14.897, 74.337, 15.802] },
  { code: 'GJ', lgdCode: '24', name: 'Gujarat', type: 'State', capital: 'Gandhinagar', region: 'West', bbox: [68.187, 20.119, 74.477, 24.71] },
  { code: 'HR', lgdCode: '06', name: 'Haryana', type: 'State', capital: 'Chandigarh', region: 'North', bbox: [74.471, 27.655, 77.601, 30.927] },
  { code: 'HP', lgdCode: '02', name: 'Himachal Pradesh', type: 'State', capital: 'Shimla', region: 'North', bbox: [75.596, 30.376, 79.005, 33.255], aliases: ['himachal', 'hp'] },
  { code: 'JH', lgdCode: '20', name: 'Jharkhand', type: 'State', capital: 'Ranchi', region: 'East', bbox: [83.322, 21.973, 87.925, 25.331] },
  { code: 'KA', lgdCode: '29', name: 'Karnataka', type: 'State', capital: 'Bengaluru', region: 'South', bbox: [74.086, 11.594, 78.587, 18.458] },
  { code: 'KL', lgdCode: '32', name: 'Kerala', type: 'State', capital: 'Thiruvananthapuram', region: 'South', bbox: [74.864, 8.292, 77.411, 12.794] },
  { code: 'MP', lgdCode: '23', name: 'Madhya Pradesh', type: 'State', capital: 'Bhopal', region: 'Central', bbox: [74.027, 21.073, 82.805, 26.868], aliases: ['mp'] },
  { code: 'MH', lgdCode: '27', name: 'Maharashtra', type: 'State', capital: 'Mumbai', region: 'West', bbox: [72.648, 15.605, 80.896, 22.027] },
  { code: 'MN', lgdCode: '14', name: 'Manipur', type: 'State', capital: 'Imphal', region: 'Northeast', bbox: [92.987, 23.835, 94.749, 25.689] },
  { code: 'ML', lgdCode: '17', name: 'Meghalaya', type: 'State', capital: 'Shillong', region: 'Northeast', bbox: [89.818, 25.032, 92.806, 26.118] },
  { code: 'MZ', lgdCode: '15', name: 'Mizoram', type: 'State', capital: 'Aizawl', region: 'Northeast', bbox: [92.259, 21.944, 93.437, 24.516] },
  { code: 'NL', lgdCode: '13', name: 'Nagaland', type: 'State', capital: 'Kohima', region: 'Northeast', bbox: [93.329, 25.2, 95.242, 27.043] },
  { code: 'OD', lgdCode: '21', name: 'Odisha', type: 'State', capital: 'Bhubaneswar', region: 'East', bbox: [81.391, 17.813, 87.482, 22.572], aliases: ['orissa'] },
  { code: 'PB', lgdCode: '03', name: 'Punjab', type: 'State', capital: 'Chandigarh', region: 'North', bbox: [73.88, 29.538, 76.939, 32.509] },
  { code: 'RJ', lgdCode: '08', name: 'Rajasthan', type: 'State', capital: 'Jaipur', region: 'West', bbox: [69.483, 23.063, 78.268, 30.194] },
  { code: 'SK', lgdCode: '11', name: 'Sikkim', type: 'State', capital: 'Gangtok', region: 'Northeast', bbox: [88.015, 27.079, 88.918, 28.128] },
  { code: 'TN', lgdCode: '33', name: 'Tamil Nadu', type: 'State', capital: 'Chennai', region: 'South', bbox: [76.235, 8.078, 80.346, 13.562], aliases: ['tn', 'tamilnadu'] },
  { code: 'TS', lgdCode: '36', name: 'Telangana', type: 'State', capital: 'Hyderabad', region: 'South', bbox: [77.235, 15.839, 81.318, 19.917] },
  { code: 'TR', lgdCode: '16', name: 'Tripura', type: 'State', capital: 'Agartala', region: 'Northeast', bbox: [91.155, 22.942, 92.337, 24.534] },
  { code: 'UP', lgdCode: '09', name: 'Uttar Pradesh', type: 'State', capital: 'Lucknow', region: 'North', bbox: [77.086, 23.869, 84.634, 30.409], aliases: ['up'] },
  { code: 'UK', lgdCode: '05', name: 'Uttarakhand', type: 'State', capital: 'Dehradun', region: 'North', bbox: [77.575, 28.716, 81.044, 31.46], aliases: ['uttaranchal', 'uk'] },
  { code: 'WB', lgdCode: '19', name: 'West Bengal', type: 'State', capital: 'Kolkata', region: 'East', bbox: [85.822, 21.529, 89.882, 27.221], aliases: ['bengal', 'wb'] },

  // 8 Union Territories
  { code: 'AN', lgdCode: '35', name: 'Andaman and Nicobar Islands', type: 'Union Territory', capital: 'Sri Vijaya Puram (Port Blair)', region: 'Islands', bbox: [92.204, 6.754, 93.943, 13.673], aliases: ['andaman', 'nicobar', 'port blair'] },
  { code: 'CH', lgdCode: '04', name: 'Chandigarh', type: 'Union Territory', capital: 'Chandigarh', region: 'North', bbox: [76.706, 30.677, 76.849, 30.796] },
  { code: 'DN', lgdCode: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'Union Territory', capital: 'Daman', region: 'West', bbox: [70.87, 20.09, 73.22, 20.75], aliases: ['daman', 'diu', 'silvassa', 'dadra', 'nagar haveli', 'dnhdd'] },
  { code: 'DL', lgdCode: '07', name: 'Delhi', type: 'Union Territory', capital: 'New Delhi', region: 'North', bbox: [76.839, 28.404, 77.345, 28.884], aliases: ['new delhi', 'nct', 'ncr'] },
  { code: 'JK', lgdCode: '01', name: 'Jammu and Kashmir', type: 'Union Territory', capital: 'Srinagar / Jammu', region: 'North', bbox: [73.4, 32.28, 76.95, 34.85], aliases: ['jammu', 'kashmir', 'j&k', 'jk'] },
  { code: 'LA', lgdCode: '38', name: 'Ladakh', type: 'Union Territory', capital: 'Leh', region: 'North', bbox: [75.3, 32.2, 80.35, 36.1], aliases: ['leh', 'kargil'] },
  { code: 'LD', lgdCode: '31', name: 'Lakshadweep', type: 'Union Territory', capital: 'Kavaratti', region: 'Islands', bbox: [71.85, 8.2, 73.85, 11.8], aliases: ['laccadive'] },
  { code: 'PY', lgdCode: '34', name: 'Puducherry', type: 'Union Territory', capital: 'Puducherry', region: 'South', bbox: [75.5, 10.8, 82.3, 16.8], aliases: ['pondicherry', 'pondy', 'karaikal', 'mahe', 'yanam'] },
];

export const INDIA_STATE_BY_CODE = new Map<string, IndiaStateMeta>(
  INDIA_STATES_AND_UTS.map((s) => [s.code, s])
);

export const INDIA_STATE_BY_NAME = new Map<string, IndiaStateMeta>(
  INDIA_STATES_AND_UTS.map((s) => [s.name.toLowerCase(), s])
);

export function getIndiaStateMeta(codeOrName: string): IndiaStateMeta | undefined {
  const clean = codeOrName.trim();
  const byCode = INDIA_STATE_BY_CODE.get(clean.toUpperCase());
  if (byCode) return byCode;
  const lower = clean.toLowerCase();
  const byName = INDIA_STATE_BY_NAME.get(lower);
  if (byName) return byName;
  return INDIA_STATES_AND_UTS.find((s) => s.aliases?.some((a) => a === lower));
}

export const INDIA_DISCOVERY_CATEGORIES = [
  'All',
  'Nature',
  'Adventure',
  'Heritage',
  'Religious',
  'Wildlife',
  'Beach',
  'Hill Station',
  'Cultural',
  'Urban Tourism',
  'Waterfall',
  'Lake',
] as const;

export type IndiaDiscoveryCategory = (typeof INDIA_DISCOVERY_CATEGORIES)[number];
