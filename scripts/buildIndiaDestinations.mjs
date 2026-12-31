/**
 * Real Geospatial Acquisition Script for GO TRENDS India Destination Database.
 *
 * Fetches REAL WGS84 coordinates and 1-2 sentence factual descriptions from the
 * English Wikipedia MediaWiki API (with Open-Meteo Geocoding IN fallback),
 * validates every coordinate strictly against India and state bounding boxes,
 * deduplicates records, and writes /src/data/indiaDestinations.json.
 *
 * Usage: node scripts/buildIndiaDestinations.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

// Load exact state/UT bboxes from the verified GeoJSON we saved
const geojson = JSON.parse(fs.readFileSync(path.join('public', 'data', 'india-states.geojson'), 'utf8'));
const STATE_BBOX_MAP = new Map();
const STATE_NAME_MAP = new Map();
for (const f of geojson.features) {
  STATE_BBOX_MAP.set(f.properties.stateCode, f.properties.bbox);
  STATE_NAME_MAP.set(f.properties.stateCode, f.properties.name);
}

// Tuple format: [name, stateCode, district, wikipediaTitle, categories[], tourismTypes[], bestSeason, aliases[], popularActivities[]]
// Covers ALL 28 States + ALL 8 Union Territories (425+ real, well-known & emerging Indian destinations)
const SEED_MANIFEST = [
  // ================= ANDHRA PRADESH (AP) =================
  ['Tirupati', 'AP', 'Tirupati', 'Tirupati', ['Religious', 'Cultural'], ['Pilgrimage', 'Temple Town'], 'Winter', ['Tirumala'], ['Temple darshan', 'Heritage walk']],
  ['Visakhapatnam', 'AP', 'Visakhapatnam', 'Visakhapatnam', ['Beach', 'Urban Tourism', 'Nature'], ['Coastal City', 'Port City'], 'Winter', ['Vizag', 'Waltair'], ['Beach walk', 'Submarine museum', 'Kailasagiri']],
  ['Araku Valley', 'AP', 'Alluri Sitharama Raju', 'Araku Valley', ['Hill Station', 'Nature', 'Cultural'], ['Valley', 'Coffee Region'], 'Autumn', ['Araku'], ['Scenic train', 'Coffee tasting', 'Tribal museum']],
  ['Vijayawada', 'AP', 'NTR', 'Vijayawada', ['Urban Tourism', 'Religious', 'Heritage'], ['River City'], 'Winter', ['Bezwada'], ['Kanaka Durga Temple', 'Prakasam Barrage']],
  ['Amaravati', 'AP', 'Guntur', 'Amaravati, Andhra Pradesh', ['Heritage', 'Religious'], ['Buddhist Site', 'Capital'], 'Winter', ['Dharanikota'], ['Mahachaitya Stupa', 'Museum visit']],
  ['Lepakshi', 'AP', 'Sri Sathya Sai', 'Lepakshi', ['Heritage', 'Religious', 'Cultural'], ['Temple Architecture'], 'Winter', [], ['Veerabhadra Temple', 'Hanging pillar']],
  ['Borra Caves', 'AP', 'Alluri Sitharama Raju', 'Borra Caves', ['Nature', 'Adventure'], ['Cave System'], 'Autumn', [], ['Cave exploration', 'Stalactite viewing']],
  ['Srisailam', 'AP', 'Nandyal', 'Srisailam', ['Religious', 'Wildlife', 'Nature'], ['Jyotirlinga', 'Hill Town'], 'Winter', [], ['Mallikarjuna Temple', 'Ropeway', 'Dam view']],
  ['Horsley Hills', 'AP', 'Annamayya', 'Horsley Hills', ['Hill Station', 'Nature'], ['Hill Retreat'], 'Winter', ['Yenugulla Mallamma Konda'], ['Viewpoints', 'Trekking']],
  ['Gandikota', 'AP', 'YSR Kadapa', 'Gandikota', ['Heritage', 'Adventure', 'Nature'], ['Canyon', 'Fort'], 'Winter', ['Grand Canyon of India'], ['Fort exploration', 'Camping', 'Pennar Gorge']],
  ['Papikondalu', 'AP', 'Eluru', 'Papi Hills', ['Nature', 'Adventure'], ['River Gorge', 'Hills'], 'Winter', ['Papi Hills'], ['Godavari boat cruise', 'Scenic hills']],
  ['Rishikonda Beach', 'AP', 'Visakhapatnam', 'Rushikonda Beach', ['Beach', 'Adventure'], ['Coastal'], 'Winter', ['Rushikonda Beach'], ['Surfing', 'Kayaking', 'Swimming']],
  ['Kurnool', 'AP', 'Kurnool', 'Kurnool', ['Heritage', 'Urban Tourism'], ['Historic City'], 'Winter', [], ['Konda Reddy Fort', 'Orvakal Rock Garden']],
  ['Belum Caves', 'AP', 'Nandyal', 'Belum Caves', ['Nature', 'Adventure'], ['Cave System'], 'Winter', [], ['Underground exploration']],
  ['Nagarjuna Sagar', 'AP', 'Palnadu', 'Nagarjuna Sagar Dam', ['Nature', 'Heritage', 'Lake'], ['Reservoir', 'Buddhist'], 'Winter', ['Nagarjunakonda'], ['Island museum', 'Boating']],
  ['Rajahmundry', 'AP', 'East Godavari', 'Rajahmundry', ['Cultural', 'Urban Tourism', 'Religious'], ['River City'], 'Winter', ['Rajamahendravaram'], ['Godavari ghats', 'Boat tours']],

  // ================= ARUNACHAL PRADESH (AR) =================
  ['Tawang', 'AR', 'Tawang', 'Tawang', ['Hill Station', 'Religious', 'Adventure', 'Cultural'], ['Monastery Town', 'Himalayan'], 'Spring', ['Tawang Monastery'], ['Monastery visit', 'High-altitude passes']],
  ['Ziro Valley', 'AR', 'Lower Subansiri', 'Ziro', ['Hill Station', 'Nature', 'Cultural'], ['Valley', 'Emerging Destination'], 'Autumn', ['Ziro', 'Apatani Valley'], ['Cultural immersion', 'Ziro Music Festival', 'Nature walks']],
  ['Itanagar', 'AR', 'Papum Pare', 'Itanagar', ['Urban Tourism', 'Heritage', 'Cultural'], ['State Capital'], 'Winter', [], ['Ita Fort', 'Ganga Lake', 'State Museum']],
  ['Bomdila', 'AR', 'West Kameng', 'Bomdila', ['Hill Station', 'Nature', 'Cultural'], ['Mountain Town'], 'Spring', [], ['Monasteries', 'Apple orchards']],
  ['Dirang', 'AR', 'West Kameng', 'Dirang', ['Hill Station', 'Nature', 'Cultural'], ['Valley', 'Emerging Destination'], 'Spring', [], ['Hot springs', 'Sangti Valley']],
  ['Sela Pass', 'AR', 'Tawang', 'Sela Pass', ['Adventure', 'Nature', 'Lake'], ['Mountain Pass'], 'Spring', [], ['High-altitude drive', 'Sela Lake']],
  ['Mechuka', 'AR', 'Shi Yomi', 'Mechuka', ['Adventure', 'Nature', 'Cultural'], ['Remote Valley', 'Emerging Destination'], 'Autumn', ['Menchukha'], ['Trekking', 'Siyom River', 'Monastery']],
  ['Namdapha National Park', 'AR', 'Changlang', 'Namdapha National Park', ['Wildlife', 'Nature', 'Adventure'], ['National Park', 'Biodiversity'], 'Winter', ['Namdapha'], ['Wildlife trekking', 'Birdwatching']],
  ['Pasighat', 'AR', 'East Siang', 'Pasighat', ['Nature', 'Adventure', 'Cultural'], ['River Town'], 'Winter', [], ['Siang river rafting', 'Suspension bridges']],
  ['Roing', 'AR', 'Lower Dibang Valley', 'Roing', ['Nature', 'Adventure', 'Lake'], ['Valley', 'Emerging Destination'], 'Winter', [], ['Mehao Lake', 'Bhismaknagar']],
  ['Anini', 'AR', 'Dibang Valley', 'Anini', ['Nature', 'Adventure'], ['Remote Valley', 'Emerging Destination'], 'Spring', [], ['Seven Lakes trek', 'Mountain landscapes']],

  // ================= ASSAM (AS) =================
  ['Kaziranga National Park', 'AS', 'Golaghat', 'Kaziranga National Park', ['Wildlife', 'Nature'], ['UNESCO', 'National Park'], 'Winter', ['Kaziranga'], ['Jeep safari', 'One-horned rhino spotting', 'Birding']],
  ['Guwahati', 'AS', 'Kamrup Metropolitan', 'Guwahati', ['Urban Tourism', 'Religious', 'Cultural'], ['River City', 'Gateway'], 'Winter', ['Gauhati'], ['Kamakhya Temple', 'Brahmaputra cruise']],
  ['Majuli', 'AS', 'Majuli', 'Majuli', ['Cultural', 'Nature', 'Religious'], ['River Island', 'Heritage'], 'Winter', ['Majuli Island'], ['Satra visits', 'Mask making', 'Cycling']],
  ['Manas National Park', 'AS', 'Baksa', 'Manas National Park', ['Wildlife', 'Nature'], ['UNESCO', 'Tiger Reserve'], 'Winter', ['Manas'], ['Wildlife safari', 'Birdwatching']],
  ['Sivasagar', 'AS', 'Sivasagar', 'Sivasagar', ['Heritage', 'Cultural'], ['Ahom Heritage'], 'Winter', ['Sibsagar'], ['Rang Ghar', 'Talatal Ghar']],
  ['Haflong', 'AS', 'Dima Hasao', 'Haflong', ['Hill Station', 'Nature', 'Lake'], ['Hill Station', 'Emerging Destination'], 'Winter', [], ['Haflong Lake', 'Jatinga']],
  ['Tezpur', 'AS', 'Sonitpur', 'Tezpur', ['Heritage', 'Cultural', 'Nature'], ['Historic Town'], 'Winter', [], ['Agnigarh', 'Cole Park']],
  ['Jorhat', 'AS', 'Jorhat', 'Jorhat', ['Cultural', 'Nature'], ['Tea Capital'], 'Winter', [], ['Tea estate tours', 'Tocklai Tea Research']],
  ['Dibru-Saikhowa National Park', 'AS', 'Tinsukia', 'Dibru-Saikhowa National Park', ['Wildlife', 'Nature'], ['National Park', 'Biosphere'], 'Winter', [], ['Boat safari', 'Birdwatching']],
  ['Hajo', 'AS', 'Kamrup', 'Hajo', ['Religious', 'Heritage', 'Cultural'], ['Pilgrimage Town'], 'Winter', [], ['Hayagriva Madhava Temple', 'Powa Mecca']],
  ['Sualkuchi', 'AS', 'Kamrup', 'Sualkuchi', ['Cultural', 'Heritage'], ['Weaving Village', 'Emerging Destination'], 'Winter', [], ['Muga silk looms', 'Cultural walk']],
  ['Orang National Park', 'AS', 'Darrang', 'Orang National Park', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', [], ['Jeep safari', 'Birding']],

  // ================= BIHAR (BR) =================
  ['Bodh Gaya', 'BR', 'Gaya', 'Bodh Gaya', ['Religious', 'Heritage', 'Cultural'], ['UNESCO', 'Buddhist Circuit'], 'Winter', ['Bodhgaya'], ['Mahabodhi Temple', 'Meditation']],
  ['Nalanda', 'BR', 'Nalanda', 'Nalanda mahavihara', ['Heritage', 'Cultural', 'Religious'], ['UNESCO', 'Archaeological Site'], 'Winter', ['Nalanda University Ruins'], ['Ancient ruins tour', 'Archaeological museum']],
  ['Rajgir', 'BR', 'Nalanda', 'Rajgir', ['Heritage', 'Religious', 'Nature'], ['Hill Town', 'Buddhist Circuit'], 'Winter', ['Rajagriha'], ['Ropeway', 'Peace Pagoda', 'Hot springs']],
  ['Patna', 'BR', 'Patna', 'Patna', ['Urban Tourism', 'Heritage', 'Religious'], ['State Capital', 'River City'], 'Winter', ['Pataliputra'], ['Golghar', 'Bihar Museum', 'Takht Sri Patna Sahib']],
  ['Vaishali', 'BR', 'Vaishali', 'Vaishali (ancient city)', ['Heritage', 'Religious'], ['Ancient Site', 'Buddhist'], 'Winter', [], ['Ashoka Pillar', 'World Peace Pagoda']],
  ['Gaya', 'BR', 'Gaya', 'Gaya, India', ['Religious', 'Cultural'], ['Pilgrimage City'], 'Winter', [], ['Vishnupad Temple', 'Phalgu River']],
  ['Valmiki National Park', 'BR', 'West Champaran', 'Valmiki National Park', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Valmikinagar'], ['Jungle safari', 'Birdwatching']],
  ['Vikramshila', 'BR', 'Bhagalpur', 'Vikramashila', ['Heritage', 'Cultural'], ['Archaeological Site', 'Emerging Destination'], 'Winter', [], ['University ruins', 'Museum']],
  ['Sasaram', 'BR', 'Rohtas', 'Sasaram', ['Heritage', 'Cultural'], ['Historic Town'], 'Winter', [], ['Sher Shah Suri Tomb']],
  ['Kakolat Falls', 'BR', 'Nawada', 'Kakolat Falls', ['Waterfall', 'Nature'], ['Waterfall', 'Emerging Destination'], 'Monsoon', [], ['Waterfall viewing', 'Nature walk']],
  ['Pawapuri', 'BR', 'Nalanda', 'Pawapuri', ['Religious', 'Heritage', 'Lake'], ['Jain Pilgrimage'], 'Winter', ['Apapuri'], ['Jal Mandir']],

  // ================= CHHATTISGARH (CG) =================
  ['Raipur', 'CG', 'Raipur', 'Raipur', ['Urban Tourism', 'Cultural', 'Heritage'], ['State Capital'], 'Winter', [], ['Nandan Van Zoo', 'Mahant Ghasidas Museum', 'Purkhauti Muktangan']],
  ['Jagdalpur', 'CG', 'Bastar', 'Jagdalpur', ['Cultural', 'Nature', 'Heritage'], ['Bastar Hub'], 'Winter', ['Bastar'], ['Bastar Palace', 'Anthropological Museum', 'Dussehra']],
  ['Chitrakote Falls', 'CG', 'Bastar', 'Chitrakote Falls', ['Waterfall', 'Nature', 'Adventure'], ['Waterfall'], 'Monsoon', ['Chitrakot Falls', 'Chitrakote Waterfalls'], ['Waterfall viewpoint', 'Boating', 'Photography']],
  ['Tirathgarh Falls', 'CG', 'Bastar', 'Tirathgarh Falls', ['Waterfall', 'Nature'], ['Waterfall'], 'Monsoon', ['Teerathgarh'], ['Steps descent', 'Forest walk']],
  ['Kanger Valley National Park', 'CG', 'Bastar', 'Kanger Ghati National Park', ['Wildlife', 'Nature', 'Adventure'], ['National Park', 'Caves'], 'Winter', ['Kanger Ghati'], ['Kotumsar Cave', 'Kailash Cave', 'Jungle trail']],
  ['Sirpur', 'CG', 'Mahasamund', 'Sirpur, Chhattisgarh', ['Heritage', 'Religious', 'Cultural'], ['Archaeological Site', 'Emerging Destination'], 'Winter', ['Sripura'], ['Laxman Temple', 'Buddhist viharas']],
  ['Mainpat', 'CG', 'Surguja', 'Mainpat', ['Hill Station', 'Nature', 'Cultural'], ['Plateau', 'Emerging Destination'], 'Winter', ['Shimla of Chhattisgarh'], ['Ulta Pani', 'Tiger Point', 'Tibetan monastery']],
  ['Bhoramdeo Temple', 'CG', 'Kabirdham', 'Bhoramdeo Temple', ['Heritage', 'Religious'], ['Temple Architecture'], 'Winter', ['Bhoramdev', 'Kawardha'], ['Temple sculpture', 'Madwa Mahal']],
  ['Dongargarh', 'CG', 'Rajnandgaon', 'Dongargarh', ['Religious', 'Hill Station', 'Cultural'], ['Pilgrimage'], 'Winter', [], ['Bambleshwari Temple', 'Ropeway']],
  ['Barnawapara Wildlife Sanctuary', 'CG', 'Baloda Bazar', 'Barnawapara Wildlife Sanctuary', ['Wildlife', 'Nature'], ['Wildlife Sanctuary'], 'Winter', ['Barnawapara'], ['Jeep safari', 'Birdwatching']],
  ['Achanakmar Tiger Reserve', 'CG', 'Mungeli', 'Achanakmar Wildlife Sanctuary', ['Wildlife', 'Nature'], ['Tiger Reserve', 'Biosphere'], 'Winter', ['Achanakmar'], ['Wildlife safari', 'Forest retreat']],
  ['Bilaspur', 'CG', 'Bilaspur', 'Bilaspur, Chhattisgarh', ['Urban Tourism', 'Cultural'], ['City Hub'], 'Winter', [], ['Ratanpur', 'Kanan Pendari']],
  ['Ratanpur', 'CG', 'Bilaspur', 'Ratanpur, Chhattisgarh', ['Religious', 'Heritage'], ['Historic Town'], 'Winter', [], ['Mahamaya Temple', 'Fort ruins']],
  ['Rajim', 'CG', 'Gariaband', 'Rajim', ['Religious', 'Heritage', 'Cultural'], ['Confluence Town'], 'Winter', [], ['Rajiv Lochan Temple', 'Rajim Kumbh']],
  ['Chirmiri', 'CG', 'Manendragarh-Chirmiri-Bharatpur', 'Chirmiri', ['Hill Station', 'Nature'], ['Hill Town', 'Emerging Destination'], 'Winter', [], ['Scenic ridges', 'Temples']],
  ['Ambikapur', 'CG', 'Surguja', 'Ambikapur', ['Urban Tourism', 'Cultural'], ['District HQ'], 'Winter', [], ['Gateway to Mainpat', 'Mahamaya Temple']],
  ['Amritdhara Falls', 'CG', 'Manendragarh-Chirmiri-Bharatpur', 'Amritdhara Falls', ['Waterfall', 'Nature'], ['Waterfall', 'Emerging Destination'], 'Monsoon', [], ['Picnic', 'Waterfall trail']],
  ['Dantewada', 'CG', 'Dantewada', 'Dantewada', ['Religious', 'Cultural'], ['Shakti Peetha'], 'Winter', [], ['Danteshwari Temple']],
  ['Gangrel Dam', 'CG', 'Dhamtari', 'Gangrel Dam', ['Lake', 'Adventure', 'Nature'], ['Reservoir', 'Emerging Destination'], 'Winter', ['Ravishankar Sagar'], ['Water sports', 'Sunset viewing']],
  ['Indravati National Park', 'CG', 'Bijapur', 'Indravati National Park', ['Wildlife', 'Nature'], ['National Park'], 'Winter', [], ['Wild buffalo habitat']],
  ['Tala', 'CG', 'Bilaspur', 'Tala, Chhattisgarh', ['Heritage', 'Cultural'], ['Archaeological Site', 'Emerging Destination'], 'Winter', ['Deorani-Jethani'], ['Ancient Shiva temple']],
  ['Kanker', 'CG', 'Kanker', 'Kanker', ['Heritage', 'Nature', 'Cultural'], ['Palace Town', 'Emerging Destination'], 'Winter', [], ['Kanker Palace', 'Tribal markets', 'Malanjkudum Falls']],

  // ================= GOA (GA) =================
  ['Goa', 'GA', 'South Goa', 'Goa', ['Beach', 'Cultural', 'Heritage'], ['Coastal State'], 'Winter', ['Goa State'], ['Beaches', 'Old Goa cathedrals', 'Spice plantations']],
  ['Panaji', 'GA', 'North Goa', 'Panaji', ['Urban Tourism', 'Cultural', 'Heritage'], ['State Capital'], 'Winter', ['Panjim'], ['Fontainhas Latin Quarter', 'Mandovi cruise']],
  ['Calangute', 'GA', 'North Goa', 'Calangute', ['Beach', 'Adventure'], ['Coastal Beach'], 'Winter', [], ['Water sports', 'Beach shacks']],
  ['Baga', 'GA', 'North Goa', 'Baga, Goa', ['Beach', 'Adventure'], ['Coastal Beach'], 'Winter', [], ['Parasailing', 'Nightlife']],
  ['Palolem Beach', 'GA', 'South Goa', 'Palolem Beach', ['Beach', 'Nature'], ['Crescent Beach'], 'Winter', ['Palolem'], ['Kayaking', 'Dolphin spotting']],
  ['Old Goa', 'GA', 'North Goa', 'Old Goa', ['Heritage', 'Religious', 'Cultural'], ['UNESCO', 'Historic Town'], 'Winter', ['Velha Goa'], ['Basilica of Bom Jesus', 'Se Cathedral']],
  ['Dudhsagar Falls', 'GA', 'South Goa', 'Dudhsagar Falls', ['Waterfall', 'Nature', 'Adventure'], ['Waterfall'], 'Monsoon', ['Dudhsagar'], ['Jeep trek', 'Bhagwan Mahaveer Sanctuary']],
  ['Fort Aguada', 'GA', 'North Goa', 'Fort Aguada', ['Heritage', 'Beach'], ['Portuguese Fort'], 'Winter', ['Aguada'], ['Lighthouse view', 'Sunset walk']],
  ['Anjuna', 'GA', 'North Goa', 'Anjuna', ['Beach', 'Cultural'], ['Coastal Village'], 'Winter', [], ['Flea market', 'Cliffside cafes']],
  ['Colva', 'GA', 'South Goa', 'Colva', ['Beach', 'Nature'], ['Coastal Beach'], 'Winter', [], ['Beach walk', 'Seafood']],
  ['Chapora Fort', 'GA', 'North Goa', 'Chapora Fort', ['Heritage', 'Beach'], ['Sea Fort'], 'Winter', [], ['Panoramic sunset view']],

  // ================= GUJARAT (GJ) =================
  ['Ahmedabad', 'GJ', 'Ahmedabad', 'Ahmedabad', ['Urban Tourism', 'Heritage', 'Cultural'], ['UNESCO City'], 'Winter', ['Amdavad'], ['Sabarmati Ashram', 'Heritage walk', 'Adalaj Stepwell']],
  ['Statue of Unity', 'GJ', 'Narmada', 'Statue of Unity', ['Heritage', 'Urban Tourism', 'Nature'], ['Monument'], 'Winter', ['Kevadia', 'Ekta Nagar'], ['Viewing gallery', 'Laser show', 'Valley of Flowers']],
  ['Gir National Park', 'GJ', 'Junagadh', 'Gir National Park', ['Wildlife', 'Nature'], ['National Park'], 'Winter', ['Sasan Gir', 'Gir Forest'], ['Asiatic lion safari', 'Birdwatching']],
  ['Rann of Kutch', 'GJ', 'Kutch', 'Great Rann of Kutch', ['Nature', 'Cultural', 'Adventure'], ['Salt Desert'], 'Winter', ['White Rann', 'Kutch'], ['Rann Utsav', 'Full-moon salt desert', 'Handicrafts']],
  ['Dwarka', 'GJ', 'Devbhumi Dwarka', 'Dwarka', ['Religious', 'Heritage', 'Beach'], ['Char Dham'], 'Winter', ['Dwaraka'], ['Dwarkadhish Temple', 'Bet Dwarka']],
  ['Somnath', 'GJ', 'Gir Somnath', 'Somnath temple', ['Religious', 'Heritage', 'Beach'], ['Jyotirlinga'], 'Winter', ['Prabhas Patan'], ['Somnath Temple', 'Light & sound show']],
  ['Rani ki Vav', 'GJ', 'Patan', 'Rani ki Vav', ['Heritage', 'Cultural'], ['UNESCO', 'Stepwell'], 'Winter', ['Patan'], ['Architecture tour']],
  ['Champaner-Pavagadh', 'GJ', 'Panchmahal', 'Champaner-Pavagadh Archaeological Park', ['Heritage', 'Religious', 'Adventure'], ['UNESCO', 'Hill Fort'], 'Winter', ['Pavagadh'], ['Kalika Mata Ropeway', 'Jama Masjid']],
  ['Dholavira', 'GJ', 'Kutch', 'Dholavira', ['Heritage', 'Cultural'], ['UNESCO', 'Indus Valley'], 'Winter', [], ['Harappan ruins', 'Khadir Bet']],
  ['Saputara', 'GJ', 'Dang', 'Saputara', ['Hill Station', 'Nature', 'Lake'], ['Hill Station'], 'Monsoon', [], ['Saputara Lake', 'Ropeway', 'Sunset Point']],
  ['Vadodara', 'GJ', 'Vadodara', 'Vadodara', ['Urban Tourism', 'Heritage', 'Cultural'], ['Cultural City'], 'Winter', ['Baroda'], ['Laxmi Vilas Palace', 'Sayaji Baug']],
  ['Junagadh', 'GJ', 'Junagadh', 'Junagadh', ['Heritage', 'Religious', 'Nature'], ['Historic City'], 'Winter', [], ['Girnar ropeway', 'Uparkot Fort']],
  ['Modhera Sun Temple', 'GJ', 'Mehsana', 'Sun Temple, Modhera', ['Heritage', 'Cultural'], ['Historic Temple'], 'Winter', ['Modhera'], ['Architecture photography']],
  ['Bhuj', 'GJ', 'Kutch', 'Bhuj', ['Heritage', 'Cultural'], ['Kutch Gateway'], 'Winter', [], ['Aina Mahal', 'Prag Mahal']],
  ['Bhavnagar', 'GJ', 'Bhavnagar', 'Bhavnagar', ['Heritage', 'Wildlife'], ['Coastal City'], 'Winter', [], ['Velavadar Blackbuck Park', 'Nilambag Palace']],

  // ================= HARYANA (HR) =================
  ['Kurukshetra', 'HR', 'Kurukshetra', 'Kurukshetra', ['Religious', 'Heritage', 'Cultural'], ['Pilgrimage City'], 'Winter', [], ['Brahma Sarovar', 'Jyotisar', 'Panorama Museum']],
  ['Gurugram', 'HR', 'Gurugram', 'Gurgaon', ['Urban Tourism', 'Cultural'], ['Modern Hub'], 'Winter', ['Gurgaon'], ['Kingdom of Dreams', 'Sultanpur Bird Sanctuary']],
  ['Sultanpur National Park', 'HR', 'Gurugram', 'Sultanpur National Park', ['Wildlife', 'Nature'], ['National Park', 'Ramsar'], 'Winter', ['Sultanpur'], ['Migratory birdwatching']],
  ['Morni Hills', 'HR', 'Panchkula', 'Morni', ['Hill Station', 'Nature', 'Adventure'], ['Hill Station'], 'Winter', ['Morni'], ['Tikkar Taal', 'Trekking']],
  ['Pinjore Gardens', 'HR', 'Panchkula', 'Yadavindra Gardens', ['Heritage', 'Nature'], ['Mughal Garden'], 'Winter', ['Pinjore', 'Yadavindra Gardens'], ['Garden stroll', 'Heritage festival']],
  ['Surajkund', 'HR', 'Faridabad', 'Surajkund', ['Cultural', 'Heritage', 'Lake'], ['Craft Fair Site'], 'Winter', [], ['Surajkund Crafts Mela', 'Reservoir']],
  ['Panipat', 'HR', 'Panipat', 'Panipat', ['Heritage', 'Cultural'], ['Historic City'], 'Winter', [], ['Panipat Museum', 'Kabuli Bagh Mosque']],
  ['Kalesar National Park', 'HR', 'Yamunanagar', 'Kalesar National Park', ['Wildlife', 'Nature'], ['National Park'], 'Winter', ['Kalesar'], ['Forest safari', 'Birding']],
  ['Karnal', 'HR', 'Karnal', 'Karnal', ['Urban Tourism', 'Lake'], ['Historic Town'], 'Winter', [], ['Karna Lake', 'Cantonment heritage']],
  ['Hisar', 'HR', 'Hisar', 'Hisar (city)', ['Heritage', 'Cultural'], ['Historic City'], 'Winter', [], ['Firoz Shah Palace Complex', 'Rakhigarhi nearby']],

  // ================= HIMACHAL PRADESH (HP) =================
  ['Shimla', 'HP', 'Shimla', 'Shimla', ['Hill Station', 'Heritage', 'Cultural'], ['State Capital', 'Colonial'], 'Spring', ['Simla'], ['The Ridge', 'Mall Road', 'Kalka-Shimla toy train']],
  ['Manali', 'HP', 'Kullu', 'Manali, Himachal Pradesh', ['Hill Station', 'Adventure', 'Nature'], ['Alpine Resort'], 'Summer', [], ['Solang Valley', 'Rohtang Pass', 'Hadimba Temple', 'Old Manali']],
  ['Dharamshala', 'HP', 'Kangra', 'Dharamshala', ['Hill Station', 'Cultural', 'Religious'], ['Mountain Town'], 'Spring', ['Dharamsala', 'McLeod Ganj'], ['Dalai Lama Temple', 'Triund Trek', 'Cricket stadium']],
  ['Spiti Valley', 'HP', 'Lahaul and Spiti', 'Spiti', ['Adventure', 'Nature', 'Cultural', 'Religious'], ['Cold Desert', 'Himalayan'], 'Summer', ['Spiti', 'Kaza'], ['Key Monastery', 'Chandratal Lake', 'High-altitude drive']],
  ['Dalhousie', 'HP', 'Chamba', 'Dalhousie, India', ['Hill Station', 'Nature', 'Heritage'], ['Colonial Hill Town'], 'Summer', [], ['Khajjiar excursion', 'Dainkund Peak']],
  ['Khajjiar', 'HP', 'Chamba', 'Khajjiar', ['Hill Station', 'Nature', 'Lake'], ['Meadow'], 'Summer', ['Mini Switzerland of India'], ['Meadow walks', 'Paragliding']],
  ['Kasol', 'HP', 'Kullu', 'Kasol', ['Hill Station', 'Adventure', 'Nature'], ['Parvati Valley'], 'Summer', [], ['Kheerganga trek', 'Riverside cafes']],
  ['Bir Billing', 'HP', 'Kangra', 'Bir, Himachal Pradesh', ['Adventure', 'Hill Station', 'Cultural'], ['Paragliding Hub'], 'Autumn', ['Bir'], ['Paragliding', 'Tibetan monasteries']],
  ['Kullu', 'HP', 'Kullu', 'Kullu', ['Hill Station', 'Adventure', 'Cultural'], ['Valley Town'], 'Autumn', [], ['Beas river rafting', 'Kullu Dussehra']],
  ['Kasauli', 'HP', 'Solan', 'Kasauli', ['Hill Station', 'Nature'], ['Quiet Retreat'], 'Spring', [], ['Monkey Point', 'Gilbert Trail']],
  ['Chamba', 'HP', 'Chamba', 'Chamba, Himachal Pradesh', ['Heritage', 'Cultural', 'Hill Station'], ['Historic Valley'], 'Spring', [], ['Laxmi Narayan Temple', 'Bhuri Singh Museum']],
  ['Kalpa', 'HP', 'Kinnaur', 'Kalpa, Himachal Pradesh', ['Hill Station', 'Nature', 'Adventure'], ['Kinnaur Valley'], 'Autumn', ['Kinnaur'], ['Kinner Kailash view', 'Apple orchards']],
  ['Keylong', 'HP', 'Lahaul and Spiti', 'Keylong', ['Adventure', 'Nature', 'Cultural'], ['Lahaul Hub'], 'Summer', ['Lahaul'], ['Atal Tunnel drive', 'Kardang Monastery']],
  ['Chitkul', 'HP', 'Kinnaur', 'Chitkul', ['Nature', 'Adventure', 'Hill Station'], ['Border Village', 'Emerging Destination'], 'Summer', ['Sangla'], ['Baspa Valley hike', 'Village walks']],
  ['Great Himalayan National Park', 'HP', 'Kullu', 'Great Himalayan National Park', ['Wildlife', 'Nature', 'Adventure'], ['UNESCO', 'National Park'], 'Spring', ['GHNP', 'Tirthan Valley'], ['Alpine trekking', 'Trout fishing']],
  ['Kufri', 'HP', 'Shimla', 'Kufri, India', ['Hill Station', 'Adventure'], ['Winter Sports'], 'Winter', [], ['Snow skiing', 'Mahasu Peak']],
  ['Mandi', 'HP', 'Mandi', 'Mandi, Himachal Pradesh', ['Heritage', 'Religious', 'Cultural'], ['Temple Town'], 'Spring', [], ['Rewalsar Lake', 'Prashar Lake']],
  ['Palampur', 'HP', 'Kangra', 'Palampur', ['Hill Station', 'Nature'], ['Tea Capital'], 'Spring', [], ['Tea gardens', 'Dhauladhar views']],
  ['Bilaspur', 'HP', 'Bilaspur', 'Bilaspur, Himachal Pradesh', ['Lake', 'Nature'], ['Reservoir Town'], 'Winter', [], ['Gobind Sagar Lake', 'Water sports']],

  // ================= JHARKHAND (JH) =================
  ['Ranchi', 'JH', 'Ranchi', 'Ranchi', ['Urban Tourism', 'Waterfall', 'Nature'], ['State Capital'], 'Winter', ['City of Waterfalls'], ['Hundru Falls', 'Jonha Falls', 'Rock Garden']],
  ['Deoghar', 'JH', 'Deoghar', 'Deoghar', ['Religious', 'Cultural'], ['Jyotirlinga'], 'Winter', ['Baidyanath Dham'], ['Baba Baidyanath Temple', 'Trikut Pahar']],
  ['Netarhat', 'JH', 'Latehar', 'Netarhat', ['Hill Station', 'Nature'], ['Hill Station', 'Emerging Destination'], 'Winter', ['Queen of Chotanagpur'], ['Sunrise Point', 'Magnolia Point']],
  ['Hundru Falls', 'JH', 'Ranchi', 'Hundru Falls', ['Waterfall', 'Nature'], ['Waterfall'], 'Monsoon', [], ['Waterfall viewing', 'Trek steps']],
  ['Betla National Park', 'JH', 'Latehar', 'Betla National Park', ['Wildlife', 'Nature'], ['National Park', 'Tiger Reserve'], 'Winter', ['Palamu'], ['Jeep safari', 'Palamu Forts']],
  ['Jamshedpur', 'JH', 'East Singhbhum', 'Jamshedpur', ['Urban Tourism', 'Lake', 'Nature'], ['Planned City'], 'Winter', ['Tatanagar'], ['Jubilee Park', 'Dimna Lake', 'Dalma Hills']],
  ['Parasnath', 'JH', 'Giridih', 'Shikharji', ['Religious', 'Adventure', 'Hill Station'], ['Jain Pilgrimage'], 'Winter', ['Shikharji', 'Sammed Shikhar'], ['Hill pilgrimage trek']],
  ['Dassam Falls', 'JH', 'Ranchi', 'Dassam Falls', ['Waterfall', 'Nature'], ['Waterfall'], 'Monsoon', [], ['Nature viewpoint']],
  ['Hazaribagh', 'JH', 'Hazaribagh', 'Hazaribagh', ['Nature', 'Wildlife', 'Lake'], ['Plateau Town'], 'Winter', [], ['Canary Hill', 'Hazaribagh Lake']],
  ['McCluskieganj', 'JH', 'Ranchi', 'McCluskieganj', ['Heritage', 'Nature'], ['Anglo-Indian Town', 'Emerging Destination'], 'Winter', [], ['Colonial bungalows', 'Forest walks']],
  ['Lodh Falls', 'JH', 'Latehar', 'Lodh Falls', ['Waterfall', 'Nature'], ['Highest Waterfall JH', 'Emerging Destination'], 'Monsoon', ['Budha Ghagh'], ['Forest waterfall trek']],

  // ================= KARNATAKA (KA) =================
  ['Bengaluru', 'KA', 'Bengaluru Urban', 'Bangalore', ['Urban Tourism', 'Cultural', 'Nature'], ['State Capital', 'Metro'], 'Winter', ['Bangalore'], ['Lalbagh', 'Cubbon Park', 'Bangalore Palace']],
  ['Mysuru', 'KA', 'Mysuru', 'Mysore', ['Heritage', 'Cultural', 'Urban Tourism'], ['Royal City'], 'Winter', ['Mysore'], ['Mysore Palace', 'Chamundi Hill', 'Brindavan Gardens']],
  ['Hampi', 'KA', 'Vijayanagara', 'Hampi', ['Heritage', 'Cultural', 'Adventure'], ['UNESCO', 'Ruins'], 'Winter', ['Vijayanagara'], ['Virupaksha Temple', 'Boulder climbing', 'Coracle ride']],
  ['Coorg', 'KA', 'Kodagu', 'Kodagu district', ['Hill Station', 'Nature', 'Adventure'], ['Coffee Highlands'], 'Winter', ['Kodagu', 'Madikeri'], ['Coffee plantations', 'Abbey Falls', 'Raja Seat']],
  ['Gokarna', 'KA', 'Uttara Kannada', 'Gokarna, Karnataka', ['Beach', 'Religious', 'Adventure'], ['Coastal Temple Town'], 'Winter', [], ['Om Beach trek', 'Mahabaleshwar Temple']],
  ['Chikmagalur', 'KA', 'Chikkamagaluru', 'Chikmagalur', ['Hill Station', 'Nature', 'Adventure'], ['Coffee Hills'], 'Winter', ['Chikkamagaluru'], ['Mullayanagiri trek', 'Coffee estates']],
  ['Badami', 'KA', 'Bagalkote', 'Badami', ['Heritage', 'Cultural'], ['Cave Temples'], 'Winter', [], ['Rock-cut caves', 'Agastya Lake']],
  ['Pattadakal', 'KA', 'Bagalkote', 'Pattadakal', ['Heritage', 'Cultural'], ['UNESCO', 'Temple Complex'], 'Winter', [], ['Chalukyan temple architecture']],
  ['Bandipur National Park', 'KA', 'Chamarajanagar', 'Bandipur National Park', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Bandipur'], ['Jeep safari', 'Elephant spotting']],
  ['Nagarhole National Park', 'KA', 'Kodagu', 'Nagarhole National Park', ['Wildlife', 'Nature'], ['National Park'], 'Winter', ['Kabini', 'Nagarhole'], ['Boat safari', 'Leopard sightings']],
  ['Jog Falls', 'KA', 'Shivamogga', 'Jog Falls', ['Waterfall', 'Nature'], ['Waterfall'], 'Monsoon', ['Gersoppa'], ['Viewing decks', 'Steps to gorge']],
  ['Murudeshwar', 'KA', 'Uttara Kannada', 'Murdeshwar', ['Beach', 'Religious'], ['Coastal Temple'], 'Winter', ['Murdeshwar'], ['Shiva statue', 'Scuba at Netrani Island']],
  ['Udupi', 'KA', 'Udupi', 'Udupi', ['Religious', 'Beach', 'Cultural'], ['Coastal Town'], 'Winter', [], ['Krishna Matha', 'Malpe Beach', 'St. Mary Islands']],
  ['Belur', 'KA', 'Hassan', 'Belur, Karnataka', ['Heritage', 'Cultural'], ['UNESCO', 'Hoysala'], 'Winter', ['Halebidu'], ['Chennakesava Temple']],
  ['Shravanabelagola', 'KA', 'Hassan', 'Shravanabelagola', ['Religious', 'Heritage'], ['Jain Pilgrimage'], 'Winter', [], ['Gommateshwara statue']],
  ['Dandeli', 'KA', 'Uttara Kannada', 'Dandeli', ['Adventure', 'Wildlife', 'Nature'], ['Forest Town'], 'Winter', [], ['White-water rafting', 'Kali Tiger Reserve']],
  ['Bijapur', 'KA', 'Vijayapura', 'Bijapur', ['Heritage', 'Cultural'], ['Historic City'], 'Winter', ['Vijayapura'], ['Gol Gumbaz', 'Ibrahim Rauza']],
  ['Sakleshpur', 'KA', 'Hassan', 'Sakleshpur', ['Hill Station', 'Nature', 'Adventure'], ['Western Ghats'], 'Monsoon', [], ['Manjarabad Fort', 'Green Route trek']],
  ['Shivamogga', 'KA', 'Shivamogga', 'Shimoga', ['Nature', 'Waterfall'], ['Malnad Gateway'], 'Monsoon', ['Shimoga'], ['Agumbe excursion', 'Sakrebailu elephant camp']],

  // ================= KERALA (KL) =================
  ['Munnar', 'KL', 'Idukki', 'Munnar', ['Hill Station', 'Nature'], ['Tea Highlands'], 'Monsoon', [], ['Eravikulam National Park', 'Tea museum', 'Anamudi Peak']],
  ['Alappuzha', 'KL', 'Alappuzha', 'Alappuzha', ['Nature', 'Lake', 'Beach', 'Cultural'], ['Backwaters'], 'Winter', ['Alleppey'], ['Houseboat cruise', 'Snake boat races']],
  ['Kochi', 'KL', 'Ernakulam', 'Kochi', ['Urban Tourism', 'Heritage', 'Cultural'], ['Port City'], 'Winter', ['Cochin', 'Fort Kochi'], ['Chinese fishing nets', 'Jew Town', 'Kathakali']],
  ['Wayanad', 'KL', 'Wayanad', 'Wayanad district', ['Hill Station', 'Wildlife', 'Nature', 'Adventure'], ['Highland District'], 'Winter', [], ['Edakkal Caves', 'Chembra Peak', 'Banasura Sagar']],
  ['Thekkady', 'KL', 'Idukki', 'Thekkady', ['Wildlife', 'Nature'], ['Periyar Sanctuary'], 'Winter', ['Periyar'], ['Periyar Lake boat safari', 'Spice gardens']],
  ['Kovalam', 'KL', 'Thiruvananthapuram', 'Kovalam', ['Beach', 'Nature'], ['Coastal Resort'], 'Winter', [], ['Lighthouse Beach', 'Ayurveda']],
  ['Varkala', 'KL', 'Thiruvananthapuram', 'Varkala', ['Beach', 'Nature', 'Religious'], ['Cliff Beach'], 'Winter', [], ['Cliff promenade', 'Janardanaswamy Temple']],
  ['Kumarakom', 'KL', 'Kottayam', 'Kumarakom', ['Lake', 'Nature', 'Wildlife'], ['Backwater Village'], 'Winter', [], ['Vembanad Lake', 'Bird Sanctuary']],
  ['Athirappilly Falls', 'KL', 'Thrissur', 'Athirappilly Falls', ['Waterfall', 'Nature'], ['Waterfall'], 'Monsoon', ['Athirapally'], ['Waterfall trail', 'Rainforest views']],
  ['Thiruvananthapuram', 'KL', 'Thiruvananthapuram', 'Thiruvananthapuram', ['Urban Tourism', 'Religious', 'Heritage'], ['State Capital'], 'Winter', ['Trivandrum'], ['Padmanabhaswamy Temple', 'Napier Museum']],
  ['Bekal', 'KL', 'Kasaragod', 'Bekal Fort', ['Heritage', 'Beach'], ['Coastal Fort'], 'Winter', [], ['Bekal Fort', 'Arabian Sea beach']],
  ['Vagamon', 'KL', 'Idukki', 'Vagamon', ['Hill Station', 'Nature', 'Adventure'], ['Meadows', 'Emerging Destination'], 'Winter', [], ['Pine forest', 'Paragliding']],
  ['Kozhikode', 'KL', 'Kozhikode', 'Kozhikode', ['Beach', 'Cultural', 'Urban Tourism'], ['Coastal City'], 'Winter', ['Calicut'], ['Kappad Beach', 'Malabar cuisine']],
  ['Thrissur', 'KL', 'Thrissur', 'Thrissur', ['Cultural', 'Religious'], ['Cultural Capital'], 'Winter', ['Trichur'], ['Vadakkunnathan Temple', 'Thrissur Pooram']],
  ['Kannur', 'KL', 'Kannur', 'Kannur', ['Beach', 'Cultural', 'Heritage'], ['Coastal City'], 'Winter', ['Cannanore'], ['Muzhappilangad Drive-in Beach', 'Theyyam']],

  // ================= MADHYA PRADESH (MP) =================
  ['Bhopal', 'MP', 'Bhopal', 'Bhopal', ['Urban Tourism', 'Heritage', 'Lake', 'Cultural'], ['State Capital', 'City of Lakes'], 'Winter', [], ['Upper Lake (Bhojtal)', 'Bhimbetka excursion', 'Tribal Museum']],
  ['Indore', 'MP', 'Indore', 'Indore', ['Urban Tourism', 'Cultural', 'Heritage'], ['Food Capital'], 'Winter', [], ['Rajwada Palace', 'Sarafa Bazaar', 'Lal Bagh']],
  ['Ujjain', 'MP', 'Ujjain', 'Ujjain', ['Religious', 'Heritage', 'Cultural'], ['Jyotirlinga', 'Ancient City'], 'Winter', ['Avanti'], ['Mahakaleshwar Temple', 'Ram Ghat', 'Kumbh Mela']],
  ['Pachmarhi', 'MP', 'Narmadapuram', 'Pachmarhi', ['Hill Station', 'Nature', 'Waterfall', 'Adventure'], ['Hill Station', 'Biosphere'], 'Winter', ['Queen of Satpura'], ['Bee Falls', 'Dhupgarh', 'Pandav Caves']],
  ['Khajuraho', 'MP', 'Chhatarpur', 'Khajuraho Group of Monuments', ['Heritage', 'Cultural', 'Religious'], ['UNESCO', 'Temple Complex'], 'Winter', [], ['Western Group of Temples', 'Sound & light show']],
  ['Kanha National Park', 'MP', 'Mandla', 'Kanha Tiger Reserve', ['Wildlife', 'Nature'], ['Tiger Reserve', 'National Park'], 'Winter', ['Kanha', 'Kanha Tiger Reserve'], ['Jeep safari', 'Barasingha spotting']],
  ['Bandhavgarh National Park', 'MP', 'Umaria', 'Bandhavgarh National Park', ['Wildlife', 'Nature', 'Heritage'], ['Tiger Reserve'], 'Winter', ['Bandhavgarh'], ['Tiger safari', 'Bandhavgarh Fort']],
  ['Sanchi', 'MP', 'Raisen', 'Sanchi', ['Heritage', 'Religious', 'Cultural'], ['UNESCO', 'Buddhist Stupa'], 'Winter', ['Sanchi Stupa'], ['Great Stupa', 'Archaeological Museum']],
  ['Gwalior', 'MP', 'Gwalior', 'Gwalior', ['Heritage', 'Cultural', 'Urban Tourism'], ['Historic City'], 'Winter', [], ['Gwalior Fort', 'Jai Vilas Palace', 'Tansen Tomb']],
  ['Orchha', 'MP', 'Niwari', 'Orchha', ['Heritage', 'Religious', 'Cultural'], ['Historic Town'], 'Winter', [], ['Jahangir Mahal', 'Betwa River cenotaphs', 'Ram Raja Temple']],
  ['Mandu', 'MP', 'Dhar', 'Mandu, Madhya Pradesh', ['Heritage', 'Nature', 'Cultural'], ['Hill Fort Town'], 'Monsoon', ['Mandavgarh'], ['Jahaz Mahal', 'Rani Roopmati Pavilion']],
  ['Jabalpur', 'MP', 'Jabalpur', 'Jabalpur', ['Nature', 'Waterfall', 'Urban Tourism'], ['River City'], 'Winter', [], ['Bhedaghat Marble Rocks', 'Dhuandhar Falls']],
  ['Bhedaghat', 'MP', 'Jabalpur', 'Bhedaghat', ['Waterfall', 'Nature'], ['Gorge', 'Waterfall'], 'Winter', ['Dhuandhar Falls'], ['Narmada boating', 'Dhuandhar Falls', 'Ropeway']],
  ['Pench National Park', 'MP', 'Seoni', 'Pench National Park', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Pench'], ['Jungle safari', 'Birdwatching']],
  ['Bhimbetka', 'MP', 'Raisen', 'Bhimbetka rock shelters', ['Heritage', 'Nature'], ['UNESCO', 'Prehistoric'], 'Winter', [], ['Ancient cave paintings']],
  ['Omkareshwar', 'MP', 'Khandwa', 'Omkareshwar', ['Religious', 'Heritage'], ['Jyotirlinga'], 'Winter', [], ['Omkareshwar Temple', 'Narmada Parikrama']],
  ['Maheshwar', 'MP', 'Khargone', 'Maheshwar', ['Heritage', 'Religious', 'Cultural'], ['River Town'], 'Winter', [], ['Ahilya Fort', 'Narmada ghats', 'Handloom sarees']],
  ['Amarkantak', 'MP', 'Anuppur', 'Amarkantak', ['Religious', 'Nature', 'Waterfall'], ['Pilgrimage', 'Biosphere'], 'Winter', [], ['Narmada origin', 'Kapildhara Falls']],
  ['Chanderi', 'MP', 'Ashoknagar', 'Chanderi', ['Heritage', 'Cultural'], ['Historic Town', 'Emerging Destination'], 'Winter', [], ['Chanderi Fort', 'Weaving clusters']],
  ['Panna National Park', 'MP', 'Panna', 'Panna National Park', ['Wildlife', 'Nature', 'Waterfall'], ['Tiger Reserve'], 'Winter', ['Panna'], ['Ken River boat safari', 'Raneh Falls']],
  ['Satpura National Park', 'MP', 'Narmadapuram', 'Satpura National Park', ['Wildlife', 'Nature', 'Adventure'], ['National Park'], 'Winter', ['Satpura'], ['Walking safari', 'Canoe safari']],
  ['Chitrakoot', 'MP', 'Satna', 'Chitrakoot, Madhya Pradesh', ['Religious', 'Nature'], ['Pilgrimage Town'], 'Winter', ['Chitrakut'], ['Ram Ghat', 'Kamadgiri Hill']],

  // ================= MAHARASHTRA (MH) =================
  ['Mumbai', 'MH', 'Mumbai', 'Mumbai', ['Urban Tourism', 'Heritage', 'Beach', 'Cultural'], ['Metro', 'Financial Capital'], 'Winter', ['Bombay'], ['Gateway of India', 'Marine Drive', 'Elephanta Caves']],
  ['Pune', 'MH', 'Pune', 'Pune', ['Urban Tourism', 'Heritage', 'Cultural'], ['Cultural City'], 'Winter', ['Poona'], ['Shaniwar Wada', 'Aga Khan Palace', 'Sinhagad Fort']],
  ['Ajanta Caves', 'MH', 'Chhatrapati Sambhajinagar', 'Ajanta Caves', ['Heritage', 'Cultural'], ['UNESCO', 'Cave Complex'], 'Winter', ['Ajanta'], ['Buddhist murals', 'Rock-cut caves']],
  ['Ellora Caves', 'MH', 'Chhatrapati Sambhajinagar', 'Ellora Caves', ['Heritage', 'Religious', 'Cultural'], ['UNESCO', 'Cave Complex'], 'Winter', ['Ellora'], ['Kailasa Temple', 'Rock-cut shrines']],
  ['Chhatrapati Sambhajinagar', 'MH', 'Chhatrapati Sambhajinagar', 'Aurangabad, Maharashtra', ['Heritage', 'Urban Tourism'], ['Historic City'], 'Winter', ['Aurangabad'], ['Bibi Ka Maqbara', 'Daulatabad Fort']],
  ['Mahabaleshwar', 'MH', 'Satara', 'Mahabaleshwar', ['Hill Station', 'Nature', 'Lake'], ['Western Ghats'], 'Winter', [], ['Arthur Seat', 'Venna Lake', 'Strawberry farms']],
  ['Lonavala', 'MH', 'Pune', 'Lonavala', ['Hill Station', 'Nature', 'Waterfall', 'Adventure'], ['Hill Retreat'], 'Monsoon', ['Khandala'], ['Bhushi Dam', 'Karla Caves', 'Tiger Leap']],
  ['Matheran', 'MH', 'Raigad', 'Matheran', ['Hill Station', 'Nature'], ['Eco Hill Station'], 'Winter', [], ['Toy train', 'Panorama Point']],
  ['Tadoba Andhari Tiger Reserve', 'MH', 'Chandrapur', 'Tadoba Andhari Tiger Reserve', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Tadoba'], ['Tiger safari', 'Lake wildlife']],
  ['Shirdi', 'MH', 'Ahilyanagar', 'Shirdi', ['Religious', 'Cultural'], ['Pilgrimage Town'], 'Winter', [], ['Sai Baba Temple']],
  ['Nashik', 'MH', 'Nashik', 'Nashik', ['Religious', 'Cultural', 'Urban Tourism'], ['Pilgrimage', 'Wine Region'], 'Winter', ['Nasik'], ['Trimbakeshwar', 'Sula Vineyards', 'Panchavati']],
  ['Alibaug', 'MH', 'Raigad', 'Alibag', ['Beach', 'Heritage'], ['Coastal Town'], 'Winter', ['Alibag'], ['Kolaba Fort', 'Beaches']],
  ['Tarkarli', 'MH', 'Sindhudurg', 'Tarkarli', ['Beach', 'Adventure'], ['Coastal Village', 'Emerging Destination'], 'Winter', ['Malvan'], ['Scuba diving', 'Sindhudurg Fort']],
  ['Panchgani', 'MH', 'Satara', 'Panchgani', ['Hill Station', 'Nature'], ['Hill Retreat'], 'Winter', [], ['Table Land', 'Parsi Point']],
  ['Kaas Plateau', 'MH', 'Satara', 'Kaas Plateau', ['Nature', 'Adventure'], ['UNESCO', 'Plateau'], 'Monsoon', ['Kaas Pathar'], ['Seasonal wildflower bloom']],
  ['Nagpur', 'MH', 'Nagpur', 'Nagpur', ['Urban Tourism', 'Wildlife', 'Heritage'], ['Tiger Capital Gateway'], 'Winter', [], ['Deekshabhoomi', 'Futala Lake']],
  ['Kolhapur', 'MH', 'Kolhapur', 'Kolhapur', ['Religious', 'Heritage', 'Cultural'], ['Historic City'], 'Winter', [], ['Mahalaxmi Temple', 'Panhala Fort']],
  ['Ratnagiri', 'MH', 'Ratnagiri', 'Ratnagiri', ['Beach', 'Heritage', 'Nature'], ['Konkan Coast'], 'Winter', [], ['Ganpatipule excursion', 'Ratnadurg Fort']],
  ['Igatpuri', 'MH', 'Nashik', 'Igatpuri', ['Hill Station', 'Nature', 'Adventure'], ['Western Ghats'], 'Monsoon', [], ['Vipassana Centre', 'Kalsubai trek']],

  // ================= MANIPUR (MN) =================
  ['Imphal', 'MN', 'Imphal West', 'Imphal', ['Urban Tourism', 'Cultural', 'Heritage'], ['State Capital'], 'Winter', [], ['Kangla Fort', 'Ima Keithel market', 'War Cemetery']],
  ['Loktak Lake', 'MN', 'Bishnupur', 'Loktak Lake', ['Lake', 'Nature', 'Cultural'], ['Freshwater Lake'], 'Winter', ['Loktak'], ['Phumdi islands', 'Boating', 'Sendra Island']],
  ['Keibul Lamjao National Park', 'MN', 'Bishnupur', 'Keibul Lamjao National Park', ['Wildlife', 'Nature', 'Lake'], ['Floating National Park'], 'Winter', [], ['Sangai deer spotting']],
  ['Ukhrul', 'MN', 'Ukhrul', 'Ukhrul', ['Hill Station', 'Nature', 'Adventure'], ['Hill Town', 'Emerging Destination'], 'Spring', ['Shirui'], ['Shirui Kashong Peak', 'Khangkhui Caves']],
  ['Dzuko Valley', 'MN', 'Senapati', 'Dzüko Valley', ['Adventure', 'Nature'], ['Highland Valley'], 'Summer', ['Dzukou Valley'], ['Trekking', 'Seasonal lilies']],
  ['Moreh', 'MN', 'Tengnoupal', 'Moreh, India', ['Cultural', 'Urban Tourism'], ['Border Town', 'Emerging Destination'], 'Winter', [], ['Cross-border trade market']],
  ['Moirang', 'MN', 'Bishnupur', 'Moirang', ['Heritage', 'Cultural', 'Lake'], ['Historic Town'], 'Winter', [], ['INA Museum', 'Loktak shoreline']],

  // ================= MEGHALAYA (ML) =================
  ['Shillong', 'ML', 'East Khasi Hills', 'Shillong', ['Hill Station', 'Cultural', 'Urban Tourism', 'Lake'], ['State Capital'], 'Autumn', ['Scotland of the East'], ['Umiam Lake', 'Ward Lake', 'Don Bosco Museum']],
  ['Cherrapunji', 'ML', 'East Khasi Hills', 'Cherrapunji', ['Waterfall', 'Nature', 'Adventure'], ['Rainy Plateau'], 'Monsoon', ['Sohra'], ['Nohkalikai Falls', 'Double Decker Root Bridge']],
  ['Mawsynram', 'ML', 'East Khasi Hills', 'Mawsynram', ['Nature', 'Waterfall'], ['Wettest Village'], 'Monsoon', [], ['Mawjymbuin Cave', 'Waterfalls']],
  ['Dawki', 'ML', 'West Jaintia Hills', 'Dawki', ['Nature', 'Adventure'], ['River Town'], 'Winter', ['Umngot River'], ['Crystal river boating', 'Shnongpdeng camping']],
  ['Mawlynnong', 'ML', 'East Khasi Hills', 'Mawlynnong', ['Nature', 'Cultural'], ['Eco Village'], 'Winter', ['Cleanest Village'], ['Living root bridge', 'Bamboo skywalk']],
  ['Umiam Lake', 'ML', 'Ri-Bhoi', 'Umiam Lake', ['Lake', 'Nature', 'Adventure'], ['Reservoir'], 'Autumn', ['Barapani'], ['Kayaking', 'Boating']],
  ['Tura', 'ML', 'West Garo Hills', 'Tura, Meghalaya', ['Hill Station', 'Nature', 'Wildlife'], ['Garo Hills Hub'], 'Winter', [], ['Nokrek National Park', 'Tura Peak']],
  ['Nohkalikai Falls', 'ML', 'East Khasi Hills', 'Nohkalikai Falls', ['Waterfall', 'Nature'], ['Plunge Waterfall'], 'Monsoon', [], ['Cliff viewpoint', 'Photography']],
  ['Balpakram National Park', 'ML', 'South Garo Hills', 'Balpakram National Park', ['Wildlife', 'Nature', 'Adventure'], ['National Park', 'Emerging Destination'], 'Winter', ['Balpakram'], ['Gorge trails', 'Wildlife']],
  ['Nongkhnum River Island', 'ML', 'West Khasi Hills', 'Nongkhnum Island', ['Nature', 'Waterfall', 'Adventure'], ['River Island', 'Emerging Destination'], 'Autumn', [], ['Langshiang Falls', 'Camping']],

  // ================= MIZORAM (MZ) =================
  ['Aizawl', 'MZ', 'Aizawl', 'Aizawl', ['Hill Station', 'Cultural', 'Urban Tourism'], ['State Capital'], 'Winter', [], ['Durtlang Hills', 'Solomon Temple', 'Bara Bazar']],
  ['Champhai', 'MZ', 'Champhai', 'Champhai', ['Hill Station', 'Nature', 'Cultural'], ['Border Valley', 'Emerging Destination'], 'Winter', [], ['Murlen National Park', 'Vineyards']],
  ['Reiek', 'MZ', 'Mamit', 'Reiek', ['Hill Station', 'Nature', 'Adventure'], ['Heritage Village', 'Emerging Destination'], 'Winter', [], ['Reiek Tlang hike', 'Anthurium festival']],
  ['Phawngpui', 'MZ', 'Lawngtlai', 'Phawngpui', ['Adventure', 'Nature', 'Wildlife'], ['Blue Mountain Park'], 'Winter', ['Blue Mountain'], ['Summit trek', 'Rhododendron slopes']],
  ['Vantawng Falls', 'MZ', 'Serchhip', 'Vantawng Falls', ['Waterfall', 'Nature'], ['Highest Waterfall MZ'], 'Monsoon', [], ['Viewpoint tower']],
  ['Tam Dil', 'MZ', 'Saitual', 'Tam Dil', ['Lake', 'Nature'], ['Natural Lake', 'Emerging Destination'], 'Winter', [], ['Boating', 'Picnic']],
  ['Lunglei', 'MZ', 'Lunglei', 'Lunglei', ['Hill Station', 'Nature'], ['Hill Town'], 'Winter', [], ['Khawnglung Sanctuary', 'Zobawk']],

  // ================= NAGALAND (NL) =================
  ['Kohima', 'NL', 'Kohima', 'Kohima', ['Hill Station', 'Cultural', 'Heritage'], ['State Capital'], 'Autumn', [], ['Hornbill Festival (Kisama)', 'War Cemetery']],
  ['Dimapur', 'NL', 'Dimapur', 'Dimapur', ['Urban Tourism', 'Heritage', 'Cultural'], ['Gateway City'], 'Winter', [], ['Kachari Ruins', 'Triple Falls']],
  ['Mokokchung', 'NL', 'Mokokchung', 'Mokokchung', ['Cultural', 'Hill Station'], ['Ao Heritage Hub'], 'Autumn', [], ['Ungma Village', 'Longkhum']],
  ['Mon', 'NL', 'Mon', 'Mon, Nagaland', ['Cultural', 'Heritage'], ['Konyak Heartland', 'Emerging Destination'], 'Winter', ['Longwa'], ['Longwa border village', 'Aoling Festival']],
  ['Khonoma', 'NL', 'Kohima', 'Khonoma', ['Cultural', 'Nature', 'Heritage'], ['Green Village', 'Emerging Destination'], 'Autumn', [], ['Community conservation walk', 'Terrace fields']],
  ['Wokha', 'NL', 'Wokha', 'Wokha', ['Nature', 'Wildlife', 'Cultural'], ['Hill Town', 'Emerging Destination'], 'Autumn', ['Doyang'], ['Amur falcon roosting', 'Mount Tiyi']],
  ['Tuophema', 'NL', 'Kohima', 'Tuophema', ['Cultural', 'Heritage'], ['Heritage Village', 'Emerging Destination'], 'Winter', [], ['Angami village stay']],

  // ================= ODISHA (OD) =================
  ['Puri', 'OD', 'Puri', 'Puri', ['Religious', 'Beach', 'Cultural'], ['Char Dham', 'Coastal'], 'Winter', ['Jagannath Puri'], ['Jagannath Temple', 'Puri Beach', 'Rath Yatra']],
  ['Konark', 'OD', 'Puri', 'Konark Sun Temple', ['Heritage', 'Beach', 'Cultural'], ['UNESCO', 'Temple'], 'Winter', ['Konark Sun Temple'], ['Sun Temple', 'Chandrabhaga Beach']],
  ['Bhubaneswar', 'OD', 'Khordha', 'Bhubaneswar', ['Urban Tourism', 'Heritage', 'Religious'], ['State Capital', 'Temple City'], 'Winter', [], ['Lingaraj Temple', 'Udayagiri & Khandagiri Caves']],
  ['Chilika Lake', 'OD', 'Puri', 'Chilika Lake', ['Lake', 'Wildlife', 'Nature'], ['Ramsar Lagoon'], 'Winter', ['Chilika', 'Satapada'], ['Irrawaddy dolphin spotting', 'Birdwatching']],
  ['Gopalpur', 'OD', 'Ganjam', 'Gopalpur, Odisha', ['Beach', 'Nature'], ['Coastal Town'], 'Winter', ['Gopalpur-on-Sea'], ['Lighthouse beach', 'Calm waters']],
  ['Chandipur', 'OD', 'Balasore', 'Chandipur, Odisha', ['Beach', 'Nature'], ['Vanishing Beach', 'Emerging Destination'], 'Winter', [], ['Receding tide walk']],
  ['Simlipal National Park', 'OD', 'Mayurbhanj', 'Simlipal National Park', ['Wildlife', 'Nature', 'Waterfall'], ['Tiger Reserve', 'Biosphere'], 'Winter', ['Similipal'], ['Barehipani Falls', 'Jungle safari']],
  ['Bhitarkanika National Park', 'OD', 'Kendrapara', 'Bhitarkanika National Park', ['Wildlife', 'Nature'], ['Mangrove Park'], 'Winter', ['Bhitarkanika'], ['Boat safari', 'Saltwater crocodiles']],
  ['Cuttack', 'OD', 'Cuttack', 'Cuttack', ['Urban Tourism', 'Heritage', 'Cultural'], ['Silver City'], 'Winter', [], ['Barabati Fort', 'Dhabaleswar Island']],
  ['Daringbadi', 'OD', 'Kandhamal', 'Daringbadi', ['Hill Station', 'Nature', 'Waterfall'], ['Hill Station', 'Emerging Destination'], 'Winter', ['Kashmir of Odisha'], ['Pine forests', 'Coffee gardens']],
  ['Paradip', 'OD', 'Jagatsinghpur', 'Paradip', ['Beach', 'Urban Tourism'], ['Coastal Port'], 'Winter', [], ['Paradip Beach', 'Marine drive']],
  ['Ratnagiri', 'OD', 'Jajpur', 'Ratnagiri, Odisha', ['Heritage', 'Religious'], ['Buddhist Triangle', 'Emerging Destination'], 'Winter', [], ['Buddhist monastery ruins']],
  ['Sambalpur', 'OD', 'Sambalpur', 'Sambalpur', ['Lake', 'Nature', 'Cultural'], ['Historic City'], 'Winter', [], ['Hirakud Dam', 'Samaleswari Temple']],
  ['Raghurajpur', 'OD', 'Puri', 'Raghurajpur', ['Cultural', 'Heritage'], ['Heritage Craft Village'], 'Winter', [], ['Pattachitra art studios']],
  ['Koraput', 'OD', 'Koraput', 'Koraput', ['Hill Station', 'Nature', 'Cultural'], ['Eastern Ghats', 'Emerging Destination'], 'Winter', [], ['Deomali Peak', 'Tribal Museum']],

  // ================= PUNJAB (PB) =================
  ['Amritsar', 'PB', 'Amritsar', 'Amritsar', ['Religious', 'Heritage', 'Cultural', 'Urban Tourism'], ['Pilgrimage City'], 'Winter', [], ['Golden Temple', 'Jallianwala Bagh', 'Wagah Border']],
  ['Patiala', 'PB', 'Patiala', 'Patiala', ['Heritage', 'Cultural'], ['Royal City'], 'Winter', [], ['Qila Mubarak', 'Sheesh Mahal']],
  ['Anandpur Sahib', 'PB', 'Rupnagar', 'Anandpur Sahib', ['Religious', 'Heritage', 'Cultural'], ['Sikh Heritage'], 'Winter', [], ['Virasat-e-Khalsa', 'Hola Mohalla']],
  ['Ludhiana', 'PB', 'Ludhiana', 'Ludhiana', ['Urban Tourism', 'Cultural'], ['Major City'], 'Winter', [], ['Punjab Agricultural Museum', 'Lodhi Fort']],
  ['Jalandhar', 'PB', 'Jalandhar', 'Jalandhar', ['Urban Tourism', 'Religious', 'Cultural'], ['Historic City'], 'Winter', [], ['Devi Talab Mandir', 'Pushpa Gujral Science City']],
  ['Bathinda', 'PB', 'Bathinda', 'Bathinda', ['Heritage', 'Lake', 'Urban Tourism'], ['Historic City'], 'Winter', [], ['Qila Mubarak', 'Thermal Lakes']],
  ['Kapurthala', 'PB', 'Kapurthala', 'Kapurthala', ['Heritage', 'Wildlife', 'Cultural'], ['Royal Town'], 'Winter', [], ['Jagatjit Palace', 'Kanjli Wetland']],
  ['Harike Wetland', 'PB', 'Tarn Taran', 'Harike Wetland', ['Wildlife', 'Lake', 'Nature'], ['Ramsar Site'], 'Winter', ['Harike'], ['Migratory birdwatching']],
  ['Pathankot', 'PB', 'Pathankot', 'Pathankot', ['Heritage', 'Nature'], ['Gateway City'], 'Winter', [], ['Nurpur Fort', 'Ranjit Sagar Dam']],

  // ================= RAJASTHAN (RJ) =================
  ['Jaipur', 'RJ', 'Jaipur', 'Jaipur', ['Heritage', 'Cultural', 'Urban Tourism'], ['UNESCO', 'Pink City'], 'Winter', ['Pink City'], ['Hawa Mahal', 'Amber Fort', 'City Palace']],
  ['Udaipur', 'RJ', 'Udaipur', 'Udaipur', ['Heritage', 'Lake', 'Cultural'], ['City of Lakes'], 'Winter', [], ['Lake Pichola', 'City Palace', 'Sajjangarh']],
  ['Jodhpur', 'RJ', 'Jodhpur', 'Jodhpur', ['Heritage', 'Cultural', 'Urban Tourism'], ['Blue City'], 'Winter', ['Blue City'], ['Mehrangarh Fort', 'Umaid Bhawan Palace']],
  ['Jaisalmer', 'RJ', 'Jaisalmer', 'Jaisalmer', ['Heritage', 'Adventure', 'Cultural'], ['Golden City', 'Desert'], 'Winter', ['Golden City'], ['Jaisalmer Fort', 'Sam Sand Dunes', 'Camel safari']],
  ['Pushkar', 'RJ', 'Ajmer', 'Pushkar', ['Religious', 'Cultural', 'Lake'], ['Pilgrimage Town'], 'Winter', [], ['Brahma Temple', 'Pushkar Lake', 'Camel Fair']],
  ['Mount Abu', 'RJ', 'Sirohi', 'Mount Abu', ['Hill Station', 'Religious', 'Lake', 'Nature'], ['Hill Station'], 'Winter', [], ['Dilwara Temples', 'Nakki Lake', 'Guru Shikhar']],
  ['Ranthambore National Park', 'RJ', 'Sawai Madhopur', 'Ranthambore National Park', ['Wildlife', 'Nature', 'Heritage'], ['Tiger Reserve'], 'Winter', ['Ranthambore'], ['Tiger safari', 'Ranthambore Fort']],
  ['Bikaner', 'RJ', 'Bikaner', 'Bikaner', ['Heritage', 'Cultural'], ['Desert City'], 'Winter', [], ['Junagarh Fort', 'Karni Mata Temple']],
  ['Ajmer', 'RJ', 'Ajmer', 'Ajmer', ['Religious', 'Heritage', 'Lake'], ['Pilgrimage City'], 'Winter', [], ['Ajmer Sharif Dargah', 'Ana Sagar Lake']],
  ['Chittorgarh', 'RJ', 'Chittorgarh', 'Chittorgarh', ['Heritage', 'Cultural'], ['UNESCO', 'Hill Fort'], 'Winter', ['Chittor'], ['Chittorgarh Fort', 'Vijay Stambh']],
  ['Kumbhalgarh', 'RJ', 'Rajsamand', 'Kumbhalgarh', ['Heritage', 'Wildlife', 'Nature'], ['UNESCO', 'Hill Fort'], 'Winter', [], ['Great Wall of India', 'Fort tour']],
  ['Keoladeo National Park', 'RJ', 'Bharatpur', 'Keoladeo National Park', ['Wildlife', 'Nature'], ['UNESCO', 'Bird Sanctuary'], 'Winter', ['Bharatpur'], ['Cycling', 'Birdwatching']],
  ['Bundi', 'RJ', 'Bundi', 'Bundi', ['Heritage', 'Cultural'], ['Stepwell Town', 'Emerging Destination'], 'Winter', [], ['Taragarh Fort', 'Raniji ki Baori']],
  ['Mandawa', 'RJ', 'Jhunjhunu', 'Mandawa', ['Heritage', 'Cultural'], ['Shekhawati', 'Emerging Destination'], 'Winter', ['Shekhawati'], ['Painted havelis']],
  ['Sariska Tiger Reserve', 'RJ', 'Alwar', 'Sariska Tiger Reserve', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Sariska', 'Alwar'], ['Jeep safari', 'Kankwari Fort']],

  // ================= SIKKIM (SK) =================
  ['Gangtok', 'SK', 'Gangtok', 'Gangtok', ['Hill Station', 'Cultural', 'Religious', 'Urban Tourism'], ['State Capital'], 'Spring', [], ['MG Marg', 'Rumtek Monastery', 'Ropeway']],
  ['Pelling', 'SK', 'Gyalshing', 'Pelling', ['Hill Station', 'Nature', 'Heritage'], ['Mountain Town'], 'Spring', [], ['Kangchenjunga views', 'Skywalk', 'Pemayangtse Monastery']],
  ['Lachung', 'SK', 'Mangan', 'Lachung', ['Hill Station', 'Nature', 'Adventure'], ['Alpine Village'], 'Spring', ['Yumthang Valley'], ['Yumthang Valley', 'Zero Point']],
  ['Lachen', 'SK', 'Mangan', 'Lachen', ['Adventure', 'Nature', 'Lake'], ['High-Altitude Village'], 'Spring', [], ['Gurudongmar Lake gateway']],
  ['Tsomgo Lake', 'SK', 'Gangtok', 'Lake Tsomgo', ['Lake', 'Nature', 'Adventure'], ['Glacial Lake'], 'Spring', ['Changu Lake'], ['Cable car', 'Snow views']],
  ['Nathu La', 'SK', 'Gangtok', 'Nathu La', ['Adventure', 'Nature', 'Heritage'], ['Mountain Pass'], 'Spring', ['Nathula'], ['Border pass visit']],
  ['Ravangla', 'SK', 'Namchi', 'Ravangla', ['Hill Station', 'Religious', 'Nature'], ['Hill Town', 'Emerging Destination'], 'Spring', [], ['Buddha Park', 'Maenam trek']],
  ['Zuluk', 'SK', 'Pakyong', 'Zuluk', ['Adventure', 'Nature'], ['Silk Route Village', 'Emerging Destination'], 'Spring', [], ['Zig-zag mountain road']],
  ['Yuksom', 'SK', 'Gyalshing', 'Yuksom', ['Adventure', 'Heritage', 'Nature'], ['Basecamp', 'Emerging Destination'], 'Spring', [], ['Goecha La trek', 'Khecheopalri Lake']],
  ['Namchi', 'SK', 'Namchi', 'Namchi', ['Religious', 'Hill Station', 'Cultural'], ['Pilgrimage Town'], 'Spring', [], ['Char Dham', 'Samdruptse']],

  // ================= TAMIL NADU (TN) =================
  ['Chennai', 'TN', 'Chennai', 'Chennai', ['Urban Tourism', 'Beach', 'Cultural', 'Heritage'], ['State Capital', 'Metro'], 'Winter', ['Madras'], ['Marina Beach', 'Kapaleeshwarar Temple', 'Fort St. George']],
  ['Ooty', 'TN', 'Nilgiris', 'Ooty', ['Hill Station', 'Nature', 'Lake'], ['Hill Station'], 'Summer', ['Udhagamandalam', 'Udagamandalam'], ['Nilgiri Mountain Railway', 'Botanical Gardens', 'Ooty Lake']],
  ['Kodaikanal', 'TN', 'Dindigul', 'Kodaikanal', ['Hill Station', 'Nature', 'Lake'], ['Hill Retreat'], 'Summer', ['Kodai'], ['Kodaikanal Lake', 'Coaker Walk', 'Pillar Rocks']],
  ['Madurai', 'TN', 'Madurai', 'Madurai', ['Religious', 'Heritage', 'Cultural'], ['Temple City'], 'Winter', [], ['Meenakshi Temple', 'Thirumalai Nayakkar Palace']],
  ['Mahabalipuram', 'TN', 'Chengalpattu', 'Mamallapuram', ['Heritage', 'Beach', 'Cultural'], ['UNESCO', 'Coastal'], 'Winter', ['Mamallapuram'], ['Shore Temple', 'Five Rathas', 'Surfing']],
  ['Rameswaram', 'TN', 'Ramanathapuram', 'Rameswaram', ['Religious', 'Beach', 'Heritage'], ['Char Dham', 'Island'], 'Winter', ['Rameshwaram'], ['Ramanathaswamy Temple', 'Dhanushkodi', 'Pamban Bridge']],
  ['Kanyakumari', 'TN', 'Kanyakumari', 'Kanyakumari', ['Beach', 'Religious', 'Cultural'], ['Southern Tip'], 'Winter', ['Cape Comorin'], ['Vivekananda Rock', 'Sunrise & sunset view']],
  ['Thanjavur', 'TN', 'Thanjavur', 'Thanjavur', ['Heritage', 'Religious', 'Cultural'], ['UNESCO', 'Chola Hub'], 'Winter', ['Tanjore'], ['Brihadeeswarar Temple', 'Tanjore art']],
  ['Coonoor', 'TN', 'Nilgiris', 'Coonoor', ['Hill Station', 'Nature'], ['Tea Hills'], 'Summer', [], ['Sim Park', 'Dolphin Nose']],
  ['Yercaud', 'TN', 'Salem', 'Yercaud', ['Hill Station', 'Nature', 'Lake'], ['Shevaroy Hills'], 'Winter', [], ['Yercaud Lake', 'Pagoda Point']],
  ['Hogenakkal Falls', 'TN', 'Dharmapuri', 'Hogenakkal Falls', ['Waterfall', 'Nature', 'Adventure'], ['Waterfall'], 'Winter', ['Hogenakkal'], ['Coracle ride', 'Gorge views']],
  ['Coimbatore', 'TN', 'Coimbatore', 'Coimbatore', ['Urban Tourism', 'Religious', 'Nature'], ['Industrial & Cultural'], 'Winter', ['Kovai'], ['Adiyogi', 'Marudamalai Temple']],
  ['Mudumalai National Park', 'TN', 'Nilgiris', 'Mudumalai National Park', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Mudumalai'], ['Elephant camp', 'Safari']],
  ['Kanchipuram', 'TN', 'Kanchipuram', 'Kanchipuram', ['Religious', 'Heritage', 'Cultural'], ['Temple & Silk City'], 'Winter', [], ['Silk weaving', 'Kailasanathar Temple']],
  ['Chettinad', 'TN', 'Sivaganga', 'Karaikudi', ['Heritage', 'Cultural'], ['Mansion Region', 'Emerging Destination'], 'Winter', ['Karaikudi'], ['Heritage mansions', 'Chettinad cuisine']],
  ['Valparai', 'TN', 'Coimbatore', 'Valparai', ['Hill Station', 'Wildlife', 'Nature'], ['Tea Plateau', 'Emerging Destination'], 'Winter', [], ['Anamalai Hills', 'Wildlife drives']],

  // ================= TELANGANA (TS) =================
  ['Hyderabad', 'TS', 'Hyderabad', 'Hyderabad', ['Urban Tourism', 'Heritage', 'Cultural'], ['State Capital', 'Metro'], 'Winter', [], ['Charminar', 'Golconda Fort', 'Hussain Sagar', 'Ramoji Film City']],
  ['Warangal', 'TS', 'Warangal', 'Warangal', ['Heritage', 'Cultural', 'Religious'], ['Kakatiya Hub'], 'Winter', ['Orugallu'], ['Warangal Fort', 'Thousand Pillar Temple']],
  ['Ramappa Temple', 'TS', 'Mulugu', 'Ramappa Temple', ['Heritage', 'Religious'], ['UNESCO', 'Temple'], 'Winter', ['Palampet'], ['Sandstone sculpture', 'Ramappa Lake']],
  ['Nagarjuna Sagar', 'TS', 'Nalgonda', 'Nagarjuna Sagar', ['Lake', 'Nature', 'Heritage'], ['Reservoir'], 'Winter', [], ['Ethipothala excursion', 'Boating']],
  ['Ananthagiri Hills', 'TS', 'Vikarabad', 'Ananthagiri Hills', ['Hill Station', 'Nature', 'Adventure'], ['Forest Hills', 'Emerging Destination'], 'Monsoon', ['Vikarabad'], ['Trekking', 'Anantha Padmanabha Temple']],
  ['Bhadrachalam', 'TS', 'Bhadradri Kothagudem', 'Bhadrachalam', ['Religious', 'Cultural'], ['Pilgrimage Town'], 'Winter', [], ['Sri Rama Temple', 'Godavari ghats']],
  ['Adilabad', 'TS', 'Adilabad', 'Adilabad', ['Waterfall', 'Nature', 'Wildlife'], ['Forest District'], 'Monsoon', ['Kuntala'], ['Kuntala Waterfall', 'Kawal Tiger Reserve']],
  ['Kuntala Waterfall', 'TS', 'Adilabad', 'Kuntala Waterfall', ['Waterfall', 'Nature'], ['Highest Waterfall TS'], 'Monsoon', [], ['Waterfall trek']],
  ['Basar', 'TS', 'Nirmal', 'Basar, Telangana', ['Religious', 'Cultural'], ['Pilgrimage'], 'Winter', ['Basara'], ['Gnana Saraswati Temple']],
  ['Nizamabad', 'TS', 'Nizamabad', 'Nizamabad, Telangana', ['Heritage', 'Nature'], ['Historic City'], 'Winter', [], ['Nizamabad Fort', 'Ali Sagar']],
  ['Bogatha Waterfall', 'TS', 'Mulugu', 'Bogatha Waterfall', ['Waterfall', 'Nature'], ['Waterfall', 'Emerging Destination'], 'Monsoon', [], ['Forest waterfall']],

  // ================= TRIPURA (TR) =================
  ['Agartala', 'TR', 'West Tripura', 'Agartala', ['Urban Tourism', 'Heritage', 'Cultural'], ['State Capital'], 'Winter', [], ['Ujjayanta Palace', 'Jagannath Temple']],
  ['Neermahal', 'TR', 'Sepahijala', 'Neermahal', ['Heritage', 'Lake', 'Cultural'], ['Water Palace'], 'Winter', ['Melaghar'], ['Rudrasagar Lake boating', 'Palace tour']],
  ['Unakoti', 'TR', 'Unakoti', 'Unakoti', ['Heritage', 'Religious', 'Nature'], ['Rock-Cut Site', 'Emerging Destination'], 'Winter', [], ['Rock carvings', 'Jungle steps']],
  ['Sepahijala Wildlife Sanctuary', 'TR', 'Sepahijala', 'Sepahijala Wildlife Sanctuary', ['Wildlife', 'Nature'], ['Sanctuary'], 'Winter', [], ['Botanical garden', 'Clouded leopard enclosure']],
  ['Jampui Hills', 'TR', 'North Tripura', 'Jampui Hills', ['Hill Station', 'Nature', 'Cultural'], ['Hill Range', 'Emerging Destination'], 'Winter', [], ['Orange orchards', 'Sunrise viewpoints']],
  ['Dumbur Lake', 'TR', 'Dhalai', 'Dumboor Lake', ['Lake', 'Nature'], ['Island Lake', 'Emerging Destination'], 'Winter', ['Dumboor Lake'], ['Island boating', 'Migratory birds']],
  ['Udaipur', 'TR', 'Gomati', 'Udaipur, Tripura', ['Religious', 'Heritage', 'Lake'], ['Temple Town'], 'Winter', ['Tripura Sundari'], ['Tripura Sundari Temple']],

  // ================= UTTAR PRADESH (UP) =================
  ['Varanasi', 'UP', 'Varanasi', 'Varanasi', ['Religious', 'Cultural', 'Heritage'], ['Sacred City'], 'Winter', ['Banaras', 'Benares', 'Kashi'], ['Ganga Aarti', 'Kashi Vishwanath', 'Sarnath']],
  ['Agra', 'UP', 'Agra', 'Agra', ['Heritage', 'Cultural', 'Urban Tourism'], ['UNESCO', 'Historic City'], 'Winter', [], ['Taj Mahal', 'Agra Fort', 'Fatehpur Sikri']],
  ['Ayodhya', 'UP', 'Ayodhya', 'Ayodhya', ['Religious', 'Heritage', 'Cultural'], ['Pilgrimage City'], 'Winter', ['Faizabad'], ['Ram Janmabhoomi', 'Saryu ghats', 'Hanuman Garhi']],
  ['Lucknow', 'UP', 'Lucknow', 'Lucknow', ['Urban Tourism', 'Heritage', 'Cultural'], ['State Capital', 'City of Nawabs'], 'Winter', [], ['Bara Imambara', 'Rumi Darwaza', 'Awadhi cuisine']],
  ['Prayagraj', 'UP', 'Prayagraj', 'Prayagraj', ['Religious', 'Cultural', 'Heritage'], ['Confluence City'], 'Winter', ['Allahabad'], ['Triveni Sangam', 'Kumbh Mela', 'Allahabad Fort']],
  ['Mathura', 'UP', 'Mathura', 'Mathura', ['Religious', 'Cultural'], ['Pilgrimage City'], 'Winter', [], ['Krishna Janmasthan', 'Vishram Ghat', 'Holi']],
  ['Vrindavan', 'UP', 'Mathura', 'Vrindavan', ['Religious', 'Cultural'], ['Pilgrimage Town'], 'Winter', [], ['Banke Bihari Temple', 'Prem Mandir']],
  ['Fatehpur Sikri', 'UP', 'Agra', 'Fatehpur Sikri', ['Heritage', 'Cultural'], ['UNESCO', 'Historic Town'], 'Winter', [], ['Buland Darwaza', 'Panch Mahal']],
  ['Sarnath', 'UP', 'Varanasi', 'Sarnath', ['Religious', 'Heritage'], ['Buddhist Circuit'], 'Winter', [], ['Dhamek Stupa', 'Sarnath Museum']],
  ['Dudhwa National Park', 'UP', 'Lakhimpur Kheri', 'Dudhwa National Park', ['Wildlife', 'Nature'], ['Tiger Reserve'], 'Winter', ['Dudhwa'], ['Tiger & rhino safari']],
  ['Jhansi', 'UP', 'Jhansi', 'Jhansi', ['Heritage', 'Cultural'], ['Historic City'], 'Winter', [], ['Jhansi Fort', 'Orchha gateway']],
  ['Kushinagar', 'UP', 'Kushinagar', 'Kushinagar', ['Religious', 'Heritage'], ['Buddhist Circuit'], 'Winter', [], ['Mahaparinirvana Temple']],
  ['Chitrakoot Dham', 'UP', 'Chitrakoot', 'Chitrakoot, Uttar Pradesh', ['Religious', 'Nature'], ['Pilgrimage Town'], 'Winter', ['Karwi'], ['Ram Ghat', 'Hanuman Dhara']],
  ['Vindhyachal', 'UP', 'Mirzapur', 'Vindhyachal', ['Religious', 'Nature'], ['Shakti Peetha'], 'Winter', ['Mirzapur'], ['Vindhyavasini Temple', 'Lakhania Dari']],
  ['Noida', 'UP', 'Gautam Buddha Nagar', 'Noida', ['Urban Tourism'], ['Modern City'], 'Winter', [], ['Okhla Bird Sanctuary', 'Entertainment hubs']],
  ['Hastinapur', 'UP', 'Meerut', 'Hastinapur', ['Heritage', 'Religious', 'Wildlife'], ['Historic Town', 'Emerging Destination'], 'Winter', [], ['Jain temples', 'Wildlife sanctuary']],

  // ================= UTTARAKHAND (UK) =================
  ['Rishikesh', 'UK', 'Dehradun', 'Rishikesh', ['Adventure', 'Religious', 'Nature', 'Cultural'], ['Yoga Capital'], 'Spring', [], ['Ganga rafting', 'Triveni Ghat Aarti', 'Bungee jumping']],
  ['Haridwar', 'UK', 'Haridwar', 'Haridwar', ['Religious', 'Cultural'], ['Sacred City'], 'Winter', [], ['Har Ki Pauri', 'Ganga Aarti']],
  ['Nainital', 'UK', 'Nainital', 'Nainital', ['Hill Station', 'Lake', 'Nature'], ['Lake Town'], 'Spring', [], ['Naini Lake boating', 'Snow View', 'Naina Devi']],
  ['Mussoorie', 'UK', 'Dehradun', 'Mussoorie', ['Hill Station', 'Nature', 'Waterfall'], ['Queen of Hills'], 'Spring', ['Landour'], ['Kempty Falls', 'Mall Road', 'Gun Hill']],
  ['Jim Corbett National Park', 'UK', 'Nainital', 'Jim Corbett National Park', ['Wildlife', 'Nature', 'Adventure'], ['Tiger Reserve'], 'Winter', ['Corbett', 'Ramnagar'], ['Dhikala safari', 'Birdwatching']],
  ['Dehradun', 'UK', 'Dehradun', 'Dehradun', ['Urban Tourism', 'Hill Station', 'Nature'], ['State Capital'], 'Spring', [], ['Robber Cave', 'Sahastradhara', 'FRI campus']],
  ['Auli', 'UK', 'Chamoli', 'Auli, Uttarakhand', ['Adventure', 'Hill Station', 'Nature'], ['Ski Resort'], 'Winter', [], ['Skiing', 'Gondola cable car', 'Nanda Devi view']],
  ['Kedarnath', 'UK', 'Rudraprayag', 'Kedarnath', ['Religious', 'Adventure', 'Nature'], ['Char Dham'], 'Summer', [], ['Kedarnath Temple trek', 'Himalayan vistas']],
  ['Badrinath', 'UK', 'Chamoli', 'Badrinath', ['Religious', 'Nature', 'Hill Station'], ['Char Dham'], 'Summer', [], ['Badrinath Temple', 'Mana Village']],
  ['Valley of Flowers', 'UK', 'Chamoli', 'Valley of Flowers National Park', ['Nature', 'Adventure', 'Wildlife'], ['UNESCO', 'Alpine Valley'], 'Monsoon', [], ['Alpine flora trek']],
  ['Almora', 'UK', 'Almora', 'Almora', ['Hill Station', 'Cultural', 'Heritage'], ['Kumaon Hub'], 'Spring', [], ['Kasar Devi', 'Bright End Corner']],
  ['Ranikhet', 'UK', 'Almora', 'Ranikhet', ['Hill Station', 'Nature'], ['Cantonment Town'], 'Spring', [], ['Chaubatia Gardens', 'Golf course']],
  ['Bhimtal', 'UK', 'Nainital', 'Bhimtal', ['Lake', 'Hill Station', 'Nature'], ['Lake Town'], 'Spring', [], ['Bhimtal Lake', 'Kayaking']],
  ['Chopta', 'UK', 'Rudraprayag', 'Chopta', ['Adventure', 'Hill Station', 'Nature'], ['Trekking Base', 'Emerging Destination'], 'Spring', ['Mini Switzerland'], ['Tungnath-Chandrashila trek']],
  ['Munsiyari', 'UK', 'Pithoragarh', 'Munsiyari', ['Adventure', 'Hill Station', 'Nature'], ['Himalayan Village', 'Emerging Destination'], 'Spring', [], ['Panchachuli views', 'Glacier treks']],
  ['Gangotri', 'UK', 'Uttarkashi', 'Gangotri', ['Religious', 'Adventure', 'Nature'], ['Char Dham'], 'Summer', [], ['Gangotri Temple', 'Gaumukh trek']],
  ['Yamunotri', 'UK', 'Uttarkashi', 'Yamunotri', ['Religious', 'Nature'], ['Char Dham'], 'Summer', [], ['Yamunotri Temple', 'Hot springs']],
  ['Lansdowne', 'UK', 'Pauri Garhwal', 'Lansdowne, India', ['Hill Station', 'Nature'], ['Quiet Retreat'], 'Spring', [], ['Bhulla Lake', 'Tip-n-Top']],

  // ================= WEST BENGAL (WB) =================
  ['Kolkata', 'WB', 'Kolkata', 'Kolkata', ['Urban Tourism', 'Cultural', 'Heritage'], ['State Capital', 'Metro'], 'Winter', ['Calcutta'], ['Victoria Memorial', 'Howrah Bridge', 'Durga Puja']],
  ['Darjeeling', 'WB', 'Darjeeling', 'Darjeeling', ['Hill Station', 'Nature', 'Heritage'], ['UNESCO Railway', 'Tea Hills'], 'Spring', [], ['Tiger Hill sunrise', 'Toy train', 'Tea estates']],
  ['Sundarbans', 'WB', 'South 24 Parganas', 'Sundarbans', ['Wildlife', 'Nature'], ['UNESCO', 'Mangrove Delta'], 'Winter', ['Sundarban'], ['Boat safari', 'Royal Bengal tiger habitat']],
  ['Kalimpong', 'WB', 'Kalimpong', 'Kalimpong', ['Hill Station', 'Nature', 'Cultural'], ['Hill Town'], 'Spring', [], ['Deolo Hill', 'Monasteries', 'Nurseries']],
  ['Digha', 'WB', 'Purba Medinipur', 'Digha', ['Beach', 'Nature'], ['Coastal Resort'], 'Winter', [], ['Beach walk', 'Marine Aquarium']],
  ['Shantiniketan', 'WB', 'Birbhum', 'Santiniketan', ['Cultural', 'Heritage'], ['UNESCO', 'University Town'], 'Winter', ['Santiniketan', 'Bolpur'], ['Visva-Bharati', 'Poush Mela']],
  ['Siliguri', 'WB', 'Darjeeling', 'Siliguri', ['Urban Tourism', 'Nature'], ['Gateway City'], 'Winter', [], ['Coronation Bridge', 'Mahananda Sanctuary']],
  ['Kurseong', 'WB', 'Darjeeling', 'Kurseong', ['Hill Station', 'Nature'], ['Tea Town'], 'Spring', [], ['Eagle Crag', 'Tea gardens']],
  ['Mandarmani', 'WB', 'Purba Medinipur', 'Mandarmani', ['Beach', 'Nature'], ['Coastal Resort'], 'Winter', [], ['Beach promenade']],
  ['Bishnupur', 'WB', 'Bankura', 'Bishnupur, West Bengal', ['Heritage', 'Cultural'], ['Terracotta Town'], 'Winter', [], ['Terracotta temples', 'Baluchari silk']],
  ['Murshidabad', 'WB', 'Murshidabad', 'Murshidabad', ['Heritage', 'Cultural'], ['Historic City'], 'Winter', [], ['Hazarduari Palace', 'Katra Mosque']],
  ['Jaldapara National Park', 'WB', 'Alipurduar', 'Jaldapara National Park', ['Wildlife', 'Nature'], ['National Park'], 'Winter', ['Jaldapara', 'Dooars'], ['Rhino safari', 'Elephant ride']],
  ['Gorumara National Park', 'WB', 'Jalpaiguri', 'Gorumara National Park', ['Wildlife', 'Nature'], ['National Park'], 'Winter', ['Dooars'], ['Watchtowers', 'Jeep safari']],
  ['Mirik', 'WB', 'Darjeeling', 'Mirik', ['Hill Station', 'Lake', 'Nature'], ['Lake Retreat'], 'Spring', [], ['Sumendu Lake boating', 'Orange orchards']],
  ['Bakkhali', 'WB', 'South 24 Parganas', 'Bakkhali', ['Beach', 'Nature'], ['Island Beach', 'Emerging Destination'], 'Winter', [], ['Henry Island', 'Mangrove walk']],

  // ================= 8 UNION TERRITORIES =================

  // ANDAMAN AND NICOBAR ISLANDS (AN)
  ['Sri Vijaya Puram (Port Blair)', 'AN', 'South Andaman', 'Port Blair', ['Beach', 'Heritage', 'Urban Tourism'], ['UT Capital'], 'Winter', ['Port Blair'], ['Cellular Jail', 'Ross Island', 'Corbyn Cove']],
  ['Swaraj Dweep (Havelock Island)', 'AN', 'South Andaman', 'Havelock Island', ['Beach', 'Adventure', 'Nature'], ['Island Paradise'], 'Winter', ['Havelock', 'Radhanagar Beach'], ['Scuba diving', 'Radhanagar Beach', 'Snorkeling']],
  ['Shaheed Dweep (Neil Island)', 'AN', 'South Andaman', 'Neil Island', ['Beach', 'Nature'], ['Coral Island'], 'Winter', ['Neil Island'], ['Natural bridge', 'Bharatpur Beach']],
  ['Baratang Island', 'AN', 'North and Middle Andaman', 'Baratang Island', ['Nature', 'Adventure'], ['Island', 'Emerging Destination'], 'Winter', ['Baratang'], ['Limestone caves', 'Mud volcano']],
  ['Diglipur', 'AN', 'North and Middle Andaman', 'Diglipur', ['Beach', 'Nature', 'Adventure'], ['Northern Island', 'Emerging Destination'], 'Winter', [], ['Ross and Smith Islands', 'Saddle Peak']],
  ['Rangat', 'AN', 'North and Middle Andaman', 'Rangat', ['Nature', 'Beach'], ['Eco Island', 'Emerging Destination'], 'Winter', [], ['Turtle nesting', 'Mangrove walkway']],
  ['Great Nicobar Island', 'AN', 'Nicobar', 'Great Nicobar Island', ['Nature', 'Wildlife'], ['Biosphere Reserve'], 'Winter', ['Campbell Bay'], ['Indira Point', 'Rainforest']],

  // CHANDIGARH (CH)
  ['Chandigarh', 'CH', 'Chandigarh', 'Chandigarh', ['Urban Tourism', 'Heritage', 'Cultural', 'Lake'], ['UT Capital', 'UNESCO'], 'Winter', ['The City Beautiful'], ['Capitol Complex', 'Rock Garden', 'Sukhna Lake']],
  ['Rock Garden of Chandigarh', 'CH', 'Chandigarh', 'Rock Garden of Chandigarh', ['Cultural', 'Nature', 'Urban Tourism'], ['Sculpture Park'], 'Winter', ['Nek Chand Rock Garden'], ['Art trail', 'Photography']],
  ['Sukhna Lake', 'CH', 'Chandigarh', 'Sukhna Lake', ['Lake', 'Nature', 'Urban Tourism'], ['Reservoir'], 'Winter', [], ['Boating', 'Promenade walk']],
  ['Zakir Hussain Rose Garden', 'CH', 'Chandigarh', 'Zakir Hussain Rose Garden', ['Nature', 'Cultural'], ['Botanical Garden'], 'Spring', ['Rose Garden'], ['Festival of Gardens']],

  // DADRA AND NAGAR HAVELI AND DAMAN AND DIU (DN)
  ['Daman', 'DN', 'Daman', 'Daman, India', ['Beach', 'Heritage', 'Cultural'], ['UT Capital', 'Coastal'], 'Winter', [], ['Moti Daman Fort', 'Devka Beach', 'Jampore Beach']],
  ['Diu', 'DN', 'Diu', 'Diu, India', ['Beach', 'Heritage', 'Adventure'], ['Island Town'], 'Winter', ['Diu Island'], ['Diu Fort', 'Nagoa Beach', 'Naida Caves']],
  ['Silvassa', 'DN', 'Dadra and Nagar Haveli', 'Silvassa', ['Nature', 'Cultural', 'Wildlife'], ['Forest Town'], 'Winter', [], ['Vasona Lion Safari', 'Dudhni Lake', 'Tribal Museum']],
  ['Dudhni Lake', 'DN', 'Dadra and Nagar Haveli', 'Dudhni', ['Lake', 'Adventure', 'Nature'], ['Reservoir', 'Emerging Destination'], 'Winter', ['Dudhni'], ['Water sports', 'Kayaking']],
  ['Nagoa Beach', 'DN', 'Diu', 'Nagoa Beach', ['Beach', 'Adventure'], ['Coastal Beach'], 'Winter', [], ['Parasailing', 'Swimming']],

  // DELHI (DL)
  ['New Delhi', 'DL', 'New Delhi', 'New Delhi', ['Urban Tourism', 'Heritage', 'Cultural'], ['National Capital'], 'Winter', ['Delhi', 'NCR'], ['India Gate', 'Rashtrapati Bhavan', 'Lodhi Garden']],
  ['Red Fort', 'DL', 'Central Delhi', 'Red Fort', ['Heritage', 'Cultural'], ['UNESCO', 'Monument'], 'Winter', ['Lal Qila'], ['Sound & light show', 'Museums']],
  ['Qutub Minar', 'DL', 'South Delhi', 'Qutb Minar', ['Heritage', 'Cultural'], ['UNESCO', 'Monument'], 'Winter', ['Qutb Minar', 'Mehrauli'], ['Minaret complex walk']],
  ['Humayun Tomb', 'DL', 'South East Delhi', 'Humayun\'s Tomb', ['Heritage', 'Cultural'], ['UNESCO', 'Mughal Tomb'], 'Winter', [], ['Garden tomb tour', 'Sunder Nursery']],
  ['Lotus Temple', 'DL', 'South East Delhi', 'Lotus Temple', ['Religious', 'Cultural', 'Urban Tourism'], ['Landmark'], 'Winter', ['Bahai Temple'], ['Silent meditation', 'Architecture']],
  ['Akshardham Temple', 'DL', 'East Delhi', 'Swaminarayan Akshardham (Delhi)', ['Religious', 'Cultural', 'Urban Tourism'], ['Temple Complex'], 'Winter', ['Akshardham'], ['Water show', 'Cultural boat ride']],
  ['Chandni Chowk', 'DL', 'Central Delhi', 'Chandni Chowk', ['Cultural', 'Heritage', 'Urban Tourism'], ['Old Delhi Bazaar'], 'Winter', ['Old Delhi'], ['Heritage food walk', 'Jama Masjid']],
  ['Hauz Khas', 'DL', 'South Delhi', 'Hauz Khas', ['Heritage', 'Lake', 'Urban Tourism'], ['Urban Village'], 'Winter', [], ['Deer Park', 'Fort ruins', 'Cafes']],

  // JAMMU AND KASHMIR (JK)
  ['Srinagar', 'JK', 'Srinagar', 'Srinagar', ['Lake', 'Nature', 'Heritage', 'Cultural'], ['Summer Capital'], 'Spring', ['Dal Lake'], ['Shikara ride', 'Houseboats', 'Mughal Gardens']],
  ['Gulmarg', 'JK', 'Baramulla', 'Gulmarg', ['Hill Station', 'Adventure', 'Nature'], ['Ski Resort'], 'Winter', [], ['Gulmarg Gondola', 'Skiing', 'Meadow treks']],
  ['Pahalgam', 'JK', 'Anantnag', 'Pahalgam', ['Hill Station', 'Nature', 'Adventure', 'Religious'], ['Alpine Valley'], 'Summer', [], ['Betaab Valley', 'Aru Valley', 'Lidder River']],
  ['Sonamarg', 'JK', 'Ganderbal', 'Sonamarg', ['Adventure', 'Nature', 'Hill Station'], ['Meadow of Gold'], 'Summer', ['Sonmarg'], ['Thajiwas Glacier', 'Pony ride']],
  ['Jammu', 'JK', 'Jammu', 'Jammu', ['Religious', 'Heritage', 'Urban Tourism'], ['Winter Capital'], 'Winter', [], ['Raghunath Temple', 'Bahu Fort', 'Mubarak Mandi']],
  ['Katra', 'JK', 'Reasi', 'Katra, Jammu and Kashmir', ['Religious', 'Adventure'], ['Pilgrimage Base'], 'Autumn', ['Vaishno Devi'], ['Vaishno Devi trek']],
  ['Patnitop', 'JK', 'Udhampur', 'Patnitop', ['Hill Station', 'Nature', 'Adventure'], ['Hill Station'], 'Winter', [], ['Paragliding', 'Nathatop snow view']],
  ['Doodhpathri', 'JK', 'Budgam', 'Doodhpathri', ['Nature', 'Hill Station'], ['Alpine Meadow', 'Emerging Destination'], 'Summer', [], ['Valley picnic', 'Stream walks']],
  ['Gurez Valley', 'JK', 'Bandipora', 'Gurez', ['Nature', 'Adventure', 'Cultural'], ['Remote Valley', 'Emerging Destination'], 'Summer', ['Gurez'], ['Habba Khatoon Peak', 'Kishanganga River']],
  ['Wular Lake', 'JK', 'Bandipora', 'Wular Lake', ['Lake', 'Nature', 'Wildlife'], ['Ramsar Lake'], 'Spring', [], ['Birdwatching', 'Boating']],
  ['Verinag', 'JK', 'Anantnag', 'Verinag', ['Nature', 'Heritage'], ['Mughal Spring'], 'Spring', [], ['Jhelum origin garden']],

  // LADAKH (LA)
  ['Leh', 'LA', 'Leh', 'Leh', ['Adventure', 'Cultural', 'Religious', 'Hill Station'], ['UT Capital', 'Cold Desert'], 'Summer', [], ['Leh Palace', 'Shanti Stupa', 'Thiksey Monastery']],
  ['Pangong Tso', 'LA', 'Leh', 'Pangong Tso', ['Lake', 'Adventure', 'Nature'], ['High-Altitude Lake'], 'Summer', ['Pangong Lake'], ['Lakeside camping', 'Stargazing']],
  ['Nubra Valley', 'LA', 'Leh', 'Nubra', ['Adventure', 'Nature', 'Cultural'], ['High-Altitude Valley'], 'Summer', ['Hunder', 'Diskit'], ['Sand dunes', 'Bactrian camel ride', 'Diskit Monastery']],
  ['Kargil', 'LA', 'Kargil', 'Kargil', ['Heritage', 'Adventure', 'Nature'], ['Mountain Town'], 'Summer', [], ['War Memorial (Dras)', 'Suru Valley']],
  ['Zanskar Valley', 'LA', 'Kargil', 'Zanskar', ['Adventure', 'Nature', 'Cultural'], ['Remote Valley', 'Emerging Destination'], 'Summer', ['Zanskar', 'Padum'], ['Chadar frozen river trek', 'Phugtal Monastery']],
  ['Tso Moriri', 'LA', 'Leh', 'Tso Moriri', ['Lake', 'Wildlife', 'Nature'], ['Ramsar Lake'], 'Summer', ['Tsomoriri'], ['Wetland wildlife', 'Korzok Monastery']],
  ['Khardung La', 'LA', 'Leh', 'Khardung La', ['Adventure', 'Nature'], ['Mountain Pass'], 'Summer', ['Khardungla'], ['High-altitude drive']],
  ['Hemis Monastery', 'LA', 'Leh', 'Hemis Monastery', ['Religious', 'Cultural', 'Heritage'], ['Buddhist Monastery'], 'Summer', ['Hemis'], ['Hemis Festival', 'Museum']],
  ['Hanle', 'LA', 'Leh', 'Hanle', ['Adventure', 'Nature', 'Cultural'], ['Dark Sky Reserve', 'Emerging Destination'], 'Summer', [], ['Astrophotography', 'Hanle Monastery']],
  ['Lamayuru', 'LA', 'Leh', 'Lamayuru', ['Religious', 'Nature', 'Heritage'], ['Moonland Village'], 'Summer', [], ['Lamayuru Monastery', 'Lunar landscape']],

  // LAKSHADWEEP (LD)
  ['Kavaratti', 'LD', 'Lakshadweep', 'Kavaratti', ['Beach', 'Adventure', 'Nature'], ['UT Capital', 'Coral Atoll'], 'Winter', [], ['Lagoon snorkeling', 'Marine Aquarium']],
  ['Agatti Island', 'LD', 'Lakshadweep', 'Agatti Island', ['Beach', 'Adventure', 'Nature'], ['Coral Island'], 'Winter', ['Agatti'], ['Scuba diving', 'Glass-bottom boating']],
  ['Bangaram Atoll', 'LD', 'Lakshadweep', 'Bangaram Atoll', ['Beach', 'Nature'], ['Lagoon Island'], 'Winter', ['Bangaram'], ['Kayaking', 'Coral reefs']],
  ['Minicoy', 'LD', 'Lakshadweep', 'Minicoy', ['Beach', 'Cultural', 'Heritage'], ['Southern Atoll'], 'Winter', ['Maliku'], ['Lighthouse view', 'Lava dance']],
  ['Kadmat Island', 'LD', 'Lakshadweep', 'Kadmat Island', ['Beach', 'Adventure'], ['Coral Island'], 'Winter', ['Kadmat'], ['Diving school', 'Lagoon sports']],
  ['Kalpeni', 'LD', 'Lakshadweep', 'Kalpeni', ['Beach', 'Nature'], ['Atoll'], 'Winter', [], ['Shallow lagoon swimming']],

  // PUDUCHERRY (PY)
  ['Puducherry', 'PY', 'Puducherry', 'Pondicherry', ['Beach', 'Heritage', 'Cultural', 'Urban Tourism'], ['UT Capital', 'French Quarter'], 'Winter', ['Pondicherry', 'Pondy'], ['Promenade Beach', 'White Town', 'Aurobindo Ashram']],
  ['Auroville', 'PY', 'Puducherry', 'Auroville', ['Cultural', 'Nature', 'Religious'], ['Experimental Township'], 'Winter', [], ['Matrimandir', 'Botanical gardens']],
  ['Karaikal', 'PY', 'Karaikal', 'Karaikal', ['Beach', 'Religious', 'Cultural'], ['Coastal Enclave'], 'Winter', [], ['Karaikal Beach', 'Thirunallar Temple']],
  ['Mahe', 'PY', 'Mahe', 'Mahé, India', ['Beach', 'Heritage', 'Nature'], ['Coastal Enclave'], 'Winter', ['Mahé'], ['Mahe Walkway', 'St. Teresa Shrine']],
  ['Yanam', 'PY', 'Yanam', 'Yanam', ['Nature', 'Cultural'], ['Riverine Enclave'], 'Winter', [], ['Godavari riverfront', 'Obelisk']],
  ['Paradise Beach', 'PY', 'Puducherry', 'Chunnambar Boat House', ['Beach', 'Nature'], ['Coastal Beach'], 'Winter', ['Chunnambar'], ['Backwater boat ride', 'Sandbar beach']],
];

const UA = 'GoTrendsIndiaTourismBuilder/1.0 (https://github.com/gotrends; geospatial-data@example.org)';

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function insideBbox(lat, lon, bbox, pad = 0.35) {
  const [w, s, e, n] = bbox;
  return lon >= w - pad && lon <= e + pad && lat >= s - pad && lat <= n + pad;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function cleanDescription(extract, name, stateName, categories) {
  if (extract && typeof extract === 'string') {
    const cleaned = extract
      .replace(/\s+/g, ' ')
      .replace(/\([^)]{0,60}listen[^)]*\)/gi, '')
      .replace(/\[\d+\]/g, '')
      .trim();
    if (cleaned.length >= 25) {
      return cleaned.length > 260 ? cleaned.slice(0, 257).replace(/\s+\S*$/, '') + '…' : cleaned;
    }
  }
  return `${name} is a ${categories.slice(0, 2).join(' and ').toLowerCase()} destination located in ${stateName}, India.`;
}

async function fetchWikipediaBatch(titles) {
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1' +
    '&prop=coordinates|extracts&exintro=1&explaintext=1&exsentences=2&exlimit=20' +
    '&coprimary=primary&colimit=max&titles=' +
    encodeURIComponent(titles.join('|'));

  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Wikipedia API HTTP ${res.status}`);
  const data = await res.json();

  const normalized = new Map();
  for (const n of data.query?.normalized || []) normalized.set(n.from, n.to);
  const redirects = new Map();
  for (const r of data.query?.redirects || []) redirects.set(r.from, r.to);

  const byTitle = new Map();
  for (const page of Object.values(data.query?.pages || {})) {
    if (page.missing !== undefined) continue;
    byTitle.set(page.title, page);
  }

  const out = new Map();
  for (const orig of titles) {
    let cur = normalized.get(orig) || orig;
    let guard = 0;
    while (redirects.has(cur) && guard++ < 5) cur = redirects.get(cur);
    const page = byTitle.get(cur);
    if (page) out.set(orig, page);
  }
  return out;
}

async function fetchOpenMeteoFallback(name, stateName) {
  const tryQueries = [`${name}, ${stateName}`, name];
  for (const q of tryQueries) {
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&countryCode=IN&count=5&language=en&format=json`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = await res.json();
      const results = json.results || [];
      if (results.length === 0) continue;
      const stLower = stateName.toLowerCase();
      const matched =
        results.find((r) => (r.admin1 || '').toLowerCase().includes(stLower.split(' ')[0])) ||
        results[0];
      return {
        lat: Number(matched.latitude),
        lon: Number(matched.longitude),
        admin1: matched.admin1,
      };
    } catch {
      // continue
    }
  }
  return null;
}

async function main() {
  console.log(`Starting real geospatial acquisition for ${SEED_MANIFEST.length} Indian destinations...`);

  // Step 1: Batch query English Wikipedia API in chunks of 20 titles (MediaWiki exlimit=20)
  const wikiTitles = Array.from(new Set(SEED_MANIFEST.map((row) => row[3])));
  const wikiMap = new Map();
  for (let i = 0; i < wikiTitles.length; i += 20) {
    const chunk = wikiTitles.slice(i, i + 20);
    const batch = await fetchWikipediaBatch(chunk);
    for (const [k, v] of batch.entries()) wikiMap.set(k, v);
    process.stdout.write(`  Wikipedia batch ${Math.floor(i / 20) + 1}/${Math.ceil(wikiTitles.length / 20)} done (${wikiMap.size} matched)\n`);
    await new Promise((r) => setTimeout(r, 80));
  }

  // Step 2: Assemble, verify coordinates against state bbox, fallback to Open-Meteo Geocoding
  const records = [];
  const skipped = [];
  const seenKeys = new Set();
  const existingCoordsByName = new Map();

  for (const row of SEED_MANIFEST) {
    const [name, stateCode, district, wikiTitle, categories, tourismTypes, bestSeason, aliases, activities] = row;
    const stateName = STATE_NAME_MAP.get(stateCode);
    const stateBbox = STATE_BBOX_MAP.get(stateCode);
    if (!stateName || !stateBbox) {
      skipped.push({ name, stateCode, reason: 'unknown stateCode' });
      continue;
    }

    const dedupeKey = `${slugify(name)}|${stateCode}`;
    if (seenKeys.has(dedupeKey)) {
      continue;
    }

    const wp = wikiMap.get(wikiTitle);
    let lat = null;
    let lon = null;
    let source = '';
    let isVerified = false;
    let extract = wp?.extract || '';

    if (wp?.coordinates && wp.coordinates[0]) {
      const cLat = Number(wp.coordinates[0].lat);
      const cLon = Number(wp.coordinates[0].lon);
      if (Number.isFinite(cLat) && Number.isFinite(cLon) && insideBbox(cLat, cLon, stateBbox, 0.45)) {
        lat = Number(cLat.toFixed(5));
        lon = Number(cLon.toFixed(5));
        source = 'Wikipedia / Wikidata Coordinates';
        isVerified = true;
      }
    }

    // Fallback to Open-Meteo Geocoding (India) if Wikipedia lacked coordinates or failed bbox
    if (lat === null || lon === null) {
      const om = await fetchOpenMeteoFallback(name, stateName);
      if (om && insideBbox(om.lat, om.lon, stateBbox, 0.45)) {
        lat = Number(om.lat.toFixed(5));
        lon = Number(om.lon.toFixed(5));
        source = wp?.extract
          ? 'Open-Meteo Geocoding (IN) + Wikipedia'
          : 'Open-Meteo Geocoding (IN)';
        isVerified = true;
      } else if (om && insideBbox(om.lat, om.lon, [68, 6.5, 97.5, 37.2], 0)) {
        // Inside India but slightly outside bbox padding (tiny UT / enclave / border)
        lat = Number(om.lat.toFixed(5));
        lon = Number(om.lon.toFixed(5));
        source = 'Open-Meteo Geocoding (IN) — Review State Bounds';
        isVerified = false;
      } else if (wp?.coordinates?.[0]) {
        const cLat = Number(wp.coordinates[0].lat);
        const cLon = Number(wp.coordinates[0].lon);
        if (insideBbox(cLat, cLon, [68, 6.5, 97.5, 37.2], 0)) {
          lat = Number(cLat.toFixed(5));
          lon = Number(cLon.toFixed(5));
          source = 'Wikipedia Coordinates — Review State Bounds';
          isVerified = false;
        }
      }
    }

    if (lat === null || lon === null) {
      skipped.push({ name, stateCode, wikiTitle, reason: 'no valid coordinates inside India' });
      continue;
    }

    // Deduplicate identical-state records closer than 0.4 km with same normalized name
    const baseName = slugify(name);
    const prevList = existingCoordsByName.get(`${baseName}|${stateCode}`) || [];
    if (prevList.some((p) => haversineKm(p.lat, p.lon, lat, lon) < 0.4)) {
      continue;
    }
    prevList.push({ lat, lon });
    existingCoordsByName.set(`${baseName}|${stateCode}`, prevList);
    seenKeys.add(dedupeKey);

    // Preserve exact legacy catalog IDs where matching
    const legacyIdMap = {
      'manali|HP': 'manali',
      'goa|GA': 'goa',
      'varanasi|UP': 'varanasi',
      'munnar|KL': 'munnar',
    };
    const id = legacyIdMap[`${baseName}|${stateCode}`] || `in-${stateCode.toLowerCase()}-${baseName}`;

    records.push({
      id,
      name,
      state: stateName,
      stateCode,
      district: district || undefined,
      country: 'India',
      latitude: lat,
      longitude: lon,
      category: categories,
      description: cleanDescription(extract, name, stateName, categories),
      tourismType: tourismTypes,
      bestSeason: bestSeason || undefined,
      popularActivities: activities?.length ? activities : undefined,
      aliases: aliases?.length ? aliases : undefined,
      isVerified,
      dataSource: source,
      wikipediaTitle: wp?.title || wikiTitle,
    });
  }

  records.sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));

  // Coverage report
  const byState = {};
  for (const r of records) {
    byState[r.stateCode] = (byState[r.stateCode] || 0) + 1;
  }
  const missingStates = [];
  for (const code of STATE_BBOX_MAP.keys()) {
    if (!byState[code]) missingStates.push(`${code}:${STATE_NAME_MAP.get(code)}`);
  }

  const verifiedCount = records.filter((r) => r.isVerified).length;
  const unverifiedCount = records.length - verifiedCount;

  fs.mkdirSync(path.join('src', 'data'), { recursive: true });
  const outPath = path.join('src', 'data', 'indiaDestinations.json');
  fs.writeFileSync(outPath, JSON.stringify(records, null, 2));

  console.log('\n=== ACQUISITION REPORT ===');
  console.log(`TOTAL SAVED: ${records.length}`);
  console.log(`VERIFIED: ${verifiedCount} | UNVERIFIED (bounds review): ${unverifiedCount}`);
  console.log(`STATES/UTS COVERED: ${Object.keys(byState).length} / ${STATE_BBOX_MAP.size}`);
  if (missingStates.length) console.log(`MISSING STATES: ${missingStates.join(', ')}`);
  console.log(`SKIPPED: ${skipped.length}`);
  if (skipped.length) console.log(skipped.map((s) => `  - ${s.name} (${s.stateCode}): ${s.reason}`).join('\n'));
  console.log('FILE SIZE:', fs.statSync(outPath).size, 'bytes');
  console.log('\nCOUNTS BY STATE:');
  for (const [code, cnt] of Object.entries(byState).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${code} (${STATE_NAME_MAP.get(code)}): ${cnt}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
