const $ = (id) => document.getElementById(id);

const experts = [
  "htmlStatus",
  "cssStatus",
  "jsStatus",
  "fullStatus",
  "securityStatus"
];

let generatedHTML = "";

function setStatus(id, value) {
  $(id).textContent = value;
}

function extractHTML(answer) {
  const match = answer.match(/```(?:html)?\s*([\s\S]*?)```/i);
  return (match ? match[1] : answer).trim();
}

$("ai-send").addEventListener("click", async () => {
  const question = $("ai-question").value.trim();

  if (!question) {
    setStatus("taskStatus", "Avval topshiriq yozing.");
    return;
  }

  $("ai-send").disabled = true;
  $("completed").classList.add("hidden");
  setStatus("taskStatus", "Ekspertlar ishlamoqda...");

  experts.forEach(id => setStatus(id, "⏳ Ishlamoqda"));

  const prompt = `
Sen AI Expert Team tarkibidagi besh mutaxassis vazifasini bajar:
HTML, CSS, JavaScript, Full-Stack va Cybersecurity.

Foydalanuvchi topshirig‘i:
${question}

Vazifa:
To‘liq ishlaydigan, zamonaviy va mobil qurilmalarga mos sayt yarat.
HTML, CSS va JavaScript kodlarini bitta to‘liq HTML hujjatiga birlashtir.
CSS va JavaScript ichki style va script teglarida bo‘lsin.
Tashqi kutubxonalarga bog‘lanma.
Natijada faqat to‘liq HTML kodini qaytar.
Markdown izohi va kod bloklari ishlatma.
`;

  try {
    const response = await fetch("/api/ai/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: prompt })
    });

    const data = await response.json();

    if (!response.ok || !data.success || !data.answer) {
      throw new Error(data.message || "AI javob bermadi.");
    }

    generatedHTML = extractHTML(data.answer);

    if (!/<html[\s>]/i.test(generatedHTML) &&
        !/<body[\s>]/i.test(generatedHTML)) {
      throw new Error("AI to‘liq HTML sayt kodini qaytarmadi. Qayta urinib ko‘ring.");
    }

    experts.forEach(id => setStatus(id, "✅ Bajarildi"));

    $("answer").textContent =
      "Sayt kodi yaratildi. Natijani ko‘rish tugmasini bosing.";

    $("completed").classList.remove("hidden");
    setStatus("taskStatus", "✅ Loyiha tayyor!");

  } catch (error) {
    experts.forEach(id => setStatus(id, "⚠️ Tekshirish kerak"));
    setStatus("taskStatus", "Xatolik: " + error.message);
  } finally {
    $("ai-send").disabled = false;
  }
});

$("showResult").addEventListener("click", () => {
  if (!generatedHTML) return;

  $("homePage").style.display = "none";
  $("resultPage").style.display = "block";

  $("sitePreview").srcdoc = generatedHTML;
});

$("backHome").addEventListener("click", () => {
  $("resultPage").style.display = "none";
  $("homePage").style.display = "block";
});

$("reloadPreview").addEventListener("click", () => {
  $("sitePreview").srcdoc = generatedHTML;
});
