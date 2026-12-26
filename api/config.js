// Catatan: helper Upstash sengaja ditulis ulang (bukan di-import dari file bersama) di setiap
// file /api/*.js. Vercel's Node File Trace tidak selalu konsisten membundel file helper lewat
// relative import antar-function, jadi demi keandalan deploy, tiap function dibuat berdiri sendiri.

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

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const raw = await redisGet('config');
    const config = raw ? JSON.parse(raw) : { downloadUrl: '' };
    res.status(200).json({ downloadUrl: config.downloadUrl || '' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Gagal mengambil konfigurasi.' });
  }
}
