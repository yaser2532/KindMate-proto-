/**
 * KindMate — Google Apps Script Backend (Standalone Project)
 *
 * Deployment:
 *   - Standalone Apps Script project (NOT bound to the Google Sheet)
 *   - Time zone: Asia/Kolkata (configured in appsscript.json and enforced in code)
 *   - Deploy as Web App: Execute as "Me", Who has access "Anyone"
 *   - Run setup() once from the Apps Script editor to provision the Sheet,
 *     Drive folders, validations, conditional formatting, and triggers.
 *
 * Script Properties used (Project Settings -> Script Properties):
 *   - SHEET_ID
 *   - DRIVE_ROOT_FOLDER_ID (optional parent folder ID; created automatically if blank)
 *   - PHOTOS_FOLDER_ID
 *   - BACKUPS_FOLDER_ID
 *   - TELEGRAM_TOKEN
 *   - TELEGRAM_CHAT_ID
 *   - TURNSTILE_SECRET
 *   - counter_<YEAR> (managed automatically)
 *   - retry_<BOOKING_ID> (managed automatically)
 */

var TIMEZONE = 'Asia/Kolkata';
var MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB
var MAX_PHOTO_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB decoded
var MAX_DAYS_AHEAD = 60;
var DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
var MAX_ALERT_RETRIES = 5;

var BOOKINGS_HEADERS = [
  'Booking ID',
  'Timestamp',
  'Customer Name',
  'Mobile',
  'Alt Mobile',
  'Service',
  'Urgent',
  'Problem',
  'Customer Notes',
  'House/Building',
  'Street',
  'Area',
  'City',
  'Landmark',
  'Latitude',
  'Longitude',
  'Maps Link',
  'Preferred Date',
  'Time Slot',
  'Language',
  'Photo Folder',
  'Photo Status',
  'Status',
  'Assigned Technician',
  'Quoted Amount',
  'Final Amount',
  'Remarks',
  'Team Alert Status',
  'Consent',
  'Consent Version',
  'Idempotency Key',
  'Last Updated'
];

var SERVICES_HEADERS = ['Service ID', 'Name', 'Active'];

var TECHNICIANS_HEADERS = [
  'Technician ID',
  'Full Name',
  'Mobile',
  'Profession',
  'Experience',
  'Service Areas',
  'Verification Status',
  'Availability',
  'Remarks'
];

var ACTIVITY_HEADERS = [
  'Activity ID',
  'Booking ID',
  'Previous Status',
  'New Status',
  'Updated By',
  'Update Timestamp',
  'Remarks'
];

var LOGS_HEADERS = [
  'Log ID',
  'Booking ID',
  'Timestamp',
  'Event Type',
  'Error Description',
  'Processing Status'
];

var CONFIG_HEADERS = ['Key', 'Value'];

var BOOKING_STATUSES = [
  'NEW',
  'CONTACTED',
  'TECHNICIAN ASSIGNED',
  'VISIT SCHEDULED',
  'QUOTATION PENDING',
  'APPROVED',
  'IN PROGRESS',
  'COMPLETED',
  'CANCELLED'
];

var DEFAULT_CONFIG = [
  ['bookings_open', 'TRUE'],
  ['max_photos', '3'],
  ['rate_per_mobile_per_hour', '5'],
  ['rate_global_per_minute', '60'],
  ['alert_channel', 'TELEGRAM'],
  ['alert_email_to', ''],
  ['retention_photo_days', '90'],
  ['retention_data_days', '365'],
  ['turnstile_enabled', 'FALSE'],
  ['consent_version', '2026-12-v1']
];

var DEFAULT_SERVICES = [
  ['plumbing', 'Plumbing', 'TRUE'],
  ['electrical', 'Electrical', 'TRUE']
];

/**
 * One-time (and idempotent re-runnable) setup function.
 * Run this manually from the Apps Script editor as the business account owner.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();

  // 1. Provision or open the Google Spreadsheet
  var sheetId = props.getProperty('SHEET_ID');
  var ss = null;
  if (sheetId) {
    try {
      ss = SpreadsheetApp.openById(sheetId);
    } catch (err) {
      ss = null;
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('KindMate Operations Database');
    sheetId = ss.getId();
    props.setProperty('SHEET_ID', sheetId);
  }

  // 2. Provision Drive folder hierarchy inside DRIVE_ROOT_FOLDER_ID (or KindMate Business)
  var rootFolderId = props.getProperty('DRIVE_ROOT_FOLDER_ID');
  var rootFolder = null;
  if (rootFolderId) {
    try {
      rootFolder = DriveApp.getFolderById(rootFolderId);
    } catch (rootErr) {
      rootFolder = null;
    }
  }
  if (!rootFolder) {
    rootFolder = getOrCreateFolder_(DriveApp.getRootFolder(), 'KindMate Business');
    props.setProperty('DRIVE_ROOT_FOLDER_ID', rootFolder.getId());
  }
  var photosFolder = getOrCreateFolderByProp_(props, 'PHOTOS_FOLDER_ID', rootFolder, 'Bookings Photos');
  var backupsFolder = getOrCreateFolderByProp_(props, 'BACKUPS_FOLDER_ID', rootFolder, 'Backups');
  getOrCreateFolder_(rootFolder, 'Business Documents');

  // Move spreadsheet inside KindMate Business if it is still in Drive root
  try {
    var ssFile = DriveApp.getFileById(sheetId);
    if (ssFile.getParents().hasNext()) {
      ssFile.moveTo(rootFolder);
    }
  } catch (moveErr) {
    Logger.log('Note: Could not move spreadsheet into KindMate Business folder: ' + moveErr.message);
  }

  // 3. Create or verify all sheets and headers
  var bookingsSheet = ensureSheetWithHeaders_(ss, 'Bookings', BOOKINGS_HEADERS);
  var servicesSheet = ensureSheetWithHeaders_(ss, 'Services', SERVICES_HEADERS);
  var techniciansSheet = ensureSheetWithHeaders_(ss, 'Technicians', TECHNICIANS_HEADERS);
  ensureSheetWithHeaders_(ss, 'Activity', ACTIVITY_HEADERS);
  ensureSheetWithHeaders_(ss, 'Logs', LOGS_HEADERS);
  var configSheet = ensureSheetWithHeaders_(ss, 'Config', CONFIG_HEADERS);

  // Remove default "Sheet1" if empty and unused
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  // 4. Plain-text ('@') format for Mobile columns so +91 numbers never become formulas/numbers
  var bookingsMap = buildHeaderMap_(bookingsSheet);
  formatColumnPlainText_(bookingsSheet, bookingsMap['Mobile']);
  formatColumnPlainText_(bookingsSheet, bookingsMap['Alt Mobile']);

  var techMap = buildHeaderMap_(techniciansSheet);
  formatColumnPlainText_(techniciansSheet, techMap['Mobile']);

  // 5. Status dropdown validation on Bookings
  var statusColIdx = bookingsMap['Status'];
  if (statusColIdx) {
    var statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(BOOKING_STATUSES, true)
      .setAllowInvalid(false)
      .build();
    bookingsSheet.getRange(2, statusColIdx, 999, 1).setDataValidation(statusRule);
  }

  // 6. Conditional formatting on Bookings (Urgent tinted, COMPLETED green, CANCELLED grey)
  applyBookingsConditionalFormatting_(bookingsSheet, bookingsMap);

  // 7. Seed default Config keys (preserving any existing keys)
  seedConfigDefaults_(configSheet);

  // 8. Seed default Services if empty
  if (servicesSheet.getLastRow() < 2) {
    servicesSheet.getRange(2, 1, DEFAULT_SERVICES.length, SERVICES_HEADERS.length)
      .setValues(DEFAULT_SERVICES);
  }

  // 9. Install time-driven & on-edit triggers without duplicates
  ensureTrigger_('retryFailed', function () {
    return ScriptApp.newTrigger('retryFailed').timeBased().everyMinutes(15).create();
  });
  ensureTrigger_('dailySummary', function () {
    return ScriptApp.newTrigger('dailySummary')
      .timeBased()
      .atHour(20)
      .everyDays(1)
      .inTimezone(TIMEZONE)
      .create();
  });
  ensureTrigger_('backupSheet', function () {
    return ScriptApp.newTrigger('backupSheet')
      .timeBased()
      .onWeekDay(ScriptApp.WeekDay.SUNDAY)
      .atHour(2)
      .inTimezone(TIMEZONE)
      .create();
  });
  ensureTrigger_('onStatusEdit', function () {
    return ScriptApp.newTrigger('onStatusEdit').forSpreadsheet(ss).onEdit().create();
  });

  Logger.log('=== KindMate setup() complete ===');
  Logger.log('Spreadsheet URL: ' + ss.getUrl());
  Logger.log('SHEET_ID: ' + sheetId);
  Logger.log('DRIVE_ROOT_FOLDER_ID: ' + rootFolder.getId());
  Logger.log('PHOTOS_FOLDER_ID: ' + photosFolder.getId());
  Logger.log('BACKUPS_FOLDER_ID: ' + backupsFolder.getId());
  Logger.log('--- MANUAL CHECKLIST ---');
  Logger.log('1. In Project Settings -> Script Properties, set TELEGRAM_TOKEN and TELEGRAM_CHAT_ID.');
  Logger.log('2. Optional: If using Cloudflare Turnstile, set TURNSTILE_SECRET and set turnstile_enabled=TRUE in Config sheet.');
  Logger.log('3. Share the Google Spreadsheet ONLY with named KindMate team Google accounts (never "Anyone with the link").');
  Logger.log('4. In Apps Script Triggers, turn on daily/immediate failure notifications for your account.');
  Logger.log('5. Deploy as Web App: Execute as "Me", Who has access "Anyone".');
}

/**
 * Health-check endpoint for uptime monitors. Returns no private data.
 */
function doGet(e) {
  return jsonOutput_({ ok: true, service: 'kindmate' });
}

/**
 * Booking submission endpoint.
 * Follows the exact 11-step security, validation, locking, storage, and alert pipeline.
 */
function doPost(e) {
  var bookingId = '';
  try {
    // Step 1: Parse JSON body safely and enforce 4 MB size cap
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOutput_({ ok: false, code: 'ERROR' });
    }
    var rawBody = e.postData.contents;
    if (Utilities.newBlob(rawBody).getBytes().length > MAX_BODY_BYTES) {
      return jsonOutput_({ ok: false, code: 'ERROR' });
    }

    var payload;
    try {
      payload = JSON.parse(rawBody);
    } catch (parseErr) {
      return jsonOutput_({ ok: false, code: 'INVALID', fields: [] });
    }
    if (!payload || typeof payload !== 'object') {
      return jsonOutput_({ ok: false, code: 'INVALID', fields: [] });
    }

    var props = PropertiesService.getScriptProperties();
    var sheetId = props.getProperty('SHEET_ID');
    var photosFolderId = props.getProperty('PHOTOS_FOLDER_ID');
    if (!sheetId || !photosFolderId) {
      return jsonOutput_({ ok: false, code: 'ERROR' });
    }

    var ss = SpreadsheetApp.openById(sheetId);
    var config = readConfig_(ss);

    // Step 2: Check kill switch
    if (String(config.bookings_open || 'TRUE').toUpperCase() === 'FALSE') {
      return jsonOutput_({ ok: false, code: 'CLOSED' });
    }

    // Step 3: Honeypot check (website field must be empty)
    if (payload.website && String(payload.website).trim() !== '') {
      var yearNow = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy');
      return jsonOutput_({
        ok: true,
        bookingId: 'KM-' + yearNow + '-00000'
      });
    }

    // Step 4: Optional Cloudflare Turnstile verification
    if (String(config.turnstile_enabled || 'FALSE').toUpperCase() === 'TRUE') {
      var turnstileSecret = props.getProperty('TURNSTILE_SECRET');
      var token = payload.turnstileToken ? String(payload.turnstileToken).trim() : '';
      if (!turnstileSecret || !token || !verifyTurnstile_(turnstileSecret, token)) {
        return jsonOutput_({ ok: false, code: 'INVALID', fields: ['turnstile'] });
      }
    }

    // Step 5: Validate every field independently on the backend
    var activeServices = readActiveServices_(ss);
    var maxPhotos = Math.max(0, parseInt(config.max_photos || '3', 10) || 3);
    var expectedConsentVersion = String(config.consent_version || '2026-12-v1').trim();

    var validation = validatePayload_(payload, activeServices, maxPhotos, expectedConsentVersion);
    if (!validation.ok) {
      return jsonOutput_({ ok: false, code: 'INVALID', fields: validation.fields });
    }
    var clean = validation.data;

    // Step 6: Inspect real photo magic bytes (ignore client-supplied name and mime)
    var decodedPhotos = [];
    if (clean.photos.length > 0) {
      for (var p = 0; p < clean.photos.length; p++) {
        var parsedPhoto = decodeAndVerifyPhoto_(clean.photos[p], p + 1);
        if (!parsedPhoto) {
          return jsonOutput_({ ok: false, code: 'INVALID', fields: ['photos'] });
        }
        decodedPhotos.push(parsedPhoto);
      }
    }

    // Step 7: Best-effort rate limiting via CacheService
    var rateMobileMax = parseInt(config.rate_per_mobile_per_hour || '5', 10) || 5;
    var rateGlobalMax = parseInt(config.rate_global_per_minute || '60', 10) || 60;
    if (isRateLimited_(clean.mobile, rateMobileMax, rateGlobalMax)) {
      return jsonOutput_({ ok: false, code: 'BUSY' });
    }

    // Step 8: Short critical section under ScriptLock
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) {
      return jsonOutput_({ ok: false, code: 'BUSY' });
    }

    var bookingsSheet = ss.getSheetByName('Bookings');
    if (!bookingsSheet) {
      lock.releaseLock();
      return jsonOutput_({ ok: false, code: 'ERROR' });
    }

    var duplicateBookingId = null;
    var photoFolder = null;
    var now = new Date();

    try {
      var headerMap = buildHeaderMap_(bookingsSheet);
      var lastRow = bookingsSheet.getLastRow();

      // (a) Check last 300 rows for idempotencyKey or mobile+service+date within 10 minutes
      if (lastRow >= 2) {
        var startRow = Math.max(2, lastRow - 299);
        var numRows = lastRow - startRow + 1;
        var recentValues = bookingsSheet.getRange(startRow, 1, numRows, bookingsSheet.getLastColumn()).getValues();

        var colId = headerMap['Booking ID'] - 1;
        var colTs = headerMap['Timestamp'] - 1;
        var colMob = headerMap['Mobile'] - 1;
        var colSvc = headerMap['Service'] - 1;
        var colDate = headerMap['Preferred Date'] - 1;
        var colKey = headerMap['Idempotency Key'] - 1;

        var nowMs = now.getTime();
        for (var r = recentValues.length - 1; r >= 0; r--) {
          var row = recentValues[r];
          var rowIdemKey = colKey >= 0 ? String(row[colKey] || '').trim() : '';
          if (rowIdemKey && rowIdemKey === clean.idempotencyKey) {
            duplicateBookingId = String(row[colId] || '');
            break;
          }

          var rowMob = colMob >= 0 ? String(row[colMob] || '').trim() : '';
          var rowSvc = colSvc >= 0 ? String(row[colSvc] || '').trim() : '';
          var rowDate = colDate >= 0 ? formatSheetDate_(row[colDate]) : '';
          var rowTs = colTs >= 0 && row[colTs] instanceof Date ? row[colTs].getTime() : 0;

          if (
            rowMob === clean.mobile &&
            rowSvc === clean.service &&
            rowDate === clean.date &&
            rowTs > 0 &&
            nowMs - rowTs <= DUPLICATE_WINDOW_MS
          ) {
            duplicateBookingId = String(row[colId] || '');
            break;
          }
        }
      }

      if (duplicateBookingId) {
        return jsonOutput_({ ok: true, bookingId: duplicateBookingId, duplicate: true });
      }

      // (b) Compute next sequential booking number for current IST year
      var yearStr = Utilities.formatDate(now, TIMEZONE, 'yyyy');
      var counterKey = 'counter_' + yearStr;
      var storedCounter = parseInt(props.getProperty(counterKey) || '0', 10) || 0;
      var sheetHighest = findHighestBookingNumberForYear_(bookingsSheet, headerMap['Booking ID'], yearStr);
      var nextNum = Math.max(storedCounter, sheetHighest) + 1;

      // (c) Format KM-YYYY-00001
      bookingId = 'KM-' + yearStr + '-' + padNumber_(nextNum, 5);

      // (d) Create private empty photo folder inside Bookings Photos (never call setSharing)
      var parentPhotosFolder = DriveApp.getFolderById(photosFolderId);
      photoFolder = parentPhotosFolder.createFolder(bookingId);

      // (e) Build row strictly by header map
      var totalCols = bookingsSheet.getLastColumn();
      var newRow = new Array(totalCols);
      for (var c = 0; c < totalCols; c++) {
        newRow[c] = '';
      }

      setRowByHeader_(newRow, headerMap, 'Booking ID', bookingId);
      setRowByHeader_(newRow, headerMap, 'Timestamp', now);
      setRowByHeader_(newRow, headerMap, 'Customer Name', sanitizeCell_(clean.fullName));
      setRowByHeader_(newRow, headerMap, 'Mobile', clean.mobile);
      setRowByHeader_(newRow, headerMap, 'Alt Mobile', clean.altMobile || '');
      setRowByHeader_(newRow, headerMap, 'Service', clean.service);
      setRowByHeader_(newRow, headerMap, 'Urgent', clean.urgent ? 'TRUE' : 'FALSE');
      setRowByHeader_(newRow, headerMap, 'Problem', sanitizeCell_(clean.problem));
      setRowByHeader_(newRow, headerMap, 'Customer Notes', sanitizeCell_(clean.notes));
      setRowByHeader_(newRow, headerMap, 'House/Building', sanitizeCell_(clean.house));
      setRowByHeader_(newRow, headerMap, 'Street', sanitizeCell_(clean.street));
      setRowByHeader_(newRow, headerMap, 'Area', sanitizeCell_(clean.area));
      setRowByHeader_(newRow, headerMap, 'City', sanitizeCell_(clean.city));
      setRowByHeader_(newRow, headerMap, 'Landmark', sanitizeCell_(clean.landmark));
      setRowByHeader_(newRow, headerMap, 'Latitude', clean.lat !== null ? clean.lat : '');
      setRowByHeader_(newRow, headerMap, 'Longitude', clean.lng !== null ? clean.lng : '');
      setRowByHeader_(newRow, headerMap, 'Maps Link', sanitizeCell_(clean.mapsLink));
      setRowByHeader_(newRow, headerMap, 'Preferred Date', clean.date);
      setRowByHeader_(newRow, headerMap, 'Time Slot', clean.slot);
      setRowByHeader_(newRow, headerMap, 'Language', clean.lang);
      setRowByHeader_(newRow, headerMap, 'Photo Folder', photoFolder.getUrl());
      setRowByHeader_(newRow, headerMap, 'Photo Status', decodedPhotos.length > 0 ? 'PENDING' : 'NONE');
      setRowByHeader_(newRow, headerMap, 'Status', 'NEW');
      setRowByHeader_(newRow, headerMap, 'Team Alert Status', 'PENDING');
      setRowByHeader_(newRow, headerMap, 'Consent', 'TRUE');
      setRowByHeader_(newRow, headerMap, 'Consent Version', clean.consentVersion);
      setRowByHeader_(newRow, headerMap, 'Idempotency Key', clean.idempotencyKey);
      setRowByHeader_(newRow, headerMap, 'Last Updated', now);

      var appendRowIdx = bookingsSheet.getLastRow() + 1;
      bookingsSheet.getRange(appendRowIdx, 1, 1, totalCols).setValues([newRow]);

      // Ensure plain-text format on mobile cells for the newly written row
      if (headerMap['Mobile']) {
        bookingsSheet.getRange(appendRowIdx, headerMap['Mobile']).setNumberFormat('@').setValue(String(clean.mobile));
      }
      if (headerMap['Alt Mobile']) {
        bookingsSheet.getRange(appendRowIdx, headerMap['Alt Mobile']).setNumberFormat('@').setValue(String(clean.altMobile || ''));
      }

      // (f) Persist counter and flush before releasing lock
      props.setProperty(counterKey, String(nextNum));
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    // Step 9: Outside lock — save details.json + photos into private Drive folder, locate row via TextFinder
    if (photoFolder) {
      try {
        var detailsSnapshot = {
          bookingId: bookingId,
          submittedAt: Utilities.formatDate(now, TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX"),
          service: clean.service,
          urgent: clean.urgent,
          fullName: clean.fullName,
          mobile: clean.mobile,
          altMobile: clean.altMobile,
          problem: clean.problem,
          notes: clean.notes,
          house: clean.house,
          street: clean.street,
          area: clean.area,
          city: clean.city,
          landmark: clean.landmark,
          lat: clean.lat,
          lng: clean.lng,
          mapsLink: clean.mapsLink,
          preferredDate: clean.date,
          timeSlot: clean.slot,
          lang: clean.lang,
          consentVersion: clean.consentVersion,
          photoCount: decodedPhotos.length
        };
        photoFolder.createFile('details.json', JSON.stringify(detailsSnapshot, null, 2), MimeType.PLAIN_TEXT);
      } catch (detailsErr) {
        logEvent(bookingId, 'DETAILS_JSON', detailsErr && detailsErr.message ? detailsErr.message : 'details.json save failed', 'ERROR');
      }

      if (decodedPhotos.length > 0) {
        try {
          for (var i = 0; i < decodedPhotos.length; i++) {
            var item = decodedPhotos[i];
            var blob = Utilities.newBlob(item.bytes, item.mime, item.filename);
            photoFolder.createFile(blob);
          }
          updateBookingFieldById_(bookingsSheet, bookingId, 'Photo Status', 'DONE');
        } catch (photoErr) {
          updateBookingFieldById_(bookingsSheet, bookingId, 'Photo Status', 'PHOTO_FAILED');
          logEvent(bookingId, 'PHOTO_UPLOAD', photoErr && photoErr.message ? photoErr.message : 'Photo save failed', 'ERROR');
        }
      }
    }

    // Step 10: Send team alert (non-fatal; booking stays saved no matter what)
    var alertOutcome = sendTeamAlert_(config, props, {
      bookingId: bookingId,
      service: activeServices[clean.service] || clean.service,
      urgent: clean.urgent,
      area: clean.area,
      date: clean.date,
      slot: clean.slot
    });

    if (alertOutcome.ok) {
      updateBookingFieldById_(bookingsSheet, bookingId, 'Team Alert Status', 'SENT');
    } else {
      updateBookingFieldById_(bookingsSheet, bookingId, 'Team Alert Status', 'FAILED');
      logEvent(bookingId, 'TEAM_ALERT', alertOutcome.error || 'Alert delivery failed', 'FAILED');
    }

    // Step 11: Return success
    return jsonOutput_({ ok: true, bookingId: bookingId });
  } catch (err) {
    try {
      logEvent(bookingId, 'DO_POST', err && err.message ? err.message : 'Unexpected server error', 'ERROR');
    } catch (ignore) {}
    return jsonOutput_({ ok: false, code: 'ERROR' });
  }
}

/**
 * Scheduled every 15 minutes: retries Team Alerts whose status is FAILED (up to 5 attempts).
 */
function retryFailed() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SHEET_ID');
  if (!sheetId) return;

  var ss = SpreadsheetApp.openById(sheetId);
  var bookingsSheet = ss.getSheetByName('Bookings');
  if (!bookingsSheet || bookingsSheet.getLastRow() < 2) return;

  var config = readConfig_(ss);
  var activeServices = readActiveServices_(ss);
  var headerMap = buildHeaderMap_(bookingsSheet);
  var values = bookingsSheet.getDataRange().getValues();

  var colId = headerMap['Booking ID'] - 1;
  var colSvc = headerMap['Service'] - 1;
  var colUrg = headerMap['Urgent'] - 1;
  var colArea = headerMap['Area'] - 1;
  var colDate = headerMap['Preferred Date'] - 1;
  var colSlot = headerMap['Time Slot'] - 1;
  var colAlert = headerMap['Team Alert Status'] - 1;

  if (colId < 0 || colAlert < 0) return;

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (String(row[colAlert] || '').trim() !== 'FAILED') continue;

    var bId = String(row[colId] || '').trim();
    if (!bId) continue;

    var retryKey = 'retry_' + bId;
    var attempts = parseInt(props.getProperty(retryKey) || '0', 10) || 0;
    if (attempts >= MAX_ALERT_RETRIES) {
      updateBookingFieldById_(bookingsSheet, bId, 'Team Alert Status', 'FAILED_MAX');
      logEvent(bId, 'ALERT_RETRY_EXHAUSTED', 'Exceeded ' + MAX_ALERT_RETRIES + ' retry attempts', 'ERROR');
      props.deleteProperty(retryKey);
      continue;
    }

    var svcId = colSvc >= 0 ? String(row[colSvc] || '') : '';
    var outcome = sendTeamAlert_(config, props, {
      bookingId: bId,
      service: activeServices[svcId] || svcId,
      urgent: colUrg >= 0 && String(row[colUrg]).toUpperCase() === 'TRUE',
      area: colArea >= 0 ? String(row[colArea] || '') : '',
      date: colDate >= 0 ? formatSheetDate_(row[colDate]) : '',
      slot: colSlot >= 0 ? String(row[colSlot] || '') : ''
    });

    if (outcome.ok) {
      updateBookingFieldById_(bookingsSheet, bId, 'Team Alert Status', 'SENT');
      props.deleteProperty(retryKey);
    } else {
      props.setProperty(retryKey, String(attempts + 1));
      logEvent(bId, 'ALERT_RETRY', outcome.error || 'Retry failed', 'FAILED');
    }
  }
}

/**
 * Daily 20:00 IST summary. Sends counts and Booking IDs only (zero personal data).
 */
function dailySummary() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SHEET_ID');
  if (!sheetId) return;

  var ss = SpreadsheetApp.openById(sheetId);
  var bookingsSheet = ss.getSheetByName('Bookings');
  if (!bookingsSheet) return;

  var config = readConfig_(ss);
  var headerMap = buildHeaderMap_(bookingsSheet);
  var lastRow = bookingsSheet.getLastRow();

  var new24h = 0;
  var stillNewIds = [];
  var urgentNewIds = [];
  var failedAlertIds = [];
  var photoFailedIds = [];

  if (lastRow >= 2) {
    var values = bookingsSheet.getRange(2, 1, lastRow - 1, bookingsSheet.getLastColumn()).getValues();
    var cutoffMs = Date.now() - 24 * 60 * 60 * 1000;

    var colId = headerMap['Booking ID'] - 1;
    var colTs = headerMap['Timestamp'] - 1;
    var colStatus = headerMap['Status'] - 1;
    var colUrg = headerMap['Urgent'] - 1;
    var colAlert = headerMap['Team Alert Status'] - 1;
    var colPhoto = headerMap['Photo Status'] - 1;

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var bId = colId >= 0 ? String(row[colId] || '').trim() : '';
      if (!bId) continue;

      var ts = colTs >= 0 && row[colTs] instanceof Date ? row[colTs].getTime() : 0;
      if (ts >= cutoffMs) new24h++;

      var status = colStatus >= 0 ? String(row[colStatus] || '').trim() : '';
      var urgent = colUrg >= 0 && String(row[colUrg]).toUpperCase() === 'TRUE';
      var alertSt = colAlert >= 0 ? String(row[colAlert] || '').trim() : '';
      var photoSt = colPhoto >= 0 ? String(row[colPhoto] || '').trim() : '';

      if (status === 'NEW') {
        stillNewIds.push(bId);
        if (urgent) urgentNewIds.push(bId);
      }
      if (alertSt === 'FAILED' || alertSt === 'FAILED_MAX') {
        failedAlertIds.push(bId);
      }
      if (photoSt === 'PHOTO_FAILED') {
        photoFailedIds.push(bId);
      }
    }
  }

  var todayLabel = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  var summaryText =
    'KindMate Daily Summary (' + todayLabel + ')\n' +
    'New bookings (24h): ' + new24h + '\n' +
    'Still NEW (' + stillNewIds.length + '): ' + (stillNewIds.join(', ') || 'None') + '\n' +
    'Urgent still NEW (' + urgentNewIds.length + '): ' + (urgentNewIds.join(', ') || 'None') + '\n' +
    'Failed alerts (' + failedAlertIds.length + '): ' + (failedAlertIds.join(', ') || 'None') + '\n' +
    'Photo upload failures (' + photoFailedIds.length + '): ' + (photoFailedIds.join(', ') || 'None') + '\n' +
    'Open the Sheet for details.';

  dispatchChannelMessage_(config, props, 'KindMate Daily Summary — ' + todayLabel, summaryText);
}

/**
 * Installable onEdit trigger: logs Status changes in Activity tab and updates Last Updated.
 */
function onStatusEdit(e) {
  try {
    if (!e || !e.range) return;
    var sheet = e.range.getSheet();
    if (!sheet || sheet.getName() !== 'Bookings') return;

    var row = e.range.getRow();
    if (row < 2 || e.range.getNumRows() > 1 || e.range.getNumColumns() > 1) return;

    var headerMap = buildHeaderMap_(sheet);
    var statusCol = headerMap['Status'];
    if (!statusCol || e.range.getColumn() !== statusCol) return;

    var newVal = String(e.value !== undefined ? e.value : e.range.getValue() || '').trim();
    var oldVal = String(e.oldValue || '').trim();
    if (newVal === oldVal) return;

    var bookingIdCol = headerMap['Booking ID'];
    var bookingId = bookingIdCol ? String(sheet.getRange(row, bookingIdCol).getValue() || '').trim() : '';

    var now = new Date();
    var lastUpdatedCol = headerMap['Last Updated'];
    if (lastUpdatedCol) {
      sheet.getRange(row, lastUpdatedCol).setValue(now);
    }

    var ss = sheet.getParent();
    var activitySheet = ss.getSheetByName('Activity');
    if (!activitySheet) return;

    var actMap = buildHeaderMap_(activitySheet);
    var totalCols = activitySheet.getLastColumn();
    var actRow = new Array(totalCols);
    for (var i = 0; i < totalCols; i++) actRow[i] = '';

    var editor = '';
    try {
      editor = e.user && e.user.getEmail ? e.user.getEmail() : '';
    } catch (userErr) {
      editor = '';
    }

    setRowByHeader_(actRow, actMap, 'Activity ID', 'ACT-' + Utilities.formatDate(now, TIMEZONE, 'yyyyMMdd-HHmmss'));
    setRowByHeader_(actRow, actMap, 'Booking ID', bookingId);
    setRowByHeader_(actRow, actMap, 'Previous Status', oldVal);
    setRowByHeader_(actRow, actMap, 'New Status', newVal);
    setRowByHeader_(actRow, actMap, 'Updated By', editor || 'Sheet Editor');
    setRowByHeader_(actRow, actMap, 'Update Timestamp', now);
    setRowByHeader_(actRow, actMap, 'Remarks', '');

    activitySheet.appendRow(actRow);
  } catch (err) {
    logEvent('', 'ON_STATUS_EDIT', err && err.message ? err.message : 'Status edit log failed', 'ERROR');
  }
}

/**
 * Weekly trigger: copies the Operations Database into Backups and keeps newest 8 copies.
 */
function backupSheet() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SHEET_ID');
  var backupsFolderId = props.getProperty('BACKUPS_FOLDER_ID');
  if (!sheetId || !backupsFolderId) return;

  try {
    var ssFile = DriveApp.getFileById(sheetId);
    var backupsFolder = DriveApp.getFolderById(backupsFolderId);
    var stamp = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd_HHmm');
    ssFile.makeCopy('KindMate_Backup_' + stamp, backupsFolder);

    // Keep newest 8 backups and trash older ones
    var files = backupsFolder.getFiles();
    var list = [];
    while (files.hasNext()) {
      var f = files.next();
      if (!f.isTrashed()) {
        list.push({ file: f, created: f.getDateCreated().getTime() });
      }
    }
    list.sort(function (a, b) {
      return b.created - a.created;
    });
    for (var i = 8; i < list.length; i++) {
      list[i].file.setTrashed(true);
    }
  } catch (err) {
    logEvent('', 'BACKUP', err && err.message ? err.message : 'Backup failed', 'ERROR');
  }
}

/**
 * Data retention helper.
 * Defaults to dryRun = true. Only modifies Drive/Sheet when called explicitly with purgeOldData(false).
 */
function purgeOldData(dryRun) {
  var isDryRun = dryRun !== false;
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SHEET_ID');
  if (!sheetId) return;

  var ss = SpreadsheetApp.openById(sheetId);
  var bookingsSheet = ss.getSheetByName('Bookings');
  if (!bookingsSheet || bookingsSheet.getLastRow() < 2) return;

  var config = readConfig_(ss);
  var photoDays = parseInt(config.retention_photo_days || '90', 10) || 90;
  var dataDays = parseInt(config.retention_data_days || '365', 10) || 365;

  var nowMs = Date.now();
  var photoCutoff = nowMs - photoDays * 24 * 60 * 60 * 1000;
  var dataCutoff = nowMs - dataDays * 24 * 60 * 60 * 1000;

  var headerMap = buildHeaderMap_(bookingsSheet);
  var values = bookingsSheet.getDataRange().getValues();

  var photoPurged = 0;
  var dataPurged = 0;

  var personalCols = [
    'Customer Name',
    'Mobile',
    'Alt Mobile',
    'House/Building',
    'Street',
    'Area',
    'City',
    'Landmark',
    'Latitude',
    'Longitude',
    'Maps Link',
    'Problem',
    'Customer Notes'
  ];

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var rowNum = r + 1;
    var bId = String(row[headerMap['Booking ID'] - 1] || '').trim();
    var status = String(row[headerMap['Status'] - 1] || '').trim();
    var photoStatus = String(row[headerMap['Photo Status'] - 1] || '').trim();
    var photoFolderUrl = String(row[headerMap['Photo Folder'] - 1] || '').trim();
    var tsVal = row[headerMap['Last Updated'] - 1] || row[headerMap['Timestamp'] - 1];
    var rowMs = tsVal instanceof Date ? tsVal.getTime() : 0;
    if (!bId || !rowMs) continue;

    // 1. Purge photos for COMPLETED or CANCELLED bookings older than retention_photo_days
    if (
      (status === 'COMPLETED' || status === 'CANCELLED') &&
      rowMs < photoCutoff &&
      photoStatus !== 'PURGED' &&
      photoStatus !== 'NONE'
    ) {
      photoPurged++;
      if (!isDryRun) {
        var folderIdMatch = photoFolderUrl.match(/[-\w]{25,}/);
        if (folderIdMatch) {
          try {
            DriveApp.getFolderById(folderIdMatch[0]).setTrashed(true);
          } catch (trashErr) {}
        }
        bookingsSheet.getRange(rowNum, headerMap['Photo Status']).setValue('PURGED');
      }
    }

    // 2. Anonymize personal fields older than retention_data_days
    var currentName = String(row[headerMap['Customer Name'] - 1] || '').trim();
    if (rowMs < dataCutoff && currentName !== '[PURGED]' && currentName !== '') {
      dataPurged++;
      if (!isDryRun) {
        for (var p = 0; p < personalCols.length; p++) {
          var col = headerMap[personalCols[p]];
          if (col) {
            bookingsSheet.getRange(rowNum, col).setValue(personalCols[p] === 'Customer Name' ? '[PURGED]' : '');
          }
        }
      }
    }
  }

  var summary = (isDryRun ? '[DRY RUN] ' : '') +
    'Photos eligible/purged: ' + photoPurged + ', Records eligible/purged: ' + dataPurged;
  Logger.log(summary);
  logEvent('', 'RETENTION_PURGE', summary, isDryRun ? 'DRY_RUN' : 'DONE');
}

/**
 * Central error/event logger writing to the Logs sheet.
 */
function logEvent(bookingId, eventType, errorDesc, processingStatus) {
  try {
    var props = PropertiesService.getScriptProperties();
    var sheetId = props.getProperty('SHEET_ID');
    if (!sheetId) return;

    var ss = SpreadsheetApp.openById(sheetId);
    var logsSheet = ss.getSheetByName('Logs');
    if (!logsSheet) return;

    var logMap = buildHeaderMap_(logsSheet);
    var totalCols = logsSheet.getLastColumn();
    var row = new Array(totalCols);
    for (var i = 0; i < totalCols; i++) row[i] = '';

    var now = new Date();
    setRowByHeader_(row, logMap, 'Log ID', 'LOG-' + Utilities.formatDate(now, TIMEZONE, 'yyyyMMdd-HHmmss'));
    setRowByHeader_(row, logMap, 'Booking ID', bookingId || '');
    setRowByHeader_(row, logMap, 'Timestamp', now);
    setRowByHeader_(row, logMap, 'Event Type', eventType || '');
    setRowByHeader_(row, logMap, 'Error Description', sanitizeCell_(String(errorDesc || '').slice(0, 500)));
    setRowByHeader_(row, logMap, 'Processing Status', processingStatus || '');

    logsSheet.appendRow(row);
  } catch (ignore) {
    Logger.log('logEvent failed: ' + ignore.message);
  }
}

/* ==================== INTERNAL HELPERS ==================== */

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sanitizeCell_(value) {
  var str = String(value === undefined || value === null ? '' : value).trim();
  if (str && /^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function buildHeaderMap_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return {};
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var name = String(headers[i] || '').trim();
    if (name) {
      map[name] = i + 1;
    }
  }
  return map;
}

function setRowByHeader_(rowArr, headerMap, headerName, val) {
  var idx = headerMap[headerName];
  if (idx && idx >= 1 && idx <= rowArr.length) {
    rowArr[idx - 1] = val;
  }
}

function updateBookingFieldById_(bookingsSheet, bookingId, headerName, value) {
  var headerMap = buildHeaderMap_(bookingsSheet);
  var idCol = headerMap['Booking ID'];
  var targetCol = headerMap[headerName];
  if (!idCol || !targetCol) return false;

  var lastRow = bookingsSheet.getLastRow();
  if (lastRow < 2) return false;

  var finder = bookingsSheet
    .getRange(2, idCol, lastRow - 1, 1)
    .createTextFinder(bookingId)
    .matchEntireCell(true);
  var match = finder.findNext();
  if (!match) return false;

  var rowIdx = match.getRow();
  bookingsSheet.getRange(rowIdx, targetCol).setValue(value);
  if (headerMap['Last Updated']) {
    bookingsSheet.getRange(rowIdx, headerMap['Last Updated']).setValue(new Date());
  }
  return true;
}

function findHighestBookingNumberForYear_(bookingsSheet, idCol, yearStr) {
  if (!idCol || bookingsSheet.getLastRow() < 2) return 0;
  var vals = bookingsSheet.getRange(2, idCol, bookingsSheet.getLastRow() - 1, 1).getValues();
  var prefix = 'KM-' + yearStr + '-';
  var maxN = 0;
  for (var i = 0; i < vals.length; i++) {
    var id = String(vals[i][0] || '').trim();
    if (id.indexOf(prefix) === 0) {
      var num = parseInt(id.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxN) {
        maxN = num;
      }
    }
  }
  return maxN;
}

function padNumber_(n, width) {
  var s = String(n);
  while (s.length < width) s = '0' + s;
  return s;
}

function normalizeIndianMobile_(raw) {
  if (!raw) return null;
  var digits = String(raw).replace(/[\s\-()]+/g, '');
  if (digits.indexOf('+91') === 0) {
    digits = digits.slice(3);
  } else if (digits.indexOf('91') === 0 && digits.length === 12) {
    digits = digits.slice(2);
  }
  if (digits.indexOf('0') === 0 && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  if (/^(\d)\1{9}$/.test(digits)) return null;
  return '+91' + digits;
}

function validatePayload_(p, activeServices, maxPhotos, expectedConsentVersion) {
  var fields = [];

  // fullName: 2-60 chars; Unicode letters (including Tamil), spaces, . ' -
  var fullName = String(p.fullName || '').trim();
  if (fullName.length < 2 || fullName.length > 60 || !/^[\p{L}\p{M}\s.'-]+$/u.test(fullName)) {
    fields.push('fullName');
  }

  // mobile
  var mobile = normalizeIndianMobile_(p.mobile);
  if (!mobile) {
    fields.push('mobile');
  }

  // altMobile
  var altRaw = p.altMobile !== undefined && p.altMobile !== null ? String(p.altMobile).trim() : '';
  var altMobile = '';
  if (altRaw !== '') {
    altMobile = normalizeIndianMobile_(altRaw);
    if (!altMobile || (mobile && altMobile === mobile)) {
      fields.push('altMobile');
    }
  }

  // service
  var service = String(p.service || '').trim();
  if (!service || !activeServices[service]) {
    fields.push('service');
  }

  // urgent
  if (typeof p.urgent !== 'boolean') {
    fields.push('urgent');
  }

  // problem: 10-1000 chars
  var problem = String(p.problem || '').trim();
  if (problem.length < 10 || problem.length > 1000) {
    fields.push('problem');
  }

  // notes: optional up to 500
  var notes = String(p.notes || '').trim();
  if (notes.length > 500) {
    fields.push('notes');
  }

  // house: 1-40
  var house = String(p.house || '').trim();
  if (house.length < 1 || house.length > 40) {
    fields.push('house');
  }

  // street: 2-80
  var street = String(p.street || '').trim();
  if (street.length < 2 || street.length > 80) {
    fields.push('street');
  }

  // area: 2-80
  var area = String(p.area || '').trim();
  if (area.length < 2 || area.length > 80) {
    fields.push('area');
  }

  // city: 2-60
  var city = String(p.city || '').trim();
  if (city.length < 2 || city.length > 60) {
    fields.push('city');
  }

  // landmark: optional up to 80
  var landmark = String(p.landmark || '').trim();
  if (landmark.length > 80) {
    fields.push('landmark');
  }

  // lat / lng: both omitted or both valid finite India numbers, rounded to 6 decimals
  var coordCheck = validateLatLng_(p.lat, p.lng);
  if (!coordCheck.ok) {
    fields.push('location');
  }

  // mapsLink: optional up to 300, https and allow-listed Google Maps hosts
  var mapsLink = String(p.mapsLink || '').trim();
  if (mapsLink === '' && coordCheck.ok && coordCheck.lat !== null && coordCheck.lng !== null) {
    mapsLink = 'https://www.google.com/maps?q=' + coordCheck.lat + ',' + coordCheck.lng;
  }
  if (mapsLink !== '') {
    if (mapsLink.length > 300 || !isValidMapsUrl_(mapsLink)) {
      fields.push('mapsLink');
    }
  }

  // date: YYYY-MM-DD between today and today + 60 in IST
  var dateStr = String(p.date || '').trim();
  if (!isValidIstBookingDate_(dateStr)) {
    fields.push('date');
  }

  // slot
  var slot = String(p.slot || '').trim();
  if (slot !== 'morning' && slot !== 'afternoon' && slot !== 'evening') {
    fields.push('slot');
  }

  // lang
  var lang = String(p.lang || '').trim();
  if (lang !== 'en' && lang !== 'ta') {
    fields.push('lang');
  }

  // consent & consentVersion
  var consentVersion = String(p.consentVersion || '').trim();
  if (p.consent !== true || !consentVersion || consentVersion !== expectedConsentVersion) {
    fields.push('consent');
  }

  // idempotencyKey
  var idempotencyKey = String(p.idempotencyKey || '').trim();
  if (idempotencyKey.length < 8 || idempotencyKey.length > 100) {
    fields.push('idempotencyKey');
  }

  // photos
  var photos = Array.isArray(p.photos) ? p.photos : [];
  if (p.photos !== undefined && !Array.isArray(p.photos)) {
    fields.push('photos');
  } else if (photos.length > maxPhotos) {
    fields.push('photos');
  }

  return {
    ok: fields.length === 0,
    fields: fields,
    data: {
      fullName: fullName,
      mobile: mobile,
      altMobile: altMobile,
      service: service,
      urgent: Boolean(p.urgent),
      problem: problem,
      notes: notes,
      house: house,
      street: street,
      area: area,
      city: city,
      landmark: landmark,
      lat: coordCheck.lat,
      lng: coordCheck.lng,
      mapsLink: mapsLink,
      date: dateStr,
      slot: slot,
      lang: lang,
      consentVersion: consentVersion,
      idempotencyKey: idempotencyKey,
      photos: photos
    }
  };
}

function validateLatLng_(rawLat, rawLng) {
  var hasLat = rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== '';
  var hasLng = rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== '';
  if (!hasLat && !hasLng) {
    return { ok: true, lat: null, lng: null };
  }
  if (hasLat !== hasLng) {
    return { ok: false, lat: null, lng: null };
  }
  var lat = Number(rawLat);
  var lng = Number(rawLng);
  if (!isFinite(lat) || !isFinite(lng)) {
    return { ok: false, lat: null, lng: null };
  }
  if (lat < 6 || lat > 37 || lng < 68 || lng > 98) {
    return { ok: false, lat: null, lng: null };
  }
  return {
    ok: true,
    lat: Math.round(lat * 1000000) / 1000000,
    lng: Math.round(lng * 1000000) / 1000000
  };
}

function isValidMapsUrl_(url) {
  var match = url.match(/^https:\/\/([^\/?#]+)(\/[^?#]*)?(\?[^#]*)?(#.*)?$/i);
  if (!match) return false;
  var host = match[1].toLowerCase();
  var path = (match[2] || '').toLowerCase();

  if (host === 'maps.app.goo.gl') return path.length > 1;
  if (host === 'goo.gl') return path.indexOf('/maps') === 0;
  if (host === 'maps.google.com') return true;
  if (host === 'google.com' || host === 'www.google.com') {
    return path.indexOf('/maps') === 0;
  }
  return false;
}

function isValidIstBookingDate_(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  var parts = dateStr.split('-');
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10);
  var d = parseInt(parts[2], 10);
  var check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return false;
  }

  var now = new Date();
  var todayStr = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
  var maxDate = new Date(now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000);
  var maxStr = Utilities.formatDate(maxDate, TIMEZONE, 'yyyy-MM-dd');

  return dateStr >= todayStr && dateStr <= maxStr;
}

function decodeAndVerifyPhoto_(photoObj, index) {
  if (!photoObj || typeof photoObj !== 'object' || typeof photoObj.data !== 'string') {
    return null;
  }
  var b64 = photoObj.data.trim();
  if (!b64) return null;

  var bytes;
  try {
    bytes = Utilities.base64Decode(b64);
  } catch (err) {
    return null;
  }
  if (!bytes || bytes.length < 12 || bytes.length > MAX_PHOTO_BYTES) {
    return null;
  }

  // Signed bytes in Apps Script range -128..127; convert to unsigned 0..255
  var b = function (idx) {
    return bytes[idx] & 0xff;
  };

  // JPEG: FF D8 FF
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) {
    return { bytes: bytes, mime: 'image/jpeg', filename: 'photo' + index + '.jpg' };
  }
  // PNG: 89 50 4E 47
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) {
    return { bytes: bytes, mime: 'image/png', filename: 'photo' + index + '.png' };
  }
  // WebP: RIFF....WEBP
  if (
    b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 &&
    b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50
  ) {
    return { bytes: bytes, mime: 'image/webp', filename: 'photo' + index + '.webp' };
  }

  return null;
}

function verifyTurnstile_(secret, token) {
  try {
    var resp = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'post',
      payload: { secret: secret, response: token },
      muteHttpExceptions: true
    });
    if (resp.getResponseCode() !== 200) return false;
    var parsed = JSON.parse(resp.getContentText());
    return Boolean(parsed && parsed.success);
  } catch (err) {
    return false;
  }
}

function isRateLimited_(mobile, maxPerMobileHour, maxGlobalMinute) {
  var cache = CacheService.getScriptCache();
  var now = new Date();
  var hourBucket = Utilities.formatDate(now, TIMEZONE, 'yyyyMMddHH');
  var minBucket = Utilities.formatDate(now, TIMEZONE, 'yyyyMMddHHmm');

  var mobKey = 'rl_m_' + mobile + '_' + hourBucket;
  var globKey = 'rl_g_' + minBucket;

  var mobCount = parseInt(cache.get(mobKey) || '0', 10) || 0;
  var globCount = parseInt(cache.get(globKey) || '0', 10) || 0;

  if (mobCount >= maxPerMobileHour || globCount >= maxGlobalMinute) {
    return true;
  }

  cache.put(mobKey, String(mobCount + 1), 3600);
  cache.put(globKey, String(globCount + 1), 60);
  return false;
}

function sendTeamAlert_(config, props, info) {
  // Never include phone number, customer name, full address, or photo links
  var urgentText = info.urgent ? 'YES (URGENT)' : 'No';
  var msg =
    'New KindMate Service Request\n' +
    'Booking ID: ' + info.bookingId + '\n' +
    'Service: ' + info.service + '\n' +
    'Urgent: ' + urgentText + '\n' +
    'Area: ' + info.area + '\n' +
    'Preferred: ' + info.date + ' (' + info.slot + ')\n' +
    'Open the Sheet for details.';

  var subject = 'New KindMate Service Booking — ' + info.bookingId;
  return dispatchChannelMessage_(config, props, subject, msg);
}

function dispatchChannelMessage_(config, props, subject, text) {
  var channel = String(config.alert_channel || 'TELEGRAM').trim().toUpperCase();
  var errors = [];
  var sentAny = false;

  if (channel === 'TELEGRAM' || channel === 'BOTH') {
    var tgRes = sendTelegram_(props, text);
    if (tgRes.ok) {
      sentAny = true;
    } else {
      errors.push('Telegram: ' + tgRes.error);
    }
  }

  if (channel === 'EMAIL' || channel === 'BOTH') {
    var emailTo = String(config.alert_email_to || '').trim();
    var emRes = sendTeamEmail_(emailTo, subject, text);
    if (emRes.ok) {
      sentAny = true;
    } else {
      errors.push('Email: ' + emRes.error);
    }
  }

  if (channel === 'BOTH') {
    return { ok: sentAny, error: errors.join('; ') };
  }
  return { ok: errors.length === 0 && sentAny, error: errors.join('; ') };
}

function sendTelegram_(props, text) {
  var token = props.getProperty('TELEGRAM_TOKEN');
  var chatId = props.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chatId) {
    return { ok: false, error: 'Missing TELEGRAM_TOKEN or TELEGRAM_CHAT_ID' };
  }

  try {
    var url = 'https://api.telegram.org/bot' + encodeURIComponent(token) + '/sendMessage';
    var resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: chatId,
        text: text,
        disable_web_page_preview: true
      }),
      muteHttpExceptions: true
    });
    if (resp.getResponseCode() !== 200) {
      return { ok: false, error: 'HTTP ' + resp.getResponseCode() };
    }
    var body = JSON.parse(resp.getContentText());
    if (!body || !body.ok) {
      return { ok: false, error: body && body.description ? body.description : 'Telegram error' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'Telegram request failed' };
  }
}

function sendTeamEmail_(toEmail, subject, text) {
  if (!toEmail) {
    return { ok: false, error: 'alert_email_to is empty in Config sheet' };
  }
  try {
    if (MailApp.getRemainingDailyQuota() <= 10) {
      return { ok: false, error: 'MailApp daily quota low (<=10)' };
    }
    MailApp.sendEmail({
      to: toEmail,
      subject: subject,
      body: text
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'MailApp failed' };
  }
}

function readConfig_(ss) {
  var sheet = ss.getSheetByName('Config');
  var cfg = {};
  if (!sheet || sheet.getLastRow() < 2) return cfg;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i][0] || '').trim();
    if (k) cfg[k] = String(rows[i][1] === undefined || rows[i][1] === null ? '' : rows[i][1]).trim();
  }
  return cfg;
}

function readActiveServices_(ss) {
  var sheet = ss.getSheetByName('Services');
  var map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  var headerMap = buildHeaderMap_(sheet);
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idIdx = (headerMap['Service ID'] || 1) - 1;
  var nameIdx = (headerMap['Name'] || 2) - 1;
  var actIdx = (headerMap['Active'] || 3) - 1;

  for (var i = 0; i < rows.length; i++) {
    var id = String(rows[i][idIdx] || '').trim();
    var name = String(rows[i][nameIdx] || id).trim();
    var active = String(rows[i][actIdx] || '').trim().toUpperCase() === 'TRUE';
    if (id && active) {
      map[id] = name;
    }
  }
  return map;
}

function formatSheetDate_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  return String(val || '').trim();
}

function getOrCreateFolder_(parentFolder, name) {
  var it = parentFolder.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parentFolder.createFolder(name);
}

function getOrCreateFolderByProp_(props, propKey, parentFolder, name) {
  var existingId = props.getProperty(propKey);
  if (existingId) {
    try {
      return DriveApp.getFolderById(existingId);
    } catch (err) {}
  }
  var folder = getOrCreateFolder_(parentFolder, name);
  props.setProperty(propKey, folder.getId());
  return folder;
}

function ensureSheetWithHeaders_(ss, tabName, headers) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var existingMap = buildHeaderMap_(sheet);
    var missing = [];
    for (var i = 0; i < headers.length; i++) {
      if (!existingMap[headers[i]]) {
        missing.push(headers[i]);
      }
    }
    if (missing.length > 0) {
      var startCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
    }
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .setFontWeight('bold')
    .setBackground('#3C1D11')
    .setFontColor('#EDC497');
  return sheet;
}

function formatColumnPlainText_(sheet, colIdx) {
  if (!colIdx) return;
  sheet.getRange(2, colIdx, 999, 1).setNumberFormat('@');
}

function seedConfigDefaults_(configSheet) {
  var existing = {};
  if (configSheet.getLastRow() >= 2) {
    var vals = configSheet.getRange(2, 1, configSheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var k = String(vals[i][0] || '').trim();
      if (k) existing[k] = true;
    }
  }
  var toAdd = [];
  for (var j = 0; j < DEFAULT_CONFIG.length; j++) {
    if (!existing[DEFAULT_CONFIG[j][0]]) {
      toAdd.push(DEFAULT_CONFIG[j]);
    }
  }
  if (toAdd.length > 0) {
    configSheet.getRange(configSheet.getLastRow() + 1, 1, toAdd.length, 2).setValues(toAdd);
  }
}

function applyBookingsConditionalFormatting_(sheet, headerMap) {
  var rules = [];
  var lastCol = sheet.getLastColumn();
  var fullRange = sheet.getRange(2, 1, 999, lastCol);

  if (headerMap['Urgent']) {
    var urgColLetter = columnToLetter_(headerMap['Urgent']);
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$' + urgColLetter + '2="TRUE"')
        .setBackground('#FFF3CD')
        .setRanges([fullRange])
        .build()
    );
  }

  if (headerMap['Status']) {
    var stCol = headerMap['Status'];
    var stRange = sheet.getRange(2, stCol, 999, 1);
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('COMPLETED')
        .setBackground('#D1E7DD')
        .setFontColor('#0F5132')
        .setRanges([stRange])
        .build()
    );
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('CANCELLED')
        .setBackground('#E2E3E5')
        .setFontColor('#41464B')
        .setRanges([stRange])
        .build()
    );
  }

  sheet.setConditionalFormatRules(rules);
}

function columnToLetter_(colIdx) {
  var letter = '';
  var n = colIdx;
  while (n > 0) {
    var rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function ensureTrigger_(handlerName, createFn) {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === handlerName) {
      return;
    }
  }
  createFn();
}

/**
 * Manual validator smoke test runnable directly from the Apps Script editor.
 * Does not write to Sheets or Drive.
 */
function selfTest() {
  var passed = 0;
  var failed = 0;
  function assert(label, cond) {
    if (cond) {
      passed++;
    } else {
      failed++;
      Logger.log('FAIL: ' + label);
    }
  }

  assert('Mobile +91 space', normalizeIndianMobile_('+91 98765 43210') === '+919876543210');
  assert('Mobile leading 0', normalizeIndianMobile_('09876543210') === '+919876543210');
  assert('Mobile fake repeated digits rejected', normalizeIndianMobile_('9999999999') === null);
  assert('Mobile starts with 5 rejected', normalizeIndianMobile_('5123456789') === null);

  var todayIst = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  var yesterdayIst = Utilities.formatDate(new Date(Date.now() - 86400000), TIMEZONE, 'yyyy-MM-dd');
  var plus61Ist = Utilities.formatDate(new Date(Date.now() + 61 * 86400000), TIMEZONE, 'yyyy-MM-dd');
  assert('Date today accepted', isValidIstBookingDate_(todayIst) === true);
  assert('Date yesterday rejected', isValidIstBookingDate_(yesterdayIst) === false);
  assert('Date +61 days rejected', isValidIstBookingDate_(plus61Ist) === false);

  var validCoords = validateLatLng_(12.6819004, 78.6203006);
  assert('Valid India coords rounded', validCoords.ok === true && validCoords.lat === 12.6819 && validCoords.lng === 78.620301);
  assert('Single lat without lng rejected', validateLatLng_(12.68, null).ok === false);
  assert('Outside India lat rejected', validateLatLng_(51.5, -0.12).ok === false);

  assert('Formula sanitize =', sanitizeCell_('=CMD|calc!A0').indexOf("'") === 0);
  assert('Formula sanitize +', sanitizeCell_('+1+1') === "'+1+1");
  assert('Valid maps.app.goo.gl accepted', isValidMapsUrl_('https://maps.app.goo.gl/abc123') === true);
  assert('HTTP maps rejected', isValidMapsUrl_('http://www.google.com/maps') === false);
  assert('Non-google maps rejected', isValidMapsUrl_('https://evil.com/maps') === false);

  var jpegB64 = Utilities.base64Encode([-1, -40, -1, -32, 0, 16, 74, 70, 73, 70, 0, 1]);
  var pngB64 = Utilities.base64Encode([-119, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  var badB64 = Utilities.base64Encode([60, 115, 118, 103, 62, 10, 10, 10, 10, 10, 10, 10]);
  assert('Magic bytes JPEG ok', Boolean(decodeAndVerifyPhoto_({ data: jpegB64 }, 1)));
  assert('Magic bytes PNG ok', Boolean(decodeAndVerifyPhoto_({ data: pngB64 }, 2)));
  assert('Magic bytes SVG rejected', decodeAndVerifyPhoto_({ data: badB64 }, 3) === null);

  Logger.log('KindMate selfTest finished: ' + passed + ' passed, ' + failed + ' failed.');
  if (failed > 0) {
    throw new Error('selfTest failed (' + failed + ' assertions)');
  }
}
