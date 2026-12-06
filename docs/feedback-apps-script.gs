/**
 * Recetor do feedback do Halation (Google Apps Script).
 * Guarda cada mensagem numa folha, as capturas e projetos numa pasta do Drive,
 * e avisa-te por WhatsApp (CallMeBot). Configuração em docs/feedback-setup.md.
 *
 * Propriedades do script (Definições do projeto > Propriedades do script):
 *   SHEET_ID   id da folha de cálculo
 *   FOLDER_ID  id da pasta do Drive para capturas e projetos
 *   WA_PHONE   o teu número com indicativo, só dígitos (ex.: 244900000000)
 *   WA_KEY     a apikey do CallMeBot
 */
const MAX_PER_HOUR = 30;

function doPost(e) {
  try {
    const p = PropertiesService.getScriptProperties();
    const cache = CacheService.getScriptCache();
    const n = Number(cache.get('n') || 0);
    if (n >= MAX_PER_HOUR) return out('limit');
    cache.put('n', String(n + 1), 3600);

    const d = JSON.parse(e.postData.contents);
    const id = String(d.id || Date.now()).replace(/[^\w-]/g, '').slice(0, 40);
    const folder = DriveApp.getFolderById(p.getProperty('FOLDER_ID'));
    let shotUrl = '', sceneUrl = '';

    if (d.screenshot && /^data:image\/jpeg;base64,/.test(d.screenshot) && d.screenshot.length < 4e6) {
      const bytes = Utilities.base64Decode(d.screenshot.split(',')[1]);
      shotUrl = folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', id + '.jpg')).getUrl();
    }
    if (d.scene && String(d.scene).length < 8e6) {
      sceneUrl = folder.createFile(id + '.halation', String(d.scene), 'application/json').getUrl();
    }

    const sheet = SpreadsheetApp.openById(p.getProperty('SHEET_ID')).getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(['Data', 'Tipo', 'Mensagem', 'Contacto', 'Versão', 'Canal', 'Captura', 'Projeto', 'Relatório', 'Estado']);
    sheet.appendRow([d.at, d.kind, String(d.message).slice(0, 2000), String(d.contact || '').slice(0, 120), d.version, d.channel, shotUrl, sceneUrl, String(d.report || '').slice(0, 2000), 'novo']);

    const text = '[Halation ' + (d.kind || '') + '] ' + String(d.message).slice(0, 300) + (d.contact ? '\nContacto: ' + d.contact : '') + '\nv' + d.version + (shotUrl ? '\nCaptura: ' + shotUrl : '');
    try {
      UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + p.getProperty('WA_PHONE') + '&apikey=' + p.getProperty('WA_KEY') + '&text=' + encodeURIComponent(text), { muteHttpExceptions: true });
    } catch (err) { /* o aviso falhou; a mensagem já está na folha */ }
    return out('ok');
  } catch (err) {
    return out('error');
  }
}

const out = (s) => ContentService.createTextOutput(s);
