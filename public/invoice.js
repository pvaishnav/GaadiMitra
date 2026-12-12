// The tax invoice page: its print button (inline handlers are blocked by the Content-Security-Policy).
(() => {
  const b = document.querySelector('[data-print]');
  if (b) b.addEventListener('click', () => window.print());
})();
