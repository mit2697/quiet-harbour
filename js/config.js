// =====================================================================
// SITE SETTINGS: the only file you need for simple changes.
// Everything here is public. Never put a key starting with "sb_secret_",
// a "service_role" key or any password in this file.
// =====================================================================
window.SITE = {
  // Change the site name here. It updates on every page.
  name: 'Quiet Harbour',

  // Shown in the privacy policy and terms. Add your separate Gmail here.
  contactEmail: 'quietharbour.client@gmail.com',

  // Where the "Quick exit" button goes.
  exitUrl: 'https://www.google.com/search?q=weather',

  // Helplines (empty for now). Example of one line:
  // { name: 'Helpline name', number: '12345', note: 'Open 24 hours' },
  helplines: [],

  // Change this date when you change the privacy policy or terms.
  termsVersion: '2026-12-28',

  // Your Supabase project. These two values are meant to be public.
  supabaseUrl: 'https://gvstoqmdbnyfondwzbgy.supabase.co',
  supabaseKey: 'sb_publishable_Ibs8TDIl3ESwMCBMfE5-hg_AB4915sE'
};
