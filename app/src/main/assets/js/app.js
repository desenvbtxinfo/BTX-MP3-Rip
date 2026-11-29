const $ = s => document.querySelector(s);
const audio = $('#audio');
const SRC = { local: 'Celular', gdrive: 'Google Drive', dropbox: 'Dropbox' };
const CLOUD = { gdrive: Drive, dropbox: Dropbox };

const ICONS = {
  download:'<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  home:'<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>', search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  library:'<path d="M4 4v16M9 4v16M14 5l5 15"/>', cloud:'<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z"/>',
  play:'<path d="M7 4v16l13-8z" fill="currentColor"/>', pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  next:'<path d="M5 5v14l11-7z" fill="currentColor"/><path d="M19 5v14"/>', prev:'<path d="M19 5v14L8 12z" fill="currentColor"/><path d="M5 5v14"/>',
  down:'<path d="m6 9 6 6 6-6"/>', queue:'<path d="M4 6h16M4 12h16M4 18h10"/>',
  heart:'<path d="M12 20S3 15 3 8.500C3 4 9 3 12 7c3-4 9-3 9 1.500C21 15 12 20 12 20z"/>',
  shuffle:'<path d="M3 6h4l10 12h4M3 18h4L17 6h4m-3-3 3 3-3 3m0 6 3 3-3 3"/>',
  repeat:'<path d="M17 3l4 4-4 4M3 12V9a2 2 0 0 1 2-2h16M7 21l-4-4 4-4m14-1v3a2 2 0 0 1-2 2H3"/>',
  more:'<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.500"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const paintIcons = (root = document) => root.querySelectorAll('[data-icon]').forEach(e => {
  if (!e.querySelector('svg')) e.insertAdjacentHTML('afterbegin', svg(e.dataset.icon));
});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

let tracks = new Map(), offline = new Set(), user = { favs: [], recent: [], playlists: [] };
let tab = 'home', libFilter = 'songs', openList = null, query = '', srcFilter = 'all', limit = 150;
let queue = [], order = [], pos = -1, current = null, shuffle = false, repeat = 'off';
const dl = { url: '', percent: 0, status: '', busy: false };
let objectUrl = null, playToken = 0, shown = [], failures = 0;
const covers = new Map();

const saveUser = () => DB.put('kv', user, 'user').catch(() => toast('Não foi possível salvar'));
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3500);
}
const allTracks = () => [...tracks.values()].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
const byIds = ids => ids.map(i => tracks.get(i)).filter(Boolean);
const isFav = id => user.favs.includes(id);

function coverUrl(t) {
  if (!t?.cover) return null;
  if (!covers.has(t.id)) covers.set(t.id, URL.createObjectURL(t.cover));
  return covers.get(t.id);
}
const hue = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const artStyle = t => coverUrl(t) ? `background-image:url('${coverUrl(t)}')` : `--h:${hue(t.album || t.title)}`;
const art = t => `<span class="art" style="${artStyle(t)}">${coverUrl(t) ? '' : '♪'}</span>`;
const subtitle = t => [t.artist || 'Artista desconhecido', SRC[t.source], offline.has(t.id) && t.source !== 'local' ? 'offline' : ''].filter(Boolean).join(' • ');

// ---------- Telas ----------
function songList(list) {
  shown = list;
  if (!list.length) return '<p class="muted">Nenhuma música aqui ainda.</p>';
  return list.slice(0, limit).map((t, i) => `<div class="song ${current?.id === t.id ? 'current' : ''}">
    <button class="main" data-act="play" data-i="${i}">${art(t)}<span class="txt"><b>${esc(t.title)}</b><small>${esc(subtitle(t))}</small></span></button>
    <button class="ic" data-act="menu" data-id="${esc(t.id)}" data-icon="more" aria-label="Opções"></button></div>`).join('')
    + (list.length > limit ? '<div class="row-btns"><button class="btn" data-act="more">Mostrar mais</button></div>' : '');
}
const importButtons = () => Native
  ? '<div class="row-btns"><button class="btn primary" data-act="scan">Buscar músicas no celular</button><button class="btn" data-act="pickFiles">Importar arquivos</button></div>'
  : `<div class="row-btns"><button class="btn primary" data-act="pickFiles">Adicionar do celular</button>
  ${'webkitdirectory' in HTMLInputElement.prototype ? '<button class="btn" data-act="pickFolder">Escolher pasta</button>' : ''}</div>`;
const tiles = (list, removable) => `<div class="grid">${list.map(t => `<div class="tile-box"><button class="tile" data-act="playOne" data-id="${esc(t.id)}">${art(t)}<span class="txt"><b>${esc(t.title)}</b><small>${esc(t.artist || SRC[t.source])}</small></span></button>${removable ? `<button class="tile-x" data-act="addedMenu" data-id="${esc(t.id)}" aria-label="Apagar ${esc(t.title)}">✕</button>` : ''}</div>`).join('')}</div>`;
const recentlyAdded = () => {
  const dismissed = new Set(user.notRecent || []);
  return [...tracks.values()].filter(t => !dismissed.has(t.id)).sort((a, b) => b.added - a.added);
};

const views = {
  home() {
    if (!tracks.size) return `<div class="empty"><h1>Sua música, em um só lugar</h1><p>Adicione músicas do celular ou conecte o Google Drive e o Dropbox.</p>
      ${importButtons()}<div class="row-btns"><button class="btn" data-act="goSources">Conectar nuvem</button></div></div>`;
    const recent = byIds(user.recent).slice(0, 12), added = recentlyAdded().slice(0, 12);
    const favs = byIds(user.favs);
    return `<div class="row-btns" style="margin-top:6px"><button class="btn primary" data-act="shuffleAll">Tocar aleatório</button></div>
      ${recent.length ? '<h3>Ouvir de novo</h3>' + tiles(recent) : ''}${added.length ? `<div class="section-head"><h3>Adicionadas recentemente</h3><button class="btn small" data-act="clearAdded">Limpar tudo</button></div>${tiles(added, true)}` : ''}
      <h3>Curtidas</h3>${favs.length ? songList(favs.slice(0, 20)) : '<p class="muted">Toque no coração no player para curtir.</p>'}`;
  },
  search() {
    const chips = [['all', 'Tudo'], ...Object.entries(SRC)].map(([k, v]) => `<button class="chip ${srcFilter === k ? 'on' : ''}" data-act="src" data-id="${k}">${v}</button>`).join('');
    return `<h1>Buscar</h1><input class="field" id="q" type="search" placeholder="Música, artista ou álbum" value="${esc(query)}" autocomplete="off">
      <div class="chips">${chips}</div><div id="results">${results()}</div>`;
  },
  download() {
    const off = dl.busy ? 'disabled' : '';
    return `<h1>Baixar MP3</h1><div class="card">
      <input class="field" id="dlUrl" type="url" placeholder="Cole o link do vídeo" value="${esc(dl.url)}" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="row-btns"><button class="btn" data-act="dlPaste">Colar link</button><button class="btn primary" data-act="dlStart" ${off}>Baixar MP3</button></div></div>
      <div class="card"><progress id="dlBar" max="100" value="${dl.percent}"></progress>
      <p class="muted" id="dlPercent">${dl.percent}%</p><p id="dlStatus" role="status">${esc(dl.status || 'Pronto para baixar')}</p></div>
      <div class="row-btns"><button class="btn" data-act="dlUpdate" ${off}>Atualizar motor</button></div>
      <p class="muted">Os arquivos vão para Música/BTX e entram na biblioteca. Mantenha o app aberto durante o download. Baixe apenas conteúdo seu, de licença livre ou autorizado.</p>`;
  },
  library() {
    const chips = [['songs','Músicas'],['artists','Artistas'],['albums','Álbuns'],['playlists','Playlists'],['favs','Curtidas'],['offline','Offline']]
      .map(([k, v]) => `<button class="chip ${libFilter === k ? 'on' : ''}" data-act="lib" data-id="${k}">${v}</button>`).join('');
    let body;
    if (libFilter === 'songs') body = importButtons() + songList(allTracks());
    else if (libFilter === 'favs') body = songList(byIds(user.favs));
    else if (libFilter === 'offline') body = songList(allTracks().filter(t => offline.has(t.id) || t.device));
    else {
      const groups = new Map();
      if (libFilter === 'playlists') user.playlists.forEach(p => groups.set(p.name, byIds(p.ids)));
      else allTracks().forEach(t => {
        const k = (libFilter === 'artists' ? t.artist : t.album) || 'Desconhecido';
        if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t);
      });
      if (openList !== null && groups.has(openList)) {
        body = `<div class="row-btns"><button class="btn" data-act="back">← Voltar</button>${libFilter === 'playlists' ? '<button class="btn" data-act="delList">Excluir playlist</button>' : ''}</div><h3>${esc(openList)}</h3>${songList(groups.get(openList))}`;
      } else {
        body = (libFilter === 'playlists' ? '<div class="row-btns"><button class="btn primary" data-act="newList">Nova playlist</button></div>' : '') +
          ([...groups].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([k, l]) => `<div class="song"><button class="main" data-act="open" data-id="${esc(k)}">${art(l[0] || { title: k })}<span class="txt"><b>${esc(k)}</b><small>${l.length} música(s)</small></span></button></div>`).join('') || '<p class="muted">Nada por aqui ainda.</p>');
      }
    }
    return `<h1>Biblioteca</h1><div class="chips">${chips}</div>${body}`;
  },
  settings() {
    const count = s => [...tracks.values()].filter(t => t.source === s).length;
    const cloud = (s, key, label) => `<div class="card"><h3>${SRC[s]}</h3><p class="muted">${CLOUD[s].ready ? 'Conectado' : 'Desconectado'} • ${count(s)} música(s)</p>
      <input class="field" data-key="${key}" placeholder="${label}" value="${esc(Settings.get(key))}" autocapitalize="off" spellcheck="false">
      <div class="row-btns"><button class="btn primary" data-act="sync" data-id="${s}">${CLOUD[s].ready ? 'Sincronizar' : 'Conectar'}</button>
      ${CLOUD[s].ready || count(s) ? `<button class="btn" data-act="disconnect" data-id="${s}">Desconectar</button>` : ''}</div></div>`;
    return `<h1>Fontes de música</h1><div class="card"><h3>Celular</h3><p class="muted">${count('local')} música(s) do celular</p>${importButtons()}${Native && user.hidden?.length ? `<div class="row-btns"><button class="btn" data-act="restore">Restaurar removidas (${user.hidden.length})</button></div>` : ''}</div>
      ${Native ? `<div class="card"><h3>Google Drive</h3><p class="muted">No seletor de arquivos, abra o menu ☰, escolha Drive e marque as músicas. Elas são copiadas para o app e aparecem como "Celular".</p>
        <div class="row-btns"><button class="btn primary" data-act="pickFiles">Importar do Drive</button></div></div>` : cloud('gdrive', 'googleClientId', 'Client ID do Google')}
      ${cloud('dropbox', 'dropboxAppKey', 'App key do Dropbox')}
      <p class="muted">${Native ? '' : `Endereço para cadastrar no Google (origem): <b>${esc(location.origin)}</b><br>`}No Dropbox (Redirect URI): <b>${esc(Dropbox.redirectUri())}</b></p>`;
  }
};
function results() {
  const words = norm(query).split(/\s+/).filter(Boolean);
  const list = allTracks().filter(t => (srcFilter === 'all' || t.source === srcFilter) &&
    words.every(w => norm(`${t.title} ${t.artist} ${t.album} ${t.file}`).includes(w)));
  return `<p class="muted">${list.length} resultado(s)</p>` + songList(list);
}
function render() {
  $('#view').innerHTML = views[tab]();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  paintIcons();
}

// ---------- Importação e nuvem ----------
async function importFiles(files) {
  const list = [...files].filter(f => AUDIO_EXT.test(f.name));
  if (!list.length) return toast('Nenhum arquivo MP3 encontrado');
  navigator.storage?.persist?.();
  let added = 0;
  for (const [i, f] of list.entries()) {
    const id = `local:${f.name}:${f.size}`;
    if (tracks.has(id)) continue;
    if (i % 5 === 0) toast(`Importando ${i + 1} de ${list.length}…`);
    const tags = await ID3.read(f), guess = ID3.fromName(f.name);
    const t = { id, source: 'local', file: f.name, size: f.size, added: Date.now(),
      title: tags.title || guess.title, artist: tags.artist || guess.artist || '', album: tags.album || '', cover: tags.cover };
    try { await DB.put('blobs', f, id); await DB.put('tracks', t); }
    catch (e) { await DB.del('blobs', id).catch(() => {}); toast('Armazenamento cheio ou bloqueado'); break; }
    tracks.set(id, t); offline.add(id); added++;
  }
  toast(`${added} música(s) adicionada(s)`); render();
}

// Músicas encontradas pelo Android (MediaStore). O arquivo não é copiado.
async function applyScan(list) {
  const found = list.filter(f => AUDIO_EXT.test(f.file));
  const hidden = new Set(user.hidden || []), ids = new Set(found.map(f => 'device:' + f.id));
  for (const t of [...tracks.values()]) if (t.device && !ids.has(t.id)) await removeTrack(t.id, false);
  for (const f of found) {
    const id = 'device:' + f.id;
    if (hidden.has(id)) continue;
    const old = tracks.get(id), guess = ID3.fromName(f.file);
    // Se o Android reaproveitar o número para outro arquivo, os dados antigos são descartados.
    const same = old && old.file === f.file && old.size === f.size;
    const t = same ? old : { id, source: 'local', device: f.id, file: f.file, size: f.size, added: f.added || Date.now(),
      title: f.title || guess.title, artist: f.artist || guess.artist || '', album: f.album || '' };
    if (!same) { await DB.put('tracks', t); covers.delete(id); tracks.set(id, t); }
  }
  if (tab === 'download') return;
  toast(found.length ? `${found.length} música(s) encontradas no celular` : 'Nenhuma música encontrada no celular');
  render();
}

// Chamadas feitas pelo código Android.
window.BTX = {
  onPaste: text => { dl.url = text; const f = $('#dlUrl'); if (f) f.value = text; },
  // Atualiza só os elementos do progresso, sem redesenhar a tela.
  onDownload: (percent, status, busy) => {
    const changed = dl.busy !== busy;
    Object.assign(dl, { percent, status, busy });
    if (tab !== 'download') { if (changed && !busy) toast(status); return; }
    if (changed) return render();
    $('#dlBar').value = percent; $('#dlPercent').textContent = percent + '%'; $('#dlStatus').textContent = status;
  },
  onScan: list => applyScan(list).catch(() => toast('Erro ao salvar a lista de músicas')),
  onMessage: msg => toast(msg),
  onAuth: async search => {
    try { if (await Dropbox.handleRedirect(search)) { tab = 'settings'; await sync('dropbox'); } else toast('Login do Dropbox não concluído'); }
    catch (e) { toast(e.message); }
    render();
  },
  media: cmd => ({ play: () => { if (audio.paused) toggle(); }, pause: () => audio.pause(), next: () => next(false), prev })[cmd]?.(),
  back: () => {
    if (!$('#sheet').hidden) { closeSheet(); return true; }
    if ($('#player').classList.contains('open')) { $('#player').classList.remove('open'); return true; }
    if (openList !== null) { openList = null; render(); return true; }
    if (tab !== 'home') { tab = 'home'; render(); return true; }
    return false;
  }
};
const notifyNative = () => { if (Native && current) Native.nowPlaying(current.title, current.artist || '', !audio.paused); };

async function sync(source) {
  const api = CLOUD[source];
  if (!api.ready) { await api.connect(); }
  toast('Buscando músicas…');
  const found = await api.list(), ids = new Set(found.map(f => f.id));
  for (const t of [...tracks.values()]) if (t.source === source && !ids.has(t.id)) await removeTrack(t.id, false);
  for (const f of found) {
    const old = tracks.get(f.id), guess = ID3.fromName(f.file);
    const t = old ? { ...old, file: f.file, size: f.size } : { ...f, added: Date.now(), title: guess.title, artist: guess.artist || '', album: '' };
    await DB.put('tracks', t); tracks.set(t.id, t);
  }
  toast(`${found.length} música(s) em ${SRC[source]}`); render();
}

// Completa título, artista e capa de uma faixa da nuvem depois que ela é baixada.
async function enrich(t, blob) {
  if (t.tagged) return;
  const tags = await ID3.read(blob);
  Object.assign(t, { tagged: true }, tags.title && { title: tags.title }, tags.artist && { artist: tags.artist },
    tags.album && { album: tags.album }, tags.cover && { cover: tags.cover });
  await DB.put('tracks', t);
  covers.delete(t.id);
}

async function download(id) {
  const t = tracks.get(id);
  toast('Baixando para ouvir offline…');
  const blob = await CLOUD[t.source].blob(t);
  await DB.put('blobs', blob, id); offline.add(id);
  await enrich(t, blob); toast('Disponível offline'); render();
}

async function removeTrack(id, redraw = true) {
  await DB.del('tracks', id); await DB.del('blobs', id);
  tracks.delete(id); offline.delete(id);
  user.favs = user.favs.filter(x => x !== id); user.recent = user.recent.filter(x => x !== id);
  user.playlists.forEach(p => p.ids = p.ids.filter(x => x !== id));
  user.notRecent = (user.notRecent || []).filter(x => x !== id);
  await saveUser(); if (redraw) render();
}

// ---------- Player ----------
function buildOrder(first) {
  order = queue.map((_, i) => i);
  if (shuffle) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.splice(order.indexOf(first), 1); order.unshift(first);
  }
  pos = order.indexOf(first);
}
function playList(list, i = 0) { queue = list.map(t => t.id); failures = 0; buildOrder(i); load(); }

// Pré-carrega a próxima faixa do Drive para a troca funcionar com a tela bloqueada.
let ahead = null;
function prefetch() {
  const t = tracks.get(queue[order[pos + 1]]);
  if (!t || t.source !== 'gdrive' || offline.has(t.id) || !Drive.ready || ahead?.id === t.id) return;
  const item = ahead = { id: t.id, blob: null };
  Drive.blob(t).then(b => item.blob = b).catch(() => { if (ahead === item) ahead = null; });
}

async function load() {
  const t = tracks.get(queue[order[pos]]);
  if (!t) return;
  const token = ++playToken;
  current = t; audio.pause(); audio.removeAttribute('src'); updatePlayer();
  try {
    let blob = offline.has(t.id) ? await DB.get('blobs', t.id) : null, url;
    if (!blob && ahead?.id === t.id) blob = ahead.blob;
    if (!blob && t.device) {
      const r = await fetch('/media/' + t.device);
      if (!r.ok) throw new Error('Arquivo não encontrado. Busque as músicas novamente');
      blob = await r.blob();
    }
    if (!blob) {
      if (t.source === 'local') throw new Error('Arquivo não encontrado. Adicione novamente');
      if (t.source === 'gdrive') { toast('Carregando do Google Drive…'); blob = await Drive.blob(t); }
      else url = await Dropbox.link(t);
    }
    if (token !== playToken) return; // o usuário já escolheu outra faixa
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = blob ? URL.createObjectURL(blob) : null;
    audio.src = objectUrl || url;
    if (blob) enrich(t, blob).then(() => { if (token === playToken) updatePlayer(); });
    user.recent = [t.id, ...user.recent.filter(x => x !== t.id)].slice(0, 30); saveUser();
    await audio.play().catch(e => { if (e.name === 'NotAllowedError') toast('Toque em ▶ para iniciar'); });
    prefetch();
  } catch (e) {
    if (token === playToken) toast(e.message || 'Não foi possível tocar');
  }
  updatePlayState();
}

function next(auto) {
  if (!queue.length) return;
  if (auto && repeat === 'one') { audio.currentTime = 0; return audio.play(); }
  if (pos + 1 >= order.length) { if (auto && repeat === 'off') return; pos = -1; }
  pos++; load();
}
function prev() {
  if (audio.currentTime > 3 || pos <= 0) audio.currentTime = 0; else { pos--; load(); }
}
function toggle() {
  if (!current) return;
  if (!audio.getAttribute('src')) return load();
  audio.paused ? audio.play().catch(() => toast('Não foi possível tocar')) : audio.pause();
}
const fmt = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';

function updatePlayState() {
  document.querySelectorAll('[data-play]').forEach(b => b.innerHTML = svg(audio.paused ? 'play' : 'pause'));
}
function updatePlayer() {
  const t = current; $('#mini').hidden = !t; if (!t) return;
  $('#miniTitle').textContent = $('#pTitle').textContent = t.title;
  $('#miniArtist').textContent = $('#pArtist').textContent = t.artist || 'Artista desconhecido';
  $('#pSource').textContent = 'Tocando de ' + SRC[t.source];
  for (const [el, big] of [[$('#miniArt'), false], [$('#pArt'), true]]) {
    el.style.cssText = artStyle(t); el.className = 'art' + (big ? ' big' : ''); el.textContent = coverUrl(t) ? '' : '♪';
  }
  $('#pFav').classList.toggle('on', isFav(t.id));
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title, artist: t.artist, album: t.album,
    artwork: [{ src: coverUrl(t) || new URL('icons/icon-512.png', location.href).href }]
  });
  updatePlayState(); notifyNative(); refreshList();
}
// Atualiza a lista sem tirar o foco de um campo que está sendo digitado.
function refreshList() {
  if (tab === 'settings' || tab === 'download') return;
  if (tab !== 'search') return render();
  $('#results').innerHTML = results(); paintIcons();
}

audio.addEventListener('play', () => { updatePlayState(); notifyNative(); });
audio.addEventListener('pause', () => { updatePlayState(); notifyNative(); });
audio.addEventListener('playing', () => failures = 0);
audio.addEventListener('ended', () => next(true));
audio.addEventListener('error', () => {
  if (!audio.getAttribute('src')) return;
  toast('Este arquivo não pôde ser reproduzido');
  if (++failures < 3 && pos + 1 < order.length) next(false);
});
audio.addEventListener('timeupdate', () => {
  const p = audio.duration ? audio.currentTime / audio.duration : 0;
  $('#seek').value = p * 1000; $('#miniBar').style.width = p * 100 + '%';
  $('#tNow').textContent = fmt(audio.currentTime); $('#tDur').textContent = fmt(audio.duration);
});
$('#seek').addEventListener('input', e => { if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; });

// Controles na tela de bloqueio e nos fones.
if ('mediaSession' in navigator) {
  const h = { play: () => toggle(), pause: () => audio.pause(), nexttrack: () => next(false), previoustrack: prev,
    seekto: d => audio.currentTime = d.seekTime };
  for (const [k, f] of Object.entries(h)) try { navigator.mediaSession.setActionHandler(k, f); } catch (e) {}
}

// ---------- Menus ----------
function sheet(html) { $('#sheetBox').innerHTML = html; $('#sheet').hidden = false; }
const closeSheet = () => $('#sheet').hidden = true;
const opt = (act, id, label, extra = '') => `<button class="opt" data-act="${act}" data-id="${esc(id)}" ${extra}>${esc(label)}</button>`;
function newList() {
  const name = (prompt('Nome da playlist') || '').trim();
  if (!name) return null;
  let p = user.playlists.find(x => x.name === name);
  if (!p) user.playlists.push(p = { name, ids: [] });
  saveUser(); return p;
}
function menu(id) {
  const t = tracks.get(id);
  sheet(`<b>${esc(t.title)}</b>` + opt('playNext', id, 'Tocar a seguir') + opt('fav', id, isFav(id) ? 'Descurtir' : 'Curtir') +
    opt('addTo', id, 'Adicionar à playlist') +
    (libFilter === 'playlists' && openList !== null && tab === 'library' ? opt('fromList', id, 'Tirar desta playlist') : '') +
    (t.source !== 'local' ? opt(offline.has(id) ? 'undownload' : 'download', id, offline.has(id) ? 'Remover download' : 'Baixar para offline') : '') +
    opt('remove', id, 'Remover da biblioteca'));
}
function fav(id) {
  user.favs = isFav(id) ? user.favs.filter(x => x !== id) : [id, ...user.favs];
  saveUser(); if (current) $('#pFav').classList.toggle('on', isFav(current.id)); render();
}

const actions = {
  dlPaste: () => Native.paste(),
  dlStart: () => { document.activeElement?.blur(); Native.download(dl.url.trim()); },
  dlUpdate: () => Native.updateEngine(),
  pickFiles: () => $('#pickFiles').click(),
  pickFolder: () => $('#pickFolder').click(),
  scan: () => { toast('Procurando músicas…'); Native.scanMusic(); },
  goSources: () => { tab = 'settings'; render(); },
  play: el => playList(shown.slice(), +el.dataset.i),
  playOne: (el, id) => playList([tracks.get(id), ...allTracks().filter(t => t.id !== id)]),
  shuffleAll: () => { shuffle = true; $('#bShuffle').classList.add('on'); const l = allTracks(); playList(l, Math.floor(Math.random() * l.length)); },
  more: () => { limit += 150; tab === 'search' ? ($('#results').innerHTML = results(), paintIcons()) : render(); },
  src: (el, id) => { srcFilter = id; render(); },
  lib: (el, id) => { libFilter = id; openList = null; limit = 150; render(); },
  open: (el, id) => { openList = id; render(); },
  back: () => { openList = null; render(); },
  newList: () => { if (newList()) render(); },
  delList: () => { if (confirm('Excluir esta playlist?')) { user.playlists = user.playlists.filter(p => p.name !== openList); openList = null; saveUser(); render(); } },
  menu: (el, id) => menu(id),
  addedMenu: (el, id) => sheet(`<b>${esc(tracks.get(id).title)}</b>` + opt('dropAdded', id, 'Apagar só desta lista') + opt('remove', id, 'Remover da biblioteca')),
  dropAdded: (el, id) => {
    user.notRecent = [...(user.notRecent || []), id];
    saveUser(); closeSheet(); render(); toast('Apagada da lista. A música continua na biblioteca');
  },
  clearAdded: () => {
    if (!confirm('Limpar "Adicionadas recentemente"? As músicas continuam na biblioteca.')) return;
    user.notRecent = [...tracks.keys()]; // músicas adicionadas depois voltam a aparecer
    saveUser(); render();
  },
  restore: async () => { user.hidden = []; await saveUser(); Native.scanMusic(); render(); },
  fav: (el, id) => { fav(id); closeSheet(); },
  favCurrent: () => current && fav(current.id),
  playNext: (el, id) => {
    closeSheet(); if (!current) return playList([tracks.get(id)]);
    queue.push(id); order.splice(pos + 1, 0, queue.length - 1); toast('Será a próxima'); prefetch();
  },
  addTo: (el, id) => sheet('<b>Adicionar à playlist</b>' + opt('addNew', id, '+ Nova playlist') +
    user.playlists.map((p, i) => opt('addHere', id, p.name, `data-i="${i}"`)).join('')),
  addNew: (el, id) => { const p = newList(); if (p) addToList(p, id); },
  addHere: (el, id) => addToList(user.playlists[+el.dataset.i], id),
  fromList: (el, id) => { const p = user.playlists.find(x => x.name === openList); p.ids = p.ids.filter(x => x !== id); saveUser(); closeSheet(); render(); },
  download: (el, id) => { closeSheet(); return download(id); },
  undownload: async (el, id) => { closeSheet(); await DB.del('blobs', id); offline.delete(id); render(); },
  remove: async (el, id) => {
    closeSheet();
    if (!confirm('Remover da biblioteca do app? O arquivo original não é apagado.')) return;
    if (tracks.get(id)?.device) user.hidden = [...(user.hidden || []), id];
    await removeTrack(id);
  },
  sync: (el, id) => sync(id),
  disconnect: async (el, id) => {
    if (!confirm(`Desconectar ${SRC[id]} e tirar as músicas dele do app?`)) return;
    if (id === 'gdrive') { Drive.token = null; sessionStorage.removeItem('btx.gtoken'); }
    else { Dropbox.access = null; localStorage.removeItem('btx.dbxRefresh'); }
    for (const t of [...tracks.values()]) if (t.source === id) await removeTrack(t.id, false);
    render();
  },
  openPlayer: () => $('#player').classList.add('open'),
  closePlayer: () => $('#player').classList.remove('open'),
  toggle, next: () => next(false), prev,
  shuffle: () => { shuffle = !shuffle; $('#bShuffle').classList.toggle('on', shuffle); if (pos >= 0) buildOrder(order[pos]); },
  repeat: () => {
    repeat = { off: 'all', all: 'one', one: 'off' }[repeat];
    $('#bRepeat').classList.toggle('on', repeat !== 'off');
    toast({ off: 'Repetição desligada', all: 'Repetir a fila', one: 'Repetir esta música' }[repeat]);
  },
  queue: () => sheet('<b>A seguir</b>' + (order.slice(pos, pos + 50).map((q, i) => {
    const t = tracks.get(queue[q]); return t ? opt('jump', t.id, (i ? '' : '▶ ') + t.title, `data-i="${pos + i}"`) : '';
  }).join('') || '<p class="muted">Fila vazia</p>')),
  jump: el => { pos = +el.dataset.i; closeSheet(); load(); }
};
function addToList(p, id) { if (!p.ids.includes(id)) p.ids.push(id); saveUser(); closeSheet(); toast('Adicionada à playlist'); render(); }

document.addEventListener('click', async e => {
  if (e.target.id === 'sheet') return closeSheet();
  const nav = e.target.closest('[data-tab]');
  if (nav) { tab = nav.dataset.tab; openList = null; limit = 150; render(); scrollTo(0, 0); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  try { await actions[el.dataset.act](el, el.dataset.id); }
  catch (err) { toast(err.message || 'Algo deu errado'); render(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { query = e.target.value; limit = 150; $('#results').innerHTML = results(); paintIcons(); }
  if (e.target.id === 'dlUrl') dl.url = e.target.value;
  if (e.target.dataset.key) Settings.set(e.target.dataset.key, e.target.value.trim());
});
for (const id of ['#pickFiles', '#pickFolder']) $(id).addEventListener('change', async e => {
  const files = [...e.target.files]; e.target.value = ''; await importFiles(files);
});

(async function init() {
  $('#navDownload').hidden = !Native;
  paintIcons(); updatePlayState();
  try {
    (await DB.all('tracks')).forEach(t => tracks.set(t.id, t));
    offline = new Set(await DB.keys('blobs'));
    user = Object.assign(user, await DB.get('kv', 'user'));
    // Tira da biblioteca o que não é MP3 e foi adicionado por versões anteriores.
    for (const t of [...tracks.values()]) if (!AUDIO_EXT.test(t.file)) await removeTrack(t.id, false);
  } catch (e) { toast('O navegador bloqueou o armazenamento (modo anônimo?)'); }
  Drive.restore();
  if (Settings.get('googleClientId')) Drive.load().catch(() => {}); // deixa o popup pronto para o toque
  render();
  try { if (await Dropbox.handleRedirect()) { tab = 'settings'; await sync('dropbox'); } }
  catch (e) { toast(e.message); }
  if (Native) Native.scanMusic();
  else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
})();
