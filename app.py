#!/usr/bin/env python3
"""土味大管家 · Tacky Butler — a 1990s Chinese personal agent on Fly.io.
Stdlib only. Real working todos/reminders/weather/guestbook, maximum 土味."""
import json, os, random, time, urllib.request, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DATA = Path(os.environ.get("DATA_DIR", ".")) / "data.json"
PORT = int(os.environ.get("PORT", "8080"))

LINES = [
 "你知道你和星星的区别吗？星星在天上，你在我心里。✨",
 "我最近在学游泳，你猜学什么泳？为你赴汤蹈火在所不辞泳。🏊",
 "你累不累啊？你在我脑子里跑了一天了。🏃",
 "近朱者赤，近你者甜。🍬",
 "我对你的爱，就像拖拉机上山，轰轰烈烈。🚜",
 "你是我的优乐美，这样我就可以把你捧在手心里了。🧋",
 "遇见你之后，我再也不想遇见别人了。💘",
 "你属什么的？你属于我的。🐑",
]
FORTUNES = ["大吉大利，今晚吃鸡 🍗","宜：喝奶茶，忌：加班 🧋","财运亨通，红包拿来 🧧",
 "桃花运旺，谨防土味情话 🌸","宜：摸鱼，忌：被老板发现 🐟","诸事皆宜，宜兴羊保佑 🐑"]

def load():
    try: return json.loads(DATA.read_text())
    except Exception: return {"todos":[],"guestbook":[],"visits":0}
def save(d):
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(d, ensure_ascii=False))

def weather(city="Yixing"):
    # Open-Meteo: free, no key. Geocode then forecast; graceful fallback.
    try:
        q = urllib.parse.quote(city)
        with urllib.request.urlopen(f"https://geocoding-api.open-meteo.com/v1/search?name={q}&count=1", timeout=4) as r:
            g = json.load(r)["results"][0]
        url = (f"https://api.open-meteo.com/v1/forecast?latitude={g['latitude']}&longitude={g['longitude']}"
               "&current=temperature_2m,weather_code,wind_speed_10m")
        with urllib.request.urlopen(url, timeout=4) as r:
            c = json.load(r)["current"]
        return {"city": g["name"], "temp": c["temperature_2m"], "wind": c["wind_speed_10m"], "code": c["weather_code"]}
    except Exception:
        try:  # wttr.in fallback, also free/no key
            req = urllib.request.Request(f"https://wttr.in/{urllib.parse.quote(city)}?format=j1",
                                         headers={"User-Agent": "curl"})
            with urllib.request.urlopen(req, timeout=5) as r:
                c = json.load(r)["current_condition"][0]
            return {"city": city, "temp": float(c["temp_C"]), "wind": float(c["windspeedKmph"])}
        except Exception:
            return {"city": city, "temp": None, "note": "老天爷忙线中，请稍后再拨 ☎️"}

HTML = r"""<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>★土味大管家★ Tacky Butler — 欢迎光临 Welcome!</title>
<style>
body{margin:0;font-family:"Comic Sans MS","Microsoft YaHei",cursive,sans-serif;color:#300;
 background:repeating-linear-gradient(45deg,#0a7a2f 0 60px,#c40000 60px 120px,#ffcf00 120px 180px,#ff69b4 180px 240px)}
.wrap{max-width:860px;margin:14px auto;background:#fff8dc;border:8px ridge #ff00aa;padding:14px;
 box-shadow:0 0 0 6px #00c853,0 0 40px #ff0}
h1{text-align:center;font-size:52px;margin:6px;background:linear-gradient(90deg,red,orange,#c90,green,blue,purple);
 -webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:2px 2px 0 #ffe}
.sub{text-align:center;font-size:20px;color:#c40000;font-weight:bold}
marquee{background:#000;color:#0f0;font-size:22px;padding:8px;border:4px dashed #ff0}
.blink{animation:blink 0.7s steps(1) infinite;color:#f00;font-weight:bold}
@keyframes blink{50%{opacity:0}}
.rainbow{height:14px;background:linear-gradient(90deg,red,orange,yellow,green,cyan,blue,violet)}
.card{border:5px groove #ff69b4;background:#fff;padding:12px;margin:14px 0}
.card h2{margin:2px 0 8px;color:#c40000;text-shadow:1px 1px 0 #ffcf00}
button{font-size:22px;padding:12px 22px;border:4px outset #ffcf00;background:linear-gradient(#ffe600,#ff8c00);
 cursor:pointer;border-radius:12px;font-weight:bold}
button:active{border-style:inset}
input,select{font-size:20px;padding:10px;border:3px inset #0a7a2f;width:62%}
li{font-size:20px;margin:6px 0}.done{text-decoration:line-through;color:#888}
.big{font-size:30px;text-align:center}.flower{text-align:center;font-size:34px;letter-spacing:8px}
footer{text-align:center;color:#666}.counter{background:#000;color:#0f0;font-family:monospace;padding:2px 10px;font-size:22px}
</style></head><body><div class="wrap">
<div class="flower">🌺🌸🌺🌸🌺🌸🌺</div>
<h1>★ 土味大管家 ★</h1>
<div class="sub">TACKY BUTLER · 东北大花个人智能体 · 始于1998，土到极致就是潮</div>
<marquee>📢 欢迎光临本站！Welcome to my homepage!! 本站最佳分辨率 800×600 · 请使用 IE 浏览器访问 · 记得收藏本站 Ctrl+D · 访客计数器火热运行中 📢</marquee>
<div class="rainbow"></div>
<p class="big">您是第 <span class="counter" id="visits">000000</span> 位贵客 <span class="blink">NEW!</span></p>
<div class="card"><h2>💌 今日土味情话 / Daily Cheesy Line</h2><p class="big" id="line">加载中…</p>
<p style="text-align:center"><button onclick="newLine()">再来一句！Another one!</button></p></div>
<div class="card"><h2>📋 待办大管家 / To-Do Butler (真能用 Real!)</h2>
<input id="todo" placeholder="输入待办… type a todo"><button onclick="addTodo()">➕ 添加 ADD</button>
<ul id="todos"></ul></div>
<div class="card"><h2>⏰ 提醒大管家 / Reminder Butler</h2>
<input id="rem" placeholder="提醒我… remind me to"><input id="mins" type="number" value="1" style="width:70px"> 分钟后
<button onclick="addRem()">🔔 设定 SET</button><p id="remOut" class="big"></p></div>
<div class="card"><h2>🌤️ 天气大管家 / Weather Butler</h2>
<input id="city" value="Yixing"><button onclick="getWeather()">查天气 CHECK</button>
<p class="big" id="weather">老天爷待命中…</p></div>
<div class="card"><h2>🔮 今日运势 / Fortune</h2><p class="big" id="fortune">点击按钮测运势</p>
<p style="text-align:center"><button onclick="fortune()">🧧 抽签 DRAW</button></p></div>
<div class="card"><h2>📖 留言簿 / Guestbook</h2>
<input id="gbName" placeholder="大名 name" style="width:28%"><input id="gbMsg" placeholder="留言 message" style="width:44%">
<button onclick="sign()">✍️ 签名 SIGN</button><ul id="guestbook"></ul></div>
<div class="rainbow"></div>
<footer>© 1998-2027 土味大管家工作室 · Powered by Fly.io Sprites 🚀 · 本站谢绝转载，违者土味情话伺候</footer>
</div><script>
const $=id=>document.getElementById(id);
async function j(u,o){const r=await fetch(u,o);return r.json()}
async function refresh(){const d=await j('/api/state');$('visits').textContent=String(d.visits).padStart(6,'0');
 $('todos').innerHTML=d.todos.map((t,i)=>`<li class="${t.done?'done':''}">${t.text}
 <button onclick="toggle(${i})">✔</button><button onclick="del(${i})">🗑</button></li>`).join('')||'<li>暂无待办，摸鱼时间！🐟</li>';
 $('guestbook').innerHTML=d.guestbook.slice(-8).reverse().map(g=>`<li>🌸 <b>${g.name}</b>：${g.msg}</li>`).join('')}
async function post(u,b){await j(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});refresh()}
const addTodo=()=>{if($('todo').value)post('/api/todo',{text:$('todo').value});$('todo').value=''};
const toggle=i=>post('/api/todo/toggle',{i});const del=i=>post('/api/todo/delete',{i});
const sign=()=>post('/api/guestbook',{name:$('gbName').value||'无名大侠',msg:$('gbMsg').value});
async function newLine(){$('line').textContent=(await j('/api/line')).line}
async function fortune(){$('fortune').textContent=(await j('/api/fortune')).fortune}
async function getWeather(){$('weather').textContent='拨号上网中…📞';
 const w=await j('/api/weather?city='+encodeURIComponent($('city').value));
 $('weather').textContent=w.temp==null?w.note:`${w.city} 现在 ${w.temp}°C，风速 ${w.wind} km/h，出门记得带外套，老母亲的叮嘱！🧥`}
function addRem(){const m=+$('mins').value||1;$('remOut').textContent=`好的！${m} 分钟后提醒你：${$('rem').value} ⏳`;
 setTimeout(()=>{$('remOut').innerHTML=`<span class="blink">🔔🔔 时间到！${$('rem').value} —— 你知道吗，等待你的每一分钟，都是我对你的思念 💘</span>`;
  try{new AudioContext().createOscillator().connect(new AudioContext().destination)}catch(e){}},m*60000)}
refresh();newLine();getWeather();
</script></body></html>"""

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send_json(self, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(200); self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/":
            d = load(); d["visits"] += 1; save(d)
            b = HTML.encode(); self.send_response(200)
            self.send_header("Content-Type","text/html; charset=utf-8")
            self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b)
        elif u.path == "/api/state": self.send_json(load())
        elif u.path == "/api/line": self.send_json({"line": random.choice(LINES)})
        elif u.path == "/api/fortune": self.send_json({"fortune": random.choice(FORTUNES)})
        elif u.path == "/api/weather":
            city = urllib.parse.parse_qs(u.query).get("city",["Yixing"])[0]
            self.send_json(weather(city))
        elif u.path == "/healthz": self.send_json({"ok": True, "土": "max"})
        else: self.send_response(404); self.end_headers()
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))) or b"{}")
        d = load()
        if self.path == "/api/todo": d["todos"].append({"text":str(body.get("text",""))[:200],"done":False})
        elif self.path == "/api/todo/toggle":
            i = body.get("i",-1)
            if 0 <= i < len(d["todos"]): d["todos"][i]["done"] = not d["todos"][i]["done"]
        elif self.path == "/api/todo/delete":
            i = body.get("i",-1)
            if 0 <= i < len(d["todos"]): d["todos"].pop(i)
        elif self.path == "/api/guestbook":
            d["guestbook"].append({"name":str(body.get("name",""))[:40],"msg":str(body.get("msg",""))[:200]})
        save(d); self.send_json({"ok": True})

if __name__ == "__main__":
    print(f"土味大管家上线 port {PORT} 🌺")
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
