// 6 → "6 AM", 5.5 → "5:30 AM", 18 → "6 PM"
export const clock = (h, { full = false, half = true } = {}) => {
  const m = Math.round(h * 60);
  const hour = Math.floor(m / 60) % 24;
  const min = m % 60;
  return `${hour % 12 || 12}${full || min ? `:${String(min).padStart(2, '0')}` : ''}${half ? ` ${hour < 12 ? 'AM' : 'PM'}` : ''}`;
};
