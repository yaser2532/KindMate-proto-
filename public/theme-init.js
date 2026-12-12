(function () {
  var THEME_KEY = 'km_theme';
  var LANG_KEY = 'km_lang';
  var root = document.documentElement;

  var theme = null;
  try {
    theme = localStorage.getItem(THEME_KEY);
  } catch (e) {}

  if (theme !== 'light' && theme !== 'dark') {
    theme =
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
  }

  root.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  var metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#220E06' : '#FBEAD0');
  }

  var lang = null;
  try {
    lang = localStorage.getItem(LANG_KEY);
  } catch (e) {}
  if (lang !== 'en' && lang !== 'ta') {
    var navLang = (navigator.language || '').toLowerCase();
    lang = navLang.indexOf('ta') === 0 ? 'ta' : 'en';
  }
  root.setAttribute('lang', lang);
})();
