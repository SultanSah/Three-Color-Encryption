import qrcode from "../vendor/qrcode-generator/qrcode.mjs";

export const PRISM_CARD_SCHEMA = "prism-card/v1";
export const PRISM_CARD_CODE_PREFIX = "PSPC1";
export const PRISM_CARD_SECRET_BYTES = 20;
export const PRISM_CARD_GLYPHS = ["●", "▲", "■", "◆", "★", "✚", "◐", "◑", "⬟", "⬢", "✦", "◈"];

const PRISM_CARD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function prismCardCrc32(text) {
  let value = 0xFFFFFFFF;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index) & 0xFF;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) ? (0xEDB88320 ^ (value >>> 1)) : (value >>> 1);
    }
  }
  return (value ^ 0xFFFFFFFF) >>> 0;
}

function prismCardBase32Encode(bytes) {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += PRISM_CARD_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += PRISM_CARD_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function prismCardBase32Decode(text, expectedBytes) {
  let bits = 0;
  let value = 0;
  const output = [];
  for (const char of text) {
    let digit = PRISM_CARD_ALPHABET.indexOf(char);
    if (digit === -1) {
      if (char === "I" || char === "L") {
        digit = 1;
      } else if (char === "O") {
        digit = 0;
      } else {
        throw new Error("Prism Card code contains an invalid character.");
      }
    }
    if (digit === -1) {
      throw new Error("Prism Card code contains an invalid character.");
    }
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xFF);
      bits -= 8;
    }
  }
  if (bits >= 5 || (value & ((1 << bits) - 1)) !== 0) {
    throw new Error("Prism Card code has an invalid length or padding.");
  }
  if (expectedBytes !== undefined && output.length !== expectedBytes) {
    throw new Error("Prism Card code decoded to an unexpected length.");
  }
  return new Uint8Array(output);
}

export function prismCardChecksumChars(payloadChars) {
  const value = prismCardCrc32(payloadChars) & 0xFFFFF;
  let output = "";
  for (let index = 0; index < 4; index += 1) {
    output += PRISM_CARD_ALPHABET[(value >>> (15 - index * 5)) & 31];
  }
  return output;
}

export function prismCardFormatRaw(rawChars) {
  const groups = rawChars.match(/.{1,4}/g) || [];
  return PRISM_CARD_CODE_PREFIX + "-" + groups.join("-");
}

export function formatPrismCardCode(secretBytes) {
  const secret = secretBytes instanceof Uint8Array ? secretBytes : new Uint8Array(secretBytes);
  if (secret.length !== PRISM_CARD_SECRET_BYTES) {
    throw new Error("Prism Card secret must be exactly " + PRISM_CARD_SECRET_BYTES + " bytes.");
  }
  const payloadChars = prismCardBase32Encode(secret);
  const rawChars = payloadChars + prismCardChecksumChars(payloadChars);
  return prismCardFormatRaw(rawChars);
}

export function normalizePrismCardCode(value) {
  if (typeof value !== "string") {
    throw new Error("Prism Card code must be a string.");
  }
  let compact = value.toUpperCase().replace(/[\s-]+/g, "");
  if (!compact.startsWith(PRISM_CARD_CODE_PREFIX)) {
    throw new Error("Prism Card code must start with " + PRISM_CARD_CODE_PREFIX + ".");
  }
  compact = compact.slice(PRISM_CARD_CODE_PREFIX.length);
  const expectedChars = Math.ceil(PRISM_CARD_SECRET_BYTES * 8 / 5) + 4;
  if (compact.length !== expectedChars) {
    throw new Error("Prism Card code has an invalid length.");
  }
  const rawChars = compact;
  for (const char of rawChars) {
    if (
      !PRISM_CARD_ALPHABET.includes(char) &&
      char !== "I" &&
      char !== "L" &&
      char !== "O"
    ) {
      throw new Error("Prism Card code contains an invalid character.");
    }
  }
  const payloadChars = rawChars.slice(0, rawChars.length - 4);
  const checksumChars = rawChars.slice(-4);
  if (prismCardChecksumChars(payloadChars) !== checksumChars) {
    throw new Error("Prism Card code checksum mismatch. Check for typos in the card code.");
  }
  prismCardBase32Decode(payloadChars, PRISM_CARD_SECRET_BYTES);
  return prismCardFormatRaw(rawChars);
}

export function parsePrismCardCode(value) {
  const code = normalizePrismCardCode(value);
  const compact = code.replace(/-/g, "").slice(PRISM_CARD_CODE_PREFIX.length);
  const payloadChars = compact.slice(0, compact.length - 4);
  const secret = prismCardBase32Decode(payloadChars, PRISM_CARD_SECRET_BYTES);
  return {
    schema: PRISM_CARD_SCHEMA,
    code,
    secret
  };
}

function prismCardBytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function prismCardEscapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function prismCardRgbToHex(r, g, b) {
  return "#" + [r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function derivePrismCardSwatches(cardCode) {
  const parsed = parsePrismCardCode(cardCode);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || !cryptoApi.subtle) {
    throw new Error("Current environment does not support the Web Crypto API.");
  }
  const material = new TextEncoder().encode(
    "PrismSeal:prism-card:visual|" + prismCardBytesToBase64(parsed.secret)
  );
  const digest = new Uint8Array(await cryptoApi.subtle.digest("SHA-256", material));
  const swatches = [];
  for (let index = 0; index < 12; index += 1) {
    const r = 32 + (digest[(index * 3) % digest.length] % 192);
    const g = 32 + (digest[(index * 3 + 1) % digest.length] % 192);
    const b = 32 + (digest[(index * 3 + 2) % digest.length] % 192);
    swatches.push({
      hex: prismCardRgbToHex(r, g, b),
      glyph: PRISM_CARD_GLYPHS[(digest[(index * 5 + 7) % digest.length] || 0) % PRISM_CARD_GLYPHS.length]
    });
  }
  return swatches;
}

export async function derivePrismCardId(cardCode) {
  const parsed = parsePrismCardCode(cardCode);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || !cryptoApi.subtle) {
    throw new Error("Current environment does not support the Web Crypto API.");
  }
  const digest = new Uint8Array(
    await cryptoApi.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(
        "PrismSeal:prism-card:id|" + prismCardBytesToBase64(parsed.secret)
      )
    )
  );
  return "PC-" + Array.from(digest.slice(0, 4))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export async function generatePrismCard(options = {}) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("Current environment does not support the Web Crypto API.");
  }
  const secret = cryptoApi.getRandomValues(new Uint8Array(PRISM_CARD_SECRET_BYTES));
  const code = formatPrismCardCode(secret);
  const label = String(options.label ?? "").trim().slice(0, 80) || "Personal Prism Card";
  const [id, swatches] = await Promise.all([
    derivePrismCardId(code),
    derivePrismCardSwatches(code)
  ]);
  return {
    schema: PRISM_CARD_SCHEMA,
    id,
    label,
    code,
    swatches,
    createdAt: new Date().toISOString()
  };
}

export async function buildPrismCardPage(card) {
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    throw new Error("Prism Card must be a JSON object.");
  }
  const parsed = parsePrismCardCode(card.code);
  const label = String(card.label ?? "").trim().slice(0, 80) || "Personal Prism Card";
  const id = typeof card.id === "string" && /^PC-[0-9A-F]{8}$/.test(card.id)
    ? card.id
    : await derivePrismCardId(parsed.code);
  const swatches = await derivePrismCardSwatches(parsed.code);
  const createdAt = typeof card.createdAt === "string" ? card.createdAt : "";

  const qr = qrcode(0, "M");
  qr.addData(parsed.code);
  qr.make();
  const qrSvg = qr.createSvgTag({ cellSize: 5, margin: 4, scalable: true });

  const swatchHtml = swatches.map((swatch, index) => `
      <div class="swatch">
        <div class="swatch-color" style="background:${swatch.hex}"></div>
        <div class="swatch-meta"><span class="glyph">${prismCardEscapeHtml(swatch.glyph)}</span><code>${prismCardEscapeHtml(swatch.hex)}</code><span class="idx">${String(index + 1).padStart(2, "0")}</span></div>
      </div>`).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Prism Card ${prismCardEscapeHtml(id)}</title>
  <style>
    :root { --ink:#141c2b; --muted:#5b6678; --line:#d7deea; --bg:#f4f1ea; --card:#fffdf8; --accent:#24406e; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; font-family: "Aptos", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif; color: var(--ink); background: radial-gradient(circle at 15% 10%, #ffffff, transparent 38%), linear-gradient(135deg, #e9e3d6, #cfd9e8 55%, #ece7dc); }
    .card { width: min(880px, 100%); margin: 0 auto; padding: 28px 32px 30px; background: var(--card); border: 1px solid #c8d0dd; border-radius: 22px; box-shadow: 0 24px 60px rgba(20, 30, 50, 0.18); }
    .top { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; border-bottom: 2px solid var(--ink); padding-bottom: 16px; }
    .eyebrow { font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
    h1 { margin: 6px 0 2px; font-family: Georgia, "Songti SC", serif; font-size: 30px; }
    .sub { color: var(--muted); font-size: 13px; }
    .id { font-family: ui-monospace, Consolas, monospace; font-size: 13px; text-align: right; color: var(--muted); }
    .body { display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 24px; margin-top: 20px; align-items: start; }
    .code-label { font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
    .code { font-family: ui-monospace, Consolas, monospace; font-size: clamp(13px, 2.2vw, 18px); font-weight: 700; letter-spacing: 0.04em; padding: 12px 14px; border: 1px dashed #9aa8bd; border-radius: 10px; background: #f7f9fc; word-break: break-all; user-select: all; }
    .hint { margin-top: 10px; color: var(--muted); font-size: 12px; line-height: 1.6; }
    .qr { border: 1px solid var(--line); border-radius: 14px; padding: 10px; background: #fff; text-align: center; }
    .qr svg { width: 190px; height: 190px; display: block; margin: 0 auto; }
    .qr-caption { font-size: 11px; color: var(--muted); margin-top: 4px; }
    .swatches { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin-top: 20px; }
    .swatch { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: #fff; }
    .swatch-color { height: 46px; }
    .swatch-meta { display: flex; flex-direction: column; gap: 2px; padding: 6px 8px 7px; font-size: 10px; }
    .swatch-meta .glyph { font-size: 15px; line-height: 1; }
    .swatch-meta code { font-size: 10px; color: var(--muted); }
    .swatch-meta .idx { color: #8a93a3; font-size: 9px; letter-spacing: 0.08em; }
    .warning { margin-top: 20px; padding: 12px 14px; border-radius: 10px; background: #fff6e6; border: 1px solid #e9c98a; font-size: 12px; line-height: 1.65; color: #5a4318; }
    .foot { margin-top: 14px; display: flex; justify-content: space-between; gap: 16px; color: var(--muted); font-size: 11px; }
    @media (max-width: 680px) { .body { grid-template-columns: 1fr; } .swatches { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media print { body { background: #fff; padding: 0; } .card { box-shadow: none; border: 1px solid #777; width: 100%; } }
  </style>
</head>
<body>
  <article class="card">
    <div class="top">
      <div>
        <div class="eyebrow">PrismSeal · Offline Human Key</div>
        <h1>Prism Card</h1>
        <div class="sub">${prismCardEscapeHtml(label)}</div>
      </div>
      <div class="id">${prismCardEscapeHtml(id)}<br>${prismCardEscapeHtml(createdAt)}</div>
    </div>
    <div class="body">
      <div>
        <div class="code-label">Card Code (offline secret · 160-bit)</div>
        <div class="code">${prismCardEscapeHtml(parsed.code)}</div>
        <div class="hint">This card is a physical possession factor. Anyone who can read the code can supply the card secret; the three colors, optional passphrase, and human-gate ceremony are still required. Print it, store it offline, and do not upload or photograph it to online services.</div>
      </div>
      <div class="qr">
        ${qrSvg}
        <div class="qr-caption">Camera scan in the PrismSeal workbench (local only)</div>
      </div>
    </div>
    <div class="swatches">${swatchHtml}</div>
    <div class="warning"><strong>Keep this card offline.</strong> Verify the 12 color/glyph swatches match when you import the card. Losing the card means losing the human-gate factor; a stolen card should be replaced together with new colors and a new passphrase. Never send this card together with your decryption credentials.</div>
    <div class="foot"><span>${prismCardEscapeHtml(PRISM_CARD_SCHEMA)} · ${prismCardEscapeHtml(id)}</span><span>PrismSeal v4 Human Wall</span></div>
  </article>
</body>
</html>`;
}
