// 土味大管家 Tuwei Butler — a gloriously tacky personal agent on a Fly.io Sprite.
// Zero dependencies, zero-cost rule-engine brain. Todos sync to GitHub Issues
// through a Sprites connector (the GitHub credential never enters this Sprite).
// Weather via Open-Meteo (no API key).
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const GITHUB_REPO = process.env.GITHUB_REPO || 'tuwei-butler-todos';
const MAX_TODOS = 100;
const MAX_GITHUB_ISSUES = 30; // demo safety cap, local todos keep working after

let db = { todos: [], visits: 0, githubCreated: 0 };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch {}
if (!db.todos.length) {
  db.todos = [
    { id: 'seed1', title: '给土味大管家点个赞（不点也行，管家不记仇）', due: null, done: false, createdAt: Date.now(), github: null },
    { id: 'seed2', title: '喝水！多喝热水！', due: null, done: false, createdAt: Date.now(), github: null },
  ];
}
const save = () => { try { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); } catch (e) { console.error('save', e.message); } };
save();

// ---------- Sprites connector gateway (GitHub) ----------
let gwCache = { at: 0, conn: null };
async function githubConn() {
  if (Date.now() - gwCache.at < 30000) return gwCache.conn;
  let conn = null;
  try {
    const r = await fetch('http://sprite.internal/v1/gateway/list', { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json();
      conn = (j.connections || []).find(c => c.provider === 'github') || null;
    }
  } catch (e) { /* not on a Sprite / not connected yet */ }
  gwCache = { at: Date.now(), conn };
  return conn;
}
async function gh(pathname, opts = {}) {
  const conn = await githubConn();
  if (!conn || !conn.gateway_base_url) throw new Error('GitHub connector not connected yet');
  const base = conn.gateway_base_url.replace(/\/$/, '');
  const r = await fetch(base + pathname, {
    ...opts,
    headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'tuwei-butler', 'Content-Type': 'application/json', ...(opts.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = { message: text.slice(0, 200) }; }
  if (!r.ok) { const e = new Error(body.message || ('GitHub ' + r.status)); e.status = r.status; throw e; }
  return body;
}
let repoFullName = null;
async function ensureRepo() {
  if (repoFullName) return repoFullName;
  const me = await gh('/user');
  const full = me.login + '/' + GITHUB_REPO;
  try { await gh('/repos/' + full); }
  catch (e) {
    if (e.status !== 404) throw e;
    await gh('/user/repos', { method: 'POST', body: JSON.stringify({ name: GITHUB_REPO, private: true, description: '土味大管家的待办账本 (todos as GitHub Issues, via Sprites connector)', auto_init: true }) });
  }
  repoFullName = full;
  return full;
}
async function syncTodoToGithub(todo) {
  if (todo.github) return todo.github;
  if (db.githubCreated >= MAX_GITHUB_ISSUES) throw new Error('demo cap reached');
  const repo = await ensureRepo();
  const issue = await gh(`/repos/${repo}/issues`, {
    method: 'POST',
    body: JSON.stringify({
      title: '🧧 ' + todo.title,
      body: `土味大管家记的待办。\n\n- 提醒时间: ${todo.due ? new Date(todo.due).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '没定，缘分到了自然想起'}\n- 记账时间: ${new Date(todo.createdAt).toISOString()}\n\n> 宝宝心里苦，但宝宝不说。管家心里甜，因为你来了。`,
      labels: ['tuwei-butler'],
    }),
  });
  db.githubCreated++;
  todo.github = { repo, number: issue.number, url: issue.html_url };
  save();
  return todo.github;
}
async function closeGithubIssue(todo) {
  if (!todo.github) return;
  await gh(`/repos/${todo.github.repo}/issues/${todo.github.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) });
}

// ---------- Weather (Open-Meteo, no key) ----------
const WMO = {0:'晴空万里☀️',1:'基本晴',2:'多云',3:'阴天',45:'有雾',48:'雾凇',51:'毛毛雨',53:'小雨',55:'中雨',61:'小雨',63:'中雨',65:'大雨',71:'小雪',73:'中雪',75:'大雪',80:'阵雨',81:'阵雨',82:'暴雨',95:'雷阵雨',96:'雷阵雨带冰雹',99:'雷阵雨带冰雹'};
async function weather(city) {
  const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh`, { signal: AbortSignal.timeout(8000) })).json();
  const place = g.results && g.results[0];
  if (!place) throw new Error('没找到这个地方，管家地图上没有哇');
  const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`, { signal: AbortSignal.timeout(8000) })).json();
  return {
    city: place.name, country: place.country || '', admin: place.admin1 || '',
    temp: w.current.temperature_2m, humidity: w.current.relative_humidity_2m,
    wind: w.current.wind_speed_10m, desc: WMO[w.current.weather_code] || ('天气代码' + w.current.weather_code),
    days: w.daily.time.map((d, i) => ({ date: d, max: w.daily.temperature_2m_max[i], min: w.daily.temperature_2m_min[i], rain: w.daily.precipitation_probability_max[i] })),
  };
}
const dressAdvice = t => t >= 28 ? '短袖短裤，冰镇西瓜安排上🍉' : t >= 20 ? '单衣正好，带件薄外套防空调' : t >= 10 ? '毛衣外套，秋裤……看你倔不倔' : t >= 0 ? '羽绒服大棉袄，东北大花袄同款保暖' : '别出门了！被窝才是你的归宿🛏️';

// ---------- Rule-engine brain (zero cost, template romance) ----------
const LOVE = ['你知道你和星星的区别吗？星星在天上，你在我心里✨','我对你的思念，就像拖拉机上山，轰轰烈烈🚜','你累不累？你都在我心里跑了一天了🏃','近朱者赤，近你者甜🍬','管家掐指一算，你今天宜开心，忌皱眉'];
const pick = a => a[Math.floor(Math.random() * a.length)];
async function chat(message) {
  const m = String(message || '').trim();
  if (!m) return '你倒是说话呀，管家耳朵都竖起来了👂';
  let mm;
  if ((mm = m.match(/(?:记(?:个|一下)?待办|待办|记一下|记下来)[:：]?\s*(.+)/)) || (mm = m.match(/^提醒我(.+)$/))) {
    const title = mm[1].trim().slice(0, 120);
    const todo = addTodo(title, null);
    let extra = '';
    try { const g = await syncTodoToGithub(todo); extra = `（已同步到 GitHub Issues #${g.number}，账本妥妥的📒）`; }
    catch { extra = '（先记在管家小本本上，GitHub 账本还没接通）'; }
    return `记下了！「${title}」${extra} ${pick(LOVE)}`;
  }
  if ((mm = m.match(/(.+?)(?:的)?天气(?:怎么样|如何)?[？?]?$/)) || (mm = m.match(/天气[:：]?\s*(.+)/))) {
    const city = (mm[1] || '宜兴').replace(/查一下|看看|今天|明天/g, '').trim() || '宜兴';
    try { const w = await weather(city); return `${w.city}现在 ${w.temp}°C，${w.desc}，湿度${w.humidity}%，风速${w.wind}km/h。管家建议：${dressAdvice(w.temp)}`; }
    catch (e) { return '天气没查着：' + e.message + '。但管家心里永远是晴天☀️'; }
  }
  if (/待办|清单|还有什么事/.test(m)) {
    const open = db.todos.filter(t => !t.done);
    return open.length ? '还没办完的：\n' + open.map((t, i) => `${i + 1}. ${t.title}`).join('\n') : '全部办完啦！你就是效率本效🏆';
  }
  if (/你好|hi|hello/i.test(m)) return '哎哟喂，贵客临门！我是土味大管家，记待办、查天气、到点提醒，样样行。试试跟我说「记待办 买奶茶」或者「宜兴天气」🧧';
  if (/土味情话|情话/.test(m)) return pick(LOVE);
  return `管家听懂了个大概：「${m.slice(0, 60)}」。我会的招式：记待办XXX / XXX天气 / 待办清单 / 土味情话。别嫌我土，土到极致就是潮🌈`;
}

function addTodo(title, due) {
  if (db.todos.length >= MAX_TODOS) db.todos = db.todos.filter(t => !t.done);
  const todo = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: String(title).slice(0, 120), due: due || null, done: false, createdAt: Date.now(), github: null };
  db.todos.unshift(todo); save();
  return todo;
}

// ---------- HTTP ----------
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise(r => { let s = ''; req.on('data', c => { s += c; if (s.length > 65536) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/' && req.method === 'GET') {
      db.visits++; save();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(PAGE);
    }
    if (url.pathname === '/healthz') return json(res, 200, { ok: true, sprite: process.env.SPRITE_NAME || null });
    if (url.pathname === '/api/state') {
      const conn = await githubConn();
      return json(res, 200, { todos: db.todos, visits: db.visits, githubConnected: !!conn, githubRepo: repoFullName });
    }
    if (url.pathname === '/api/todos' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.title || !String(b.title).trim()) return json(res, 400, { error: '待办不能为空，管家记了个寂寞' });
      const todo = addTodo(String(b.title).trim(), b.due ? Number(b.due) : null);
      let githubError = null;
      try { await syncTodoToGithub(todo); } catch (e) { githubError = e.message; }
      return json(res, 201, { todo, githubError });
    }
    const tm = url.pathname.match(/^\/api\/todos\/([\w-]+)$/);
    if (tm && req.method === 'PATCH') {
      const b = await readBody(req);
      const todo = db.todos.find(t => t.id === tm[1]);
      if (!todo) return json(res, 404, { error: '没这条' });
      todo.done = !!b.done; save();
      if (todo.done) { try { await closeGithubIssue(todo); } catch {} }
      return json(res, 200, { todo });
    }
    if (tm && req.method === 'DELETE') {
      db.todos = db.todos.filter(t => t.id !== tm[1]); save();
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/weather') {
      const city = url.searchParams.get('city') || '宜兴';
      try { const w = await weather(city); return json(res, 200, { ...w, advice: dressAdvice(w.temp) }); }
      catch (e) { return json(res, 502, { error: e.message }); }
    }
    if (url.pathname === '/api/chat' && req.method === 'POST') {
      const b = await readBody(req);
      return json(res, 200, { reply: await chat(b.message) });
    }
    if (url.pathname === '/api/github/status') {
      const conn = await githubConn();
      return json(res, 200, { connected: !!conn, repo: repoFullName, created: db.githubCreated });
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 管家没找到这屋');
  } catch (e) { json(res, 500, { error: e.message }); }
});
server.listen(PORT, () => console.log('土味大管家上岗啦 port=' + PORT));

const PAGE = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>🧧 土味大管家 Tuwei Butler 🧧</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:"KaiTi","STKaiti","Comic Sans MS",cursive,sans-serif;
background:#0a7a2f;background-image:radial-gradient(circle at 20px 20px,#ff2d78 12px,transparent 13px),radial-gradient(circle at 60px 60px,#ffd700 10px,transparent 11px),radial-gradient(circle at 100px 20px,#ff6ec7 9px,transparent 10px),radial-gradient(circle at 40px 100px,#00e5ff 8px,transparent 9px);background-size:120px 120px;color:#222}
.lights{display:flex;justify-content:space-around;padding:8px;background:#400}
.lights i{width:18px;height:18px;border-radius:50%;animation:blink .7s infinite alternate}
.lights i:nth-child(4n+1){background:red;box-shadow:0 0 18px red}.lights i:nth-child(4n+2){background:#ffe600;box-shadow:0 0 18px #ffe600;animation-delay:.2s}
.lights i:nth-child(4n+3){background:#00ff66;box-shadow:0 0 18px #00ff66;animation-delay:.4s}.lights i:nth-child(4n){background:#00cfff;box-shadow:0 0 18px #00cfff;animation-delay:.6s}
@keyframes blink{from{opacity:.25;transform:scale(.8)}to{opacity:1;transform:scale(1.15)}}
marquee{background:#d40000;color:#ffe600;font-size:22px;font-weight:bold;padding:8px;border-top:4px dashed gold;border-bottom:4px dashed gold}
h1{text-align:center;font-size:clamp(38px,8vw,72px);margin:18px 8px 4px;background:linear-gradient(90deg,red,orange,#ffe600,green,blue,purple,red);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(3px 3px 0 #fff)}
.sub{text-align:center;color:#fff;font-size:20px;text-shadow:2px 2px #d40000;margin-bottom:14px}
.wrap{max-width:860px;margin:0 auto;padding:0 12px 40px}
.card{background:#fffbe6;border:6px ridge #d40000;border-radius:18px;padding:18px;margin:16px 0;box-shadow:8px 8px 0 rgba(0,0,0,.35)}
.card h2{margin:0 0 12px;color:#d40000;font-size:30px}
input,button{font:inherit}input[type=text],input[type=datetime-local]{width:100%;padding:16px;font-size:20px;border:3px solid #0a7a2f;border-radius:12px;margin:6px 0;background:#fff}
.bigbtn{display:block;width:100%;padding:20px;font-size:28px;font-weight:bold;color:#ffe600;background:linear-gradient(#ff3333,#b30000);border:5px outset gold;border-radius:16px;cursor:pointer;margin:8px 0}
.bigbtn:active{border-style:inset}.green{background:linear-gradient(#19b34b,#046a24)}
.todo{display:flex;gap:10px;align-items:center;background:#fff;border:3px dashed #ff2d78;border-radius:12px;padding:12px;margin:8px 0;font-size:20px}
.todo.done{opacity:.55;text-decoration:line-through}.todo .t{flex:1;word-break:break-word}
.todo button{font-size:22px;padding:10px 14px;border-radius:10px;cursor:pointer}
.due{color:#b30000;font-size:15px}.gh{color:#046a24;font-size:15px}
#chatlog{background:#000;color:#00ff66;font-family:monospace;padding:14px;border-radius:12px;min-height:110px;white-space:pre-wrap;font-size:17px}
#weatherOut{font-size:22px;line-height:1.7}
.badge{display:inline-block;background:#ffe600;border:3px solid #d40000;border-radius:999px;padding:4px 14px;font-weight:bold;margin:4px}
footer{text-align:center;color:#fff;text-shadow:1px 1px #000;padding:20px;font-size:17px}
#popup{display:none;position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9}
#popup .box{background:#fffbe6;border:8px ridge gold;border-radius:20px;max-width:420px;margin:18vh auto;padding:26px;text-align:center;font-size:24px}
.spin{display:inline-block;animation:spin 3s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style></head><body>
<div class="lights">${'<i></i>'.repeat(24)}</div>
<marquee scrollamount="9">🧧 欢迎光临土味大管家 🧧 记待办 · 查天气 · 到点提醒 🧧 土到极致就是潮 🧧 本管家运行在 Fly.io Sprite 上 🧧 待办同步 GitHub Issues 🧧</marquee>
<h1>土味大管家</h1>
<div class="sub">Tuwei Butler · 您的贴心小棉袄（东北大花袄版）<span class="spin">🌸</span></div>
<div style="text-align:center"><span class="badge" id="ghBadge">GitHub 账本：打听中…</span><span class="badge" id="visitBadge">第 ? 位贵客</span></div>
<div class="wrap">
<section class="card"><h2>💬 跟管家说话</h2>
<div id="chatlog">管家：哎哟喂，贵客临门！试试「记待办 买奶茶」「宜兴天气」「土味情话」</div>
<input type="text" id="chatIn" placeholder="跟管家说点啥…">
<button class="bigbtn" onclick="sendChat()">📣 喊管家</button></section>

<section class="card"><h2>📒 记待办（同步 GitHub Issues）</h2>
<input type="text" id="todoIn" placeholder="要办啥事儿？">
<label style="font-size:18px">⏰ 提醒时间（可不填）<input type="datetime-local" id="dueIn"></label>
<button class="bigbtn green" onclick="addTodo()">✅ 记上！</button>
<div id="todos"></div></section>

<section class="card"><h2>🌤️ 查天气（免 key 公共接口）</h2>
<input type="text" id="cityIn" value="宜兴" placeholder="哪个城市？">
<button class="bigbtn" onclick="getWeather()">🔭 管家掐指一算</button>
<div id="weatherOut"></div></section>
</div>
<footer>🧧 土味大管家 · 运行在 Fly.io Sprites · 待办账本 = GitHub Issues（Sprites connector，密钥不进 Sprite）· 天气 = Open-Meteo 🧧<br>丑，是我们故意的。好用，也是故意的。</footer>
<div id="popup"><div class="box"><div style="font-size:52px">⏰🧧⏰</div><p id="popupText"></p><button class="bigbtn" onclick="document.getElementById('popup').style.display='none'">知道了，管家最好了</button></div></div>
<script>
const $=id=>document.getElementById(id);let todos=[],reminded=new Set(JSON.parse(localStorage.getItem('reminded')||'[]'));
async function load(){const s=await(await fetch('/api/state')).json();todos=s.todos;
 $('ghBadge').textContent=s.githubConnected?'📒 GitHub 账本：已接通'+(s.githubRepo?'（'+s.githubRepo+'）':''):'📒 GitHub 账本：还没接通（先记小本本）';
 $('visitBadge').textContent='🧧 第 '+s.visits+' 位贵客';
 $('todos').innerHTML=todos.map(t=>'<div class="todo'+(t.done?' done':'')+'"><button onclick="toggleTodo(\\''+t.id+'\\','+(!t.done)+')">'+(t.done?'↩️':'✔️')+'</button><div class="t">'+esc(t.title)+(t.due?'<div class="due">⏰ '+new Date(t.due).toLocaleString()+'</div>':'')+(t.github?'<div class="gh">📒 GitHub Issue #'+t.github.number+'</div>':'')+'</div><button onclick="delTodo(\\''+t.id+'\\')">🗑️</button></div>').join('')||'<p style="font-size:20px">空空如也，管家闲得嗑瓜子</p>';}
function esc(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function addTodo(){const title=$('todoIn').value.trim();if(!title)return alert('写点啥再记呀');
 const due=$('dueIn').value?new Date($('dueIn').value).getTime():null;
 const r=await(await fetch('/api/todos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,due})})).json();
 $('todoIn').value='';$('dueIn').value='';await load();
 alert(r.todo.github?'记上了！还同步到 GitHub Issues #'+r.todo.github.number+' 📒':'记在小本本上了！'+(r.githubError?'（GitHub：'+r.githubError+'）':''));}
async function toggleTodo(id,done){await fetch('/api/todos/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({done})});load()}
async function delTodo(id){await fetch('/api/todos/'+id,{method:'DELETE'});load()}
async function getWeather(){$('weatherOut').textContent='管家正在夜观天象…🔭';
 const w=await(await fetch('/api/weather?city='+encodeURIComponent($('cityIn').value||'宜兴'))).json();
 $('weatherOut').innerHTML=w.error?'没查着：'+esc(w.error):'<b>'+esc(w.city)+'</b> 现在 <b>'+w.temp+'°C</b> '+esc(w.desc)+'，湿度 '+w.humidity+'%，风速 '+w.wind+' km/h<br>👕 管家建议：'+esc(w.advice)+'<br>'+w.days.map(d=>'📅 '+d.date+'：'+d.min+'~'+d.max+'°C，降雨概率 '+d.rain+'%').join('<br>');}
async function sendChat(){const m=$('chatIn').value.trim();if(!m)return;$('chatIn').value='';
 $('chatlog').textContent+='\\n你：'+m+'\\n管家思考中…';
 const r=await(await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
 $('chatlog').textContent=$('chatlog').textContent.replace('管家思考中…','管家：'+r.reply);load();}
$('chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat()});
$('todoIn').addEventListener('keydown',e=>{if(e.key==='Enter')addTodo()});
if('Notification' in window&&Notification.permission==='default')Notification.requestPermission();
setInterval(()=>{const now=Date.now();for(const t of todos){if(!t.done&&t.due&&t.due<=now&&!reminded.has(t.id)){reminded.add(t.id);localStorage.setItem('reminded',JSON.stringify([...reminded]));
 $('popupText').textContent='到点啦！「'+t.title+'」——你知道你和星星的区别吗？星星在天上，你在管家心里✨';
 $('popup').style.display='block';
 if('Notification' in window&&Notification.permission==='granted')new Notification('🧧 土味大管家提醒',{body:t.title});}}},5000);
load();getWeather();
</script></body></html>`;
