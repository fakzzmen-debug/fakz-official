import { createHash, randomUUID } from 'node:crypto';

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

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.socket?.remoteAddress || '';
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const raw = await redisGet('reviews');
      const data = raw ? JSON.parse(raw) : { reviews: [] };
      const reviews = (data.reviews || [])
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((r) => ({
          id: r.id,
          username: r.username,
          rating: r.rating,
          review: r.review,
          createdAt: r.createdAt,
        }));
      const count = reviews.length;
      const sum = reviews.reduce((s, r) => s + r.rating, 0);
      const average = count ? sum / count : 0;
      res.status(200).json({ reviews, count, average: Math.round(average * 10) / 10 });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Gagal mengambil ulasan.' });
    }
    return;
  }

  if (req.method === 'POST') {
    try {
      const body = req.body || {};
      const { username, rating, review, clientId } = body;

      if (!clientId || typeof clientId !== 'string' || clientId.length < 8) {
        res.status(400).json({ error: 'clientId tidak valid.' });
        return;
      }
      if (!username || typeof username !== 'string' || !username.trim()) {
        res.status(400).json({ error: 'Username wajib diisi.' });
        return;
      }
      if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 0 || rating > 5) {
        res.status(400).json({ error: 'Rating harus berupa bilangan 0-5.' });
        return;
      }
      if (!review || typeof review !== 'string' || !review.trim()) {
        res.status(400).json({ error: 'Ulasan wajib diisi.' });
        return;
      }

      const cleanUsername = username.trim().slice(0, 40);
      const cleanReview = review.trim().slice(0, 500);
      const ip = getClientIp(req);
      const ipHash = ip ? createHash('sha256').update(ip).digest('hex') : '';
      const enforceIpCheck = (process.env.ENFORCE_IP_CHECK || 'true').toLowerCase() === 'true';

      const raw = await redisGet('reviews');
      const data = raw ? JSON.parse(raw) : { reviews: [] };
      const list = data.reviews || [];

      const alreadyByClientId = list.some((r) => r.clientId === clientId);
      const alreadyByIp = enforceIpCheck && ipHash && list.some((r) => r.ipHash === ipHash);

      if (alreadyByClientId || alreadyByIp) {
        res.status(409).json({ error: 'Kamu sudah memberikan rating & ulasan sebelumnya.' });
        return;
      }

      const newReview = {
        id: randomUUID(),
        clientId,
        ipHash,
        username: cleanUsername,
        rating,
        review: cleanReview,
        createdAt: new Date().toISOString(),
      };

      list.push(newReview);
      await redisSet('reviews', JSON.stringify({ reviews: list }));

      res.status(201).json({
        ok: true,
        review: {
          id: newReview.id,
          username: newReview.username,
          rating: newReview.rating,
          review: newReview.review,
          createdAt: newReview.createdAt,
        },
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Terjadi kesalahan server.' });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
