const express = require('express');
const path = require('path');
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));
app.use(express.static(__dirname, { extensions: ['html'] }));

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID;
const esc = value => String(value ?? '—').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

app.get('/api/health', (_req, res) => res.json({ ok: true, telegramConfigured: Boolean(TOKEN && CHAT) }));

app.post('/api/result', async (req, res) => {
  if (!TOKEN || !CHAT) return res.status(503).json({ error: 'تنظیمات تلگرام روی سرور کامل نشده است.' });
  const r = req.body || {};
 if (!Number.isInteger(r.total)) {
  return res.status(400).json({ error: "total نامعتبر است", report: r });
}

if (!Array.isArray(r.items)) {
  return res.status(400).json({ error: "items آرایه نیست", report: r });
}

if (r.items.length !== r.total) {
  return res.status(400).json({
    error: "تعداد items با total برابر نیست",
    total: r.total,
    items: r.items.length
  });
}
  const elapsed = Math.max(0, Math.floor(Number(r.elapsed) || 0));
  const summary = [
    '🎓 <b>کارنامه آزمون بانک مهر</b>', '',
    `📊 نمره: <b>${esc(r.percent)}٪</b>`,
    `✅ صحیح: <b>${esc(r.correct)}</b>`,
    `❌ غلط: <b>${esc(r.wrong)}</b>`,
    `⚪ بی‌پاسخ: <b>${esc(r.blank)}</b>`,
    `📝 تعداد سؤال: ${r.total}`,
    `⏱ زمان: ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`
  ].join('\n');
  const details = r.items.slice(0, 50).map(x =>
    `<b>${esc(x.number)}. ${esc(x.question)}</b>\nپاسخ شما: ${esc(x.userAnswer ?? 'بدون پاسخ')}\nپاسخ صحیح: ${esc(x.correctAnswer)}\nوضعیت: ${x.isCorrect ? '✅ صحیح' : '❌ نادرست'}`
  );
  // Telegram limits a message to 4096 characters. Send the summary and then safely-sized detail messages.
  const messages = [summary];
  let chunk = '<b>جزئیات پاسخ‌ها</b>\n\n';
  for (const detail of details) {
    const next = `${detail}\n\n`;
    if (chunk.length + next.length > 3800) { messages.push(chunk); chunk = '<b>ادامه جزئیات</b>\n\n'; }
    chunk += next;
  }
  if (chunk.trim() !== '<b>جزئیات پاسخ‌ها</b>' && chunk.trim() !== '<b>ادامه جزئیات</b>') messages.push(chunk);
  try {
    for (const message of messages) {
      const response = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: CHAT, text: message, parse_mode: 'HTML', disable_web_page_preview: true })
      });
      const data = await response.json();
      if (!response.ok || !data.ok) return res.status(502).json({ error: 'تلگرام پیام را نپذیرفت؛ توکن جدید و شناسه چت را بررسی کنید.' });
    }
    return res.json({ ok: true });
  } catch (_error) {
    return res.status(502).json({ error: 'ارتباط با تلگرام برقرار نشد.' });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Bank Mehr exam is running on port ${port}`));
