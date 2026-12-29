/* Loads shared phone/tablet UI only on screens that need it. Desktop fetches neither. */
const PHONE = '(max-width: 600px), (pointer: coarse) and (max-height: 500px)';
const TABLET = '(min-width: 601px) and (max-width: 1160px) and (min-height: 501px), ' +
  '(pointer: coarse) and (min-width: 601px) and (max-width: 1366px) and (min-height: 501px)'; // touch tablets in landscape

const links = {};
function useCss(name, on) {
  if (on && !links[name]) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(`../styles/responsive/${name}.css`, import.meta.url).href;
    document.head.append(link);
    links[name] = link;
  }
  if (links[name]) links[name].disabled = !on;
}

const phone = window.matchMedia(PHONE);
const tablet = window.matchMedia(TABLET);
let phoneModule = null;

async function apply() {
  const isPhone = phone.matches;
  const isTablet = tablet.matches && !isPhone;
  const useCompact = isPhone || isTablet;

  useCss('phone', useCompact);
  useCss('tablet', isTablet);
  if (!useCompact && !phoneModule) return;
  try {
    phoneModule ||= import('./phone.js');
    const mod = await phoneModule;
    if (useCompact) {
      mod.enable({ isPhone, showYear: isTablet });
    } else {
      mod.disable();
    }
  } catch {
    phoneModule = null; // offline: try again on the next change
  }
}

phone.addEventListener('change', apply);
tablet.addEventListener('change', apply);
apply();
