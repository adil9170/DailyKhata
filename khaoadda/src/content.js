// Everything a visitor reads or acts on. Change prices, hours, address or links here and
// nowhere else: the page, the menu, the search data and the QR code are all built from it.
import { clock } from './clock.js';

// Opening hours on a 24-hour clock, Indian time. Half hours work too: 5.5 is 5:30 AM.
// Every sentence below that mentions the opening time follows this line.
const open = 6;
const close = 18;
const from = clock(open);

export const site = {
  name: 'Khao Adda',
  tagline: 'Good food, better mood',
  url: 'https://khaoadda.com/',
  title: `Khao Adda | Chole bhature from ${from}, Wadala station, Mumbai`,
  description:
    `Chole bhature, chole puri and chole rice, hot from ${from}. Shop 36, Wadala Station Market, R.A.K. Road, Wadala West, Mumbai.`,

  // closedOn: [] = open all week, [1] = closed on Mondays (0 Sunday ... 6 Saturday),
  // null = not confirmed yet, so nothing on the page or in search claims particular days.
  hours: { open, close, closedOn: null },

  order: 'Order at the counter',

  address: {
    short: ['Shop 36', 'Wadala Station Market'],
    lines: ['Shop No. 36, Wadala Station Market', 'R.A.K. Road, Wadala West', 'Mumbai 400031'],
    street: 'Shop No. 36, Wadala Station Market, R.A.K. Road, Wadala West',
    city: 'Mumbai', region: 'Maharashtra', postcode: '400031', country: 'IN',
  },
  geo: { lat: 19.0173014, lng: 72.8593012 },

  maps: {
    directions:
      'https://www.google.com/maps/dir/?api=1&destination=Khao+Adda%2C+Wadala+Station+Market&destination_place_id=ChIJ3Wzr2izP5zsR3URQqrXFbxs',
    listing: 'https://www.google.com/maps?cid=1977016145476076765',
  },

  // Leave empty to hide. Example: phone: '+91 98765 43210', instagram: 'https://instagram.com/…'
  phone: '',
  instagram: '',
  orderOnline: [], // [{ name: 'Zomato', url: 'https://…' }]
};

// price: a number in rupees, for example 120. null hides the price until you add one.
export const menu = [
  {
    id: 'bhature',
    hi: 'छोले भटूरे',
    en: 'Chole Bhature',
    count: { hi: '२ भटूरे', en: '2 bhature' },
    line: 'Two big bhature, garma garam chole, onion and lemon. Our number one.',
    price: null,
  },
  {
    id: 'puri',
    hi: 'छोले पूरी',
    en: 'Chole Puri',
    count: { hi: '५ पूरी', en: '5 puri' },
    line: 'Five small puri, same chole. The lighter cousin.',
    price: null,
  },
  {
    id: 'rice',
    hi: 'छोले राइस',
    en: 'Chole Rice',
    count: null,
    line: 'Rice on one side, chole on the other. The one you eat with a spoon.',
    price: null,
  },
];

export const copy = {
  hero: { title: 'Wadala’s other sunrise.', lead: `Chole bhature, hot from ${from}.` },
  reveal: {
    title: ['That glow?', 'A bhatura.'],
    lead: 'Wadala is still asleep. One orange counter isn’t. The kadhai is already hot.',
  },
  find: { title: ['Find the', 'orange counter.'], lead: 'By Wadala station, on the west side.' },
  end: { title: `Sun’s down. See you at ${clock(open, { half: false })}.`, lead: 'Adda #1. Many more on the way.' },
  sheet: 'One chole, three ways.',
};
