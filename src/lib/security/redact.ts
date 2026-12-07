const SECRET_KEY =
  /^(mnemonic|secretphrase|secretseed|seed|privatekey|password|keystorepassword|signature|authorization|session_auth_token|inference_api_key|bearer|apikey|key|signer|secret|token)$/i;

const ASSIGNMENT =
  /\b(SESSION_AUTH_TOKEN|INFERENCE_API_KEY|FLOP_KEY_PASSWORD|MINER_SECRET|SECRET_PHRASE|mnemonic)\s*=\s*\S+/gi;

const BEARER = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi;

const JSON_SECRET =
  /"(mnemonic|secretPhrase|secretSeed|seed|privateKey|password|signature|key|token|authorization)"\s*:\s*"[^"]*"/gi;

export function redactText(text: string, extraSecrets: readonly string[] = []): string {
  let out = text.replace(BEARER, "Bearer [REDACTED]").replace(ASSIGNMENT, "$1=[REDACTED]").replace(JSON_SECRET, '"$1":"[REDACTED]"');
  for (const secret of extraSecrets) {
    if (secret.length >= 8) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[truncated]";
  if (typeof value === "string") return redactText(value);
  if (typeof value === "number" || typeof value === "boolean" || value == null) return value;
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET_KEY.test(key) ? "[REDACTED]" : redactValue(item, depth + 1);
    }
    return out;
  }
  return "[unsupported]";
}
