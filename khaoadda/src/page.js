// Turns src/content.js into the HTML of the page. Runs at build time, so every word and
// link is in the document before any script loads.
import qrcode from 'qrcode-generator';
import { clock } from './clock.js';
import { copy, menu, site } from './content.js';
import { LOGO } from './logo.js';
import { BEATS, HOURS, SHOTS } from './stage/timeline.js';
import { Track } from './stage/track.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const from = `Open from ${clock(site.hours.open)}`;
// White space a letter carries on its left, in em, in Eczar's heaviest weight. Each headline line is pulled
// out by exactly that much, so that every edge on the left of the page is one straight line.
const BEARING = { C: 0.008, E: 0.022, F: 0.022, O: 0.008, S: 0.048, T: 0.006, W: -0.004, a: 0.024, b: -0.024, h: 0.006, o: 0.008, s: 0.015, t: -0.004 };
const lines = (t) => [].concat(t).map((l) => `<span class="ln" style="--o:${-(BEARING[l[0]] ?? 0)}em"><span>${esc(l)}</span></span>`).join(' ');
/** A line in phrases, each kept in one piece (see content.js); and the same line as plain text. */
const say = (t) => [].concat(t).map((p) => `<span class="own">${esc(p)}</span>`).join(' ');
const plain = (t) => [].concat(t).join(' ');
const veg = '<svg class="veg" viewBox="0 0 16 16" role="img" aria-label="Vegetarian"><rect x="1" y="1" width="14" height="14" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="8" cy="8" r="3.6" fill="currentColor"/></svg>';
const out = 'target="_blank" rel="noopener"';

export function logo({ cls = '', sun = 30 } = {}) {
  const { box, ink, red, bar, arc } = LOGO;
  const end = (arc.to * Math.PI) / 180;
  return `<svg class="mark ${cls}" viewBox="${box}" aria-hidden="true" focusable="false"><path class="mark-ink" d="${ink}"/><rect class="mark-ink" x="${bar[0]}" y="${bar[1]}" width="${bar[2]}" height="${bar[3]}" rx="1.5"/><path class="mark-red" d="${red}"/><path class="mark-arc" d="${arc.d}" pathLength="1"/><circle class="mark-sun" cx="${(arc.cx + arc.r * Math.cos(end)).toFixed(1)}" cy="${(arc.cy - arc.r * Math.sin(end)).toFixed(1)}" r="${sun}"/></svg>`;
}

/** A QR code as one path. The defaults are the site's colours; tools/qr.mjs draws the black and white one for print. */
export function qr(text, { edge = 3, round = 2, ink = '#1b0e07', paper = '#fff8ec' } = {}) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; }
  return `<svg class="qr" viewBox="${-edge} ${-edge} ${n + 2 * edge} ${n + 2 * edge}" role="img" aria-label="QR code: Khao Adda on Google Maps" shape-rendering="crispEdges"><rect x="${-edge}" y="${-edge}" width="${n + 2 * edge}" height="${n + 2 * edge}" rx="${round}" fill="${paper}"/><path fill="${ink}" d="${d}"/></svg>`;
}

const kind = '<span><span lang="hi">शाकाहारी</span> / Veg</span>';
const count = (m) => (m.count ? `<span class="count"><span lang="hi">${m.count.hi}</span><span class="or"> / </span><span>${esc(m.count.en)}</span></span>` : '');
/** One photograph of the 3D scene per shape of screen. Each is taken at the narrow end of the shapes it serves: a wider
    window cuts off sky and counter, never the first and the last letter of a word that runs from edge to edge. */
const SHAPES = [['low', '(min-aspect-ratio: 1/1) and (max-height: 480px)'], ['tall', '(max-aspect-ratio: 55/100)'], ['short', '(max-aspect-ratio: 64/100)'], ['stub', '(max-width: 500px) and (max-aspect-ratio: 1/1)'], ['tablet', '(max-aspect-ratio: 73/100)'], ['pad', '(max-aspect-ratio: 1/1)'], ['box', '(max-aspect-ratio: 128/100)'], ['square', '(max-aspect-ratio: 145/100)'], ['mid', '(max-aspect-ratio: 165/100)'], ['laptop', '(min-aspect-ratio: 190/100)']];
const still = (name, alt) => `<picture class="still">${SHAPES.map(([shape, media]) => `<source media="${media}" srcset="/s/${name}-${shape}.webp"/>`).join('')}<img src="/s/${name}-wide.webp" alt="${esc(alt)}" loading="${name === 'hero' ? 'eager' : 'lazy'}" decoding="async" width="1680" height="1000"/></picture>`;
/** One moment of the day. On the live stage the words of all moments share one screen; in photographs each has a screen of its own. */
const shot = (name, alt, words) => `<div class="shot ${name}" data-at="${SHOTS[name]}">
      ${still(name, alt)}
      ${words}
    </div>`;

const deck = (hi, en, lang = 'hi') => `<p class="deck"><span class="ln"><span><b lang="${lang}">${hi}</b> ${esc(en)}</span></span></p>`;
/** Where the scene spells the name in letters as tall as the bread, the page keeps it for everybody who cannot see them. */
const dish = (m) => {
  const [first, ...rest] = m.en.split(' ');
  const pinned = `<p class="first" aria-hidden="true">${esc(first)}</p>`; // in photographs; the live stage has one that stays through all three
  return `
  <section class="beat dish" id="${m.id}" data-beat="${m.id}" aria-labelledby="${m.id}-name">
    ${shot(m.id, `${m.en}: ${plain(m.line)}`, `${pinned}
      <div class="copy" data-say="${m.id}">
        <h2 id="${m.id}-name"><span class="one">${esc(first)}</span> <span class="two ln"><span>${esc(rest.join(' '))}</span></span></h2>
        ${deck(m.hi, m.deck)}
        <p class="story">${esc(m.story)}</p>
        <p class="meta">${veg}${count(m) || kind}</p>
      </div>`)}
    ${m.how ? shot('bowl', 'The bowl of chole from close up, between the onion and the lemon', `${pinned}
      <p class="how" data-say="how">${m.how.map((w) => `<span class="ln"><span>${esc(w)}</span></span>`).join(' ')}</p>`) : ''}
  </section>`;
};

const orders = site.orderOnline.map((o) => `<a class="link" href="${esc(o.url)}" ${out}><span class="long">Order on </span>${esc(o.name)}</a>`).join('');
const contact = [
  site.phone && `<a class="link" href="tel:${esc(site.phone.replace(/[^+\d]/g, ''))}" aria-label="Call ${esc(site.phone)}"><span class="long">${esc(site.phone)}</span><span class="short">Call</span></a>`,
  site.instagram && `<a class="link" href="${esc(site.instagram)}" ${out}>Instagram</a>`,
].filter(Boolean).join('');
const links = orders || contact ? `<p class="links">${orders}${contact}</p>` : '';
const road = esc(site.address.lines.slice(1).join(', ')).replace(/ (?=\d{6}$)/, '&nbsp;'); // the pin code stays with its city
const credit = `Map data ©&nbsp;<a href="https://www.openstreetmap.org/copyright" ${out}>OpenStreetMap contributors</a>, <a href="https://sites.research.google/open-buildings/" ${out}>Google Open Buildings</a>`;
const arrow = '<svg class="ne" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 10 10 2M3.4 2H10v6.6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';
/** Where: the shop on one line where there is room, over two lines on a phone. */
const place = (line) => `<p class="fact"><b>${esc(site.address.short[0])}<i>, ${esc(site.address.short[1])}</i></b> <span class="alt">${esc(site.address.short[1])}</span> <span class="wide">${line}</span></p>`;

/** The dock's clock is the arc from the logo. Every chapter is a bead on it, at its own hour. */
const DIAL = { cx: 74, cy: 74.8, r: 52, from: 149.25, span: 118.5 };
const hours = new Track(HOURS.map(([at, h]) => ({ s: at, v: [h] })));
const beads = Object.values(BEATS).slice(1, -1).map((at) => {
  const p = (hours.at(at)[0] - 6) / 12; const a = ((DIAL.from - p * DIAL.span) * Math.PI) / 180;
  return `<circle class="bead" data-p="${p.toFixed(4)}" cx="${(DIAL.cx + DIAL.r * Math.cos(a)).toFixed(2)}" cy="${(DIAL.cy - DIAL.r * Math.sin(a)).toFixed(2)}" r="2.3"/>`;
}).join('');

const body = `
<a class="skip" href="#bhature" data-menu>Skip to the menu</a>
<div class="sky" aria-hidden="true"></div>
<canvas id="stage" aria-hidden="true"></canvas>

<header class="top">
  <a class="logo" href="#top" aria-label="${esc(site.name)}, back to sunrise">${logo()}</a>
  <p class="now"><span data-now>${from}</span></p>
</header>

<main id="story">
  <section class="beat on" id="top" data-beat="hero" aria-labelledby="title">
    ${shot('hero', 'A golden bhatura rising out of hot oil like the sun out of the sea', `<div class="copy" data-say="hero">
        <h1 id="title">${lines(copy.hero.title)}</h1>
        <p class="lead" data-sunrise>${say(copy.hero.lead)}</p>
        <p class="fact"><b>${esc(copy.hero.what)}</b> <span>${esc(site.address.short.join(', '))}</span></p>
      </div>`)}
  </section>

  <section class="beat kitchen" id="kadhai" data-beat="reveal" aria-labelledby="reveal-title">
    ${shot('dark', 'A dark kitchen before sunrise. A disc of dough drops towards a black iron kadhai of hot oil', `<h2 class="joke" id="reveal-title">${copy.reveal.title.map((t, i) => `<span data-say="joke${i || ''}">${lines(t)}</span>`).join(' ')}</h2>`)}
    ${shot('reveal', `The bhatura has puffed up in the oil. Behind the kadhai, in letters of dough: ${copy.reveal.shout.say}`, `<div class="copy" data-say="reveal">
        ${deck(copy.reveal.shout.say, copy.reveal.shout.en, 'hi-Latn')}
        <p class="story">${esc(copy.reveal.lead)}</p>
      </div>`)}
  </section>
  ${menu.map(dish).join('\n')}

  <section class="beat air" id="wadala" data-beat="air" aria-labelledby="air-title">
    ${shot('market', 'Over the awnings of the station market. The orange one is ours', `<h2 class="rise" id="air-title" data-say="rise">${lines(copy.air.rise)}</h2>`)}
    ${shot('yard', `Wadala from the air: the rail yard with the word ${copy.air.name.hi} standing in it, houses, old trees and salt pans up to the horizon`, `<p class="story place" data-say="place">${esc(copy.air.place)}</p>
      <p class="credit">${credit}</p>`)}
    ${shot('road', 'The monorail curves over a busy road in the evening sun', `<p class="story people" data-say="people">${esc(copy.air.people)}</p>`)}
    ${shot('corner', 'Dusk at the station. Lamps come on under the orange awning', `<p class="adda" data-say="adda"><b lang="hi">${copy.air.adda.hi}</b> <i>${esc(copy.air.adda.say)}</i> <span class="story">${esc(copy.air.adda.text)}</span></p>`)}
  </section>

  <section class="beat find" id="find" data-beat="find" aria-labelledby="find-title">
    ${shot('find', 'The orange counter of Khao Adda under the monorail station at Wadala', `<div class="copy" data-say="find">
        <h2 id="find-title">${lines(copy.find.title)}</h2>
        <div class="board">
          <p class="stn" aria-hidden="true"><span lang="mr">${esc(copy.find.board[0])}</span><span>${esc(copy.find.board[1])}</span></p>
          <address>${site.address.lines.map((l) => `<span class="own">${esc(l)}</span>`).join(' ')}</address>
          <figure class="scan">${qr(site.maps.listing, { edge: 0, round: 0, ink: '#17120a', paper: 'none' })}<figcaption>Scan to take the map along</figcaption></figure>
        </div>
        <p class="go-row"><a class="go" href="${esc(site.maps.directions)}" ${out}>Get directions${arrow}</a><span class="fact"><b>${from}</b> <span>${esc(site.order)}</span></span></p>
        ${links}
      </div>`)}
  </section>

  <footer class="beat end" id="evening" data-beat="end">
    ${shot('end', 'Night falls over Wadala. The lamps of the orange counter are on', `<div class="copy" data-say="end">
        <p class="bye">${lines(copy.end.title)}</p>
        <p class="lead">${esc(copy.end.lead)}</p>
      </div>
      <div class="facts" data-say="end">
        <p class="fact"><b>${from}</b> <span>${esc(site.order)}</span></p>
        ${place(road)}
      </div>`)}
  </footer>
</main>

<p class="chole" aria-hidden="true" data-say="chole"><span class="ln"><span>${esc(menu[0].en.split(' ')[0])}</span></span></p>
<p class="credit" data-say="credit"><span>${credit}</span></p>
<p class="hint" data-hint aria-hidden="true"><svg viewBox="0 0 30 12"><path d="M6 1 1 6l5 5M24 1l5 5-5 5M1.500 6h27" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Drag to <span class="long">look around</span><span class="short">turn</span></span></p>

<nav class="dock" aria-label="Quick links">
  <a class="dock-side" href="#bhature" data-menu aria-haspopup="dialog">Menu</a>
  <div class="clock">
    <svg viewBox="0 0 148 92" aria-hidden="true" focusable="false">
      <path class="dome" d="M0 34.500H2C16 34.500 23 31 31 25.800A70 70 0 0 1 117 25.800C125 31 132 34.500 146 34.500H148V92H0Z"/>
      <path class="arc" d="M29.300 48.200A52 52 0 0 1 118.700 48.200" pathLength="1"/>
      <path class="arc past" d="M29.300 48.200A52 52 0 0 1 118.700 48.200" pathLength="1"/>
      ${beads}
      <g class="sun"><circle class="ring" r="13"/><circle class="disc" r="6.500"/></g>
    </svg>
    <p class="read" aria-hidden="true"><span data-time>6:00 AM</span><span data-name>Sunrise</span></p>
    <input type="range" min="0" max="1000" value="0" step="1" aria-label="Time of day. Move to travel through the page" data-scrub />
  </div>
  <a class="dock-side" href="${esc(site.maps.directions)}" ${out}>Directions</a>
</nav>

<dialog class="sheet" id="menu" aria-labelledby="sheet-title">
  <div class="sheet-in">
    <h2 id="sheet-title" tabindex="-1" autofocus>${lines(copy.sheet)}</h2>
    <ul class="plates">
      ${menu.map((m) => `<li><a href="#${m.id}" data-go="${m.id}"><img src="/s/plate-${m.id}.webp" srcset="/s/plate-${m.id}.m.webp 640w, /s/plate-${m.id}.webp 1080w" sizes="(max-aspect-ratio: 1/1) 56vw, 400px" alt="" width="1080" height="810" loading="lazy" decoding="async"/><span class="names"><span class="hi" lang="hi">${m.hi}</span><span class="en">${esc(m.en)}</span>${count(m)}<span class="line">${say(m.line)}</span></span></a></li>`).join('\n      ')}
    </ul>
    <div class="know">
      <p><b>${from}</b><span>${esc(site.order)}</span></p>
      ${place(road).replace(' class="fact"', '')}
      <p class="veg-line">${veg}${kind}</p>
      <a class="go" href="${esc(site.maps.directions)}" ${out}>Get directions${arrow}</a>
    </div>
    ${links}
    <form method="dialog"><button class="shut" aria-label="Close menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></form>
  </div>
</dialog>
<div class="track" aria-hidden="true"></div>
`;

const pad = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const data = {
  '@context': 'https://schema.org',
  '@type': 'Restaurant',
  name: site.name,
  alternateName: 'खाओ अड्डा',
  slogan: site.tagline,
  description: site.description,
  url: site.url,
  image: `${site.url}og.jpg`,
  servesCuisine: ['North Indian', 'Street food'],
  address: {
    '@type': 'PostalAddress', streetAddress: site.address.street, addressLocality: site.address.city,
    addressRegion: site.address.region, postalCode: site.address.postcode, addressCountry: site.address.country,
  },
  geo: { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng },
  hasMap: site.maps.listing,
  openingHoursSpecification: { '@type': 'OpeningHoursSpecification', ...(site.hours.closedOn && { dayOfWeek: days.filter((d, i) => !site.hours.closedOn.includes(i)) }), opens: pad(site.hours.open) },
  ...(site.phone && { telephone: site.phone }),
  ...(site.instagram && { sameAs: [site.instagram] }),
  hasMenu: {
    '@type': 'Menu',
    hasMenuItem: menu.map((m) => ({
      '@type': 'MenuItem', name: m.en, alternateName: m.hi, description: plain(m.line), suitableForDiet: 'https://schema.org/VegetarianDiet',
    })),
  },
};

const head = `<title>${esc(site.title)}</title>
    <meta name="description" content="${esc(site.description)}" />
    <meta name="theme-color" content="#f2bb93" />
    <link rel="canonical" href="${site.url}" />
    <meta property="og:type" content="restaurant" />
    <meta property="og:site_name" content="${esc(site.name)}" />
    <meta property="og:title" content="${esc(plain(copy.hero.title))} ${esc(plain(copy.hero.lead))}" />
    <meta property="og:description" content="${esc(site.description)}" />
    <meta property="og:url" content="${site.url}" />
    <meta property="og:image" content="${site.url}og.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="en_IN" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

export const page = () => ({ head, body });
