// Shelf AI 盤點 — AI 分析代理（Vercel Serverless Function）
// 環境變數：
//   ANTHROPIC_API_KEY  必填，Claude API 金鑰（只存在 Vercel，不會傳到前端）
//   ACCESS_CODE        選填，店家代碼；設定後前端必須輸入才能分析（多組用逗號分隔）
//   DAILY_LIMIT        選填，每個 IP 每天可分析次數，預設 150
//   MODEL              選填，預設 claude-sonnet-5-5

const hits = new Map(); // 每個執行個體的簡易計數（冷啟動會重置）

function json(res, code, obj) {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
  const key = process.env.ANTHROPIC_API_KEY;
  const codes = (process.env.ACCESS_CODE || '').split(',').map(s => s.trim()).filter(Boolean);

  if (req.method === 'GET') return json(res, 200, { ok: true, configured: !!key, needCode: codes.length > 0 });
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!key) return json(res, 503, { error: 'AI 服務尚未設定（管理員需在 Vercel 設定 ANTHROPIC_API_KEY）' });

  if (codes.length) {
    const got = String(req.headers['x-access-code'] || '').trim();
    if (!codes.includes(got)) return json(res, 401, { error: got ? '店家代碼錯誤，請再輸入一次' : '請輸入店家代碼才能使用 AI 分析' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const day = new Date().toISOString().slice(0, 10);
  const k = ip + '|' + day;
  const limit = parseInt(process.env.DAILY_LIMIT || '150', 10);
  const n = (hits.get(k) || 0) + 1;
  if (n > limit) return json(res, 429, { error: '今天的分析次數已達上限，明天再試' });
  hits.set(k, n);
  if (hits.size > 5000) hits.clear();

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const prompt = body && typeof body.prompt === 'string' ? body.prompt : '';
  const images = body && Array.isArray(body.images) ? body.images : [];
  if (!prompt || prompt.length > 20000) return json(res, 400, { error: '分析內容有誤' });
  if (!images.length || images.length > 2 || images.some(x => typeof x !== 'string' || x.length > 3000000)) {
    return json(res, 400, { error: '照片格式有誤或檔案太大' });
  }

  const content = images.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }));
  content.push({ type: 'text', text: prompt });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.MODEL || 'claude-sonnet-5-5', max_tokens: 4096, messages: [{ role: 'user', content }] })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j && j.error && j.error.message) || ('HTTP ' + r.status);
      return json(res, 502, { error: 'AI 服務回應錯誤：' + msg });
    }
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    return json(res, 200, { text });
  } catch (e) {
    return json(res, 502, { error: 'AI 服務連線失敗，請稍後再試' });
  }
};
