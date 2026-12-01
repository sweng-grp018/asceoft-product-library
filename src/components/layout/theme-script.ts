export const themeStorageKey = "lensistry:theme";

export const themeScript = `(() => {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    let saved;
    try { saved = localStorage.getItem('${themeStorageKey}'); } catch {}
    const dark = saved === 'dark' || (saved !== 'light' && system.matches);
    document.documentElement.classList.toggle('dark', dark);
  }
  applyTheme();
  system.addEventListener('change', applyTheme);
  window.addEventListener('storage', applyTheme);
})();`;
