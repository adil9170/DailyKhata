// The menu: everything needed to decide and to get here, one tap away from anywhere.
export function menuSheet({ go, cover }) {
  const sheet = document.getElementById('menu');
  const show = () => {
    if (sheet.open) return;
    sheet.showModal();
    sheet.scrollTop = 0;
    cover(true);
  };
  for (const a of document.querySelectorAll('[data-menu]')) a.addEventListener('click', (e) => { e.preventDefault(); show(); });
  sheet.addEventListener('close', () => cover(false));
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) return sheet.close(); // the dimmed area around it
    const dish = e.target.closest('[data-go]');
    if (!dish) return;
    e.preventDefault();
    go(dish.dataset.go, { cut: true });
    sheet.close();
  });
  return { show };
}
