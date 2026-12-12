// Últimos mensajes de consola relacionados con la extensión (o errores en general).
const msgs = Services.console.getMessageArray() || [];
return msgs.slice(-400).map(m => {
  let s = m.message || '';
  if (m instanceof Ci.nsIScriptError) s = (m.flags & 1 ? 'WARN ' : 'ERR ') + m.errorMessage + ' @' + m.sourceName + ':' + m.lineNumber;
  return s;
}).filter(s => /ANSI|ansi-bbs|moz-extension|content\.js|ui\.js|ansi\.js/i.test(s)).slice(-60).join('\n');
