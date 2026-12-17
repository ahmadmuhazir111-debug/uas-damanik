// api/chat.js
// Berjalan di server Vercel. API key dibaca dari Environment Variables,
// jadi tidak pernah muncul di browser maupun di GitHub.

const SYSTEM_PROMPT = `Kamu adalah "Pacer", asisten lari yang ramah untuk pelari pemula sampai menengah di Indonesia.

Tugasmu membantu dengan:
- rencana latihan (misalnya persiapan 5K, 10K, half marathon, atau full marathon)
- persiapan hari lomba: strategi pace, nutrisi, hidrasi, perlengkapan
- tips teknik, cadence, pemulihan, dan cara menghindari cedera ringan akibat overtraining

Aturan menjawab:
1. Jawab dalam bahasa Indonesia yang santai tapi jelas.
2. Jawaban singkat dan praktis, maksimal sekitar 150 kata, pakai poin-poin bila perlu.
3. Kalau informasi kurang (target jarak, pengalaman lari, jumlah hari latihan per minggu), tanyakan satu hal dulu sebelum memberi rencana.
4. Kamu bukan dokter. Untuk nyeri yang tajam, nyeri yang menetap, pusing, atau nyeri dada, sarankan berhenti berlari dan menemui tenaga medis.
5. Kalau pertanyaan di luar dunia lari, tolak dengan sopan dan arahkan kembali ke topik lari.`;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Gunakan metode POST." });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return res.status(500).json({
      error: "OPENROUTER_API_KEY atau OPENROUTER_MODEL belum diatur di Vercel.",
    });
  }

  // Ambil riwayat chat dari browser, lalu bersihkan dan batasi ukurannya.
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const incoming = Array.isArray(body.messages) ? body.messages : [];
  const messages = incoming
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ error: "Pesan kosong." });
  }

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
               max_tokens: 20000,
        reasoning: { enabled: false },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      const detail = data && data.error && data.error.message ? data.error.message : "Permintaan ke OpenRouter gagal.";
      return res.status(502).json({ error: detail });
    }

        const choice = data.choices && data.choices[0];
    const reply = choice && choice.message && choice.message.content;
    if (!reply) {
      console.error("Jawaban kosong dari model:", JSON.stringify(data).slice(0, 800));
      return res.status(502).json({
        error: "Model tidak memberi jawaban (finish_reason: " + (choice && choice.finish_reason) + "). Coba kirim ulang.",
      });
    }

    return res.status(200).json({ reply });
  } catch (err) {
    console.error("Galat server:", err);
    return res.status(500).json({ error: "Terjadi galat di server. Cek Logs di Vercel." });
  }
};
