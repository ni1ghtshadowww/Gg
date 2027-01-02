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
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  }
}));

app.use(express.json({ limit: '100kb' }));

app.use('/api/', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Juda ko‘p so‘rov yuborildi. Keyinroq urinib ko‘ring.'
  }
}));

// DATABASE
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task TEXT NOT NULL,
      html TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

// GEMINI EXPERT
async function askExpert(role, task, context = '') {
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' +
    encodeURIComponent(process.env.GEMINI_API_KEY),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `
SEN AI EXPERT TEAM JAMOASIDAGI MUTAXASSISSAN.

MUTAXASSIS: ${role}

FOYDALANUVCHI TOPSHIRIG‘I:
${task}

OLDINGI ISHLAR:
${context}

Vazifangni professional bajar.
Kod yozishda to‘liq va ishlaydigan natija ber.
`
          }]
        }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 8192
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error('Gemini xatosi:', data);
    throw new Error(role + ' xatosi yuz berdi.');
  }

  const answer = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || '')
    .join('') || '';

  if (!answer.trim()) {
    throw new Error(role + ' javob bermadi.');
  }

  return answer;
}

// AI EXPERT TEAM — BARCHA EKSPERTLAR
app.post('/api/ai/gemini', async (req, res) => {
  try {
    const task = req.body?.message;

    if (typeof task !== 'string' || !task.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Topshiriq matnini kiriting.'
      });
    }

    if (task.length > 5000) {
      return res.status(400).json({
        success: false,
        message: 'Topshiriq juda uzun.'
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        success: false,
        message: 'Gemini API kaliti sozlanmagan.'
      });
    }

    // 1. HTML EKSPERTI
    const html = await askExpert(
      'HTML EKSPERTI',
      task + `
Faqat HTML body ichidagi semantik tuzilmani yarat.
Sahifa bo‘limlari va elementlarini to‘liq yoz.`
    );

    // 2. CSS EKSPERTI
    const css = await askExpert(
      'CSS EKSPERTI',
      task + `
Sayt uchun zamonaviy, professional, responsive CSS yarat.
Telefon va kompyuterga mos bo‘lsin.`
    );

    // 3. JAVASCRIPT EKSPERTI
    const javascript = await askExpert(
      'JAVASCRIPT EKSPERTI',
      task + `
Sayt uchun barcha interaktiv funksiyalarni yarat.
Tugmalar va menyular ishlasin.`
    );

    // 4. FULL-STACK EKSPERTI
    const combined = await askExpert(
      'FULL-STACK EKSPERTI',
      `
Quyidagi uchta natijani birlashtirib, to‘liq ishlaydigan HTML hujjat yarat.

HTML:
${html}

CSS:
${css}

JAVASCRIPT:
${javascript}

Talablar:
- To‘liq HTML hujjat qaytar.
- CSS style tegida bo‘lsin.
- JavaScript script tegida bo‘lsin.
- Mobil qurilmaga mos bo‘lsin.
- Tashqi kutubxonalardan foydalanma.
- Faqat HTML kodini qaytar.
`,
      'HTML, CSS va JavaScript ekspertlari ishlarini birlashtir.'
    );

    // 5. CYBERSECURITY EKSPERTI
    const secureHTML = await askExpert(
      'CYBERSECURITY EKSPERTI',
      `
Quyidagi HTML saytni xavfsizlik bo‘yicha tekshir.
XSS va xavfli kodlarni bartaraf et.
Ishlaydigan funksiyalarni saqla.
Natijada to‘liq HTML hujjatni qaytar.
Faqat HTML kodini yoz.

${combined}
`
    );

    const match = secureHTML.match(
      /```(?:html)?\s*([\s\S]*?)```/i
    );

    const finalHTML = (match ? match[1] : secureHTML).trim();

    if (!/<html[\s>]/i.test(finalHTML) ||
        !/<\/html>/i.test(finalHTML)) {
      throw new Error('Yakuniy HTML sayti noto‘g‘ri yaratildi.');
    }

    // PROJECTNI SAQLASH
    db.run(
      'INSERT INTO projects (task, html) VALUES (?, ?)',
      [task.trim(), finalHTML],
      function (err) {
        if (err) {
          console.error('Loyiha saqlanmadi:', err.message);
        }
      }
    );

    return res.json({
      success: true,
      answer: finalHTML,
      experts: [
        { name: 'HTML eksperti', status: 'completed' },
        { name: 'CSS eksperti', status: 'completed' },
        { name: 'JavaScript eksperti', status: 'completed' },
        { name: 'Full-Stack eksperti', status: 'completed' },
        { name: 'Cybersecurity eksperti', status: 'completed' }
      ]
    });

  } catch (error) {
    console.error('AI Expert Team:', error);

    return res.status(502).json({
      success: false,
      message: error.message || 'Ekspertlar ishida xatolik.'
    });
  }
});

// SAQLANGAN LOYIHALAR
app.get('/api/projects', (_req, res) => {
  db.all(
    'SELECT id, task, created_at FROM projects ORDER BY id DESC LIMIT 50',
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Loyihalarni olishda xatolik.'
        });
      }

      res.json({ success: true, projects: rows });
    }
  );
});

// ALOHIDA LOYIHANI OLISH
app.get('/api/projects/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({
      success: false,
      message: 'Loyiha ID noto‘g‘ri.'
    });
  }

  db.get(
    'SELECT id, task, html, created_at FROM projects WHERE id = ?',
    [id],
    (err, project) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Loyihani olishda xatolik.'
        });
      }

      if (!project) {
        return res.status(404).json({
          success: false,
          message: 'Loyiha topilmadi.'
        });
      }

      res.json({ success: true, project });
    }
  );
});

// HEALTH
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'OK',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// QUIZ
app.get('/api/quiz', (_req, res) => {
  res.json({
    success: true,
    data: {
      question: 'HTML qanday turdagi til?',
      options: [
        'Dasturlash tili',
        'Belgilash tili (Markup language)',
        'Ma’lumotlar bazasi tili',
        'Stil berish tili'
      ]
    }
  });
});

app.post('/api/quiz/verify', (req, res) => {
  const selectedIndex = Number(req.body?.selectedIndex);

  if (!Number.isInteger(selectedIndex) ||
      selectedIndex < 0 || selectedIndex > 3) {
    return res.status(400).json({
      success: false,
      message: 'Yaroqli javob indeksini yuboring.'
    });
  }

  const isCorrect = selectedIndex === 1;

  db.run(
    'INSERT INTO analytics (action_type, details) VALUES (?, ?)',
    [
      'QUIZ_ATTEMPT',
      JSON.stringify({ selectedIndex, isCorrect })
    ],
    err => {
      if (err) console.error('Analytics xatosi:', err.message);
    }
  );

  return res.json({
    success: true,
    isCorrect,
    message: isCorrect
      ? 'Tabriklaymiz! To‘g‘ri javob.'
      : 'Afsuski, noto‘g‘ri javob. Qaytadan urinib ko‘ring.'
  });
});

// ANALYTICS
app.post('/api/analytics', (req, res) => {
  const { action_type, details } = req.body || {};

  if (typeof action_type !== 'string' || !action_type.trim()) {
    return res.status(400).json({
      success: false,
      message: 'action_type matn bo‘lishi shart.'
    });
  }

  db.run(
    'INSERT INTO analytics (action_type, details) VALUES (?, ?)',
    [
      action_type.trim().slice(0, 80),
      JSON.stringify(details ?? {})
    ],
    function (err) {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Ma’lumotni saqlashda xatolik.'
        });
      }

      return res.status(201).json({
        success: true,
        id: this.lastID
      });
    }
  );
});

// PUBLIC FAYLLAR
app.use(express.static(path.join(__dirname, 'public')));

app.use((_req, res) => {
  res.status(404).send('Sahifa topilmadi.');
});

// SERVER
let server;

function shutdown() {
  console.log('Server yopilmoqda...');

  if (server) {
    server.close(() => {
      db.close(() => process.exit(0));
    });
  }
}

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  server = app.listen(PORT, () => {
    console.log('AI Expert Team server ' + PORT + '-portda ishga tushdi.');
  });
});

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
