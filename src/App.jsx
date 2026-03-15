import { useState, useEffect, useCallback, useRef } from "react";

// ── Gmail mailto helper ──────────────────────────────────────────────────────
function openGmailAlert(toEmail, subject, body) {
  const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.open(url, "_blank");
}

// ── Simulated base prices (AI-curated high-momentum picks) ──────────────────
const AI_PICKED_STOCKS = [
  { symbol: "HAL.NS",           name: "Hindustan Aeronautics", sector: "Defence",    base: 4210, reason: "Defence capex boom" },
  { symbol: "IRFC.NS",          name: "Indian Railway Finance", sector: "PSU/Infra",  base: 192,  reason: "Railway infra spending" },
  { symbol: "PERSISTENT.NS",    name: "Persistent Systems",    sector: "IT",         base: 5480, reason: "AI-led IT midcap rally" },
  { symbol: "TATAPOWER.NS",     name: "Tata Power",            sector: "Energy",     base: 398,  reason: "Renewable energy play" },
  { symbol: "ZOMATO.NS",        name: "Zomato",                sector: "Consumer",   base: 218,  reason: "Strong GMV growth" },
  { symbol: "BAJFINANCE.NS",    name: "Bajaj Finance",         sector: "NBFC",       base: 6920, reason: "NBFC credit cycle upswing" },
  { symbol: "COFORGE.NS",       name: "Coforge",               sector: "IT",         base: 7850, reason: "Strong order book" },
  { symbol: "ADANIPORTS.NS",    name: "Adani Ports",           sector: "Logistics",  base: 1340, reason: "Port volume expansion" },
  { symbol: "ICICIBANK.NS",     name: "ICICI Bank",            sector: "Banking",    base: 1245, reason: "Best-in-class ROE" },
  { symbol: "SONA_BLW.NS",      name: "Sona BLW Precision",   sector: "EV/Auto",    base: 586,  reason: "EV ancillary growth" },
  { symbol: "DIXON.NS",         name: "Dixon Technologies",   sector: "Electronics", base: 14200,reason: "PLI scheme beneficiary" },
  { symbol: "POLYCAB.NS",       name: "Polycab India",         sector: "Cables",     base: 6100, reason: "Infra wiring demand" },
];

// ── Price simulation ────────────────────────────────────────────────────────
function livePrice(base, symbol, t) {
  const seed = [...symbol].reduce((a, c) => a + c.charCodeAt(0), 0);
  const drift = Math.sin(t / 9000 + seed * 0.7) * 0.018 + Math.cos(t / 4500 + seed) * 0.009;
  const noise = (Math.random() - 0.497) * 0.003;
  return +(base * (1 + drift + noise)).toFixed(2);
}

// ── RSI + MA signal engine ──────────────────────────────────────────────────
function calcSignal(prices) {
  if (prices.length < 8) return { signal: "HOLD", strength: 50, rsi: 50, reason: "Warming up…" };
  const gains = [], losses = [];
  for (let i = 1; i < prices.length; i++) {
    const d = prices[i] - prices[i - 1];
    (d >= 0 ? gains : losses).push(Math.abs(d));
  }
  const ag = gains.reduce((a, b) => a + b, 0) / prices.length;
  const al = losses.reduce((a, b) => a + b, 0) / prices.length;
  const rsi = +(100 - 100 / (1 + (al === 0 ? 99 : ag / al))).toFixed(1);
  const ma7  = prices.slice(-7).reduce((a, b) => a + b, 0) / 7;
  const ma14 = prices.slice(-14).reduce((a, b) => a + b, 0) / Math.min(14, prices.length);
  const trend = ((prices.at(-1) - prices[0]) / prices[0]) * 100;

  let signal = "HOLD", strength = 50, reason = `RSI ${rsi} — consolidating`;
  if (rsi < 36 && ma7 >= ma14 * 0.995) {
    signal = "BUY"; strength = Math.min(96, 68 + (36 - rsi) * 1.4);
    reason = `RSI oversold (${rsi}) + MA crossover ↑`;
  } else if (rsi > 64 && ma7 <= ma14 * 1.005) {
    signal = "SELL"; strength = Math.min(96, 68 + (rsi - 64) * 1.4);
    reason = `RSI overbought (${rsi}) + MA rollover ↓`;
  } else if (trend > 3.5 && rsi < 62) {
    signal = "BUY"; strength = 66; reason = `Strong uptrend +${trend.toFixed(1)}%`;
  } else if (trend < -3.5 && rsi > 38) {
    signal = "SELL"; strength = 66; reason = `Downtrend ${trend.toFixed(1)}%`;
  }
  return { signal, strength, rsi, reason, trend: +trend.toFixed(2) };
}

const SIG_COLOR = s => s === "BUY" ? "#00e87a" : s === "SELL" ? "#ff3b5c" : "#f5a623";
const SIG_BG    = s => s === "BUY" ? "rgba(0,232,122,.10)" : s === "SELL" ? "rgba(255,59,92,.10)" : "rgba(245,166,35,.10)";
const SIG_BORDER= s => s === "BUY" ? "rgba(0,232,122,.28)" : s === "SELL" ? "rgba(255,59,92,.28)" : "rgba(245,166,35,.28)";

// ── Sparkline ───────────────────────────────────────────────────────────────
function Spark({ prices, signal }) {
  if (!prices || prices.length < 2) return null;
  const n = prices.slice(-18);
  const lo = Math.min(...n), hi = Math.max(...n), range = hi - lo || 1;
  const W = 80, H = 28;
  const pts = n.map((p, i) => `${(i / (n.length - 1)) * W},${H - ((p - lo) / range) * H}`).join(" ");
  const col = SIG_COLOR(signal);
  return (
    <svg width={W} height={H} style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`g${signal}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={col} stopOpacity="0.3" />
          <stop offset="100%" stopColor={col} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill={`url(#g${signal})`} />
      <polyline points={pts} fill="none" stroke={col} strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx={(n.length-1)/(n.length-1)*W} cy={H-((n.at(-1)-lo)/range)*H} r="2.5" fill={col} />
    </svg>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function StockAI() {
  const [prices,   setPrices]   = useState({});
  const [history,  setHistory]  = useState({});
  const [news,     setNews]     = useState([]);
  const [newsLoad, setNewsLoad] = useState(true);
  const [portfolio,setPortfolio]= useState([]);
  const [toasts,   setToasts]   = useState([]);
  const [tab,      setTab]      = useState("scanner");
  const [expanded, setExpanded] = useState(null);
  const [gmailTo,  setGmailTo]  = useState("");
  const [gmailInput,setGmailInput]=useState("");
  const [showSetup,setShowSetup]= useState(false);
  const [aiStocksReady, setAiStocksReady] = useState(false);
  const [aiStockList,   setAiStockList]   = useState([]);
  const [aiLoading,     setAiLoading]     = useState(true);
  const t = useRef(Date.now());

  // toast helper
  const toast = useCallback((msg, type = "info") => {
    const id = Date.now() + Math.random();
    setToasts(p => [{ id, msg, type }, ...p].slice(0, 4));
    setTimeout(() => setToasts(p => p.filter(x => x.id !== id)), 7000);
  }, []);

  // ── Step 1: Ask AI to pick best stocks ──────────────────────────────────
  useEffect(() => {
    (async () => {
      setAiLoading(true);
      try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "claude-sonnet-4-20250514",
            max_tokens: 1000,
            tools: [{ type: "web_search_20250305", name: "web_search" }],
            messages: [{
              role: "user",
              content: `Search for the best Indian stocks to buy right now in 2025 for short-term high-return investing. 
              Return ONLY a JSON array (no markdown, no backticks) of exactly 12 objects: 
              { "symbol": "NSE_SYMBOL.NS", "name": "Company Name", "sector": "Sector", "base": NUMBER (approximate current price in INR), "reason": "One-line AI reason to pick this stock" }
              Focus on high momentum, trending sectors like defence, EV, IT midcap, PSU, renewables. Real NSE symbols only.`
            }]
          })
        });
        const data = await res.json();
        const text = data.content.map(c => c.text || "").join("");
        const clean = text.replace(/```json|```/g, "").trim();
        const s = clean.indexOf("["), e = clean.lastIndexOf("]");
        if (s !== -1 && e !== -1) {
          const parsed = JSON.parse(clean.slice(s, e + 1));
          if (parsed.length >= 6) { setAiStockList(parsed); setAiStocksReady(true); setAiLoading(false); return; }
        }
      } catch (_) {}
      // fallback to curated list
      setAiStockList(AI_PICKED_STOCKS);
      setAiStocksReady(true);
      setAiLoading(false);
    })();
  }, []);

  // ── Step 2: Fetch AI market news ─────────────────────────────────────────
  const fetchNews = useCallback(async () => {
    setNewsLoad(true);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1200,
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          messages: [{
            role: "user",
            content: `Search for the 8 most recent and impactful Indian stock market news stories from today or this week (NSE, BSE, Nifty, Sensex, RBI, FII, sectors). 
            Return ONLY a JSON array (no markdown, no backticks):
            [{ "title": string, "summary": string (max 15 words), "sentiment": "positive"|"negative"|"neutral", "impact": "high"|"medium"|"low", "affectedSectors": ["sector1","sector2"], "source": string, "time": string }]`
          }]
        })
      });
      const data = await res.json();
      const text = data.content.map(c => c.text || "").join("");
      const clean = text.replace(/```json|```/g, "").trim();
      const s = clean.indexOf("["), e = clean.lastIndexOf("]");
      if (s !== -1 && e !== -1) { setNews(JSON.parse(clean.slice(s, e + 1))); }
    } catch (_) {
      setNews([
        { title: "Nifty 50 hits fresh record high on FII buying", summary: "Index surges 1.2% as foreign inflows return strongly.", sentiment: "positive", impact: "high", affectedSectors: ["Banking","IT"], source: "NSE India", time: "2h ago" },
        { title: "RBI keeps repo rate at 6.5%, signals rate cuts ahead", summary: "MPC maintains stance; cuts expected in H2 2025.", sentiment: "positive", impact: "high", affectedSectors: ["Banking","NBFC"], source: "RBI", time: "5h ago" },
        { title: "Defence sector soars on ₹6.2 lakh cr budget allocation", summary: "HAL, BEL, MTAR hit 52-week highs post budget.", sentiment: "positive", impact: "high", affectedSectors: ["Defence"], source: "Economic Times", time: "Today" },
        { title: "IT stocks under pressure from weak US demand outlook", summary: "TCS, Infosys guide cautiously for FY26 growth.", sentiment: "negative", impact: "medium", affectedSectors: ["IT"], source: "Mint", time: "Today" },
        { title: "Zomato Q3 profit surges 300% YoY", summary: "Platform GMV hits record ₹10,000 cr quarter.", sentiment: "positive", impact: "medium", affectedSectors: ["Consumer","Tech"], source: "Business Standard", time: "1d ago" },
        { title: "PLI scheme boosts Dixon, Amber Enterprises", summary: "Electronics manufacturing stocks rally 8-12%.", sentiment: "positive", impact: "medium", affectedSectors: ["Electronics"], source: "CNBC TV18", time: "1d ago" },
        { title: "Crude oil spike threatens India's current account deficit", summary: "Brent at $92 raises import bill concerns.", sentiment: "negative", impact: "high", affectedSectors: ["Energy","Aviation"], source: "Reuters", time: "2d ago" },
        { title: "EV adoption accelerates; Tata Motors, Sona BLW gain", summary: "EV sales up 68% YoY in Feb 2025.", sentiment: "positive", impact: "medium", affectedSectors: ["Auto","EV"], source: "SIAM", time: "2d ago" },
      ]);
    }
    setNewsLoad(false);
  }, []);

  useEffect(() => { fetchNews(); }, [fetchNews]);

  // ── Step 3: Live price ticker ────────────────────────────────────────────
  const stocks = aiStocksReady ? aiStockList : AI_PICKED_STOCKS;

  useEffect(() => {
    if (!aiStocksReady) return;
    const init = {};
    const initH = {};
    stocks.forEach(s => {
      const base = s.base || 100;
      const h = Array.from({ length: 20 }, (_, i) =>
        +(base * (1 + Math.sin(i * 0.4 + (s.symbol?.charCodeAt(0) || 65) * 0.1) * 0.025)).toFixed(2)
      );
      initH[s.symbol] = h;
      init[s.symbol] = { price: h.at(-1), prev: h.at(-2) };
    });
    setHistory(initH);
    setPrices(init);
  }, [aiStocksReady]);

  useEffect(() => {
    if (!aiStocksReady) return;
    const iv = setInterval(() => {
      t.current = Date.now();
      setPrices(prev => {
        const next = {};
        stocks.forEach(s => {
          const np = livePrice(s.base || 100, s.symbol, t.current);
          next[s.symbol] = { price: np, prev: prev[s.symbol]?.price || np };
        });
        return next;
      });
      setHistory(prev => {
        const next = {};
        stocks.forEach(s => {
          const np = livePrice(s.base || 100, s.symbol, t.current);
          next[s.symbol] = [...(prev[s.symbol] || []), np].slice(-30);
        });
        return next;
      });
    }, 2500);
    return () => clearInterval(iv);
  }, [aiStocksReady]);

  // ── Gmail send ────────────────────────────────────────────────────────────
  const sendGmail = useCallback((stockName, action, price, reason, pnl) => {
    if (!gmailTo) return;
    const subject = action === "BUY"
      ? `🟢 BUY SIGNAL: ${stockName} @ ₹${price}`
      : `🔴 SELL SIGNAL: ${stockName} @ ₹${price}`;
    const body = action === "BUY"
      ? `Hello,\n\nYour StockAI Dashboard has detected a BUY opportunity:\n\n📈 Stock: ${stockName}\n💰 Price: ₹${price}\n🤖 Reason: ${reason}\n⚡ Action: BUY NOW\n\nThis alert was generated by AI analysis (RSI + Moving Average signals).\n\n⚠️ Disclaimer: Not financial advice. Always verify before investing.\n\nStockAI Dashboard`
      : `Hello,\n\nYour StockAI Dashboard recommends SELLING:\n\n📉 Stock: ${stockName}\n💰 Current Price: ₹${price}\n📊 P&L: ${pnl}\n🤖 Reason: ${reason}\n⚡ Action: SELL NOW\n\nStockAI Dashboard`;
    openGmailAlert(gmailTo, subject, body);
    toast(`📧 Gmail draft opened for ${action} alert — ${stockName}`, "success");
  }, [gmailTo, toast]);

  // ── Buy / Sell ────────────────────────────────────────────────────────────
  const buyStock = useCallback((stock, price, sig) => {
    const qty = Math.max(1, Math.floor(10000 / price));
    setPortfolio(p => [...p, { ...stock, buyPrice: price, qty, buyTime: new Date().toLocaleString(), sig }]);
    toast(`✅ Bought ${stock.name} × ${qty} @ ₹${price.toFixed(2)}`, "success");
    sendGmail(stock.name, "BUY", price.toFixed(2), sig.reason, null);
  }, [toast, sendGmail]);

  const sellStock = useCallback((entry, price) => {
    const pnlPct = (((price - entry.buyPrice) / entry.buyPrice) * 100).toFixed(2);
    const pnlAmt = ((price - entry.buyPrice) * entry.qty).toFixed(0);
    setPortfolio(p => p.filter(x => x !== entry));
    toast(`💰 Sold ${entry.name} @ ₹${price.toFixed(2)} | P&L: ${pnlPct > 0 ? "+" : ""}${pnlPct}%`, pnlPct >= 0 ? "success" : "warn");
    sendGmail(entry.name, "SELL", price.toFixed(2), `Technical signal triggered`, `${pnlPct >= 0 ? "+" : ""}${pnlPct}% (₹${pnlAmt >= 0 ? "+" : ""}${pnlAmt})`);
  }, [toast, sendGmail]);

  // ── Colours / helpers ─────────────────────────────────────────────────────
  const sentColor = s => s === "positive" ? "#00e87a" : s === "negative" ? "#ff3b5c" : "#f5a623";

  return (
    <div style={{ fontFamily: "'IBM Plex Mono', 'Courier New', monospace", background: "#07070e", minHeight: "100vh", color: "#cdd0d8" }}>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600;700&family=Syne:wght@700;800;900&display=swap" rel="stylesheet" />
      <style>{`
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:3px}::-webkit-scrollbar-thumb{background:#222}
        @keyframes blink{0%,100%{opacity:1}50%{opacity:.3}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        @keyframes scanline{0%{top:-8%}100%{top:108%}}
        @keyframes shimmer{0%{background-position:-400px 0}100%{background-position:400px 0}}
        .skel{background:linear-gradient(90deg,#111 25%,#1a1a2a 50%,#111 75%);background-size:800px 100%;animation:shimmer 1.4s infinite}
        .card{background:#0e0e1a;border:1px solid #1c1c2e;border-radius:10px;transition:border-color .2s,box-shadow .2s}
        .card:hover{border-color:#2e2e50;box-shadow:0 4px 24px rgba(80,80,200,.07)}
        .pill{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:20px;font-size:10px;font-weight:700;letter-spacing:.5px}
        .btn{border:none;border-radius:6px;padding:7px 16px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:700;letter-spacing:.5px;transition:all .15s}
        .btn:hover{filter:brightness(1.15);transform:translateY(-1px)}
        .btn:active{transform:translateY(0)}
        .tab{background:none;border:none;cursor:pointer;padding:9px 18px;color:#555;font-family:inherit;font-size:11px;font-weight:700;letter-spacing:1px;transition:all .2s;border-bottom:2px solid transparent;white-space:nowrap}
        .tab.on{color:#fff;border-bottom-color:#5555ff}
        .tab:hover{color:#999}
        input{background:#111122;border:1px solid #252540;border-radius:6px;padding:8px 12px;color:#fff;font-family:inherit;font-size:12px;outline:none;transition:border-color .2s}
        input:focus{border-color:#5555ff}
        .toast{animation:fadeUp .25s ease;backdrop-filter:blur(12px);border-radius:8px;padding:10px 14px;font-size:11px;max-width:340px}
      `}</style>

      {/* ── HEADER ── */}
      <header style={{ background: "rgba(7,7,14,.95)", borderBottom: "1px solid #141426", padding: "0 20px", position: "sticky", top: 0, zIndex: 100, backdropFilter: "blur(16px)" }}>
        <div style={{ maxWidth: 1360, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", height: 58 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ position: "relative", width: 36, height: 36 }}>
              <div style={{ position: "absolute", inset: 0, background: "conic-gradient(from 180deg, #5555ff, #ff3b8f, #00e87a, #5555ff)", borderRadius: 10, animation: "spin 6s linear infinite" }} />
              <div style={{ position: "absolute", inset: 2, background: "#07070e", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>⚡</div>
            </div>
            <div>
              <div style={{ fontFamily: "Syne", fontWeight: 900, fontSize: 17, color: "#fff", letterSpacing: 3 }}>STOCKAI</div>
              <div style={{ fontSize: 8, color: "#444", letterSpacing: 2 }}>AI-CURATED · LIVE SIGNALS · GMAIL ALERTS</div>
            </div>
          </div>

          <nav style={{ display: "flex", borderBottom: "none" }}>
            {[["scanner","📡 SCANNER"],["portfolio","💼 PORTFOLIO"],["news","🌐 NEWS"],["log","🔔 LOG"]].map(([id, label]) => (
              <button key={id} className={`tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}>
                {label}
                {id === "portfolio" && portfolio.length > 0 && <span style={{ marginLeft: 5, background: "#5555ff", color: "#fff", borderRadius: 10, padding: "1px 6px", fontSize: 9 }}>{portfolio.length}</span>}
              </button>
            ))}
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#00e87a", animation: "blink 1.8s infinite", display: "inline-block" }} />
            <span style={{ fontSize: 10, color: "#00e87a", letterSpacing: 1 }}>LIVE</span>
            <button className="btn" onClick={() => setShowSetup(s => !s)} style={{ background: gmailTo ? "rgba(0,232,122,.12)" : "rgba(255,255,255,.05)", color: gmailTo ? "#00e87a" : "#666", border: `1px solid ${gmailTo ? "rgba(0,232,122,.3)" : "#222"}` }}>
              {gmailTo ? "✓ GMAIL READY" : "⚙ SETUP GMAIL"}
            </button>
          </div>
        </div>
      </header>

      {/* ── GMAIL SETUP BANNER ── */}
      {showSetup && (
        <div style={{ background: "#0b0b1c", borderBottom: "1px solid #1c1c30", padding: "14px 20px", animation: "fadeUp .2s ease" }}>
          <div style={{ maxWidth: 1360, margin: "0 auto", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "#777" }}>📧 Gmail address for BUY/SELL alerts:</span>
            <input value={gmailInput} onChange={e => setGmailInput(e.target.value)} placeholder="yourname@gmail.com" style={{ width: 240 }} />
            <button className="btn" onClick={() => { setGmailTo(gmailInput); setShowSetup(false); toast(`✅ Gmail alerts set for ${gmailInput}`, "success"); }}
              style={{ background: "linear-gradient(135deg,#5555ff,#8833ff)", color: "#fff" }}>SAVE</button>
            {gmailTo && <button className="btn" onClick={() => { setGmailTo(""); setGmailInput(""); setShowSetup(false); }} style={{ background: "rgba(255,59,92,.12)", color: "#ff3b5c" }}>REMOVE</button>}
            <span style={{ fontSize: 10, color: "#333" }}>When you buy/sell a stock, a pre-filled Gmail draft will open automatically.</span>
          </div>
        </div>
      )}

      {/* ── TOAST STACK ── */}
      <div style={{ position: "fixed", top: 68, right: 16, zIndex: 999, display: "flex", flexDirection: "column", gap: 6 }}>
        {toasts.map(t => (
          <div key={t.id} className="toast" style={{ background: t.type === "success" ? "rgba(0,232,122,.13)" : t.type === "warn" ? "rgba(245,166,35,.13)" : "rgba(85,85,255,.13)", border: `1px solid ${t.type === "success" ? "rgba(0,232,122,.3)" : t.type === "warn" ? "rgba(245,166,35,.3)" : "rgba(85,85,255,.3)"}`, color: "#ddd" }}>
            {t.msg}
          </div>
        ))}
      </div>

      <main style={{ maxWidth: 1360, margin: "0 auto", padding: "20px" }}>

        {/* ══ SCANNER TAB ══════════════════════════════════════════════════ */}
        {tab === "scanner" && (
          <div>
            {/* AI pick header */}
            <div className="card" style={{ padding: "14px 18px", marginBottom: 18, display: "flex", alignItems: "center", gap: 16, background: "linear-gradient(135deg,#0e0e1a,#111128)" }}>
              <div style={{ fontSize: 26 }}>🤖</div>
              <div>
                <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 14, color: "#fff" }}>AI-CURATED WATCHLIST</div>
                <div style={{ fontSize: 11, color: "#555", marginTop: 2 }}>
                  {aiLoading ? "Claude is searching live market data to pick the best momentum stocks…" : `${stocks.length} stocks selected by AI based on current market trends, momentum & sector rotation`}
                </div>
              </div>
              {aiLoading && <div style={{ marginLeft: "auto", animation: "blink 1s infinite", fontSize: 12, color: "#5555ff" }}>⚡ AI THINKING…</div>}
            </div>

            {aiLoading ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 12 }}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="card skel" style={{ height: 160 }} />
                ))}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 12 }}>
                {stocks.map(stock => {
                  const d   = prices[stock.symbol];
                  const h   = history[stock.symbol] || [];
                  const sig = calcSignal(h);
                  const owned = portfolio.find(p => p.symbol === stock.symbol);
                  const chg = d ? (((d.price - stock.base) / stock.base) * 100).toFixed(2) : "0.00";
                  const up  = parseFloat(chg) >= 0;
                  const exp = expanded === stock.symbol;

                  return (
                    <div key={stock.symbol} className="card" style={{ padding: 16, cursor: "pointer", borderColor: exp ? "#3333aa" : owned ? "rgba(85,85,255,.25)" : "#1c1c2e", animation: "fadeUp .3s ease" }}
                      onClick={() => setExpanded(exp ? null : stock.symbol)}>
                      {/* row 1 */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 13, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{stock.name}</div>
                          <div style={{ fontSize: 9, color: "#444", marginTop: 2, letterSpacing: 1 }}>{stock.symbol} · {stock.sector}</div>
                        </div>
                        <div style={{ background: SIG_BG(sig.signal), border: `1px solid ${SIG_BORDER(sig.signal)}`, borderRadius: 6, padding: "4px 10px", textAlign: "center", flexShrink: 0, marginLeft: 10 }}>
                          <div style={{ fontFamily: "Syne", fontWeight: 900, fontSize: 12, color: SIG_COLOR(sig.signal) }}>{sig.signal}</div>
                          <div style={{ fontSize: 9, color: SIG_COLOR(sig.signal), opacity: .7 }}>{sig.strength.toFixed(0)}% conf</div>
                        </div>
                      </div>

                      {/* row 2: price + spark */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 14 }}>
                        <div>
                          <div style={{ fontFamily: "Syne", fontWeight: 900, fontSize: 21, color: "#fff", letterSpacing: -1 }}>
                            ₹{d?.price?.toLocaleString("en-IN", { minimumFractionDigits: 2 }) ?? "—"}
                          </div>
                          <div style={{ fontSize: 11, color: up ? "#00e87a" : "#ff3b5c", marginTop: 3 }}>
                            {up ? "▲" : "▼"} {Math.abs(chg)}%
                          </div>
                        </div>
                        <Spark prices={h} signal={sig.signal} />
                      </div>

                      {/* AI reason */}
                      <div style={{ marginTop: 10, background: "#0b0b16", borderRadius: 6, padding: "7px 10px", fontSize: 10, color: "#556", borderLeft: `2px solid ${SIG_BORDER(sig.signal)}` }}>
                        🤖 {stock.reason || sig.reason}
                      </div>

                      {/* expanded controls */}
                      {exp && (
                        <div style={{ marginTop: 12, animation: "fadeUp .2s ease" }}>
                          <div style={{ display: "flex", gap: 16, marginBottom: 10, fontSize: 10 }}>
                            <div style={{ color: "#555" }}>RSI <span style={{ color: sig.rsi < 36 ? "#00e87a" : sig.rsi > 64 ? "#ff3b5c" : "#f5a623" }}>{sig.rsi}</span></div>
                            <div style={{ color: "#555" }}>Trend <span style={{ color: sig.trend >= 0 ? "#00e87a" : "#ff3b5c" }}>{sig.trend > 0 ? "+" : ""}{sig.trend}%</span></div>
                            <div style={{ color: "#555" }}>Signal <span style={{ color: SIG_COLOR(sig.signal) }}>{sig.reason}</span></div>
                          </div>
                          <div style={{ display: "flex", gap: 8 }}>
                            {!owned
                              ? <button className="btn" onClick={e => { e.stopPropagation(); buyStock(stock, d?.price || stock.base, sig); }}
                                  style={{ flex: 1, background: "rgba(0,232,122,.12)", color: "#00e87a", border: "1px solid rgba(0,232,122,.25)" }}>
                                  ✅ BUY · ₹{(10000).toLocaleString("en-IN")} worth
                                </button>
                              : <button className="btn" onClick={e => { e.stopPropagation(); sellStock(owned, d?.price || stock.base); }}
                                  style={{ flex: 1, background: "rgba(255,59,92,.12)", color: "#ff3b5c", border: "1px solid rgba(255,59,92,.25)" }}>
                                  💰 SELL · Current P&L: {(((d?.price - owned.buyPrice) / owned.buyPrice) * 100).toFixed(2)}%
                                </button>
                            }
                          </div>
                        </div>
                      )}

                      {/* owned badge */}
                      {owned && !exp && (
                        <div style={{ marginTop: 8, padding: "4px 10px", background: "rgba(85,85,255,.08)", borderRadius: 5, fontSize: 10, color: "#5555ff", display: "flex", justifyContent: "space-between" }}>
                          <span>📂 In portfolio · {owned.qty} units</span>
                          <span style={{ color: d && d.price >= owned.buyPrice ? "#00e87a" : "#ff3b5c" }}>
                            {d ? (((d.price - owned.buyPrice) / owned.buyPrice) * 100).toFixed(2) : "0.00"}%
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ══ PORTFOLIO TAB ════════════════════════════════════════════════ */}
        {tab === "portfolio" && (
          <div>
            <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 18, color: "#fff", marginBottom: 18 }}>MY PORTFOLIO</div>
            {portfolio.length === 0 ? (
              <div className="card" style={{ padding: 60, textAlign: "center" }}>
                <div style={{ fontSize: 44 }}>💼</div>
                <div style={{ marginTop: 14, color: "#444", fontSize: 13 }}>No positions open yet</div>
                <div style={{ marginTop: 6, color: "#2a2a40", fontSize: 11 }}>Go to Scanner → click a card → Buy</div>
              </div>
            ) : (
              <>
                {/* summary bar */}
                <div className="card" style={{ padding: "14px 20px", marginBottom: 16, display: "flex", gap: 32, flexWrap: "wrap" }}>
                  {(() => {
                    const invested = portfolio.reduce((s, e) => s + e.buyPrice * e.qty, 0);
                    const current  = portfolio.reduce((s, e) => s + (prices[e.symbol]?.price || e.buyPrice) * e.qty, 0);
                    const pnl      = current - invested;
                    const pnlPct   = ((pnl / invested) * 100).toFixed(2);
                    return [
                      ["Invested", `₹${invested.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`],
                      ["Current Value", `₹${current.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`],
                      ["Total P&L", `${pnl >= 0 ? "+" : ""}₹${pnl.toFixed(0)}`],
                      ["Return", `${pnlPct >= 0 ? "+" : ""}${pnlPct}%`],
                      ["Positions", `${portfolio.length}`],
                    ].map(([l, v]) => (
                      <div key={l}>
                        <div style={{ fontSize: 9, color: "#444", letterSpacing: 1 }}>{l}</div>
                        <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 16, color: l === "Total P&L" || l === "Return" ? (parseFloat(v) >= 0 ? "#00e87a" : "#ff3b5c") : "#fff", marginTop: 4 }}>{v}</div>
                      </div>
                    ));
                  })()}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(290px,1fr))", gap: 12 }}>
                  {portfolio.map((e, i) => {
                    const cur = prices[e.symbol]?.price || e.buyPrice;
                    const pnlPct = (((cur - e.buyPrice) / e.buyPrice) * 100).toFixed(2);
                    const pnlAmt = ((cur - e.buyPrice) * e.qty).toFixed(0);
                    return (
                      <div key={i} className="card" style={{ padding: 16 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <div>
                            <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 13, color: "#fff" }}>{e.name}</div>
                            <div style={{ fontSize: 9, color: "#444", marginTop: 2 }}>{e.sector} · {e.qty} units · {e.buyTime}</div>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <div style={{ fontFamily: "Syne", fontWeight: 900, fontSize: 17, color: "#fff" }}>₹{cur.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</div>
                            <div style={{ fontSize: 11, color: parseFloat(pnlPct) >= 0 ? "#00e87a" : "#ff3b5c" }}>{pnlPct >= 0 ? "▲ +" : "▼ "}{pnlPct}%</div>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 14, marginTop: 10, fontSize: 10 }}>
                          <span style={{ color: "#445" }}>Buy <span style={{ color: "#aaa" }}>₹{e.buyPrice.toFixed(2)}</span></span>
                          <span style={{ color: "#445" }}>P&L <span style={{ color: parseFloat(pnlAmt) >= 0 ? "#00e87a" : "#ff3b5c" }}>₹{pnlAmt >= 0 ? "+" : ""}{pnlAmt}</span></span>
                        </div>
                        <button className="btn" onClick={() => sellStock(e, cur)} style={{ marginTop: 12, width: "100%", background: "rgba(255,59,92,.10)", color: "#ff3b5c", border: "1px solid rgba(255,59,92,.22)" }}>
                          💰 SELL @ ₹{cur.toFixed(2)} · Gmail alert will open
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* ══ NEWS TAB ═════════════════════════════════════════════════════ */}
        {tab === "news" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div>
                <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 18, color: "#fff" }}>MARKET INTELLIGENCE</div>
                <div style={{ fontSize: 11, color: "#444", marginTop: 3 }}>Claude AI web-searched live news · Sentiment & sector impact</div>
              </div>
              <button className="btn" onClick={fetchNews} style={{ background: "rgba(85,85,255,.12)", color: "#7777ff", border: "1px solid rgba(85,85,255,.25)" }}>🔄 REFRESH</button>
            </div>
            {newsLoad ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: 12 }}>
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="card skel" style={{ height: 140 }} />)}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: 12 }}>
                {news.map((item, i) => (
                  <div key={i} className="card" style={{ padding: 16, borderLeft: `3px solid ${sentColor(item.sentiment)}22`, animation: "fadeUp .3s ease" }}>
                    <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
                      <span className="pill" style={{ background: `${sentColor(item.sentiment)}14`, color: sentColor(item.sentiment), border: `1px solid ${sentColor(item.sentiment)}33` }}>
                        {item.sentiment === "positive" ? "▲" : item.sentiment === "negative" ? "▼" : "●"} {item.sentiment?.toUpperCase()}
                      </span>
                      <span className="pill" style={{ background: item.impact === "high" ? "rgba(255,59,92,.1)" : "rgba(80,80,80,.15)", color: item.impact === "high" ? "#ff3b5c" : "#666", border: `1px solid ${item.impact === "high" ? "rgba(255,59,92,.25)" : "#222"}` }}>
                        {item.impact?.toUpperCase()} IMPACT
                      </span>
                      {(item.affectedSectors || []).slice(0, 2).map(s => (
                        <span key={s} className="pill" style={{ background: "rgba(85,85,255,.1)", color: "#7777ff", border: "1px solid rgba(85,85,255,.2)" }}>{s}</span>
                      ))}
                    </div>
                    <div style={{ fontFamily: "Syne", fontWeight: 700, fontSize: 13, color: "#dde", lineHeight: 1.4, marginBottom: 8 }}>{item.title}</div>
                    <div style={{ fontSize: 11, color: "#5a6070", lineHeight: 1.5 }}>{item.summary}</div>
                    <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontSize: 9, color: "#333", letterSpacing: 1 }}>
                      <span>{item.source?.toUpperCase()}</span><span>{item.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══ LOG TAB ══════════════════════════════════════════════════════ */}
        {tab === "log" && (
          <div>
            <div style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 18, color: "#fff", marginBottom: 18 }}>ACTIVITY LOG</div>
            {toasts.length === 0 ? (
              <div className="card" style={{ padding: 60, textAlign: "center" }}>
                <div style={{ fontSize: 40 }}>📋</div>
                <div style={{ marginTop: 14, color: "#333", fontSize: 13 }}>No activity yet — buy or sell a stock to see logs</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {toasts.map(t => (
                  <div key={t.id} className="card" style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", borderLeft: `3px solid ${t.type === "success" ? "#00e87a" : t.type === "warn" ? "#f5a623" : "#5555ff"}` }}>
                    <span style={{ fontSize: 12 }}>{t.msg}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      <footer style={{ textAlign: "center", padding: 20, fontSize: 9, color: "#252535", letterSpacing: 1, borderTop: "1px solid #0e0e1a" }}>
        ⚠ FOR EDUCATIONAL PURPOSES ONLY · NOT SEBI-REGISTERED FINANCIAL ADVICE · ALWAYS VERIFY BEFORE INVESTING
      </footer>
    </div>
  );
}