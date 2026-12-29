import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';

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

export default async (req) => {
  if (req.method !== 'POST') {
    return Response.json({ ok: false, message: '方法不允许' }, { status: 405 });
  }

  try {
    const dbUrl = getDbUrl();
    if (!dbUrl) {
      return Response.json({ ok: false, message: '意辞：数据库未连接' });
    }

    const sql = neon(dbUrl);
    const form = await req.formData();
    const username = normalizeUsername(form.get('username'));
    const region = String(form.get('region') || '').trim();
    const password = form.get('password');

    if (!username || !['global', 'tw', 'vn'].includes(region)) {
      return Response.json({ ok: false, message: '意辞：参数错误' });
    }

    const rows = await sql`
      SELECT * FROM users WHERE username = ${username} LIMIT 1
    `;

    if (rows.length === 0) {
      return Response.json({
        ok: false,
        user_not_found: true,
        message: '意辞：无该用户'
      });
    }

    const user = rows[0];

    if (user.region !== region) {
      return Response.json({
        ok: false,
        region_mismatch: true,
        message: '意辞：该账号不属于所选服务器'
      });
    }

    if (!user.password_hash) {
      return Response.json({
        ok: false,
        need_set_password: true,
        message: '意辞：首次登录，请设置独立密码'
      });
    }

    if (!password) {
      return Response.json({
        ok: false,
        need_password: true,
        message: '意辞：请输入独立密码'
      });
    }

    const passOk = await bcrypt.compare(String(password), user.password_hash);
    if (!passOk) {
      return Response.json({
        ok: false,
        need_password: true,
        message: '意辞：独立密码错误'
      });
    }

    await sql`
      UPDATE users SET status = '已激活' WHERE username = ${username}
    `;

    return Response.json({ ok: true, message: '意辞：登录成功' });
  } catch (err) {
    return Response.json(
      { ok: false, message: '意辞：服务器异常 ' + (err?.message || '') },
      { status: 500 }
    );
  }
};
