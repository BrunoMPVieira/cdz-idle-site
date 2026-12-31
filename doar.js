/**
 * PÁGINA DE DOAÇÃO (dono, 22/12/2026: "Criar página de doação"). Monta o PIX "copia e cola" e o QR code no próprio navegador:
 * nenhum serviço de pagamento, nenhum dado guardado, nada enviado para fora.
 * A chave fica em `doar.json`, que existe SÓ no repositório do site e é preenchida pelo dono. Sem chave, a página diz que abre em breve.
 */

// ------------------------------------------------------------------ PIX (padrão BR Code do Banco Central)
const campo = (id, v) => id + String(v.length).padStart(2, "0") + v;
const simples = (t, max) => t.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").replace(/ +/g, " ").trim().toUpperCase().slice(0, max).trim();
export function crc16(t) {
  let c = 0xffff;
  for (const x of new TextEncoder().encode(t)) { c ^= x << 8; for (let i = 0; i < 8; i++) c = ((c & 0x8000) ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
const digitos = (s, pesos) => { const r = pesos.reduce((a, p, i) => a + p * +s[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
const cpfOk = (s) => /^\d{11}$/.test(s) && !/^(\d)\1+$/.test(s) && digitos(s, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === +s[9] && digitos(s, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === +s[10];
/** devolve a chave no formato que o banco espera, ou "" se não parece uma chave PIX */
export function normalizaChave(bruta) {
  const s = String(bruta ?? "").trim(), n = s.replace(/\D/g, "");
  if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s)) return s.toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s.length <= 77 ? s.toLowerCase() : "";
  if (!/^[\d\s().+/-]+$/.test(s)) return "";
  if (s.startsWith("+")) return /^55\d{10,11}$/.test(n) ? "+" + n : "";
  if (n.length === 14) return n;
  if (n.length === 11 && !s.includes("(") && cpfOk(n)) return n;
  return /^[1-9]\d{9,10}$/.test(n) ? "+55" + n : "";
}
/** `valor` em reais; 0 deixa quem doa escolher no aplicativo do banco */
export function pixCopiaECola({ chave, nome, cidade }, valor = 0) {
  const t = campo("00", "01") + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chave)) + campo("52", "0000") + campo("53", "986")
    + (valor > 0 ? campo("54", valor.toFixed(2)) : "") + campo("58", "BR") + campo("59", simples(nome || "", 25) || "ZODIACO IDLE") + campo("60", simples(cidade || "", 15) || "BRASIL")
    + campo("62", campo("05", "***")) + "6304";
  return t + crc16(t);
}

// ------------------------------------------------------------------ QR code (modo byte, correção M, versões 1 a 11)
const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30], BLOCOS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5], TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404];
const ALINHA = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54]];
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
function correcao(dados, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const p = [...g, 0]; g.forEach((c, j) => { p[j + 1] ^= mul(c, EXP[i]); }); g = p; }
  const r = [...dados, ...Array(n).fill(0)]; dados.forEach((_, i) => { const f = r[i]; if (f) g.forEach((c, j) => { r[i + j] ^= mul(c, f); }); });
  return r.slice(dados.length);
}
const MASCARAS = [(y, x) => (y + x) % 2, (y) => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => ((y * x) % 2) + ((y * x) % 3), (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2, (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2];
const bch = (v, g, n) => { let r = v << n; const grau = (k) => 31 - Math.clz32(k); while (r && grau(r) >= grau(g)) r ^= g << (grau(r) - grau(g)); return (v << n) | r; };
export function qr(texto) {
  const b = [...new TextEncoder().encode(texto)], v = TOTAL.findIndex((t, i) => t - EC[i] * BLOCOS[i] >= b.length + (i > 8 ? 3 : 2)) + 1;
  if (!v) throw new Error("texto grande demais para o QR code");
  const cap = TOTAL[v - 1] - EC[v - 1] * BLOCOS[v - 1], nb = BLOCOS[v - 1], ec = EC[v - 1];
  let bits = "0100" + b.length.toString(2).padStart(v > 9 ? 16 : 8, "0") + b.map((x) => x.toString(2).padStart(8, "0")).join("");
  bits += "0".repeat(Math.min(4, cap * 8 - bits.length)); bits += "0".repeat((8 - (bits.length % 8)) % 8);
  const d = bits.match(/.{8}/g).map((x) => parseInt(x, 2)); for (let i = 0; d.length < cap; i++) d.push(i % 2 ? 17 : 236);
  const curto = Math.floor(cap / nb), longos = cap % nb, bl = []; for (let i = 0, p = 0; i < nb; i++) { const n = curto + (i >= nb - longos ? 1 : 0); bl.push(d.slice(p, p + n)); p += n; }
  const cor = bl.map((x) => correcao(x, ec)), fim = [];
  for (let i = 0; i <= curto; i++) for (const x of bl) if (i < x.length) fim.push(x[i]);
  for (let i = 0; i < ec; i++) for (const x of cor) fim.push(x[i]);
  const N = v * 4 + 17, base = Array.from({ length: N }, () => Array(N).fill(null)), poe = (y, x, c) => { if (y >= 0 && x >= 0 && y < N && x < N) base[y][x] = c ? 1 : 0; };
  for (const [Y, X] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const k = Math.max(Math.abs(y - 3), Math.abs(x - 3)); poe(Y + y, X + x, k !== 2 && k < 4); }
  const al = ALINHA[v - 1]; for (const Y of al) for (const X of al) if (base[Y][X] === null) for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) poe(Y + y, X + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  for (let i = 8; i < N - 8; i++) { if (base[6][i] === null) poe(6, i, i % 2 === 0); if (base[i][6] === null) poe(i, 6, i % 2 === 0); }
  const formato = (m, k) => { const f = bch(k, 0x537, 10) ^ 0x5412; for (let i = 0; i < 15; i++) { const c = (f >> i) & 1; // correção M = bits 00
    if (i < 6) m[i][8] = c; else if (i < 8) m[i + 1][8] = c; else m[N - 15 + i][8] = c;
    if (i < 8) m[8][N - 1 - i] = c; else if (i === 8) m[8][7] = c; else m[8][14 - i] = c; } m[N - 8][8] = 1; };
  formato(base, 0);
  if (v > 6) { const f = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const c = (f >> i) & 1, a = Math.floor(i / 3), e = (i % 3) + N - 11; base[a][e] = c; base[e][a] = c; } }
  const fluxo = fim.map((x) => x.toString(2).padStart(8, "0")).join(""); let melhor, menor = Infinity;
  for (let k = 0; k < 8; k++) {
    const m = base.map((l) => [...l]); let p = 0;
    for (let x = N - 1, sobe = true; x > 0; x -= 2, sobe = !sobe) { if (x === 6) x--; for (let i = 0; i < N; i++) { const y = sobe ? N - 1 - i : i; for (const c of [x, x - 1]) if (base[y][c] === null) m[y][c] = +(fluxo[p++] ?? 0) ^ (MASCARAS[k](y, c) === 0 ? 1 : 0); } }
    formato(m, k); const nota = penalidade(m); if (nota < menor) { menor = nota; melhor = m; }
  }
  return melhor;
}
function penalidade(m) {
  const N = m.length; let t = 0, pretos = 0; const linhas = [...m.map((l) => l.join("")), ...m.map((_, x) => m.map((l) => l[x]).join(""))];
  for (const l of linhas) { for (const s of l.match(/0{5,}|1{5,}/g) ?? []) t += s.length - 2; for (const q of ["10111010000", "00001011101"]) for (let i = l.indexOf(q); i >= 0; i = l.indexOf(q, i + 1)) t += 40; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { pretos += m[y][x]; if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) t += 3; }
  return t + 10 * Math.floor(Math.abs((pretos * 100) / (N * N) - 50) / 5);
}

// ------------------------------------------------------------------ a página
async function pagina() {
  const q = (s) => document.querySelector(s), conf = await fetch("doar.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})), chave = normalizaChave(conf.chave);
  if (!chave) { q("#breve").hidden = false; return; }
  const real = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }), bs = [...document.querySelectorAll("[data-v]")], outro = q("#outro"); let texto = "";
  const mostra = (v) => {
    texto = pixCopiaECola({ ...conf, chave }, v); const m = qr(texto), n = m.length + 8;
    q("#qr").innerHTML = `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code do PIX"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#060818" d="${m.map((l, y) => l.map((c, x) => (c ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join("")).join("")}"/></svg>`;
    q("#valor").textContent = v ? real(v) : "Valor livre"; q("#dica").textContent = v ? "O valor já vai preenchido no seu banco." : "Você escolhe o valor no aplicativo do banco."; q("#texto").value = texto; q("#copiar").textContent = "Copiar código PIX";
  };
  const marca = (b) => bs.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  bs.forEach((b) => { b.onclick = () => { marca(b); outro.value = ""; q("#erro").textContent = ""; mostra(+b.dataset.v); }; });
  outro.oninput = () => {
    const s = outro.value.trim(), v = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(s) ? +(/\.\d{3}/.test(s) ? s.replace(/\./g, "") : s).replace(",", ".") : NaN, ok = v >= 1 && v <= 10000;
    q("#erro").textContent = s && !ok ? "Digite um valor de R$ 1,00 a R$ 10.000,00." : ""; if (ok) { marca(null); mostra(v); } else if (!s) { marca(bs[1]); mostra(+bs[1].dataset.v); }
  };
  q("#copiar").onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(texto); } catch { q("#texto").select(); ok = document.execCommand("copy"); } q("#copiar").textContent = ok ? "Código copiado" : "Selecione e copie o código abaixo"; setTimeout(() => { q("#copiar").textContent = "Copiar código PIX"; }, 2600); };
  q("#pix").hidden = false; marca(bs[1]); mostra(+bs[1].dataset.v);
}
if (typeof document !== "undefined") pagina();

// ------------------------------------------------------------------ meta (dono, 30/12/2026): o número vem do meta.json, atualizado à mão no repositório do site
if (typeof document !== "undefined") fetch("meta.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((m) => {
  const atual = Number(m?.atual), alvo = Number(m?.alvo); if (!(alvo > 0) || !(atual >= 0)) return;
  const reais = (v) => `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`, pct = Math.min(100, Math.floor((atual / alvo) * 100)), q = (s) => document.querySelector(s);
  q("#meta-num").textContent = `${reais(atual)} de ${reais(alvo)}`; q("#meta-pct").textContent = `${pct}%`; q("#meta-barra").style.width = `${pct}%`; q("#meta").hidden = false;
}).catch(() => { /* sem arquivo: sem barra */ });
