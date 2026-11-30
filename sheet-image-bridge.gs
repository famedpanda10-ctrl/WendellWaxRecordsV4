// Deploy as a web app that runs as you and is accessible to anyone; its data is public to site visitors.
const INVENTORY_SPREADSHEET_ID = "1LaR8KYIFrr2TdECCZCly3nUv_ogF7C4pgonvK5igJEw";

function doGet(event) {
  const callback = event && event.parameter ? String(event.parameter.callback || "") : "";
  let payload;

  try {
    payload = JSON.stringify({ records: getInventoryRecords() });
  } catch (error) {
    payload = JSON.stringify({ error: error && error.message ? error.message : String(error) });
  }

  if (callback) {
    if (!/^[A-Za-z_$][\w$]*$/.test(callback)) {
      return ContentService.createTextOutput("Invalid callback").setMimeType(ContentService.MimeType.TEXT);
    }

    return ContentService.createTextOutput(`${callback}(${payload});`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService.createTextOutput(payload).setMimeType(ContentService.MimeType.JSON);
}

function getInventoryRecords() {
  const sheet = SpreadsheetApp.openById(INVENTORY_SPREADSHEET_ID).getSheets()[0];
  const range = sheet.getDataRange();
  const values = range.getValues();
  const formulas = range.getFormulas();
  if (values.length < 2) return [];

  const headers = values[0].map(value => String(value).trim().toLowerCase());
  const titleColumn = headers.indexOf("title");
  const artistColumn = headers.indexOf("artist");
  const colorColumn = headers.indexOf("covercolor");
  const imageColumn = headers.indexOf("image");
  const dateAddedColumn = headers.indexOf("dateadded");
  const featuredColumn = headers.indexOf("featured");

  if (titleColumn === -1 || artistColumn === -1 || featuredColumn === -1) {
    throw new Error("The sheet needs title, artist, and featured columns.");
  }

  return values.slice(1).map((row, index) => {
    const title = String(row[titleColumn] || "").trim();
    const artist = String(row[artistColumn] || "").trim();
    const dateAdded = dateAddedColumn === -1 ? "" : row[dateAddedColumn];
    const featuredValue = String(row[featuredColumn] || "").trim().toLowerCase();

    return {
      title: title,
      artist: artist,
      coverColor: colorColumn === -1 ? "" : String(row[colorColumn] || "").trim(),
      imageUrl: imageColumn === -1 ? "" : getInventoryImage(row[imageColumn], formulas[index + 1][imageColumn]),
      dateAdded: dateAdded instanceof Date ? dateAdded.toISOString() : String(dateAdded || ""),
      featured: ["true", "yes", "1"].includes(featuredValue),
      rowOrder: index
    };
  }).filter(record => record.title && record.artist);
}

function getInventoryImage(value, formula) {
  if (value && typeof value.getContentUrl === "function") {
    return value.getContentUrl();
  }

  const formulaMatch = String(formula || "").match(/^=IMAGE\(\s*["']([^"']+)["']/i);
  if (formulaMatch) return formulaMatch[1];
  return typeof value === "string" ? value.trim() : "";
}
