'use strict';

const $ = id => document.getElementById(id);
const dayInJapan = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const formatDate = d => d.replaceAll('-', '.') + ' ' + ['SUN','MON','TUE','WED','THU','FRI','SAT'][new Date(d).getUTCDay()];
let day, targets, results, total, guess, phase;

// A seeded sequence keeps the same challenge for everyone, including repeat plays.
function palette(date) {
  let seed = Math.imul(Number(date.replaceAll('-', '')), 0x9e3779b9);
  const rand = (min, max) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return min + Math.floor((seed / 4294967296) * (max - min + 1));
  };
  const hue = rand(0,359);
  const dir = rand(0,1) ? 1 : -1;
  return [0,1,2].map(i => color(
    (hue + dir * i * 120 + rand(-30,30) + 360) % 360,
    rand(72 - i*18, 95 - i*11), rand(40 - i*6, 66 + i*6)
  ));
}

// Convert HSL into sRGB and OKLab. The same sRGB bytes are used in the game and exported PNG.
function color(h,s,l) {
  l /= 100;
  const a = s / 100 * Math.min(l, 1 - l);
  const rgb = [0,8,4].map(n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
  const hex = '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('').toUpperCase();
  const [r,g,b] = rgb.map(x => x/255).map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055) ** 2.4);
  const L = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b);
  const M = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b);
  const S = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b);
  const lab = [
    .2104542553*L + .793617785*M - .0040720468*S,
    1.9779984951*L - 2.428592205*M + .4505937099*S,
    .0259040371*L + .7827717662*M - .808675766*S
  ];
  const ink = .2126*r + .7152*g + .0722*b > .179 ? '#000' : '#fff';
  return { hex, lab, ink };
}

function score(target, chosen) {
  const distance = Math.hypot(...target.lab.map((v, i) => v - chosen.lab[i]));
  return Math.round(100 * Math.exp(-3.1 * distance));
}

function show(id) {
  for (const section of document.querySelectorAll('section')) section.hidden = section.id !== id;
}

function title(text) {
  $('prompt').textContent = text;
  $('prompt').focus({preventScroll:true});
  window.scrollTo(0, 0);
}

function start() {
  day = dayInJapan();
  $('day').textContent = formatDate(day);
  results = [];
  targets = palette(day);
  show('game');
  memorize();
}

function memorize() {
  phase = 'memorize';
  const n = results.length;
  $('round').textContent = 'ROUND 0' + (n + 1) + ' / 03';
  [...$('dots').children].forEach((dot,i) => dot.classList.toggle('active',i <= n));
  $('swatch').replaceChildren();
  $('swatch').style.background = targets[n].hex;
  $('memorize').hidden = false;
  $('match').hidden = $('answer').hidden = true;
  title('この色を覚えて');
  let begin;
  function frame(time) {
    if (begin === undefined) begin = time;
    const left = Math.max(0, 2000 - (time - begin));
    $('seconds').textContent = (Math.ceil(left / 100) / 10).toFixed(1);
    $('bar').style.transform = 'scaleX(' + left / 2000 + ')';
    if (left) requestAnimationFrame(frame);
    else match();
  }
  requestAnimationFrame(frame);
}

function match() {
  phase = 'match';
  $('memorize').hidden = true;
  $('match').hidden = false;
  $('match').reset();
  updateGuess();
  title('どんな色だった？');
}

function updateGuess() {
  const [h,s,l] = ['h','s','l'].map(id => $(id).valueAsNumber);
  guess = color(h,s,l);
  $('swatch').style.background = guess.hex;
  $('match').style.setProperty('--color',guess.hex);
  $('s').style.setProperty('--gradient', 'linear-gradient(to right,' + color(h,0,l).hex + ',' + color(h,100,l).hex + ')');
  $('l').style.setProperty('--gradient', 'linear-gradient(to right,black,' + color(h,s,50).hex + ',white)');
  $('hValue').textContent = h + '°';
  $('sValue').textContent = s + '%';
  $('lValue').textContent = l + '%';
}

function addChip(parent, c, label) {
  const chip = document.createElement(label ? 'div' : 'code');
  chip.style.background = c.hex;
  chip.style.color = c.ink;
  if (label) {
    chip.className = 'chip';
    chip.textContent = label;
    const code = document.createElement('code');
    code.textContent = c.hex;
    chip.append(code);
  } else chip.textContent = c.hex;
  parent.append(chip);
}

function submit(event) {
  event.preventDefault();
  if (phase !== 'match') return;
  phase = 'answer';
  const target = targets[results.length];
  const points = score(target,guess);
  results.push({target,guess,points});
  $('swatch').style.background = '';
  $('swatch').removeAttribute('aria-hidden');
  addChip($('swatch'),target,'お題');
  addChip($('swatch'),guess,'あなた');
  $('match').hidden = true;
  $('points').textContent = points;
  $('next').firstElementChild.textContent = results.length === 3 ? '結果を見る' : '次の色を覚える';
  $('answer').hidden = false;
  title(points === 100 ? 'ぴったり！' : points >= 90 ? 'そっくり！' : points >= 75 ? 'おしい！' : points >= 55 ? 'あと一歩！' : '意外な色に！');
}

function finish() {
  phase = 'result';
  total = results.reduce((sum, {points}) => sum + points, 0);
  $('pairs').innerHTML = '<div><span>お題</span><span>あなた</span><span>得点</span></div>';
  for (const {target,guess,points} of results) {
    const row = document.createElement('div');
    addChip(row,target);
    addChip(row,guess);
    const number = document.createElement('b');
    number.textContent = points;
    row.append(number);
    $('pairs').append(row);
  }
  $('comment').textContent = total === 300 ? '満点！ 色の達人' : total >= 270 ? '色の記憶は天才級！' :
    total >= 240 ? '色あわせ上手！' : total >= 210 ? 'いい色センス！' : total >= 165 ? 'なかなかの記憶力！' : '個性派パレット！';
  $('total').textContent = total;
  try {
    const key = 'irooboe-best';
    const previous = JSON.parse(localStorage.getItem(key));
    const best = previous?.day === day ? Math.max(previous.total, total) : total;
    localStorage.setItem(key, JSON.stringify({day,total:best}));
    $('foot').textContent = '今日のベスト　' + best + '点';
  } catch { /* Private browsing can disable storage. */ }
  $('message').textContent = '';
  $('manual').hidden = true;
  $('share').lastElementChild.textContent = navigator.share ? '結果をシェア' : '結果をコピー';
  show('result');
  $('comment').focus({preventScroll:true});
  window.scrollTo(0,0);
}

async function share() {
  const url = new URL('./', location.href).href;
  const text = 'いろおぼえ ' + day.slice(5).replace('-','/') + ' 🎨\n' +
    results.map(r => r.points).join(' + ') + ' = ' + total + ' / 300点\n' +
    '2秒で覚えた色、どこまで再現できる？\n#いろおぼえ';
  $('message').textContent = '';
  $('manual').hidden = true;
  if (navigator.share) {
    try {
      await navigator.share({title:'いろおぼえ',text,url});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text + '\n' + url);
    $('message').textContent = '結果とリンクをコピーしました。';
  } catch {
    $('message').textContent = '下の文を選択してコピーしてください。';
    $('manual').value = text + '\n' + url;
    $('manual').hidden = false;
    $('manual').select();
  }
}

function save() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const ink = '#191916';
  const draw = (text,x,y,size,weight=700,fill=ink) => {
    ctx.fillStyle = fill;
    ctx.font = weight + ' ' + size + 'px "Helvetica Neue",Arial,"Hiragino Sans","Yu Gothic",sans-serif';
    ctx.fillText(text,x,y);
  };
  ctx.fillStyle = '#fffcf2';
  ctx.fillRect(0,0,1080,1350);
  draw('いろおぼえ',64,130,76,900);
  ctx.textAlign = 'right';
  draw(formatDate(day),1012,120,33);
  ctx.textAlign = 'left';
  ctx.fillRect(68,178,944,3);
  draw(total,54,442,260);
  draw('/ 300',530,438,75);
  if ($('flower').naturalWidth) ctx.drawImage($('flower'),788,237,222,222);
  draw('お題',68,560,37);
  draw('あなた',478,560,37);
  draw('得点',927,560,37);
  results.forEach(({target,guess,points},i) => {
    const y = 590 + i * 205;
    [target,guess].forEach((c,j) => {
      const x = 68 + 410 * j;
      ctx.fillStyle = c.hex;
      ctx.fillRect(x,y,410,205);
      draw(c.hex,x+25,y+169,32,700,c.ink);
    });
    ctx.textAlign = 'right';
    draw(points,1012,y+123,58);
    ctx.textAlign = 'left';
  });
  draw('すきま百貨店',68,1292,32);
  ctx.textAlign = 'right';
  draw('IROOBOE',1012,1292,34);
  const a = document.createElement('a');
  a.download = 'irooboe-' + day + '.png';
  a.href = canvas.toDataURL('image/png');
  document.body.append(a);
  a.click();
  a.remove();
}

$('day').textContent = formatDate(dayInJapan());
try {
  const best = JSON.parse(localStorage.getItem('irooboe-best'));
  if (best?.day === dayInJapan()) $('record').textContent = '今日のベスト　' + best.total + ' / 300点';
} catch { /* The game is playable without storage. */ }
$('start').addEventListener('click',start);
$('match').addEventListener('input',updateGuess);
$('match').addEventListener('submit',submit);
$('next').addEventListener('click',() => {
  if (phase !== 'answer') return;
  if (results.length === 3) finish();
  else memorize();
});
$('retry').addEventListener('click',start);
$('share').addEventListener('click',share);
$('save').addEventListener('click',save);
