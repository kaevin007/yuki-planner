// Fills in the contact address on the Privacy and Terms pages (set CONTACT_EMAIL on the server).
fetch('/api/auth/config').then(function (r) { return r.json(); }).then(function (j) {
  Array.prototype.forEach.call(document.querySelectorAll('[data-contact]'), function (e) {
    if (j.contact) { var a = document.createElement('a'); a.href = 'mailto:' + j.contact; a.textContent = j.contact; e.textContent = ''; e.appendChild(a); }
  });
}).catch(function () {});
