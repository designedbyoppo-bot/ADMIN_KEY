CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,      -- 推特用户名，统一去掉@并转小写
  region TEXT NOT NULL,               -- global / tw / vn
  password_hash TEXT,                 -- 独立密码哈希，首次登录后写入
  status TEXT DEFAULT '库存',          -- 库存 / 已激活 / 冻结 / 换号 / 报废
  order_id TEXT,                      -- 134发卡网订单号（可选）
  device_token TEXT,                  -- 绑定设备令牌
  expire_at TIMESTAMPTZ,              -- 授权到期时间
  tfa_secret TEXT,                    -- 2FA密钥（可选）
  note TEXT,                          -- 备注
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_region ON users(region);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);