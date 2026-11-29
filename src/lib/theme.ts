// The site has two looks: a dark one with the pendant in silver
// (styles/dark-theme.css), which visitors get unless they choose otherwise,
// and the cream one. The choice is kept on this device. Dark is
// data-theme="dark" on <html>; the cream theme is the absence of it.
export type Theme = 'light' | 'dark';
export const THEME_KEY = 'constelier-theme';

// Internal tools keep the cream theme whatever is chosen.
export const LIGHT_ONLY = /^\/(admin|lab|prototypes)(\/|$)/;

// Runs in <head> before the first paint (see app/layout.tsx), so a dark page never flashes cream.
// Dark unless cream was chosen; if the choice cannot be read, dark all the same.
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem('${THEME_KEY}')}catch(e){}if(t!=='light'&&!${LIGHT_ONLY}.test(location.pathname))document.documentElement.dataset.theme='dark'})()`;
