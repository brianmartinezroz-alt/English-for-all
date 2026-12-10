/**
 * MI BITÁCORA ESCOLAR — SERVIDOR (Google Apps Script)
 * ==================================================
 * Proyecto APARTE de los de English For All. Guarda la bitácora en una hoja
 * de Google, las fotos y videos en una carpeta de Drive, y usa Gemini para
 * ordenar la narración, leer fotos/video/audio e importar documentos.
 *
 * VA EN LA CUENTA DE GOOGLE DE LA MAESTRA: así la hoja, las fotos y el respaldo
 * viven en SU Drive (el original). El respaldo de Brian lo hace Respaldo.gs
 * desde la cuenta de él, con copias que son suyas.
 *
 * PROPIEDADES DEL SCRIPT (Configuración del proyecto → Propiedades del script)
 *   CLAVE_BITACORA -> la clave que la maestra escribe una sola vez en la app
 *   GEMINI_KEY     -> tu llave de Google AI Studio (aistudio.google.com/apikey)
 *   GEMINI_MODELO  -> opcional; por defecto gemini-2.5-flash
 *   CORREO_COPIA   -> correo de quien guarda el respaldo; recibe la carpeta en solo lectura
 *
 * Una vez: ejecuta instalar() desde el editor y acepta permisos.
 * Luego: Implementar → Nueva implementación → Aplicación web,
 *        Ejecutar como: yo · Quién tiene acceso: Cualquier usuario.
 *
 * Nada de llaves en este archivo: viven en Propiedades del script.
 * Versión 1 — 10 de diciembre de 2026
 */

var COLS = ['id','at','created','group','type','title','summary','text','raw','students','actions','agreements','mediaNote','media','source','edited'];
var TOPE_FALLOS = 12; // intentos de clave fallidos por hora

function prop_(k){ return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function setProp_(k,v){ PropertiesService.getScriptProperties().setProperty(k, v); }

// ---------- instalación ----------
function instalar(){
  var ss = prop_('HOJA_ID') ? SpreadsheetApp.openById(prop_('HOJA_ID')) : SpreadsheetApp.create('Bitácora escolar — datos');
  setProp_('HOJA_ID', ss.getId());
  hoja_(ss,'Registros',COLS); hoja_(ss,'Miniaturas',['mediaId','thumb']); hoja_(ss,'Resumenes',['mes','texto','fecha']);
  var f = prop_('CARPETA_ID') ? DriveApp.getFolderById(prop_('CARPETA_ID')) : DriveApp.createFolder('Bitácora escolar');
  setProp_('CARPETA_ID', f.getId());
  DriveApp.getFileById(ss.getId()).moveTo(f);
  var correo = prop_('CORREO_COPIA');
  if (correo) { try { f.addViewer(correo); } catch (e) {} }
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction()==='respaldo') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('respaldo').timeBased().everyDays(1).atHour(22).create();
  Logger.log('Listo. Carpeta: ' + f.getUrl());
}
function hoja_(ss,nombre,cols){
  var h = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (h.getLastRow() === 0) h.appendRow(cols);
  var sobra = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (sobra && ss.getSheets().length > 1) ss.deleteSheet(sobra);
  return h;
}
function ss_(){ return SpreadsheetApp.openById(prop_('HOJA_ID')); }
function carpeta_(){ return DriveApp.getFolderById(prop_('CARPETA_ID')); }

// ---------- entrada ----------
function doGet(){ return out_({ok:true, app:'bitacora', listo: !!prop_('HOJA_ID')}); }

function doPost(e){
  try {
    var b = JSON.parse(e.postData.contents || '{}');
    if (!prop_('CLAVE_BITACORA') || !prop_('HOJA_ID')) return out_({ok:false, error:'sin_configurar'});
    var cache = CacheService.getScriptCache(), fallos = Number(cache.get('fallos') || 0);
    if (fallos >= TOPE_FALLOS) return out_({ok:false, error:'bloqueado'});
    if (String(b.clave) !== prop_('CLAVE_BITACORA')) { cache.put('fallos', String(fallos+1), 3600); return out_({ok:false, error:'clave'}); }
    var a = b.accion;
    if (a === 'listar')  return out_(listar_());
    if (a === 'guardar') return out_(guardar_(b.registro, b.medios || []));
    if (a === 'borrar')  return out_(borrar_(b.id));
    if (a === 'resumen') return out_(resumen_(b.mes, b.texto));
    if (a === 'ajustes') { setProp_('AJUSTES', JSON.stringify(b.ajustes || {})); return out_({ok:true}); }
    if (a === 'ia')      return out_(ia_(b));
    if (a === 'probar')  return out_({ok:true, ajustes: JSON.parse(prop_('AJUSTES') || '{}'), ia: !!prop_('GEMINI_KEY')});
    return out_({ok:false, error:'accion'});
  } catch (err) {
    return out_({ok:false, error:'servidor', detalle:String(err)});
  }
}
function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- datos ----------
function filas_(nombre){ var h = ss_().getSheetByName(nombre); var v = h.getDataRange().getValues(); return {h:h, v:v}; }

function listar_(){
  var r = filas_('Registros'), m = filas_('Miniaturas'), s = filas_('Resumenes');
  var th = {}; for (var i=1;i<m.v.length;i++) th[m.v[i][0]] = m.v[i][1];
  var regs = [];
  for (var j=1;j<r.v.length;j++){
    var o = {}; COLS.forEach(function(c,k){ o[c] = r.v[j][k]; });
    if (!o.id) continue;
    o.at = Number(o.at); o.created = Number(o.created);
    try { o.media = JSON.parse(o.media || '[]'); } catch(e){ o.media = []; }
    o.media.forEach(function(x){ x.thumb = th[x.id] || ''; });
    regs.push(o);
  }
  var res = {}; for (var k=1;k<s.v.length;k++) res[s.v[k][0]] = {text:s.v[k][1], at:s.v[k][2]};
  return {ok:true, registros:regs, resumenes:res, ajustes: JSON.parse(prop_('AJUSTES') || '{}')};
}

function guardar_(reg, medios){
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var f = carpeta_(), mi = ss_().getSheetByName('Miniaturas');
    var media = (reg.media || []).map(function(x){ return {id:x.id, kind:x.kind, fileId:x.fileId||'', url:x.url||''}; });
    medios.forEach(function(md){
      var item = media.filter(function(x){ return x.id === md.id; })[0];
      if (!item) { item = {id:md.id, kind:md.kind}; media.push(item); }
      if (md.data && !item.fileId) {
        var blob = Utilities.newBlob(Utilities.base64Decode(md.data), md.mime || 'application/octet-stream', md.name || (md.id + '.jpg'));
        var file = f.createFile(blob);
        item.fileId = file.getId(); item.url = file.getUrl();
      }
      if (md.thumb) mi.appendRow([md.id, md.thumb]);
    });
    reg.media = JSON.stringify(media);
    var r = filas_('Registros'), fila = -1;
    for (var i=1;i<r.v.length;i++) if (r.v[i][0] === reg.id) { fila = i+1; break; }
    var vals = COLS.map(function(c){ var v = reg[c]; return v === undefined || v === null ? '' : v; });
    if (fila > 0) r.h.getRange(fila,1,1,COLS.length).setValues([vals]); else r.h.appendRow(vals);
    return {ok:true, media: media};
  } finally { lock.releaseLock(); }
}

function borrar_(id){
  var r = filas_('Registros');
  for (var i=r.v.length-1;i>=1;i--) if (r.v[i][0] === id) r.h.deleteRow(i+1);
  return {ok:true}; // las fotos y videos se quedan en Drive: nunca se borran evidencias
}

function resumen_(mes, texto){
  var s = filas_('Resumenes');
  for (var i=1;i<s.v.length;i++) if (s.v[i][0] === mes) { s.h.getRange(i+1,2,1,2).setValues([[texto, Date.now()]]); return {ok:true}; }
  s.h.appendRow([mes, texto, Date.now()]); return {ok:true};
}

// ---------- Gemini ----------
function ia_(b){
  var key = prop_('GEMINI_KEY'); if (!key) return {ok:false, error:'sin_ia'};
  var modelo = prop_('GEMINI_MODELO') || 'gemini-2.5-flash';
  var parts = [{text: String(b.prompt || '')}];
  (b.imagenes || []).slice(0,10).forEach(function(im){ parts.push({inline_data:{mime_type: im.mime || 'image/jpeg', data: im.data}}); });
  if (b.audio && b.audio.data) parts.push({inline_data:{mime_type: b.audio.mime || 'audio/mp4', data: b.audio.data}});
  var cfg = {temperature:0.3}; if (b.json) cfg.responseMimeType = 'application/json';
  var resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
    method:'post', contentType:'application/json', muteHttpExceptions:true,
    headers:{'x-goog-api-key': key},
    payload: JSON.stringify({contents:[{role:'user', parts:parts}], generationConfig:cfg})
  });
  var code = resp.getResponseCode(), j = JSON.parse(resp.getContentText() || '{}');
  if (code !== 200) return {ok:false, error: code === 429 ? 'ocupado' : 'ia', detalle: (j.error && j.error.message) || code};
  var c = j.candidates && j.candidates[0], t = '';
  if (c && c.content && c.content.parts) c.content.parts.forEach(function(p){ if (p.text) t += p.text; });
  return {ok:true, texto:t};
}

// ---------- respaldo diario en un documento de Google ----------
function respaldo(){
  if (!prop_('HOJA_ID')) return;
  var d = listar_(), aj = d.ajustes || {};
  var regs = d.registros.sort(function(a,b){ return a.at - b.at; });
  var doc = prop_('DOC_ID') ? DocumentApp.openById(prop_('DOC_ID')) : null;
  if (!doc) { doc = DocumentApp.create('Bitácora escolar — respaldo'); setProp_('DOC_ID', doc.getId()); DriveApp.getFileById(doc.getId()).moveTo(carpeta_()); }
  var body = doc.getBody(); body.clear();
  body.appendParagraph('BITÁCORA ESCOLAR').setHeading(DocumentApp.ParagraphHeading.TITLE);
  body.appendParagraph([aj.name, aj.school, aj.cycle ? 'Ciclo ' + aj.cycle : ''].filter(String).join(' · '));
  body.appendParagraph('Respaldo del ' + Utilities.formatDate(new Date(), 'America/Mexico_City', "d/MM/yyyy HH:mm") + ' · ' + regs.length + ' registros');
  regs.forEach(function(r){
    var f = Utilities.formatDate(new Date(r.at), 'America/Mexico_City', "EEEE d 'de' MMMM yyyy, HH:mm");
    body.appendParagraph(f + ' h · ' + r.group + ' · ' + r.type).setHeading(DocumentApp.ParagraphHeading.HEADING3);
    if (r.title) body.appendParagraph(r.title).setBold(true);
    body.appendParagraph(String(r.text || '')).setBold(false);
    [['Alumnos',r.students],['Acciones',r.actions],['Acuerdos',r.agreements],['Evidencia',r.mediaNote]].forEach(function(x){ if (x[1]) body.appendParagraph(x[0] + ': ' + x[1]); });
  });
  doc.saveAndClose();
}
