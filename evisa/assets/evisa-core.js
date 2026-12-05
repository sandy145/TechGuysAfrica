/*
  Shared "back office" simulation for the Tech Guys Africa travel-document demo.
  Everything lives in localStorage so the Apply pages, the Track page and the
  Admin dashboard all read/write the same data in this browser. There is no
  real server, email or payment behind this — it exists to demo the workflow.
*/
(function (global) {
  var APPLICATIONS_KEY = 'tga_evisa_applications_v1';
  var NOTIFICATIONS_KEY = 'tga_evisa_notifications_v1';
  var SLA_HOURS = 24;

  var COUNTRY_META = {
    GH: { name: 'Ghana', product: 'eVisa', brand: 'Akwaaba eVisa', prefix: 'AV-GH' },
    KE: { name: 'Kenya', product: 'eTA', brand: 'Karibu eTA', prefix: 'KT-KE' }
  };

  function load(key) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function save(key, value) {
    global.localStorage.setItem(key, JSON.stringify(value));
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function genRef(countryCode) {
    var meta = COUNTRY_META[countryCode];
    var n = Math.floor(10000 + Math.random() * 89999);
    return meta.prefix + '-' + n;
  }

  function nowIso() { return new Date().toISOString(); }

  function addHours(iso, hours) {
    var d = new Date(iso);
    d.setHours(d.getHours() + hours);
    return d.toISOString();
  }

  function getApplications() {
    return load(APPLICATIONS_KEY);
  }

  function getApplicationByRef(ref) {
    ref = (ref || '').trim().toUpperCase();
    var apps = getApplications();
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].ref.toUpperCase() === ref) return apps[i];
    }
    return null;
  }

  function submitApplication(countryCode, data) {
    var meta = COUNTRY_META[countryCode];
    var apps = getApplications();
    var ref = genRef(countryCode);
    while (getApplicationByRef(ref)) { ref = genRef(countryCode); } // avoid collision

    var app = Object.assign({
      ref: ref,
      countryCode: countryCode,
      country: meta.name,
      product: meta.product,
      status: 'pending',
      submittedAt: nowIso(),
      slaDueAt: addHours(nowIso(), SLA_HOURS),
      decisionAt: null,
      decisionBy: null,
      decisionNote: null,
      qrPayload: null
    }, data);

    apps.push(app);
    save(APPLICATIONS_KEY, apps);
    logNotification(ref, 'submitted', 'Confirmation sent to ' + (data.email || 'applicant') + ': application ' + ref + ' received, SLA 24 hours.');
    return app;
  }

  function decideApplication(ref, decision, note, decidedBy) {
    var apps = getApplications();
    var app = null;
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].ref === ref) { app = apps[i]; break; }
    }
    if (!app) return null;

    app.status = decision; // 'approved' | 'rejected'
    app.decisionAt = nowIso();
    app.decisionBy = decidedBy || 'Back Office';
    app.decisionNote = note || null;

    if (decision === 'approved') {
      app.qrPayload = [
        'TGAVERIFY',
        app.ref,
        app.countryCode,
        (app.fullName || '').toUpperCase(),
        app.passportNumber || '',
        app.decisionAt.slice(0, 10)
      ].join('|');
      logNotification(ref, 'approved', app.product + ' approved for ' + app.ref + '. Approval email with certificate sent to ' + (app.email || 'applicant') + '.');
    } else {
      logNotification(ref, 'rejected', 'Application ' + app.ref + ' was not approved. Notification sent to ' + (app.email || 'applicant') + '. Reason: ' + (note || 'Not specified'));
    }

    save(APPLICATIONS_KEY, apps);
    return app;
  }

  function logNotification(ref, type, message) {
    var list = load(NOTIFICATIONS_KEY);
    list.unshift({ ref: ref, type: type, message: message, at: nowIso() });
    save(NOTIFICATIONS_KEY, list.slice(0, 200));
  }

  function getNotifications() {
    return load(NOTIFICATIONS_KEY);
  }

  function slaStatus(app) {
    if (app.status !== 'pending') return 'done';
    var now = Date.now();
    var due = new Date(app.slaDueAt).getTime();
    var hoursLeft = (due - now) / 3600000;
    if (hoursLeft < 0) return 'overdue';
    if (hoursLeft < 6) return 'due-soon';
    return 'on-track';
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) +
      ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function renderQR(el, text, cellSize) {
    if (typeof global.qrcode !== 'function') {
      el.textContent = 'QR unavailable';
      return;
    }
    var qr = global.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    el.innerHTML = qr.createSvgTag({ cellSize: cellSize || 5, margin: 2 });
  }

  global.EVisaCore = {
    COUNTRY_META: COUNTRY_META,
    SLA_HOURS: SLA_HOURS,
    submitApplication: submitApplication,
    getApplications: getApplications,
    getApplicationByRef: getApplicationByRef,
    decideApplication: decideApplication,
    getNotifications: getNotifications,
    slaStatus: slaStatus,
    formatDateTime: formatDateTime,
    formatDate: formatDate,
    renderQR: renderQR
  };
})(window);
