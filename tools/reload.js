// Recarga la extensión desde el disco.
const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
return AddonManager.getAddonByID('ansi-bbs-viewer@bbs.docksud.com.ar').then(a => {
  if (!a) return 'no instalada';
  return a.reload().then(() => 'recargada: ' + a.version + ' temporal=' + a.temporarilyInstalled);
});
