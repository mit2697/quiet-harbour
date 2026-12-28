// The advisor's page: available times and booked sessions.
// The database checks every action, so opening this page as a client
// shows nothing and can change nothing.
(function () {
  'use strict';
  const { db, say, busy, explain, when, make } = window.App;
  const $ = function (id) { return document.getElementById(id); };
  const notice = $('notice');
  let slots = [];
  let bookings = [];
  let day = when.key(new Date());
  let toCancel = null;

  function dayStart(key) { const p = key.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }

  async function start() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { window.location.replace('login.html'); return; }
    const admin = await db.rpc('am_i_admin');
    if (admin.error) {
      $('loading').hidden = true;
      say(notice, 'Your schedule could not be loaded. Check your internet and reload the page.', 'error');
      return;
    }
    if (!admin.data) { window.location.replace('account.html'); return; }
    $('zone').textContent = 'Times are in ' + when.zoneName() + '. Clients see them in their own time zone.';
    if (await refresh()) $('schedule').hidden = false;
    $('loading').hidden = true;
  }

  async function refresh() {
    const today = dayStart(when.key(new Date())).toISOString();
    const [a, b] = await Promise.all([
      db.from('slots').select('id, starts_at').gte('starts_at', today).order('starts_at'),
      db.from('bookings').select('id, slot_id, starts_at, ends_at, clients(nickname)')
        .eq('status', 'confirmed').gte('starts_at', today).order('starts_at')
    ]);
    if (a.error || b.error) {
      say(notice, 'Your schedule could not be loaded. Check your internet and reload the page.', 'error');
      return false;
    }
    slots = a.data;
    bookings = b.data;
    drawBookings();
    drawDay();
    drawDays();
    db.rpc('admin_clients').then(function (r) {
      if (r.error) return;
      const n = r.data.reduce(function (sum, c) { return sum + c.unread_messages; }, 0);
      $('unread').textContent = n + ' new';
      $('unread').hidden = !n;
    });
    return true;
  }

  function drawBookings() {
    const now = Date.now();
    const next = bookings.filter(function (b) { return new Date(b.ends_at) > now; });
    $('bookings').replaceChildren.apply($('bookings'), next.map(function (b) {
      const li = make('li');
      const text = make('div');
      text.append(make('strong', '', b.clients.nickname),
        make('span', '', when.day(b.starts_at) + ', ' + when.range(b.starts_at, b.ends_at)));
      li.append(text);
      if (new Date(b.starts_at) > now) {
        const button = make('button', 'button plain', 'Cancel session');
        button.type = 'button';
        button.setAttribute('aria-label', 'Cancel session with ' + b.clients.nickname + ' on ' + when.day(b.starts_at));
        button.addEventListener('click', function () {
          toCancel = b;
          $('cancel-text').textContent = b.clients.nickname + ', ' + when.day(b.starts_at) + ', '
            + when.range(b.starts_at, b.ends_at) + '. She gets her free session back, and this time is removed from your available times.';
          $('cancel-dialog').showModal();
        });
        li.append(button);
      } else {
        li.append(make('span', 'tag', 'Happening now'));
      }
      return li;
    }));
    $('no-bookings').hidden = next.length > 0;
  }

  function drawDay() {
    $('day').value = day;
    $('day').min = when.key(new Date());
    $('day-back').disabled = day <= when.key(new Date());
    $('day-title').textContent = when.day(dayStart(day));
    const base = dayStart(day);
    const parts = [['Morning', 6, 12], ['Afternoon', 12, 17], ['Evening', 17, 24], ['Night', 0, 6]];
    $('grid').replaceChildren.apply($('grid'), parts.map(function (p) {
      const box = make('div', 'block');
      const row = make('div', 'chips');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', p[0]);
      for (let half = p[1] * 2; half < p[2] * 2; half++) {
        row.append(timeButton(new Date(base.getFullYear(), base.getMonth(), base.getDate(), Math.floor(half / 2), (half % 2) * 30)));
      }
      box.append(make('p', '', p[0] === 'Night' ? 'Night (after midnight, start of this day)' : p[0]), row);
      return box;
    }));
  }

  function timeButton(start) {
    const slot = slots.find(function (s) { return +new Date(s.starts_at) === +start; });
    const booking = bookings.find(function (b) { return +new Date(b.starts_at) === +start; });
    const button = make('button', 'chip', when.time(start));
    button.type = 'button';
    button.dataset.start = +start;
    button.setAttribute('aria-pressed', String(!!slot && !booking));
    if (booking) {
      button.className = 'chip booked';
      button.disabled = true;
      button.append(make('small', '', booking.clients.nickname));
      return button;
    }
    if (+start <= Date.now()) { button.disabled = true; button.setAttribute('aria-pressed', 'false'); return button; }
    button.addEventListener('click', async function () {
      button.disabled = true;
      $('saved').textContent = 'Saving';
      const { error } = slot
        ? await db.from('slots').delete().eq('id', slot.id)
        : await db.from('slots').insert({ starts_at: start.toISOString() });
      if (!(await refresh())) { $('saved').textContent = ''; return; }
      $('saved').textContent = !error ? when.time(start) + (slot ? ' removed' : ' added')
        : error.code === '23P01' ? 'This time overlaps another time you already added.'
        : error.code === 'P0001' ? 'A client just booked this time. Cancel the session first if you are not free.'
        : explain(error);
      const again = $('grid').querySelector('[data-start="' + (+start) + '"]');
      if (again) again.focus();
    });
    return button;
  }

  function drawDays() {
    const now = Date.now();
    const count = {};
    slots.forEach(function (s) {
      if (new Date(s.starts_at) <= now) return;
      const k = when.key(s.starts_at);
      count[k] = count[k] || { open: 0, booked: 0 };
      const taken = bookings.some(function (b) { return b.slot_id === s.id; });
      count[k][taken ? 'booked' : 'open']++;
    });
    const keys = Object.keys(count).sort();
    $('open-days').replaceChildren.apply($('open-days'), keys.map(function (k) {
      const c = count[k];
      const button = make('button', 'chip', when.shortDay(dayStart(k)) + ': ' + c.open + ' open'
        + (c.booked ? ', ' + c.booked + ' booked' : ''));
      button.type = 'button';
      button.addEventListener('click', function () { goTo(k); $('day-title').scrollIntoView({ block: 'center' }); });
      return button;
    }));
    $('no-days').hidden = keys.length > 0;
  }

  function goTo(key) {
    if (!key || key < when.key(new Date())) key = when.key(new Date());
    day = key;
    $('saved').textContent = '';
    drawDay();
  }
  function move(n) { const d = dayStart(day); d.setDate(d.getDate() + n); goTo(when.key(d)); }
  $('day').addEventListener('change', function () { goTo(this.value); });
  $('day-back').addEventListener('click', function () { move(-1); });
  $('day-next').addEventListener('click', function () { move(1); });

  $('cancel-keep').addEventListener('click', function () { $('cancel-dialog').close(); });
  $('cancel-confirm').addEventListener('click', async function () {
    busy(this, true, 'Cancelling');
    const { error } = await db.rpc('cancel_booking', { p_booking_id: toCancel.id });
    // Remove the time too, so nobody else books it while you are not free.
    let left = null;
    if (!error && toCancel.slot_id) left = (await db.from('slots').delete().eq('id', toCancel.slot_id)).error;
    busy(this, false);
    $('cancel-dialog').close();
    await refresh();
    if (error) say(notice, explain(error), 'error');
    else if (left) say(notice, 'Session cancelled, but the time is still open. Remove it below if you are not free.', 'error');
    else say(notice, 'Session cancelled and the time removed.', 'good');
    notice.scrollIntoView({ block: 'center' });
  });

  $('logout').addEventListener('click', async function () {
    await db.auth.signOut({ scope: 'local' });
    window.location.replace('index.html');
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !$('schedule').hidden) refresh();
  });

  start();
})();
