import { keepTime } from './ui/now.js';
import { menuSheet } from './ui/sheet.js';

const root = document.documentElement;
let live = null; // set once the stage is running

keepTime();
const sheet = menuSheet({
  go: (id, o) => (live ? live.go(id, o) : document.getElementById(id)?.scrollIntoView({ behavior: 'instant' })),
  cover: (on) => live?.cover(on),
});
if (location.hash === '#menu') sheet.show();

/** The same story in photographs, from the chapter the address names. */
const pictures = () => {
  root.classList.remove('live');
  (document.getElementById(location.hash.slice(1)) ?? root).scrollIntoView({ behavior: 'instant' });
};
if (root.classList.contains('live')) {
  import('./live.js')
    .then((m) => m.live())
    .then((l) => { live = l; })
    .catch((e) => { console.warn('Showing photographs instead.', e); pictures(); }); // no usable WebGL, or the scene could not be fetched
} else if (history.scrollRestoration === 'manual') pictures(); // the 3D page has just handed over to this one
