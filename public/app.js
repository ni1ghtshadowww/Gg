const $ = (id) => document.getElementById(id);

const body = document.body;

$('year').textContent = new Date().getFullYear();

// Dark / Light rejim
$('themeToggle').addEventListener('click', () => {
  const light = body.dataset.theme === 'dark';

  body.dataset.theme = light ? 'light' : 'dark';

  $('themeToggle').textContent =
    light ? 'Qorong‘i rejim' : 'Yorug‘ rejim';
});

// Xush kelibsiz tugmasi
$('welcomeBtn').addEventListener('click', () => {
  alert(
    'AstraUI olamiga xush kelibsiz! Sayohat muvaffaqiyatli boshlandi.'
  );
});

// Logotip bosilganda yuqoriga qaytish
$('logo').addEventListener('click', () => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
});

// Hisoblagich
let count = 0;

$('increaseBtn').addEventListener('click', () => {
  $('counterValue').textContent = ++count;
});

$('decreaseBtn').addEventListener('click', () => {
  $('counterValue').textContent = --count;
});

// Viktorina
let selectedOptionIndex = null;

async function loadQuiz() {
  try {
    const response = await fetch('/api/quiz');

    if (!response.ok) {
      throw new Error('Savolni yuklab bo‘lmadi');
    }

    const result = await response.json();

    $('quizQuestion').textContent = result.data.question;

    $('quizOptions').replaceChildren();

    result.data.options.forEach((option, index) => {
      const el = document.createElement('button');

      el.type = 'button';
      el.className = 'quiz-option';
      el.textContent = option;

      el.addEventListener('click', () => {
        document.querySelectorAll('.quiz-option')
          .forEach(item => item.classList.remove('selected'));

        el.classList.add('selected');

        selectedOptionIndex = index;

        $('quizFeedback').textContent = '';
      });

      $('quizOptions').appendChild(el);
    });

  } catch (error) {
    $('quizQuestion').textContent =
      'Viktorina hozircha yuklanmadi. Sahifani yangilang.';
  }
}

// Javobni tekshirish
$('quizSubmit').addEventListener('click', async () => {

  if (selectedOptionIndex === null) {
    $('quizFeedback').textContent = 'Avval javobni tanlang.';
    return;
  }

  $('quizSubmit').disabled = true;

  try {
    const response = await fetch('/api/quiz/verify', {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        selectedIndex: selectedOptionIndex
      })
    });

    const result = await response.json();

    $('quizFeedback').textContent =
      result.message || 'Javob tekshirilmadi.';

  } catch (error) {
    $('quizFeedback').textContent =
      'Server bilan aloqa yo‘q. Keyinroq urinib ko‘ring.';

  } finally {
    $('quizSubmit').disabled = false;
  }
});

// Viktorina savolini yuklash
loadQuiz();

async function askGemini(message) {
  const response = await fetch('/api/ai/gemini', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ message })
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || 'Gemini xatosi');
  }

  return data.answer;
}


document.getElementById('ai-send')?.addEventListener('click', async () => {
  const question = document.getElementById('ai-question');
  const answer = document.getElementById('ai-answer');
  const button = document.getElementById('ai-send');

  const message = question.value.trim();

  if (!message) {
    answer.textContent = 'Avval savolingizni yozing.';
    return;
  }

  button.disabled = true;
  button.textContent = 'Gemini o‘ylayapti...';
  answer.textContent = 'Javob tayyorlanmoqda...';

  try {
    answer.textContent = await askGemini(message);
  } catch (error) {
    answer.textContent = 'Xatolik: ' + error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Gemini’dan so‘rash';
  }
});

