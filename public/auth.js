/* The sign-in card (sign in, create account, email code, forgot/reset) and the Account dialog.
   app.js calls YukiAuth.show(message) when nobody is signed in and YukiAuth.account(user, hooks) for settings.
   This file talks to /api/auth/*; after a successful sign-in it asks the app to start: YukiApp.boot(). */
(function () {
'use strict';
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
var root = $('login'), cfg = { google: false, dev: false }, pend = { email: '' }, cur = 'signin', forms = {}, cool = 0, coolT = 0;
['signin', 'signup', 'verify', 'forgot', 'reset'].forEach(function (v) { forms[v] = $('f-' + v); });
var SUB = { signin: 'Sign in to open your calendar.', signup: 'Create an account. Your tasks follow you to every device.', verify: 'Check your email.', forgot: 'Forgot your password?', reset: 'Choose a new password.' };
var AUTH_ERR = { google_off: 'Google sign-in is not set up on this server.', google_denied: 'Google sign-in was cancelled.', google_state: 'That sign-in link expired. Please try again.', google_failed: 'Google sign-in did not work. Try again, or use your email.' };

function post(path, body) {
  return fetch('/api/auth/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-app': '1' }, body: JSON.stringify(body || {}) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
    .catch(function () { return { ok: false, status: 0, j: { error: 'Can’t reach the server right now.' } }; });
}
function say(form, text, good) { var p = form.querySelector('[data-err]'); if (!p) return; p.textContent = text || ''; p.className = good ? 'ok' : 'err'; }
function busy(form, on) { var b = form.querySelector('button[type="submit"]'); if (b) b.disabled = !!on; }
function field(form, name) { return form.elements[name]; }
function emailOk(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
function devNote(form, code) { var d = form.querySelector('[data-dev]'); if (!d) return; if (code) { d.innerHTML = 'Local test mode: no email was sent. Your code is <b>' + esc(code) + '</b>'; d.hidden = false; } else d.hidden = true; }

function show(v, msg) {
  cur = v; hidePasswords(root);
  Object.keys(forms).forEach(function (k) { forms[k].hidden = k !== v; say(forms[k], ''); });
  var tabs = $('atabs'); tabs.classList.toggle('off', v !== 'signin' && v !== 'signup');
  Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) { b.classList.toggle('on', b.dataset.v === v); });
  $('galt').hidden = !(cfg.google && (v === 'signin' || v === 'signup'));
  $('asub').textContent = SUB[v];
  Array.prototype.forEach.call(root.querySelectorAll('[data-mail]'), function (e) { e.textContent = pend.email; });
  if (msg) say(forms[v], msg);
  var f = forms[v].querySelector('input:not([type="hidden"])'); if (f) setTimeout(function () { f.focus(); }, 40);
}
function enter() { YukiApp.boot(); }

/* ---- cooldown on "send a new code" ---- */
function startCool() {
  cool = 30; clearInterval(coolT);
  function paint() { Array.prototype.forEach.call(root.querySelectorAll('[data-resend]'), function (b) { b.disabled = cool > 0; b.textContent = cool > 0 ? 'Send a new code (' + cool + ')' : 'Send a new code'; }); }
  paint(); coolT = setInterval(function () { cool--; paint(); if (cool <= 0) clearInterval(coolT); }, 1000);
}

/* ---- the five forms ---- */
forms.signin.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.signin, who = field(f, 'identifier').value.trim(), pw = field(f, 'password').value;
  if (!who || !pw) return say(f, 'Enter your email or username and your password.');
  busy(f, true); say(f, '');
  post('login', { identifier: who, password: pw }).then(function (r) { busy(f, false); if (r.ok) { field(f, 'password').value = ''; enter(); } else { say(f, r.j.error || 'Could not sign in.'); field(f, 'password').select(); } });
});
forms.signup.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.signup, em = field(f, 'email').value.trim().toLowerCase(), nm = field(f, 'username').value.trim().toLowerCase(), pw = field(f, 'password').value;
  if (!emailOk(em)) return say(f, 'Enter a valid email address.');
  if (!/^[a-z0-9_]{3,20}$/.test(nm)) return say(f, 'Usernames are 3 to 20 characters: letters, numbers and underscores.');
  if (pw.length < 8) return say(f, 'Use at least 8 characters for your password.');
  busy(f, true); say(f, '');
  post('register', { email: em, username: nm, password: pw }).then(function (r) {
    busy(f, false);
    if (!r.ok) return say(f, r.j.error || 'Could not create the account.');
    pend.email = em; show('verify'); devNote(forms.verify, r.j.devCode); startCool(); field(forms.verify, 'code').value = '';
  });
});
forms.verify.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.verify, code = field(f, 'code').value.replace(/\D/g, '');
  if (code.length !== 6) return say(f, 'Enter the 6-digit code from the email.');
  busy(f, true); say(f, '');
  post('verify', { email: pend.email, code: code }).then(function (r) { busy(f, false); if (r.ok) enter(); else { say(f, r.j.error || 'That code did not work.'); field(f, 'code').select(); } });
});
forms.forgot.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.forgot, em = field(f, 'email').value.trim().toLowerCase();
  if (!emailOk(em)) return say(f, 'Enter a valid email address.');
  busy(f, true); say(f, '');
  post('forgot', { email: em }).then(function (r) {
    busy(f, false);
    if (!r.ok) return say(f, r.j.error || 'Could not send the code.');
    pend.email = em; show('reset'); devNote(forms.reset, r.j.devCode); startCool(); field(forms.reset, 'code').value = '';
  });
});
forms.reset.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.reset, code = field(f, 'code').value.replace(/\D/g, ''), pw = field(f, 'password').value;
  if (code.length !== 6) return say(f, 'Enter the 6-digit code from the email.');
  if (pw.length < 8) return say(f, 'Use at least 8 characters for your password.');
  busy(f, true); say(f, '');
  post('reset', { email: pend.email, code: code, password: pw }).then(function (r) { busy(f, false); if (r.ok) { field(f, 'password').value = ''; enter(); } else say(f, r.j.error || 'Could not reset the password.'); });
});
Array.prototype.forEach.call(root.querySelectorAll('[data-resend]'), function (b) {
  b.addEventListener('click', function () {
    var f = forms[cur]; if (cool > 0) return;
    post(cur === 'reset' ? 'forgot' : 'resend', { email: pend.email }).then(function (r) { if (r.ok) { say(f, 'A new code is on its way.', true); devNote(f, r.j.devCode); startCool(); } else say(f, r.j.error || 'Could not send a new code.'); });
  });
});
root.addEventListener('click', function (e) {
  var go = e.target.closest('[data-go]'); if (go) { show(go.dataset.go); return; }
  var tab = e.target.closest('#atabs button'); if (tab) { show(tab.dataset.v); return; }
});
field(forms.verify, 'code').addEventListener('input', function (e) { var v = e.target.value.replace(/\D/g, '').slice(0, 6); e.target.value = v; });
field(forms.reset, 'code').addEventListener('input', function (e) { var v = e.target.value.replace(/\D/g, '').slice(0, 6); e.target.value = v; });

/* ---- what the server supports (Google on/off, local test mode) and anything the owner still has to set up ---- */
function setup(list) {
  var el = $('asetup'); if (!list || !list.length) { el.hidden = true; return; }
  el.innerHTML = '<b>This site is not fully set up yet</b><ul>' + list.map(function (p) { return '<li>' + esc(p.text) + '</li>'; }).join('') + '</ul><small>Only the site owner can fix this. Details: open /api/auth/config</small>'; el.hidden = false;
}
fetch('/api/auth/config', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) { cfg = j || cfg; $('galt').hidden = !(cfg.google && (cur === 'signin' || cur === 'signup')); setup(cfg.problems); }).catch(function () {});

/* ---- show / hide for every password box in the app (sign-in screens and the Account dialog) ---- */
function pwBox(name, auto, placeholder) {
  return '<span class="pw"><input class="fld" name="' + name + '" type="password" autocomplete="' + auto + '"' + (placeholder ? ' placeholder="' + placeholder + '"' : '') + '><button type="button" class="eye" data-eye aria-label="Show password">Show</button></span>';
}
document.addEventListener('click', function (e) {
  var eye = e.target.closest('[data-eye]'); if (!eye) return;
  var i = eye.parentNode.querySelector('input'); if (!i) return;
  var show = i.type === 'password'; i.type = show ? 'text' : 'password'; eye.textContent = show ? 'Hide' : 'Show'; eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); i.focus();
});
function hidePasswords(scope) {   // never leave a password showing when you move to another screen
  Array.prototype.forEach.call((scope || document).querySelectorAll('[data-eye]'), function (eye) { var i = eye.parentNode.querySelector('input'); if (i && i.type !== 'password') { i.type = 'password'; eye.textContent = 'Show'; eye.setAttribute('aria-label', 'Show password'); } });
}

/* ---- Account dialog ---- */
function account(u, hooks) {
  var d = $('adlg'), pwFields = u.hasPassword
    ? '<label>Current password' + pwBox('current', 'current-password') + '</label>' : '';
  d.innerHTML = '<div class="dlg-bg" data-a="close"></div><div class="dlg-box card" role="dialog" aria-label="Account">' +
    '<h2>Account</h2><div class="acc-id"><b>@' + esc(u.username) + '</b><small>' + (u.email ? esc(u.email) : 'No email on this account yet') + ' · ' + (u.google ? 'Google' + (u.hasPassword ? ' + password' : '') : 'Password') + '</small></div>' +
    '<form class="acc-sec" id="a-pw" novalidate><h3>' + (u.hasPassword ? 'Change password' : 'Add a password') + '</h3>' + pwFields +
    '<label>New password' + pwBox('password', 'new-password', '8 or more characters') + '</label><p data-err class="err"></p><button class="btn" type="submit">' + (u.hasPassword ? 'Change password' : 'Save password') + '</button></form>' +
    '<div class="acc-sec"><h3>Devices</h3><p class="note">Signs you out everywhere, including this device.</p><p data-err class="err" id="a-out-e"></p><button class="btn" type="button" data-a="outall">Sign out of all devices</button></div>' +
    '<form class="acc-sec danger" id="a-del" novalidate><h3>Delete account</h3><p class="note">This permanently deletes your account and all your tasks. It cannot be undone.</p>' +
    (u.hasPassword ? '<label>Password' + pwBox('password', 'current-password') + '</label>' : '') +
    '<label>Type DELETE to confirm<input class="fld" name="confirm" autocomplete="off" spellcheck="false"></label><p data-err class="err"></p><button class="btn danger" type="submit">Delete my account</button></form>' +
    '<div class="dfoot"><span class="sp"></span><button class="btn" type="button" data-a="close">Close</button></div></div>';
  d.classList.add('on');
  function close() { d.classList.remove('on'); d.innerHTML = ''; document.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  document.addEventListener('keydown', onKey, true);
  d.onclick = function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') close();
    if (a.dataset.a === 'outall') post('logout-all').then(function (r) { if (r.ok) { close(); hooks.signedOut('You were signed out of every device.'); } else say($('a-out-e').parentNode, r.j.error || 'Could not do that.'); });
  };
  $('a-pw').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, pw = f.elements.password.value; if (pw.length < 8) return say(f, 'Use at least 8 characters for your password.');
    busy(f, true); post('password', { current: f.elements.current ? f.elements.current.value : '', password: pw }).then(function (r) {
      busy(f, false);
      if (r.ok) { f.reset(); say(f, 'Password saved. Your other devices were signed out.', true); u.hasPassword = true; } else say(f, r.j.error || 'Could not change the password.');
    });
  });
  $('a-del').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target; busy(f, true);
    post('delete', { confirm: f.elements.confirm.value, password: f.elements.password ? f.elements.password.value : '' }).then(function (r) {
      busy(f, false); if (r.ok) { close(); hooks.signedOut('Your account was deleted.', true); } else say(f, r.j.error || 'Could not delete the account.');
    });
  });
}

/* ---- came back from Google with a problem? ---- */
var qs = new URLSearchParams(location.search), why = qs.get('auth_error');
if (why) { try { history.replaceState(null, '', location.pathname); } catch (e) {} }

window.YukiAuth = { show: function (msg) { show('signin', msg || (why && AUTH_ERR[why]) || ''); why = null; }, account: account, post: post };
})();
