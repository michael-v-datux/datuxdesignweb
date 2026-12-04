/* Align the two adjacent card materials to one field without changing their layout. */
function initStrengthsGradient() {
  const grid = document.querySelector('[data-strengths-gradient]');
  if (!grid || grid.dataset.gradientReady) return;
  grid.dataset.gradientReady = 'true';
  const cards = [grid.querySelector('.gradient-border-card'), grid.querySelector('.ctc-img')].filter(Boolean);
  function align() {
    const field = grid.getBoundingClientRect();
    cards.forEach(card => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--strength-field-width', `${field.width}px`);
      card.style.setProperty('--strength-field-height', `${field.height}px`);
      card.style.setProperty('--strength-field-x', `${field.left - rect.left}px`);
      card.style.setProperty('--strength-field-y', `${field.top - rect.top}px`);
    });
  }
  align();
  const observer = new ResizeObserver(align);
  observer.observe(grid);
  cards.forEach(card => observer.observe(card));
  document.addEventListener('astro:before-swap', () => observer.disconnect(), { once: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initStrengthsGradient, { once: true });
else initStrengthsGradient();
document.addEventListener('astro:page-load', initStrengthsGradient);
