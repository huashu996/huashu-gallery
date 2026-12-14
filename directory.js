import { lang, label, countText } from './text.js';
import { icon } from './icons.js';

// New countries can provide a local two-letter flag code in the manifest.
const flags = new Map([
  ['China', 'cn'], ['Australia', 'au'], ['Austria', 'at'], ['Canada', 'ca'], ['Japan', 'jp']
]);
function flag(country) {
  const code = typeof country.flag === 'string' && /^[a-z]{2}$/.test(country.flag)
    ? country.flag : flags.get(country.en);
  if (code) return `<img class="flag" src="flags/${code}.svg" alt="">`;
  return `<svg class="flag" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/>
  </svg>`;
}

function byCountry(cities) {
  const groups = new Map();
  for (const city of cities) {
    const key = city.country.en;
    if (!groups.has(key)) groups.set(key, {country:city.country, cities:[]});
    groups.get(key).cities.push(city);
  }
  // Sort the directory alone. The globe and film keep their manifest order.
  const {compare} = new Intl.Collator('en', {sensitivity:'base'});
  for (const group of groups.values()) {
    group.cities.sort((a, b) => compare(a.name.en, b.name.en));
  }
  return [...groups.values()].sort(({country:a}, {country:b}) =>
    Number(b.en === 'China') - Number(a.en === 'China') || compare(a.en, b.en));
}

function setExpanded(group, expanded) {
  group.button.setAttribute('aria-expanded', String(expanded));
  // Remove links from focus and hit testing as soon as closing starts.
  group.panel.toggleAttribute('inert', !expanded);
}

export function buildDirectory(cities, goCity) {
  const directory = document.querySelector('#cities');
  const groups = byCountry(cities);
  let open = groups[0];
  document.querySelector('#total').textContent = String(cities.length).padStart(2, '0');

  groups.forEach((group, index) => {
    const section = document.createElement('div');
    section.className = 'country';
    section.innerHTML = `<h2>
      <button type="button" id="country-${index}" aria-controls="country-cities-${index}">
        ${flag(group.country)}<span class="country-name"></span>
        <span class="city-count">${group.cities.length}</span>${icon('chevRight')}
      </button>
    </h2>
    <div id="country-cities-${index}" class="city-panel" role="group" aria-labelledby="country-${index}">
      <div></div>
    </div>`;

    const button = group.button = section.querySelector('button');
    const panel = group.panel = section.querySelector('.city-panel');
    button.dataset.country = group.country.en;
    setExpanded(group, group === open);
    button.onclick = () => {
      if (open?.panel.contains(document.activeElement)) button.focus({preventScroll:true});
      if (open) setExpanded(open, false);
      open = open === group ? null : group;
      if (open) setExpanded(open, true);
    };
    button.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const n = groups.length;
      const target = {Home:0, End:n-1, ArrowUp:(index+n-1)%n, ArrowDown:(index+1)%n};
      if (!Object.hasOwn(target, event.key)) return;
      event.preventDefault();
      groups[target[event.key]].button.focus();
    };

    group.links = group.cities.map(city => {
      const link = document.createElement('a');
      link.dataset.id = city.id;
      link.href = '#city/' + city.id;
      link.innerHTML = `<strong></strong>
        <span class="count">${icon('image')}${city.photos.length}</span>${icon('chevRight')}`;
      link.onclick = event => {
        if (panel.hasAttribute('inert')) return event.preventDefault();
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        goCity(city.id);
      };
      panel.firstElementChild.append(link);
      return link;
    });
    directory.append(section);
  });

  // Keep the actual link nodes and open panel when switching languages.
  function refresh() {
    for (const {country, cities, button, links} of groups) {
      const n = cities.length;
      const total = lang === 'zh' ? n + ' 座城市' : n + (n === 1 ? ' city' : ' cities');
      button.querySelector('.country-name').textContent = country[lang];
      label(button, country[lang] + ' · ' + total);
      cities.forEach((city, i) => {
        links[i].querySelector('strong').textContent = city.name[lang];
        label(links[i], [city.name[lang], country[lang], countText(city.photos.length)].join(' · '));
      });
    }
  }
  return refresh;
}
