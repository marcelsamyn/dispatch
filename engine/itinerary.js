// The travel clock is independent of the film. Keep local times as written, even abroad.
function showItinerary(root, project) {
  'use strict';
  const { name, itinerary, sampleItinerary } = project;
  function add(parent, tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    parent.append(node);
    return node;
  }

  const modal = root instanceof HTMLDialogElement;
  // Reload at the current connection even if the browser saved yesterday's scroll position.
  if (!modal) history.scrollRestoration = 'manual';
  root.replaceChildren();
  const bar = add(root, 'div', '', 'planBar');
  const top = add(bar, 'div', '', 'planTop');
  add(top, 'h1', name);
  if (modal) {
    const close = add(top, 'button', 'Close ×');
    close.onclick = () => root.close();
    close.focus();
  }
  add(bar, 'p', sampleItinerary ? 'Example only · Local times' : 'Planned local times · Check departures');
  const days = add(bar, 'div', '', 'days');
  const jump = add(days, 'button', '', 'jump');
  const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const clock = value => value.slice(11, 16);
  const day = value => date.format(new Date(value.slice(0, 10)));
  const dates = new Set();
  const rows = itinerary.map(step => {
    const key = step.localTime.slice(0, 10);
    if (!dates.has(key)) {
      const heading = add(root, 'h2', day(step.localTime) + ' ' + key.slice(0, 4));
      dates.add(key);
      add(days, 'button', day(step.localTime)).onclick = () => heading.scrollIntoView();
    }
    const row = add(root, 'article');
    const stamp = add(row, 'div', clock(step.localTime), 'stamp');
    if (step.tripType) {
      const overnight = step.until.slice(0, 10) !== key;
      add(stamp, 'span', clock(step.until) + (overnight ? ' ' + day(step.until) : ''));
    }
    const content = add(row, 'div');
    const status = add(content, 'div', '', 'marker');
    add(content, 'h3', step.title);
    add(content, 'p', step.description);
    if (step.alternative) {
      const options = add(content, 'details');
      add(options, 'summary', 'Alternatives');
      add(options, 'p', step.alternative);
    }
    if (step.url) {
      const link = add(content, 'a', step.url.split('/')[2].replace(/^www\./, '') + ' ↗');
      link.href = step.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    return { row, status };
  });

  let selected;
  function refresh() {
    const now = Date.now();
    const next = itinerary.findIndex(s => Date.parse(s.localTime) > now);
    // Keep the last connection in reach if a delay leaves a gap in the plan.
    const last = next < 0 ? rows.length - 1 : next - 1;
    const active = now < Date.parse(itinerary[last]?.until) ? last : -1;
    const target = Math.max(0, last);
    if (selected === active + '/' + next) return;
    selected = active + '/' + next;
    rows.forEach(({ row, status }, i) => {
      const label = i === active ? 'Now' : i === next ? 'Next' : i === last ? 'Last' : '';
      status.textContent = label && label + ' · ' + day(itinerary[i].localTime);
      row.classList.toggle('current', i === active);
    });
    jump.textContent = active >= 0 ? 'Now' : last < 0 ? 'Next' : 'Last';
    jump.onclick = () => rows[target].row.scrollIntoView();
    return target;
  }

  const size = () => root.style.setProperty('--bar-height', bar.offsetHeight + 'px');
  const observer = new ResizeObserver(size);
  observer.observe(bar);
  size();
  root.scrollTop = 0;
  let timer;
  if (modal) root.onclose = () => {
    observer.disconnect();
    clearInterval(timer);
  };
  if (!sampleItinerary) {
    const target = refresh();
    if (target > 0) rows[target].row.scrollIntoView();
    timer = setInterval(refresh, 1000);
  } else jump.hidden = true;
}
