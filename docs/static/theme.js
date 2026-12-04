/* Run before the stylesheet to avoid a flash of the wrong theme. */
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const key = 'kaly-theme';
  let preference = null;
  try { preference = localStorage.getItem(key); } catch {}
  if (preference !== 'light' && preference !== 'dark') preference = null;
  function apply(){
    const theme = preference || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101217' : '#f6f7f9');
    const button = document.getElementById('theme-toggle');
    if (button) {
      button.setAttribute('aria-pressed', String(theme === 'dark'));
      button.setAttribute('aria-label', 'Modo escuro');
      const label = button.querySelector('.theme-label');
      if (label) label.textContent = theme === 'dark' ? 'Modo claro' : 'Modo escuro';
      button.title = theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro';
      button.hidden = false;
    }
  }
  apply();
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.getElementById('theme-toggle').addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, preference); } catch {}
      apply();
    });
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('theme-ready')));
  });
  const systemChange = () => { if (!preference) apply(); };
  if (system.addEventListener) system.addEventListener('change', systemChange);
  else if (system.addListener) system.addListener(systemChange);
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) {
      preference = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
      apply();
    }
  });
})();
