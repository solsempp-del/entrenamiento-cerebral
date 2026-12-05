const SPREADSHEET_ID = "1waqLyPAFkDElZkoWPtovcBtqafVLiSkP1WSw6QgoY18";
const HEADERS = [
  "Clave", "Índice semana", "Semana", "Índice día", "Día",
  "Índice ejercicio", "Ejercicio", "Tipo", "Instrucciones",
  "Respuesta", "Puntaje", "Checklist", "Fecha respuesta",
  "Última sincronización"
];

function doGet() {
  return json({ ok: true, service: "mentees-sheets-sync" });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!body.key || !body.menteeName) {
      return json({ ok: false, error: "Faltan key o menteeName" });
    }

    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = getOrCreateSheet(spreadsheet, body.menteeName);
    const row = [
      body.key,
      body.weekIndex ?? "",
      body.weekLabel ?? "",
      body.dayIndex ?? "",
      body.dayLabel ?? "",
      body.exerciseIndex ?? "",
      body.exerciseTitle ?? "",
      body.type ?? "",
      body.instructions ?? "",
      body.responseText ?? "",
      body.score ?? "",
      serialize(body.checks),
      body.respondedAt ?? new Date().toISOString(),
      new Date().toISOString()
    ];

    const values = sheet.getDataRange().getValues();
    let existingRow = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(body.key)) {
        existingRow = i + 1;
        break;
      }
    }

    if (existingRow > 0) {
      sheet.getRange(existingRow, 1, 1, HEADERS.length).setValues([row]);
    } else {
      sheet.appendRow(row);
    }

    return json({ ok: true, action: existingRow > 0 ? "updated" : "inserted" });
  } catch (error) {
    return json({ ok: false, error: String(error) });
  }
}

function getOrCreateSheet(spreadsheet, name) {
  const safeName = String(name).trim().slice(0, 90) || "Sin nombre";
  let sheet = spreadsheet.getSheetByName(safeName);
  if (!sheet) sheet = spreadsheet.insertSheet(safeName);
  if (sheet.getMaxColumns() < HEADERS.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), HEADERS.length - sheet.getMaxColumns());
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  } else {
    const current = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (current.join("|") !== HEADERS.join("|")) {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    }
  }
  return sheet;
}

function serialize(value) {
  if (value === undefined || value === null || value === "") return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function json(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
