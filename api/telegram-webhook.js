async function redisCommand(command) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  const data = await r.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function redisGet(key) {
  return redisCommand(['GET', key]);
}

async function redisSet(key, value) {
  return redisCommand(['SET', key, value]);
}

async function sendMessage(chatId, text) {
  const token = process.env.BOT_TOKEN;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  } catch (e) {
    // Kalau pesan konfirmasi gagal terkirim, jangan sampai bikin seluruh request gagal —
    // perubahan data (misal link download) sudah tersimpan duluan sebelum ini dipanggil.
    console.error('Gagal kirim pesan Telegram:', e);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Verifikasi request ini beneran dari Telegram (header ini di-set lewat parameter
  // secret_token saat registrasi webhook, lihat README).
  const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
  if (process.env.TELEGRAM_WEBHOOK_SECRET && secretHeader !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const update = req.body || {};
  const message = update.message;
  if (!message || !message.text) {
    res.status(200).send('OK'); // bukan pesan teks (misal: foto, sticker) — abaikan
    return;
  }

  const OWNER_ID = String(process.env.OWNER_ID || '').trim();
  const chatId = message.chat.id;
  const fromId = message.from && message.from.id;

  if (!OWNER_ID || (String(chatId) !== OWNER_ID && String(fromId) !== OWNER_ID)) {
    // Pesan dari orang lain (bukan owner) — diabaikan diam-diam, tidak dibalas.
    res.status(200).send('OK');
    return;
  }

  const text = message.text.trim();

  if (text === '/start') {
    await sendMessage(
      chatId,
      'Bot XersMusic aktif ✅\n\nPerintah yang tersedia:\n' +
        '/update <linkdownload> — ganti link download APK di website\n' +
        '/status — lihat link download yang sedang aktif'
    );
  } else if (text === '/status') {
    const raw = await redisGet('config');
    const config = raw ? JSON.parse(raw) : {};
    await sendMessage(chatId, `Link download saat ini:\n${config.downloadUrl || '(belum diset)'}`);
  } else if (text.startsWith('/update')) {
    const parts = text.split(/\s+/);
    const link = parts[1];
    if (!link) {
      await sendMessage(chatId, 'Format salah.\nContoh: /update https://contoh.com/XersMusic.apk');
    } else {
      let urlOk = true;
      try {
        // eslint-disable-next-line no-new
        new URL(link);
      } catch (e) {
        urlOk = false;
      }
      if (!urlOk) {
        await sendMessage(chatId, 'Link tidak valid. Pastikan diawali http:// atau https://');
      } else {
        await redisSet('config', JSON.stringify({ downloadUrl: link, updatedAt: new Date().toISOString() }));
        await sendMessage(chatId, `✅ Link download berhasil diperbarui:\n${link}`);
      }
    }
  }

  res.status(200).send('OK');
}
