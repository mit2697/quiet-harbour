(function () {
  'use strict';
  const { db, say, busy } = window.App;
  const $ = function (id) { return document.getElementById(id); };
  const notice = $('notice');

  async function logOut(where) {
    await db.auth.signOut({ scope: 'local' });
    window.location.replace(where || 'index.html');
  }

  function showOnly(id) {
    $('loading').hidden = true;
    $(id).hidden = false;
    $('logout').hidden = false;
  }

  async function start() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { window.location.replace('login.html'); return; }

    const admin = await db.rpc('am_i_admin');
    if (admin.error) {
      $('loading').hidden = true;
      $('logout').hidden = false;
      say(notice, 'Your account could not be loaded. Check your internet and reload the page.', 'error');
      return;
    }
    if (admin.data) { showOnly('advisor'); return; }

    const [client, sessions] = await Promise.all([
      db.from('clients').select('nickname, improvement_consent, blocked_at').eq('id', session.user.id).maybeSingle(),
      db.rpc('my_sessions')
    ]);
    if (client.error || sessions.error) {
      $('loading').hidden = true;
      $('logout').hidden = false;
      say(notice, 'Your account could not be loaded. Check your internet and reload the page.', 'error');
      return;
    }
    if (!client.data) { showOnly('incomplete'); return; }

    if (client.data.blocked_at) {
      $('booking-area').hidden = true;
      say(notice, 'This account is closed for booking and chat. You can still delete it below.', 'error');
    } else {
      const s = sessions.data[0];
      $('remaining').textContent = s.remaining;
      $('total').textContent = s.total;
      $('meter').max = s.total;
      $('meter').value = s.remaining;
    }
    $('hello').textContent = 'Hello, ' + client.data.nickname;
    $('improve').checked = client.data.improvement_consent;
    showOnly('client');
  }

  $('logout').addEventListener('click', function () { logOut(); });

  $('improve').addEventListener('change', async function () {
    const box = this;
    box.disabled = true;
    const { error } = await db.rpc('set_improvement_consent', { p_value: box.checked });
    box.disabled = false;
    if (error) {
      box.checked = !box.checked;
      $('improve-status').textContent = 'Not saved. Try again.';
      return;
    }
    $('improve-status').textContent = 'Saved';
  });

  const dialog = $('delete-dialog');
  $('delete-open').addEventListener('click', function () { dialog.showModal(); });
  $('delete-cancel').addEventListener('click', function () { dialog.close(); });
  $('delete-confirm').addEventListener('click', async function () {
    busy(this, true, 'Deleting');
    const { error } = await db.rpc('delete_my_account');
    if (error) {
      busy(this, false);
      dialog.close();
      say(notice, 'Your account was not deleted. Try again in a moment.', 'error');
      return;
    }
    await logOut('login.html?deleted');
  });

  start();
})();
