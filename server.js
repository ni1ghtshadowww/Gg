const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const db = new sqlite3.Database(path.join(__dirname, 'database.sqlite'));

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
    },
  },
}));
app.use(express.json({ limit: '10kb' }));
app.use('/api/', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Juda ko‘p so‘rov yuborildi. Keyinroq urinib ko‘ring.' },
}));

app.post('/api/ai/gemini', async (req, res) => {
  try {
    const message = req.body?.message;

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Savol matnini yuboring.'
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        success: false,
        message: 'Gemini API kaliti sozlanmagan.'
      });
    }

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' +
      encodeURIComponent(process.env.GEMINI_API_KEY),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: message.trim().slice(0, 5000) }]
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Gemini xatosi:', data);
      return res.status(502).json({
        success: false,
        message: 'Gemini javob bera olmadi.'
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || '')
        .join('') || '';

    return res.json({ success: true, answer });

  } catch (error) {
    console.error('Gemini server xatosi:', error);
    return res.status(500).json({
      success: false,
      message: 'Serverda xatolik yuz berdi.'
    });
  }
});


app.get('/api/health', (_req, res) => {
  res.json({ status: 'OK', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

app.get('/api/quiz', (_req, res) => {
  res.json({
    success: true,
    data: {
      question: 'HTML qanday turdagi til?',
      options: ['Dasturlash tili', 'Belgilash tili (Markup language)', 'Ma’lumotlar bazasi tili', 'Stil berish tili'],
    },
  });
});

app.post('/api/quiz/verify', (req, res) => {
  const selectedIndex = Number(req.body?.selectedIndex);
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
    return res.status(400).json({ success: false, message: 'Yaroqli javob indeksini yuboring.' });
  }
  const isCorrect = selectedIndex === 1;
  db.run(
    'INSERT INTO analytics (action_type, details) VALUES (?, ?)',
    ['QUIZ_ATTEMPT', JSON.stringify({ selectedIndex, isCorrect })],
    (err) => {
      if (err) console.error('Analytics yozilmadi:', err.message);
    },
  );
  return res.json({ success: true, isCorrect, message: isCorrect ? 'Tabriklaymiz! To‘g‘ri javob.' : 'Afsuski, noto‘g‘ri javob. Qaytadan urinib ko‘ring.' });
});

app.post('/api/analytics', (req, res) => {
  const { action_type, details } = req.body || {};
  if (typeof action_type !== 'string' || !action_type.trim()) {
    return res.status(400).json({ success: false, message: 'action_type matn bo‘lishi shart.' });
  }
  db.run(
    'INSERT INTO analytics (action_type, details) VALUES (?, ?)',
    [action_type.trim().slice(0, 80), JSON.stringify(details ?? {})],
    function (err) {
      if (err) return res.status(500).json({ success: false, message: 'Ma’lumotni saqlashda xatolik.' });
      return res.status(201).json({ success: true, id: this.lastID });
    },
  );
});

app.use(express.static(path.join(__dirname, 'public')));
app.use((_req, res) => res.status(404).send('Sahifa topilmadi.'));

function shutdown() {
  console.log('Server yopilmoqda...');
  server.close(() => db.close(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10000).unref();
}

let server;
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action_type TEXT NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  server = app.listen(PORT, () => console.log(`AstraUI server ${PORT}-portda ishga tushdi.`));
});

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
