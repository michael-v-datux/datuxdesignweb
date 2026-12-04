function initRibbons() {
  document.querySelectorAll('.ribbon-track').forEach(track => {
    if (track.dataset.ribbonReady) return;
    const content = track.querySelector('.ribbon-content');
    if (!content) return;
    const clone = content.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    track.appendChild(clone);
    track.dataset.ribbonReady = 'true';
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRibbons, { once: true });
else initRibbons();
document.addEventListener('astro:page-load', initRibbons);
