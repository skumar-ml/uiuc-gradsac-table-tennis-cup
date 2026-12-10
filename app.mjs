import { build, update } from './bracket.mjs';
import { initialState } from './roster.mjs';
import { firebaseConfig } from './firebase-config.mjs';

const $ = id => document.getElementById(id);
const themeToggle = $('theme-toggle');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const syncThemeToggle = () => {
  const dark = (document.documentElement.dataset.theme ?? (systemTheme.matches ? 'dark' : 'light')) === 'dark';
  themeToggle.setAttribute('aria-pressed', String(dark));
};
themeToggle.addEventListener('click', () => {
  const theme = themeToggle.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('gradsac-theme', theme);
  } catch {}
  syncThemeToggle();
});
systemTheme.addEventListener('change', syncThemeToggle);
syncThemeToggle();

const admin = $('admin');
const form = $('team-form');
const demoKey = 'gradsac-cup-local-demo';
let state = initialState();
let stage = 'doubles';
let editing;
let demo = false;
let authorized = false;
let busy = false;
let connected = false;
let backend;
const canEdit = () => demo || (connected && authorized);

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function button(label, action, disabled, accessibleName) {
  const node = element('button', label);
  node.type = 'button';
  node.disabled = Boolean(disabled);
  if (accessibleName) node.setAttribute('aria-label', accessibleName);
  node.addEventListener('click', action);
  return node;
}

function render() {
  const bracket = build(state);
  $('team-count').textContent = state.teams.length;
  $('result-count').textContent = Object.keys(state.results).length;
  $('champion').textContent = bracket.champion
    ? bracket.champion.name + ' · ' + bracket.champion.building : 'Pending';
  $('doubles').setAttribute('aria-pressed', stage === 'doubles');
  $('singles').setAttribute('aria-pressed', stage === 'singles');
  $('stage-note').textContent = (stage === 'doubles'
    ? 'Qualifying teams advance both players to the singles bracket.'
    : 'Former doubles partners play each other in the singles quarterfinals.')
    + ' Win by two in every game.';
  const board = $('bracket');
  board.replaceChildren();
  if (!state.teams.length || !bracket[stage].length) {
    board.append(element('p', state.teams.length
      ? 'For four teams or fewer, all players advance directly to singles.'
      : 'The bracket will appear when teams are added.', 'empty'));
  } else {
    for (const { name, format, matches } of bracket[stage]) {
      const column = element('section', '', 'round');
      const list = element('div', '', 'matches');
      column.append(element('h3', name), element('p', format, 'round-format'), list);
      for (const match of matches) {
        const card = element('article', '', 'match');
        card.append(element('small', match.id.toUpperCase() + (match.winner && !match.ready ? ' · BYE' : '')));
        match.pair.forEach(entry => {
          const row = element('div', entry?.name ?? (entry === null ? 'Bye' : 'Awaiting winner'),
            entry?.id && entry.id === match.winner?.id ? 'entry winner' : entry === undefined ? 'entry awaiting' : 'entry');
          if (entry) row.append(element('span', entry.building));
          card.append(row);
        });
        list.append(card);
      }
      board.append(column);
    }
  }
  renderAdmin(bracket);
}

function renderAdmin(bracket) {
  $('editor').hidden = !canEdit();
  $('practice').hidden = Boolean(firebaseConfig) || demo;
  $('sign-in').hidden = !backend || Boolean(backend.auth.currentUser);
  $('sign-out').textContent = demo ? 'Exit demo' : 'Sign out';
  $('editor-mode').textContent = demo ? 'Local demo · changes stay in this browser' : 'Changes publish immediately';
  $('team-submit').disabled = busy || (!editing && state.teams.length >= 16);
  for (const input of form.querySelectorAll('input')) input.disabled = busy;
  const roster = $('roster');
  roster.replaceChildren();
  state.teams.forEach((team, index) => {
    const item = element('li', '', 'roster-row');
    const label = (index + 1) + '. ' + team.players.join(' / ') + ' · ' + team.building;
    const controls = element('div', '');
    const move = offset => save(next => {
      const other = index + offset;
      [next.teams[index], next.teams[other]] = [next.teams[other], next.teams[index]];
    }, true);
    controls.append(
      button('↑', () => move(-1), busy || index === 0, 'Move seed ' + (index + 1) + ' up'),
      button('↓', () => move(1), busy || index === state.teams.length - 1, 'Move seed ' + (index + 1) + ' down'),
      button('Edit', () => edit(team), busy, 'Edit ' + label),
      button('Remove', async () => {
        if (!confirm('Remove ' + team.players.join(' / ') + ' and update the draw?')) return;
        if (await save(next => { next.teams = next.teams.filter(entry => entry.id !== team.id); })) {
          if (editing === team.id) edit();
        }
      }, busy, 'Remove ' + label)
    );
    item.append(element('span', label), controls);
    roster.append(item);
  });
  const results = $('results');
  results.replaceChildren();
  const playable = bracket.matches.filter(match => match.ready);
  if (!playable.length) results.append(element('p', 'Playable matches appear once both sides are set.'));
  for (const match of playable) {
    const row = element('label', '', 'result-row');
    const matchup = match.id.toUpperCase() + ' · ' + match.pair.map(entry => entry.name).join(' vs ');
    const select = document.createElement('select');
    select.append(new Option('Choose winner', ''));
    for (const entry of match.pair) select.append(new Option(entry.name, entry.id));
    select.value = match.winner?.id ?? '';
    select.disabled = busy;
    select.addEventListener('change', () => save(next => {
      if (select.value) next.results[match.id] = { winner: select.value, signature: match.signature };
      else delete next.results[match.id];
    }, Boolean(match.winner)));
    row.append(element('span', matchup), select);
    results.append(row);
  }
}

function edit(team) {
  editing = team?.id;
  form.elements.first.value = team?.players[0] ?? '';
  form.elements.second.value = team?.players[1] ?? '';
  form.elements.building.value = team?.building ?? '';
  $('team-submit').textContent = team ? 'Save team' : 'Add team';
  $('team-cancel').hidden = !team;
  render();
  if (team) form.elements.first.focus();
}

async function save(change, confirmChanges = false) {
  if (!canEdit() || busy) return false;
  const stateAtSave = state;
  const next = update(state, change);
  const cleared = Object.keys(state.results).filter(id => !next.results[id]).length;
  if (confirmChanges && cleared && !confirm('This change clears ' + cleared + ' recorded result(s). Continue?')) {
    render();
    return false;
  }
  busy = true;
  render();
  try {
    if (demo) {
      localStorage.setItem(demoKey, JSON.stringify(next));
    } else {
      await backend.firestore.runTransaction(backend.db, async transaction => {
        const current = await transaction.get(backend.ref);
        const revision = current.data()?.revision ?? 0;
        if (revision !== (stateAtSave.revision ?? 0)) {
          throw new Error('The bracket changed in another session. Review the latest draw and try again.');
        }
        next.revision = revision + 1;
        transaction.set(backend.ref, next);
      });
    }
    if (demo || (state.revision ?? 0) <= (next.revision ?? 0)) state = next;
    $('admin-note').textContent = 'Changes saved.';
    return true;
  } catch (error) {
    $('admin-note').textContent = error.message;
    return false;
  } finally {
    busy = false;
    render();
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const fields = new FormData(form);
  const players = ['first', 'second'].map(name => fields.get(name).trim());
  const building = fields.get('building').trim();
  if (!players.every(Boolean) || !building || players[0].toLowerCase() === players[1].toLowerCase()) {
    $('admin-note').textContent = 'Enter two distinct player names and a building.';
    return;
  }
  const id = editing ?? crypto.randomUUID();
  const team = { id, players, building };
  if (await save(next => {
    const index = next.teams.findIndex(entry => entry.id === id);
    if (index < 0) next.teams.push(team);
    else {
      if (next.teams[index].players.some((player, position) => player !== players[position])) {
        team.id = crypto.randomUUID();
      }
      next.teams[index] = team;
    }
  }, true)) edit();
});

$('team-cancel').addEventListener('click', () => edit());
$('open-admin').addEventListener('click', () => admin.showModal());
for (const tab of ['doubles', 'singles']) {
  $(tab).addEventListener('click', () => { stage = tab; render(); });
}
$('practice').addEventListener('click', () => {
  try {
    state = JSON.parse(localStorage.getItem(demoKey)) ?? initialState();
  } catch {
    state = initialState();
  }
  demo = true;
  $('connection').textContent = 'Local demo';
  $('admin-note').textContent = 'Try editing the roster, seeding, or match winners.';
  render();
});
$('sign-out').addEventListener('click', async () => {
  if (demo) {
    demo = false;
    state = initialState();
    $('connection').textContent = 'Awaiting setup';
    $('admin-note').textContent = 'Set up Firebase to publish shared results.';
    edit();
  } else {
    try {
      await backend.authSDK.signOut(backend.auth);
      edit();
    } catch (error) {
      $('admin-note').textContent = error.message;
    }
  }
});
$('sign-in').addEventListener('click', async () => {
  try {
    await backend.authSDK.signInWithPopup(backend.auth, new backend.authSDK.GoogleAuthProvider());
  } catch (error) {
    $('admin-note').textContent = error.message;
  }
});

async function connect() {
  $('connection').textContent = 'Connecting…';
  $('admin-note').textContent = 'Connecting to Firebase…';
  try {
    const [app, authSDK, firestore] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js')
    ]);
    const instance = app.initializeApp(firebaseConfig);
    const auth = authSDK.getAuth(instance);
    const db = firestore.getFirestore(instance);
    const ref = firestore.doc(db, 'tournaments', 'gradsac-cup');
    backend = { auth, db, ref, authSDK, firestore };
    firestore.onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      connected = !snapshot.metadata.fromCache;
      state = snapshot.data() ?? initialState();
      $('connection').textContent = connected ? 'Live bracket' : 'Connecting to live bracket…';
      render();
    }, error => {
      connected = false;
      $('connection').textContent = 'Live bracket unavailable';
      $('admin-note').textContent = error.message;
      render();
    });
    authSDK.onAuthStateChanged(auth, async user => {
      authorized = false;
      $('admin-note').textContent = user ? 'Checking admin access…' : 'Sign in with the authorized Google account.';
      render();
      if (!user) return;
      try {
        const access = await firestore.getDocFromServer(firestore.doc(db, 'admins', user.uid));
        if (auth.currentUser?.uid !== user.uid) return;
        authorized = access.exists();
        $('admin-note').textContent = authorized ? '' : 'This Google account has no admin access.';
        if (!authorized) await authSDK.signOut(auth);
      } catch (error) {
        if (auth.currentUser?.uid !== user.uid) return;
        await authSDK.signOut(auth);
        $('admin-note').textContent = error.message;
      }
      render();
    });
  } catch (error) {
    $('connection').textContent = 'Live bracket unavailable';
    $('admin-note').textContent = error.message;
  }
}

$('connection').textContent = 'Awaiting setup';
$('admin-note').textContent = 'Set up Firebase to publish shared results.';
render();
if (firebaseConfig) connect();
