/* worker.js: runs JOBS off the page's thread. */
importScripts('core.js');
self.onmessage = function (e) {
  var m = e.data, r;
  if (m.op === 'ping') { self.postMessage({ id: m.id, out: true }); return; }
  try { r = self.JOBS[m.op](m); } catch (err) { self.postMessage({ id: m.id, err: String((err && err.message) || err) }); return; }
  self.postMessage({ id: m.id, out: r.out }, r.tr || []);
};
