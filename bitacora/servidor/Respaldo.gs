/**
 * MI BITÁCORA ESCOLAR — RESPALDO EN EL DRIVE DE BRIAN
 * ===================================================
 * Va en la cuenta de Google de BRIAN (proyecto aparte de Bitacora.gs).
 * El original vive en el Drive de la maestra; ella comparte su carpeta
 * "Bitácora escolar" contigo en solo lectura (lo hace instalar() de Bitacora.gs).
 * Cada noche este script copia a TU Drive:
 *   - la hoja de datos (una copia por día; se guardan las últimas 30)
 *   - el documento de respaldo
 *   - las fotos y videos nuevos (una sola vez cada uno)
 * Las copias son tuyas: aunque se borrara algo del lado de ella, aquí sigue.
 *
 * PROPIEDADES DEL SCRIPT
 *   CARPETA_ORIGEN -> el id de la carpeta "Bitácora escolar" compartida contigo
 *                     (lo que va después de /folders/ en su dirección)
 *
 * Una vez: ejecuta instalar() y acepta permisos. Corre solo a las 23 h.
 * Versión 1 — 10 de diciembre de 2026
 */
var GUARDAR_DIAS = 30;

function prop_(k){ return PropertiesService.getScriptProperties().getProperty(k) || ''; }

function instalar(){
  if (!prop_('CARPETA_ORIGEN')) throw new Error('Falta CARPETA_ORIGEN en Propiedades del script');
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction()==='respaldar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('respaldar').timeBased().everyDays(1).atHour(23).create();
  respaldar();
  Logger.log('Listo. Respaldo en: ' + destino_().getUrl());
}

function destino_(){
  var id = prop_('CARPETA_DESTINO');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('Respaldo — Bitácora escolar');
  PropertiesService.getScriptProperties().setProperty('CARPETA_DESTINO', f.getId());
  return f;
}
function sub_(padre, nombre){ var it = padre.getFoldersByName(nombre); return it.hasNext() ? it.next() : padre.createFolder(nombre); }

function respaldar(){
  var origen = DriveApp.getFolderById(prop_('CARPETA_ORIGEN'));
  var dest = destino_(), hojas = sub_(dest, 'Copias diarias'), evid = sub_(dest, 'Fotos y videos');
  var hoy = Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd');
  var hechos = JSON.parse(prop_('COPIADOS') || '{}');
  var it = origen.getFiles();
  while (it.hasNext()) {
    var f = it.next(), mime = f.getMimeType();
    if (mime === MimeType.GOOGLE_SHEETS || mime === MimeType.GOOGLE_DOCS) {
      f.makeCopy(f.getName() + ' — ' + hoy, hojas);
    } else if (!hechos[f.getId()]) {
      f.makeCopy(f.getName(), evid); hechos[f.getId()] = hoy;
    }
  }
  PropertiesService.getScriptProperties().setProperty('COPIADOS', JSON.stringify(hechos));
  // se quedan solo las copias diarias de los últimos GUARDAR_DIAS días
  var limite = Date.now() - GUARDAR_DIAS * 86400000, viejas = hojas.getFiles();
  while (viejas.hasNext()) { var v = viejas.next(); if (v.getDateCreated().getTime() < limite) v.setTrashed(true); }
}
