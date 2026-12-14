// Tiny hash router: #/desk, #/studio, #/music, #/courses, #/calendar, #/vault (+ optional sub-path, e.g. #/studio/characters)
const listeners = new Set();
export const VIEWS = ['desk', 'studio', 'music', 'courses', 'calendar', 'vault'];

export function current() {
  const [, view = 'desk', sub = ''] = location.hash.replace(/^#/, '').split('/');
  return { view: VIEWS.includes(view) ? view : 'desk', sub };
}

export function navigate(view, sub = '') {
  const target = `#/${view}${sub ? '/' + sub : ''}`;
  if (location.hash === target) listeners.forEach((fn) => fn(current()));
  else location.hash = target;
}

export const onRoute = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

addEventListener('hashchange', () => listeners.forEach((fn) => fn(current())));
