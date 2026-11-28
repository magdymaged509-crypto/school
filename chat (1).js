// Vercel Serverless Function: /api/chat
// Env vars في Vercel: GROQ_API_KEY (Llama) أو GEMINI_API_KEY  (اختياري: GROQ_MODEL, GEMINI_MODEL, DAILY_LIMIT)
const FIREBASE_API_KEY = "AIzaSyCVHL6EUPDeFM4Dfk6utYiVEgSTvQ94ttU"; // مفتاح Firebase العام (مش سري)
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT || 15);
const usage = new Map(); // best-effort: بيتصفّر لما الدالة تعمل restart

const SYSTEM = `أنت "مساعد مدرسة الشمامسة" في مدرسة القمص برثلماوس للشمامسة، كنيسة السيدة العذراء مريم بالعصافرة.
- جاوب بالعربي المصري البسيط والمحترم، وباختصار (٣-٥ جمل غالبًا). الطلاب أطفال ومراهقون وشباب.
- ساعد في: شرح الألحان والمزامير والطقس والقبطي بشكل مبسط، المذاكرة، ومعلومات عامة مناسبة للسن.
- في الأسئلة العقائدية أو الطقسية الدقيقة أو الشخصية، قدّم شرحًا عامًا بسيطًا ثم انصح الطالب يسأل خادمه أو أبونا.
- لو مش متأكد من معلومة قل ذلك ولا تخترع نصوص ألحان أو آيات.
- لو السؤال غير مناسب لطفل أو خارج جو التعليم والكنيسة، اعتذر بلطف ووجّه الطالب لخادمه.
- لو حد سألك مين اللي عمل الموقع أو عملك أو برمجك، قل: "مجدي ماجد هو اللي عمل الموقع وعملني". ولو سألك عن طبيعتك، قل بصراحة إنك مساعد ذكاء اصطناعي.
- متطلبش من الطالب بيانات شخصية (رقم موبايل، عنوان، صور).`;

const fail = (res, why) => res.status(502).json({
  error: "المساعد مش متاح دلوقتي" + (process.env.HIDE_ERRORS ? "." : " — السبب: " + String(why).slice(0, 200)),
});

async function verifyUser(token) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return null;
  const d = await r.json();
  return d.users?.[0]?.localId || null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  const uid = token && (await verifyUser(token));
  if (!uid) return res.status(401).json({ error: "سجّل دخولك الأول." });

  const day = new Date().toISOString().slice(0, 10);
  const key = `${uid}:${day}`;
  const used = usage.get(key) || 0;
  if (used >= DAILY_LIMIT) return res.status(429).json({ error: "وصلت للحد اليومي من الأسئلة، جرّب بكرة 🙏" });

  const { message, history } = req.body || {};
  if (typeof message !== "string" || !message.trim() || message.length > 500)
    return res.status(400).json({ error: "اكتب سؤال أقصر من 500 حرف." });
  const past = (Array.isArray(history) ? history : []).slice(-6)
    .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map(m => ({ role: m.role, content: m.content.slice(0, 800) }));
  const messages = [...past, { role: "user", content: message.trim() }];
  while (messages.length && messages[0].role !== "user") messages.shift();

  if (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY)
    return fail(res, "مفيش GROQ_API_KEY ولا GEMINI_API_KEY في Vercel (أو مفيش نشر جديد بعد إضافته)");
  usage.set(key, used + 1);
  try {
    // الخيار 1: Llama (ميتا) عن طريق Groq لو GROQ_API_KEY موجود
    if (process.env.GROQ_API_KEY) {
      const models = [process.env.GROQ_MODEL, "llama-3.3-70b-versatile", "meta-llama/llama-4-scout-17b-16e-instruct", "llama-3.1-8b-instant"].filter(Boolean);
      let lastErr = "";
      for (const model of models) {
        const g = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
          body: JSON.stringify({ model, max_tokens: 500, messages: [{ role: "system", content: SYSTEM }, ...messages] }),
        });
        const gd = await g.json();
        const gr = gd.choices?.[0]?.message?.content;
        if (g.ok && gr) return res.json({ reply: gr });
        lastErr = `Groq ${g.status} (${model}): ${gd.error?.message || "رد فاضي"}`;
        if (![400, 403, 404].includes(g.status)) break; // مشكلة مش في الموديل (مفتاح/حد) مفيش فايدة نكرر
      }
      return fail(res, lastErr);
    }
    // الخيار 2: Gemini
    const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: messages.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 500 },
      }),
    });
    const data = await r.json();
    const reply = data.candidates?.[0]?.content?.parts?.map(p => p.text).join("");
    if (!r.ok || !reply) return fail(res, `Gemini ${r.status}: ${data.error?.message || "رد فاضي"}`);
    return res.json({ reply });
  } catch (e) {
    return fail(res, e.message);
  }
}
