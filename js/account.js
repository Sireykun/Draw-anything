/* account.js: signing in with a phone number, and the person's own store in the cloud.
   The page never talks to Firebase itself: it uses window.ACCOUNT. Nothing is loaded from Firebase until the page is configured.
   What is kept, all under users/<uid>: entries (My drawings), files (photos), state (where they are in a lesson, and their settings). */
(function (G) {
'use strict';
var SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
/* a stored document may hold 1 MiB; a photo is made smaller until it fits with room to spare */
var MAX_FILE = 900000;
var COUNTRIES = [['KH', '855', 'Cambodia'], ['TH', '66', 'Thailand'], ['VN', '84', 'Vietnam'], ['LA', '856', 'Laos'], ['MY', '60', 'Malaysia'], ['SG', '65', 'Singapore'], ['KR', '82', 'South Korea'], ['JP', '81', 'Japan'], ['CN', '86', 'China'], ['AU', '61', 'Australia'], ['FR', '33', 'France'], ['GB', '44', 'United Kingdom'], ['US', '1', 'United States, Canada']];

/* Khmer numerals are read as well as 0 to 9 */
function digits(s) { return String(s == null ? '' : s).replace(/[\u17e0-\u17e9]/g, function (c) { return String(c.charCodeAt(0) - 0x17e0); }); }
/* A number as people type it, as +<country><number>; null when it cannot be one. "012 345 678" in Cambodia is +85512345678. */
function phone(typed, code) {
  var s = digits(typed).replace(/[\s().\-\u200b]/g, ''), full;
  if (/^00\d+$/.test(s)) s = '+' + s.slice(2);
  if (s.charAt(0) === '+') full = s;
  else if (!/^\d+$/.test(s)) return null;
  /* the country code typed without its plus */
  else if (s.indexOf(code) === 0 && s.length >= code.length + 8) full = '+' + s;
  else full = '+' + code + s.replace(/^0/, '');
  if (!/^\+[1-9]\d{7,14}$/.test(full)) return null;
  /* Cambodian numbers have eight or nine digits after 855 */
  if (/^\+855/.test(full) && !/^\+855[1-9]\d{7,8}$/.test(full)) return null;
  return full;
}

var cfg = (G.DA_CONFIG && G.DA_CONFIG.firebase) || {}, emu = G.DA_CONFIG && G.DA_CONFIG.emulator, configured = !!(cfg.apiKey && cfg.projectId);
var sdkP = null, stateP = null, user = null;

function sdk() {
  if (sdkP) return sdkP;
  sdkP = Promise.all([import(SDK + 'app.js'), import(SDK + 'auth.js'), import(SDK + 'firestore-lite.js')]).then(function (m) {
    var app = m[0].initializeApp(cfg), auth = m[1].getAuth(app), db = m[2].getFirestore(app);
    if (emu) { m[1].connectAuthEmulator(auth, emu.auth, { disableWarnings: true }); m[2].connectFirestoreEmulator(db, emu.host, emu.port); auth.settings.appVerificationDisabledForTesting = true; }
    if (G.KM) auth.languageCode = G.KM.lang;
    return { A: m[1], F: m[2], auth: auth, db: db };
  });
  /* no network: the next request tries again */
  sdkP.catch(function () { sdkP = null; });
  return sdkP;
}

/* cb(user or null) now and whenever that changes. Resolves once it is known who is signed in; rejects when it cannot be known. */
function watch(cb) {
  if (stateP) return stateP;
  stateP = sdk().then(function (s) {
    return new Promise(function (res) { s.A.onAuthStateChanged(s.auth, function (u) { user = u ? { uid: u.uid, phone: u.phoneNumber || '' } : null; cb(user); res(user); }); });
  });
  stateP.catch(function () { stateP = null; });
  return stateP;
}

/* sends the SMS. holder: an empty element for the robot check. Resolves to a function that takes the six digits. */
function sendCode(number, holder) {
  return sdk().then(function (s) {
    var v = new s.A.RecaptchaVerifier(s.auth, holder, { size: 'invisible' }), clear = function () { try { v.clear(); } catch (e) {} };
    return s.A.signInWithPhoneNumber(s.auth, number, v).then(function (r) { clear(); return function (code) { return r.confirm(digits(code)); }; }, function (e) { clear(); throw e; });
  });
}
function signOut() { return sdk().then(function (s) { return s.A.signOut(s.auth); }); }

function shrink(blob) {
  if (blob.size <= MAX_FILE) return Promise.resolve(blob);
  return createImageBitmap(blob).then(function (im) {
    function at(k) {
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.82); }).then(function (b) { if (!b) throw new Error('shrink'); return b.size <= MAX_FILE || k < 0.1 ? b : at(k * 0.8); });
    }
    return at(1);
  });
}

/* the store of the person who is signed in, or null when nobody is */
function open() {
  if (!user) return Promise.resolve(null);
  var uid = user.uid;
  return sdk().then(function (s) {
    var F = s.F, at = function (kind, id) { return F.doc(s.db, 'users', uid, kind, id); };
    return {
      col: {
        doc: function (id) { return { set: function (v) { return F.setDoc(at('entries', id), v); }, update: function (v) { return F.updateDoc(at('entries', id), v); } }; },
        get: function () { return F.getDocs(F.collection(s.db, 'users', uid, 'entries')); }
      },
      files: {
        upload: function (blob) {
          return shrink(blob).then(function (b) { return b.arrayBuffer().then(function (buf) {
            var d = F.doc(F.collection(s.db, 'users', uid, 'files'));
            return F.setDoc(d, { type: b.type || 'image/jpeg', data: F.Bytes.fromUint8Array(new Uint8Array(buf)) }).then(function () { return { id: d.id }; });
          }); });
        },
        get: function (id) { return F.getDoc(at('files', id)).then(function (d) { var v = d.exists() ? d.data() : null; return v && v.data && v.data.toUint8Array ? new Blob([v.data.toUint8Array()], { type: v.type === 'image/png' ? 'image/png' : 'image/jpeg' }) : null; }); },
        'delete': function (id) { return F.deleteDoc(at('files', id)); }
      },
      state: {
        get: function (name) { return F.getDoc(at('state', name)).then(function (d) { return d.exists() ? d.data() : null; }); },
        set: function (name, v) { return F.setDoc(at('state', name), v); }
      }
    };
  });
}

G.ACCOUNT = { configured: configured, COUNTRIES: COUNTRIES, digits: digits, phone: phone, watch: watch, sendCode: sendCode, signOut: signOut, open: open, user: function () { return user; } };
})(typeof window !== 'undefined' ? window : globalThis);
