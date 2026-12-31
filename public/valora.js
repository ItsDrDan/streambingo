/* ValoraPlays look. Emotes load from the Twitch and BetterTTV servers (same list as GumGum Grand Prix); no copies are kept here.
   If a picture is missing, the pink dab and the number still show. */
const G = id => 'https://static-cdn.jtvnw.net/emoticons/v2/' + id + '/default/dark/3.0', T = id => 'https://static-cdn.jtvnw.net/emoticons/v2/emotesv2_' + id + '/static/dark/3.0', B = id => 'https://cdn.betterttv.net/emote/' + id + '/3x';
export const PICS = {
  gumgum: T('707de74622034ef38b1e0078c7cc1245'), gumtum: T('90183ad76fdc49649ad3c228f9dc5015'), gumbum: T('0fc40496dff14f0591778488005bc311'),
  harlow: T('d9fbaeca9afb4148a37c6a026eb09d52'), hype: T('595acee377d94ac192fa03431f22f0d2'), merlin: T('3a476eecbb5e4451be57f34077130f3b'), arthur: B('6a5ee580cc97007087a4992f'),
  potato: B('5fbefe69c242076f1a056a10'), astronaut: T('f9cc7f2e282e4a3c81b5c6688ba2bc8d'), gremlin: T('94ddbbce899f42ad8750b13e537c07f5'), rocket: T('1beb28da549e4cfdadac2027090c465c'), mayo: B('5879b29fcb2b7248f8b9bd2c'),
  // sore losers: FlipThis and TableHere are Twitch's own; the next three are on Valora's channel; TableFlip is from 7TV
  flipthis: G(112295), tablehere: G(112294), riot: B('5fb40b100d141d6f06d78565'), dumpster: B('6008d34b6c75a765d4634e75'), crowangry: B('600888f84e3ab965ef754260'),
  tableflip: 'https://cdn.7tv.app/emote/01JYSR39Y7QSCYGASSG926T1B2/4x.webp'
};
export const STAMPS = [['gumgum', 'GumGum'], ['harlow', 'Harlow'], ['merlin', 'Merlin'], ['arthur', 'Arthur'], ['potato', 'Sweet potato'], ['astronaut', 'Valoranaut'], ['gremlin', 'Prison gremlin'], ['mayo', 'Mayo']];
export const isValora = () => document.documentElement.dataset.look === 'valora';
export function setLook(code, look) {
  const r = document.documentElement; look = look || localStorage.getItem('bingo.look.' + code) || (code.includes('valora') ? 'valora' : 'classic');
  if (r.dataset.look === look) return; r.dataset.look = look; try { localStorage.setItem('bingo.look.' + code, look); } catch { }
  if (look === 'valora') {
    for (const k in PICS) r.style.setProperty('--' + k, `url("${PICS[k]}")`);
    if (!document.getElementById('vf')) { const l = document.createElement('link'); l.id = 'vf'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Chango&family=Nunito:wght@700;800;900&display=swap'; document.head.append(l); }
  }
}
/* GumGum starts at 4.5 ft and is 24,901 miles long (once around the Earth) when all 75 balls are out */
export function gumLength(calls) {
  const ft = 4.5 * (24901 * 5280 / 4.5) ** (calls / 75);
  return ft < 5280 ? (ft < 10 ? ft.toFixed(1) : Math.round(ft).toLocaleString('en-US')) + ' ft' : Math.round(ft / 5280 * 10) / 10 < 10 ? (ft / 5280).toFixed(1) + ' miles' : Math.round(ft / 5280).toLocaleString('en-US') + ' miles';
}
export function rain(host, n = 26, k = ['gumgum', 'hype', 'harlow', 'merlin', 'gremlin', 'potato', 'astronaut']) { // emotes fall behind the winner's name
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  host.querySelector('.rain')?.remove(); const box = document.createElement('div'); box.className = 'rain'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.style.cssText = `left:${(i * 61.8) % 100}%;background-image:var(--${k[i % k.length]});animation-delay:${-(i * .37 % 4)}s;animation-duration:${3.4 + i % 5 * .5}s`; box.append(e); }
  host.prepend(box);
}
export const MAD = ['flipthis', 'dumpster', 'riot', 'tableflip', 'crowangry', 'tablehere'];
export const loadMad = () => { if (loadMad.done) return; loadMad.done = MAD.map(k => Object.assign(new Image(), { src: PICS[k] })); }; // so they are ready when somebody loses
export function rigged(n = 12) { // #rigged and the angry emotes cross the screen once. Nothing under them is blocked
  document.querySelector('.rigged')?.remove(); const box = document.createElement('div'); box.className = 'rigged'; box.setAttribute('aria-hidden', 'true');
  const t = document.createElement('b'); t.textContent = '#rigged'; box.append(t);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.style.cssText = `top:${[4, 70, 24, 84, 12, 58][i % 6] + (i > 5 ? 5 : 0)}%;background-image:var(--${MAD[i % 6]});animation-delay:${i * .22}s;animation-duration:${2.6 + i % 3 * .4}s`; box.append(e); }
  document.body.append(box); setTimeout(() => box.remove(), 6200);
}
