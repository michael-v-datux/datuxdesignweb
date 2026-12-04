/* Runs before styles and content: no intermediate light frame on dark visits. */
(() => {
  if (window.datuxTheme) { window.datuxTheme.refresh(); return; }
  const key = 'datux-appearance';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const valid = value => ['light', 'dark', 'system'].includes(value) ? value : 'system';
  let preference = 'system';
  try { preference = valid(localStorage.getItem(key)); } catch { /* Storage can be unavailable. */ }
  function apply() {
    const dark = preference === 'dark' || (preference === 'system' && media.matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === preference));
    });
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-theme-choice]');
    if (!button) return;
    preference = valid(button.dataset.themeChoice);
    try { localStorage.setItem(key, preference); } catch { /* Keep the choice for this visit. */ }
    apply();
  });
  media.addEventListener('change', () => { if (preference === 'system') apply(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = valid(event.newValue); apply();
    }
  });
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('astro:page-load', apply);
  window.datuxTheme = { refresh: apply };
  apply();
})();
