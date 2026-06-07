const input = document.getElementById('domain');
const addBtn = document.getElementById('add');
const list = document.getElementById('list');
const empty = document.getElementById('empty');
const count = document.getElementById('count');

// Turn whatever the user types into a bare domain.
function normalize(raw) {
  let d = (raw || '').trim().toLowerCase();
  if (!d) return '';
  d = d.replace(/^https?:\/\//, '');   // drop scheme
  d = d.split('/')[0];                  // drop path
  d = d.split('?')[0];                  // drop query
  d = d.split(':')[0];                  // drop port
  d = d.replace(/^www\./, '');          // drop leading www.
  return d;
}

async function getDomains() {
  const { domains = [] } = await chrome.storage.local.get('domains');
  return domains;
}

// Rebuild the full native rule set from the stored list. The browser's
// network engine does the actual blocking — no JS runs per request.
async function syncRules(domains) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map(r => r.id);
  const addRules = domains.map((d, i) => ({
    id: i + 1,
    priority: 1,
    action: { type: 'block' },
    condition: {
      urlFilter: `||${d}^`,        // matches the domain + all subdomains
      resourceTypes: ['main_frame'] // only block navigating to the site
    }
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
}

async function saveDomains(domains) {
  await chrome.storage.local.set({ domains });
  await syncRules(domains);
}

function render(domains) {
  list.innerHTML = '';
  empty.style.display = domains.length ? 'none' : 'block';
  count.textContent = domains.length ? `${domains.length} blocked` : '';
  for (const d of domains) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = d;
    const btn = document.createElement('button');
    btn.className = 'remove';
    btn.textContent = '\u00d7';
    btn.title = `Unblock ${d}`;
    btn.addEventListener('click', async () => {
      const next = (await getDomains()).filter(x => x !== d);
      await saveDomains(next);
      render(next);
    });
    li.append(span, btn);
    list.appendChild(li);
  }
}

async function add() {
  const d = normalize(input.value);
  if (!d) return;
  const domains = await getDomains();
  if (!domains.includes(d)) {
    domains.push(d);
    domains.sort();
    await saveDomains(domains);
    render(domains);
  }
  input.value = '';
  input.focus();
}

addBtn.addEventListener('click', add);
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

(async () => {
  const domains = await getDomains();
  await syncRules(domains); // re-sync on open in case rules and storage drifted
  render(domains);
})();
