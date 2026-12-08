$('#lf').onsubmit = run(async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f)), setup = f.dataset.setup === '1';
  if (setup && d.password !== d.password2) throw new Error('Kata sandi tidak sama');
  await api(setup ? '/api/setup' : '/api/login', 'POST', { user: d.user, password: d.password, code: d.code }, { noredirect: 1 });
  location.href = f.dataset.next || '/';
});
