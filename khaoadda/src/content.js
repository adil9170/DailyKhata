// Everything a visitor reads or acts on. Change the opening time, address or links here and
// nowhere else: the page, the menu, the search data and the QR code are all built from it.
import { clock } from './clock.js';

// Opening time on a 24-hour clock, Indian time. Half hours work too: 5.5 is 5:30 AM.
// Every sentence that mentions it follows this line. The site does not say when the day ends.
const open = 6;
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
  hours: { open, closedOn: null },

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

// Longer lines are given in phrases. A phrase stays in one piece: where a screen has no room for all of them
// side by side, the line breaks between two phrases and never inside one.
export const menu = [
  {
    id: 'bhature',
    hi: 'छोले भटूरे',
    en: 'Chole Bhature',
    count: { hi: '२ भटूरे', en: '2 bhature' },
    deck: 'The main character.',
    story: 'Two bhature the size of your face, and a bowl of chole that has been on since before you woke up.',
    how: ['Tear.', 'Scoop.', 'Onion.', 'Lemon.', 'Repeat.'], // one word at a time, while the camera leans over the bowl
    line: ['Two big bhature, garma garam chole,', 'onion and lemon. Our number one.'],
  },
  {
    id: 'puri',
    hi: 'छोले पूरी',
    en: 'Chole Puri',
    count: { hi: '५ पूरी', en: '5 puri' },
    deck: 'The lighter cousin.',
    story: 'Five small puri, same chole. You’ll tell yourself you’re stopping at three. Nobody has yet.',
    line: ['Five small puri, same chole.', 'The lighter cousin.'],
  },
  {
    id: 'rice',
    hi: 'छोले राइस',
    en: 'Chole Rice',
    count: null,
    deck: 'The one with a spoon.',
    story: 'Rice on one side, chole on the other. The best bite is on the border. And you can still go back to work after.',
    line: ['Rice on one side, chole on the other.', 'The one with a spoon.'],
  },
];

export const copy = {
  // the page replaces the lead with today's real sunrise (src/ui/now.js)
  hero: { title: ['Wadala’s', 'other', 'sunrise.'], lead: ['The sun takes its time.', `Ours is up at ${clock(open, { half: false })}.`], what: `Chole bhature from ${from}` },
  reveal: {
    title: [['That’s not', 'the sun.'], ['That’s', 'breakfast.']],
    shout: { hi: 'फूल गया!', say: 'Phool gaya!', en: 'It puffed!' }, // stands in the scene in letters of dough
    lead: 'It goes in flat, sinks, sulks for a second, and comes up round, golden and a little full of itself.',
  },
  air: {
    name: { hi: 'वडाळा', en: 'Wadala' }, // stands in the rail yard, as tall as its houses
    rise: ['Every plate', 'has an address.'],
    place: 'Old trees, salt pans, two kinds of trains, and one smell you can follow.',
    people: 'Everyone down there is going somewhere. We’re the ten minutes in between.',
    adda: { hi: 'अड्डा', say: 'adda, noun', text: 'The corner where everybody ends up. Ours is orange.' },
  },
  find: { title: ['Find the', 'orange', 'counter.'], board: ['वडाळा रोड', 'Wadala Road'] }, // the board is the one on the platform
  end: { title: ['See you', 'at sunrise.'], lead: 'Adda #1. Many more on the way.' }, // no word about the evening: it would read as a closing time
  sheet: ['One chole,', 'three ways.'],
};
