/* Animate each section once as it enters the viewport, without hiding
   content when JavaScript is disabled or keyboard navigation is used. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !('IntersectionObserver' in window)) return;
  const elements = document.querySelectorAll('[data-reveal]');
  document.documentElement.classList.add('motion-ready');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    }
  }, {threshold: 0, rootMargin: '0px 0px -8px 0px'});
  for (const element of elements) {
    observer.observe(element);
    element.addEventListener('focusin', () => {
      observer.unobserve(element);
      element.classList.add('revealed');
    }, {once:true});
  }
  const motionChange = event => {
    if (event.matches) {
      observer.disconnect();
      document.documentElement.classList.remove('motion-ready');
    }
  };
  if (reduced.addEventListener) reduced.addEventListener('change', motionChange);
  else if (reduced.addListener) reduced.addListener(motionChange);
})();
