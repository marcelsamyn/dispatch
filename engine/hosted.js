(async () => {
  'use strict';
  const main = document.querySelector('main');
  main.hidden = true;
  const message = document.getElementById('message');
  message.textContent = 'Opening trip…';
  const id = new URLSearchParams(location.search).get('trip');
  if (!id || !/^[a-f0-9-]{36}$/.test(id)) throw Error('Trip not found.');
  const url = '/api/trips/' + id;
  const tabs = new BroadcastChannel('dispatch-account');
  const leave = () => {
    document.documentElement.hidden = true;
    location.replace('/');
  };
  tabs.onmessage = leave;
  // A restored tab must not resume a previous account's trip.
  window.addEventListener('pagehide', () => { document.documentElement.hidden = true; });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  document.addEventListener('visibilitychange', async () => {
    document.documentElement.hidden = true;
    if (document.hidden) return;
    const access = await fetch(url, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
    if (!access?.ok) return leave();
    if (!document.hidden) document.documentElement.hidden = false;
  });
  const result = await fetch(url, { cache: 'no-store' });
  if (result.status === 401) {
    location.replace('/?trip=' + id);
    return;
  }
  if (!result.ok) throw Error('Trip unavailable.');
  const text = await result.text();
  const { project, data, credits } = JSON.parse(text.slice(text.indexOf('\n') + 1));
  if (project?.version !== 1 || data?.studio !== false || !Array.isArray(credits))
    throw Error('Invalid trip file.');
  window.DispatchData = data;
  window.DispatchProjects = [project];
  const notices = document.createElement('template');
  notices.content.textContent = credits.join('\n');
  document.body.append(notices);
  document.title = project.name;
  /* ENGINE */
  await window.player.ready;
  main.hidden = false;
  message.textContent = 'Ready';
})().catch(() => {
  document.body.replaceChildren();
  const error = document.createElement('p');
  error.textContent = 'This trip could not open. Check your account and the trip file.';
  const link = document.createElement('a');
  link.href = '/';
  link.textContent = 'Back to my trips';
  document.body.append(error, link);
});
