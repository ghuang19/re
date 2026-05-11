CREATE TABLE IF NOT EXISTS functions (
  id INTEGER PRIMARY KEY,
  site TEXT NOT NULL,
  name TEXT,
  role TEXT,                    -- sign/encrypt/decrypt/dispatcher/vmp_handler/...
  signature TEXT,
  loc TEXT,                     -- file:line / chunkId:offset / module+offset
  obf_kind TEXT,                -- ollvm/jsvmp/cfg-flat/string-array/vmp/...
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS constants (
  id INTEGER PRIMARY KEY, site TEXT NOT NULL,
  kind TEXT,                    -- key/iv/salt/magic/sbox/seed/pubkey/...
  value TEXT,                   -- hex/base64
  ref_fn_id INTEGER REFERENCES functions(id),
  notes TEXT
);
CREATE TABLE IF NOT EXISTS algorithms (
  id INTEGER PRIMARY KEY, site TEXT NOT NULL,
  kind TEXT,                    -- aes-cbc/rsa-oaep/hmac-sha256/sm2/sm4/custom-xor/protobuf/...
  key_or_iv TEXT,
  entry_fn INTEGER REFERENCES functions(id),
  replay_path TEXT,
  notes TEXT
);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY, site TEXT NOT NULL,
  url TEXT, method TEXT,
  sign_fields TEXT,             -- JSON
  body_kind TEXT,               -- json/form/protobuf/binary/multipart
  algo_id INTEGER REFERENCES algorithms(id),
  notes TEXT
);
CREATE TABLE IF NOT EXISTS hooks_log (
  id INTEGER PRIMARY KEY, site TEXT NOT NULL,
  hook_path TEXT, target TEXT,
  captured_at TEXT, payload_path TEXT
);
CREATE INDEX IF NOT EXISTS idx_fn_site ON functions(site);
CREATE INDEX IF NOT EXISTS idx_req_site ON requests(site);
CREATE INDEX IF NOT EXISTS idx_algo_site ON algorithms(site);
