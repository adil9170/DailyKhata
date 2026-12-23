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

if (root.classList.contains('live')) {
  import('./live.js')
    .then((m) => m.live())
    .then((l) => { live = l; })
    .catch((e) => {
      // no usable WebGL, or the scene could not be fetched: same story, as pictures
      console.warn('Showing still pictures instead.', e);
      root.classList.remove('live');
      scrollTo(0, 0);
    });
}
