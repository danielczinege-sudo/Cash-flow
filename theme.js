/* Cash Flow appearance only. No account data or payment information is changed. */
(() => {
  const PREFIX = 'cashflow-appearance-v1:';
  const VALID = new Set(['light', 'dark', 'auto']);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const read = key => { try { return localStorage.getItem(PREFIX + key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(PREFIX + key, value); } catch {} };
  let key = new URLSearchParams(location.search).get('mode') === 'personal' ? 'local' : 'guest';
  let choice = read(key === 'local' ? key : 'last') || 'light';
  const apply = () => {
    const dark = choice === 'dark' || (choice === 'auto' && media.matches);
    document.documentElement.dataset.cfTheme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#19191a' : '#f5e8d6');
    document.querySelectorAll('input[name="cf-appearance"]').forEach(r => { r.checked = r.value === choice; });
  };
  function select(value) {
    if (!VALID.has(value)) return;
    choice = value; write(key, choice);
    if (key !== 'local') write('last', choice);
    apply();
  }
  function setAccount(uid) {
    key = uid ? 'account:' + uid : 'guest';
    choice = read(key) || (uid ? 'light' : (read('last') || 'light'));
    if (!VALID.has(choice)) choice = 'light';
    if (uid) write('last', choice);
    apply();
  }
  function settings() {
    const section = document.createElement('section');
    section.className = 'card appearanceSettings';
    const title = document.createElement('h2'); title.textContent = 'Vzhľad aplikácie';
    section.append(title);
    const field = document.createElement('fieldset');
    field.setAttribute('aria-label', 'Farebný režim');
    for (const [value, name, description] of [
      ['light', 'Karamel – svetlý', 'Krémová a kožená hnedá'],
      ['dark', 'Grafit a meď – tmavý', 'Grafitová s medenými detailmi'],
      ['auto', 'Automatický', 'Podľa vzhľadu telefónu']
    ]) {
      const label = document.createElement('label'); label.className = 'appearanceOption';
      const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'cf-appearance';
      radio.value = value; radio.checked = value === choice;
      radio.addEventListener('change', () => { if (radio.checked) select(value); });
      const swatch = document.createElement('span'); swatch.className = 'appearanceSwatch ' + value; swatch.setAttribute('aria-hidden', 'true');
      const detail = document.createElement('span'); detail.className = 'appearanceDetail';
      const strong = document.createElement('strong'); strong.textContent = name;
      const small = document.createElement('small'); small.textContent = description;
      detail.append(strong, small); label.append(radio, swatch, detail); field.append(label);
    }
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = key === 'local' ? 'Výber sa zapamätá v tomto zariadení.' : 'Výber sa zapamätá pre tvoj účet v tomto zariadení.';
    section.append(field, note); return section;
  }
  if (!VALID.has(choice)) choice = 'light';
  window.CashFlowAppearance = {settings, setAccount, select, get choice() { return choice; }};
  if (media.addEventListener) media.addEventListener('change', apply);
  else media.addListener(apply);
  window.addEventListener('storage', e => { if (e.key === PREFIX + key) { choice = VALID.has(e.newValue) ? e.newValue : 'light'; apply(); } });
  apply();
  document.addEventListener('DOMContentLoaded', () => {
    const target = document.getElementById('localAppearanceSettings');
    if (target) target.replaceWith(settings());
    apply();
  });
})();
