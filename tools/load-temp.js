// Carga la extensión como complemento temporal (igual que "Cargar complemento temporal…").
const { FileUtils } = ChromeUtils.importESModule('resource://gre/modules/FileUtils.sys.mjs');
const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
const dir = new FileUtils.File('__REPO__');
return AddonManager.installTemporaryAddon(dir).then(a => 'cargada temporal: ' + a.id + ' ' + a.version);
