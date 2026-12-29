import { neon } from '@neondatabase/serverless';

function getDbUrl() {
  return (
    process.env.NETLIFY_DB_URL ||
    process.env.NETLIFY_DATABASE_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    ''
  );
}

function normalizeUsername(u) {
  return String(u || '').trim().replace(/^@/, '').toLowerCase();
}

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      region TEXT NOT NULL,
      password_hash TEXT,
      status TEXT DEFAULT '库存',
      order_id TEXT,
      device_token TEXT,
      expire_at TIMESTAMPTZ,
      tfa_secret TEXT,
      note TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
}

export default async (req) => {
  if (req.method !== 'POST') {
    return Response.json({ ok: false, message: '方法不允许' }, { status: 405 });
  }

  const adminKey = req.headers.get('x-admin-key') || '';
  const expected = process.env.ADMIN_KEY || '';
  if (!expected || adminKey !== expected) {
    return Response.json(
      { ok: false, message: '意辞：无权限或未设置 ADMIN_KEY' },
      { status: 401 }
    );
  }

  try {
    const dbUrl = getDbUrl();
    if (!dbUrl) {
      return Response.json(
        { ok: false, message: '意辞：当前站点没有数据库连接变量' },
        { status: 500 }
      );
    }

    const sql = neon(dbUrl);
    await ensureTable(sql);

    const body = await req.json();
    const lines = Array.isArray(body.lines) ? body.lines : [];

    let inserted = 0;
    let skipped = 0;
    const errors = [];

    for (let i = 0; i < lines.length; i++) {
      const raw = String(lines[i] || '').trim();
      if (!raw) continue;

      const parts = raw.split(',').map((s) => s.trim());
      const username = normalizeUsername(parts[0]);
      const region = (parts[1] || '').toLowerCase();
      const tfa = parts[2] || null;
      const note = parts[3] || null;

      if (!username || !['global', 'tw', 'vn'].includes(region)) {
        errors.push(`第${i + 1}行格式错误：${raw}`);
        continue;
      }

      try {
        const res = await sql`
          INSERT INTO users (username, region, tfa_secret, note, status)
          VALUES (${username}, ${region}, ${tfa}, ${note}, '库存')
          ON CONFLICT (username) DO NOTHING
          RETURNING id
        `;
        if (res.length > 0) inserted++;
        else skipped++;
      } catch (e) {
        errors.push(`第${i + 1}行写入失败：${e.message}`);
      }
    }

    return Response.json({
      ok: true,
      message: `意辞：导入完成，成功 ${inserted}，跳过重复 ${skipped}，失败 ${errors.length}`,
      inserted,
      skipped,
      errors
    });
  } catch (err) {
    return Response.json(
      { ok: false, message: '意辞：服务器异常 ' + (err?.message || '') },
      { status: 500 }
    );
  }
};
