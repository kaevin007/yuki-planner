/* The sign-in card (sign in, create account, email code, two-step code, forgot/reset) and the Account dialog.
   app.js calls YukiAuth.show(message) when nobody is signed in and YukiAuth.account(user, hooks) for settings.
   This file talks to /api/auth/*; after a successful sign-in it asks the app to start: YukiApp.boot(). */
(function () {
'use strict';
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
var root = $('login'), cfg = { google: false, dev: false, turnstile: null }, pend = { email: '', token: '', hint: '' }, cur = 'signin', forms = {}, cool = 0, coolT = 0, deferredInstall = null;
['signin', 'signup', 'verify', 'forgot', 'reset', 'login2'].forEach(function (v) { forms[v] = $('f-' + v); });
var SUB = { signin: 'Sign in to open your calendar.', signup: 'Create an account. Your tasks follow you to every device.', verify: 'Check your email.', forgot: 'Forgot your password?', reset: 'Choose a new password.', login2: 'One more step.' };
var AUTH_ERR = { google_off: 'Google sign-in is not set up on this server.', google_denied: 'Google sign-in was cancelled.', google_state: 'That sign-in link expired. Please try again.', google_failed: 'Google sign-in did not work. Try again, or use your email.' };
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });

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
function digits(input) { input.addEventListener('input', function () { input.value = input.value.replace(/\D/g, '').slice(0, 6); }); }

/* ---- Cloudflare Turnstile ("are you human"), only when the server has it switched on ---- */
var tsLoad = null;
function loadTs() {
  tsLoad = tsLoad || new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = function () { res(window.turnstile); }; s.onerror = rej; document.head.appendChild(s); });
  return tsLoad;
}
function mountTs(form) {
  var box = form.querySelector('[data-ts]'); if (!box || !cfg.turnstile) return;
  box.hidden = false; if (box._w != null) return;
  loadTs().then(function (t) { box._w = t.render(box, { sitekey: cfg.turnstile, theme: 'dark', callback: function (tok) { box.dataset.token = tok; }, 'expired-callback': function () { box.dataset.token = ''; }, 'error-callback': function () { box.dataset.token = ''; } }); })
    .catch(function () { say(form, 'The human check could not load. Check your connection and refresh.'); });
}
function tsToken(form) { var box = form.querySelector('[data-ts]'); return box && cfg.turnstile ? (box.dataset.token || '') : undefined; }
function tsReset(form) { var box = form.querySelector('[data-ts]'); if (box && box._w != null && window.turnstile) { try { window.turnstile.reset(box._w); } catch (e) {} box.dataset.token = ''; } }

function show(v, msg) {
  cur = v; hidePasswords(root);
  Object.keys(forms).forEach(function (k) { forms[k].hidden = k !== v; say(forms[k], ''); });
  var tabs = $('atabs'); tabs.classList.toggle('off', v !== 'signin' && v !== 'signup');
  Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) { b.classList.toggle('on', b.dataset.v === v); });
  $('galt').hidden = !(cfg.google && (v === 'signin' || v === 'signup'));
  $('asub').textContent = SUB[v];
  Array.prototype.forEach.call(root.querySelectorAll('[data-mail]'), function (e) { e.textContent = v === 'login2' ? pend.hint : pend.email; });
  if (v === 'signup' || v === 'forgot') mountTs(forms[v]);
  if (msg) say(forms[v], msg);
  var f = forms[v].querySelector('input:not([type="hidden"]):not([type="checkbox"])'); if (f) setTimeout(function () { f.focus(); }, 40);
}
function enter() { YukiApp.boot(); }

/* ---- cooldown on "send a new code" ---- */
function startCool() {
  cool = 30; clearInterval(coolT);
  function paint() { Array.prototype.forEach.call(root.querySelectorAll('[data-resend]'), function (b) { b.disabled = cool > 0; b.textContent = cool > 0 ? 'Send a new code (' + cool + ')' : 'Send a new code'; }); }
  paint(); coolT = setInterval(function () { cool--; paint(); if (cool <= 0) clearInterval(coolT); }, 1000);
}

/* ---- the forms ---- */
forms.signin.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.signin, who = field(f, 'identifier').value.trim(), pw = field(f, 'password').value;
  if (!who || !pw) return say(f, 'Enter your email or username and your password.');
  busy(f, true); say(f, '');
  post('login', { identifier: who, password: pw }).then(function (r) {
    busy(f, false);
    if (r.ok && r.j.step === '2fa') { field(f, 'password').value = ''; pend.token = r.j.token; pend.hint = r.j.hint || 'your email'; show('login2'); devNote(forms.login2, r.j.devCode); startCool(); field(forms.login2, 'code').value = ''; return; }
    if (r.ok) { field(f, 'password').value = ''; enter(); } else { say(f, r.j.error || 'Could not sign in.'); field(f, 'password').select(); }
  });
});
forms.login2.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.login2, code = field(f, 'code').value.replace(/\D/g, '');
  if (code.length !== 6) return say(f, 'Enter the 6-digit code from the email.');
  busy(f, true); say(f, '');
  post('login2', { token: pend.token, code: code }).then(function (r) { busy(f, false); if (r.ok) enter(); else { say(f, r.j.error || 'That code did not work.'); field(f, 'code').select(); } });
});
forms.signup.addEventListener('submit', function (e) {
  e.preventDefault(); var f = forms.signup, em = field(f, 'email').value.trim().toLowerCase(), nm = field(f, 'username').value.trim().toLowerCase(), pw = field(f, 'password').value, ts = tsToken(f);
  if (!emailOk(em)) return say(f, 'Enter a valid email address.');
  if (!/^[a-z0-9_]{3,20}$/.test(nm)) return say(f, 'Usernames are 3 to 20 characters: letters, numbers and underscores.');
  if (pw.length < 8) return say(f, 'Use at least 8 characters for your password.');
  if (!field(f, 'agree').checked) return say(f, 'Please tick the box to agree to the Terms and Privacy Policy.');
  if (cfg.turnstile && !ts) return say(f, 'Please complete the human check first.');
  busy(f, true); say(f, '');
  post('register', { email: em, username: nm, password: pw, agree: true, ts: ts }).then(function (r) {
    busy(f, false);
    if (!r.ok) { tsReset(f); return say(f, r.j.error || 'Could not create the account.'); }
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
  e.preventDefault(); var f = forms.forgot, em = field(f, 'email').value.trim().toLowerCase(), ts = tsToken(f);
  if (!emailOk(em)) return say(f, 'Enter a valid email address.');
  if (cfg.turnstile && !ts) return say(f, 'Please complete the human check first.');
  busy(f, true); say(f, '');
  post('forgot', { email: em, ts: ts }).then(function (r) {
    busy(f, false);
    if (!r.ok) { tsReset(f); return say(f, r.j.error || 'Could not send the code.'); }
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
    var call = cur === 'reset' ? post('forgot-resend', { email: pend.email }) : cur === 'login2' ? post('login2-resend', { token: pend.token }) : post('resend', { email: pend.email });
    call.then(function (r) { if (r.ok) { say(f, 'A new code is on its way.', true); devNote(f, r.j.devCode); startCool(); } else say(f, r.j.error || 'Could not send a new code.'); });
  });
});
root.addEventListener('click', function (e) {
  var go = e.target.closest('[data-go]'); if (go) { show(go.dataset.go); return; }
  var tab = e.target.closest('#atabs button'); if (tab) { show(tab.dataset.v); }
});
['verify', 'reset', 'login2'].forEach(function (k) { digits(field(forms[k], 'code')); });

/* ---- what the server supports (Google on/off, human check, local test mode) and anything the owner still has to set up ---- */
function setup(list) {
  var el = $('asetup'); if (!list || !list.length) { el.hidden = true; return; }
  el.innerHTML = '<b>This site is not fully set up yet</b><ul>' + list.map(function (p) { return '<li>' + esc(p.text) + '</li>'; }).join('') + '</ul><small>Only the site owner can fix this. Details: open /api/auth/config</small>'; el.hidden = false;
}
fetch('/api/auth/config', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
  cfg = j || cfg; $('galt').hidden = !(cfg.google && (cur === 'signin' || cur === 'signup')); setup(cfg.problems);
  if (cur === 'signup' || cur === 'forgot') mountTs(forms[cur]);
}).catch(function () {});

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
function codeBox() { return '<label>Code<input class="fld code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000"></label><p class="dev" data-dev hidden></p>'; }
function account(u, hooks, note) {
  var d = $('adlg'), hasEm = !!u.email, pw = function (label, name, auto) { return u.hasPassword ? '<label>' + label + pwBox(name, auto || 'current-password') + '</label>' : ''; };
  d.innerHTML = '<div class="dlg-bg" data-a="close"></div><div class="dlg-box card" role="dialog" aria-label="Account">' +
    '<h2>Account</h2>' + (note ? '<p class="ok">' + esc(note) + '</p>' : '') +
    '<div class="acc-id"><b>@' + esc(u.username) + '</b><small>' + (hasEm ? esc(u.email) : 'No email on this account yet') + ' · ' + (u.google ? 'Google' + (u.hasPassword ? ' + password' : '') : 'Password') + '</small></div>' +

    '<form class="acc-sec" id="a-em" novalidate><h3>Email</h3><p class="note">' + (hasEm ? 'We send sign-in and recovery codes to this address. To change it we email a code to the new one.' : 'Add an email so you can reset your password if you forget it.') + '</p>' + pw('Current password', 'password') +
    '<label>' + (hasEm ? 'New email' : 'Email') + '<input class="fld" name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false"></label><p data-err class="err"></p><button class="btn" type="submit">Send code</button></form>' +
    '<form class="acc-sec" id="a-emc" novalidate hidden><h3>Confirm your email</h3><p class="note">Enter the code we sent to <b data-new></b>.</p>' + codeBox() + '<p data-err class="err"></p><div class="row2"><button class="btn primary" type="submit">Confirm</button><button class="lnk" type="button" data-a="emcancel">Cancel</button></div></form>' +

    '<form class="acc-sec" id="a-pw" novalidate><h3>' + (u.hasPassword ? 'Change password' : 'Add a password') + '</h3>' + pw('Current password', 'current') +
    '<label>New password' + pwBox('password', 'new-password', '8 or more characters') + '</label><p data-err class="err"></p><button class="btn" type="submit">' + (u.hasPassword ? 'Change password' : 'Save password') + '</button></form>' +

    '<form class="acc-sec" id="a-tf" novalidate><h3>Two-step sign-in</h3><p class="note">' + (u.twofa ? '<b>On.</b> After your password we email a code to ' + esc(u.email) + ' every time you sign in. (Signing in with Google skips it, since Google has its own checks.)' : '<b>Off.</b> Turn it on and, after your password, we email a code to ' + (hasEm ? esc(u.email) : 'your email') + ' to finish signing in.') + '</p>' +
    (hasEm ? pw('Current password', 'password') + '<p data-err class="err"></p><button class="btn" type="submit">' + (u.twofa ? 'Turn off' : 'Turn on') + '</button>' : '<p class="note">Add an email first.</p>') + '</form>' +
    '<form class="acc-sec" id="a-tfc" novalidate hidden><h3>' + (u.twofa ? 'Turn off two-step sign-in' : 'Turn on two-step sign-in') + '</h3><p class="note">Enter the code we emailed you.</p>' + codeBox() + '<p data-err class="err"></p><div class="row2"><button class="btn primary" type="submit">Confirm</button><button class="lnk" type="button" data-a="tfcancel">Cancel</button></div></form>' +

    '<div class="acc-sec"><h3>Devices</h3><p class="note">Signs you out everywhere, including this device.</p><p data-err class="err" id="a-out-e"></p><button class="btn" type="button" data-a="outall">Sign out of all devices</button></div>' +
    '<div class="acc-sec"><h3>Your data</h3><p class="note">Download everything we store about you (account details, tasks and achievements) as a file.</p><a class="btn" href="/api/auth/export" download>Download my data</a></div>' +
    (deferredInstall ? '<div class="acc-sec"><h3>App</h3><p class="note">Install Yuki Craft on this device like an app.</p><button class="btn" type="button" data-a="install">Install app</button></div>' : '') +
    '<form class="acc-sec danger" id="a-del" novalidate><h3>Delete account</h3><p class="note">This permanently deletes your account and all your tasks. It cannot be undone.</p>' + pw('Password', 'password') +
    '<label>Type DELETE to confirm<input class="fld" name="confirm" autocomplete="off" spellcheck="false"></label><p data-err class="err"></p><button class="btn danger" type="submit">Delete my account</button></form>' +
    '<div class="dfoot"><span class="legal inl"><a href="/privacy.html" target="_blank" rel="noopener">Privacy</a> · <a href="/terms.html" target="_blank" rel="noopener">Terms</a></span><span class="sp"></span><button class="btn" type="button" data-a="close">Close</button></div></div>';
  d.classList.add('on');
  function close() { d.classList.remove('on'); d.innerHTML = ''; document.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  function again(nu, msg) { close(); hooks.changed && hooks.changed(nu); account(nu, hooks, msg); }
  function swap(hideId, showId, on) { $(hideId).hidden = on; $(showId).hidden = !on; }
  document.addEventListener('keydown', onKey, true);
  Array.prototype.forEach.call(d.querySelectorAll('input[name="code"]'), digits);
  d.onclick = function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') close();
    if (a.dataset.a === 'emcancel') swap('a-em', 'a-emc', false);
    if (a.dataset.a === 'tfcancel') swap('a-tf', 'a-tfc', false);
    if (a.dataset.a === 'install' && deferredInstall) { deferredInstall.prompt(); deferredInstall = null; a.disabled = true; }
    if (a.dataset.a === 'outall') post('logout-all').then(function (r) { if (r.ok) { close(); hooks.signedOut('You were signed out of every device.'); } else say($('a-out-e').parentNode, r.j.error || 'Could not do that.'); });
  };
  var newEmail = '';
  $('a-em').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, em = f.elements.email.value.trim().toLowerCase();
    if (!emailOk(em)) return say(f, 'Enter a valid email address.');
    busy(f, true); post('email-start', { email: em, password: f.elements.password ? f.elements.password.value : '' }).then(function (r) {
      busy(f, false); if (!r.ok) return say(f, r.j.error || 'Could not send the code.');
      newEmail = em; $('a-emc').querySelector('[data-new]').textContent = em; devNote($('a-emc'), r.j.devCode); swap('a-em', 'a-emc', true); $('a-emc').elements.code.focus();
    });
  });
  $('a-emc').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, code = f.elements.code.value.replace(/\D/g, ''); if (code.length !== 6) return say(f, 'Enter the 6-digit code from the email.');
    busy(f, true); post('email-confirm', { code: code }).then(function (r) { busy(f, false); if (r.ok) again(r.j.user, 'Your email is now ' + newEmail + '.'); else say(f, r.j.error || 'That code did not work.'); });
  });
  $('a-pw').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, p = f.elements.password.value; if (p.length < 8) return say(f, 'Use at least 8 characters for your password.');
    busy(f, true); post('password', { current: f.elements.current ? f.elements.current.value : '', password: p }).then(function (r) {
      busy(f, false);
      if (r.ok) { f.reset(); hidePasswords(f); say(f, 'Password saved. Your other devices were signed out.', true); u.hasPassword = true; } else say(f, r.j.error || 'Could not change the password.');
    });
  });
  var tf = $('a-tf');
  if (tf) tf.addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target; busy(f, true);
    post('twofa-start', { enable: !u.twofa, password: f.elements.password ? f.elements.password.value : '' }).then(function (r) {
      busy(f, false); if (!r.ok) return say(f, r.j.error || 'Could not send the code.');
      devNote($('a-tfc'), r.j.devCode); swap('a-tf', 'a-tfc', true); $('a-tfc').elements.code.focus();
    });
  });
  $('a-tfc').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, code = f.elements.code.value.replace(/\D/g, ''); if (code.length !== 6) return say(f, 'Enter the 6-digit code from the email.');
    busy(f, true); post('twofa-confirm', { code: code }).then(function (r) { busy(f, false); if (r.ok) again(r.j.user, r.j.user.twofa ? 'Two-step sign-in is on.' : 'Two-step sign-in is off.'); else say(f, r.j.error || 'That code did not work.'); });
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
