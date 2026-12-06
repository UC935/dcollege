export const THEME_KEY = 'dcollege:theme';

/* Dipasang inline di <head> (app/layout.jsx) agar tema tersimpan terpasang SEBELUM paint pertama,
   sehingga tidak ada kedipan gelap→terang saat reload. */
export const THEME_INIT_SCRIPT = `(function(){var t='dark';try{if(localStorage.getItem('${THEME_KEY}')==='light')t='light'}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'#fafafa':'#000000')})();`;

export const getTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function setTheme(t) {
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'light' ? '#fafafa' : '#000000');
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* mode privat: tetap berlaku untuk tab ini */
  }
  return t;
}
