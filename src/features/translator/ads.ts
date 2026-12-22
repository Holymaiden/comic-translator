/** ponytail: a short list of common ad networks, not a filter list; a WebView cannot block every request. */
const AD_HOSTS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adnxs.com',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'exoclick.com',
  'exosrv.com',
  'juicyads.com',
  'trafficjunky.net',
  'adsterra.com',
  'onclickads.net',
  'taboola.com',
  'outbrain.com',
  'mgid.com',
];

export function isAdUrl(value: string) {
  try {
    const host = new URL(value).hostname;
    return AD_HOSTS.some((ad) => host === ad || host.endsWith(`.${ad}`));
  } catch {
    return false;
  }
}

/** Hides frames served by the same networks. */
export const HIDE_ADS_SCRIPT = `(function () {
  if (document.getElementById('__ct_ads')) return;
  var style = document.createElement('style');
  style.id = '__ct_ads';
  style.textContent = ${JSON.stringify(
    AD_HOSTS.map((host) => `iframe[src*="${host}"]`).join(',') + ',ins.adsbygoogle{display:none!important}',
  )};
  (document.head || document.documentElement).appendChild(style);
})();
true;`;
