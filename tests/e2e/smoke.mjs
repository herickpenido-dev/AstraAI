// Teste ponta a ponta do MVP com navegador real (Playwright).
// Uso: BASE_URL=http://localhost:3000 SETUP_TOKEN=... node tests/e2e/smoke.mjs [pasta-de-capturas]
import { createRequire } from "node:module";
import { generateSync } from "otplib";
import fs from "node:fs";

// Usa o Playwright do projeto ou o instalado globalmente (NODE_PATH).
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const TOKEN = process.env.SETUP_TOKEN;
const SHOTS = process.argv[2];
const EMAIL = "teste@astra.local";
const PASSWORD = "senha-muito-segura-123";

let step = 0;
const results = [];
async function check(name, fn) {
  step++;
  try {
    await fn();
    results.push(`✅ ${step}. ${name}`);
  } catch (e) {
    results.push(`❌ ${step}. ${name} — ${e.message.split("\n")[0]}`);
    throw e;
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
let secret;

try {
  await check("Sem sessão, redireciona para a configuração inicial", async () => {
    await page.goto(`${BASE}/`);
    await page.waitForURL(/\/setup$/);
  });

  await check("Token de configuração errado é recusado", async () => {
    await page.fill("#token", "token-errado-0000000");
    await page.fill("#email", EMAIL);
    await page.fill("#password", PASSWORD);
    await page.fill("#confirm", PASSWORD);
    await page.click("button[type=submit]");
    await page.getByText("Token de configuração inválido").waitFor();
  });

  await check("Cria conta do proprietário e exige MFA", async () => {
    await page.fill("#token", TOKEN);
    await page.fill("#password", PASSWORD);
    await page.fill("#confirm", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(/\/setup\/mfa$/);
    await shot("01-mfa");
  });

  await check("Rotas protegidas continuam bloqueadas antes do MFA", async () => {
    const res = await page.request.get(`${BASE}/api/export`);
    assert(res.status() === 401, `esperado 401, veio ${res.status()}`);
  });

  await check("Ativa MFA com código TOTP", async () => {
    await page.click("summary");
    secret = (await page.locator("details code").textContent()).trim();
    await page.fill("#code", "000000");
    await page.click("button[type=submit]");
    await page.getByText("Código incorreto").waitFor();
    await page.fill("#code", generateSync({ secret }));
    await page.click("button[type=submit]");
    await page.waitForURL(`${BASE}/`);
  });

  await check("Painel inicial carrega com aviso de modo demonstração", async () => {
    await page.getByText("Modo demonstração.").waitFor();
    await shot("02-painel");
  });

  await check("Configurações: salva perfil e modelo", async () => {
    await page.goto(`${BASE}/configuracoes`);
    await page.fill("#displayName", "Herick");
    await page.fill("#preferredAddress", "Pr. Herick");
    await page.fill("#about", "Pastor distrital. Interesse em investimentos e tecnologia.");
    await page.getByRole("button", { name: "Salvar configurações" }).click();
    await page.getByText("Configurações salvas.").waitFor();
    await shot("03-configuracoes");
  });

  await check("Memória: cria memória manual", async () => {
    await page.goto(`${BASE}/memoria`);
    await page.fill("#content-nova", "Prefiro reuniões pela manhã, antes das 11h.");
    await page.selectOption("#kind-nova", "preferencia");
    // Camada contextual: não entra no contexto fixo, só pela busca de relevância.
    await page.selectOption("#layer-nova", "contextual");
    await page.getByRole("button", { name: "Salvar memória" }).click();
    await page.getByText("Memória salva.").waitFor();
    await page.locator("li", { hasText: "Prefiro reuniões pela manhã" }).first().waitFor();
  });

  await check("Projeto: cria projeto com instruções", async () => {
    await page.goto(`${BASE}/projetos`);
    await page.fill("#pname-novo", "Semana de Oração 2027");
    await page.fill("#pinst-novo", "Público jovem. Tom esperançoso.");
    await page.getByRole("button", { name: "Criar projeto" }).click();
    await page.waitForURL(/\/projetos\/[0-9a-f-]{36}$/);
  });

  await check("Chat no projeto: /lembrar salva memória sem custo", async () => {
    await page.getByRole("link", { name: "Conversar neste projeto" }).click();
    await page.waitForURL(/\/chat\?projeto=/);
    await page.fill("#chat-input", "/lembrar O tema central será esperança em tempos difíceis.");
    await page.keyboard.press("Enter");
    await page.getByText("Memória registrada no projeto").waitFor();
    await page.waitForURL(/\/chat\/[0-9a-f-]{36}$/);
  });

  await check("Chat: resposta em streaming usa memórias (modo demonstração)", async () => {
    await page.fill("#chat-input", "Quais preferências você tem sobre minhas reuniões pela manhã?");
    await page.keyboard.press("Enter");
    const reply = page.locator("li", { hasText: "MODO DEMONSTRAÇÃO" }).last();
    await reply.getByText("registro de custo").waitFor({ timeout: 15000 });
    const text = await reply.textContent();
    assert(/[1-9] memória\(s\) permanente/.test(text), `memórias permanentes não chegaram: ${text}`);
    assert(/[1-9] memória\(s\) relevante/.test(text), `busca de memória relevante falhou: ${text}`);
    await shot("04-chat");
  });

  await check("Histórico persiste após recarregar", async () => {
    await page.reload();
    await page.getByText("Memória registrada no projeto").waitFor();
    await page.locator("li", { hasText: "MODO DEMONSTRAÇÃO" }).first().waitFor();
  });

  await check("Proteção CSRF: POST de outra origem é recusado", async () => {
    const res = await page.request.post(`${BASE}/api/chat`, {
      headers: { Origin: "https://site-malicioso.example", "Content-Type": "application/json" },
      data: { message: "oi" },
    });
    assert(res.status() === 403, `esperado 403, veio ${res.status()}`);
  });

  await check("Consumo registra as chamadas", async () => {
    await page.goto(`${BASE}/consumo`);
    await page.getByRole("cell", { name: "astra-demo" }).waitFor();
    await shot("05-consumo");
  });

  await check("Exportação de dados (LGPD) sem segredos", async () => {
    const res = await page.request.get(`${BASE}/api/export`);
    assert(res.ok(), `status ${res.status()}`);
    const body = await res.text();
    const data = JSON.parse(body);
    assert(data.memories.length >= 2, "memórias ausentes na exportação");
    assert(data.conversations[0].messages.length >= 4, "mensagens ausentes");
    assert(!/password|totp/i.test(body), "exportação contém segredos");
  });

  await check("Módulo futuro é sinalizado como não ativo", async () => {
    await page.goto(`${BASE}/agenda`);
    await page.getByText("Previsto para a Fase 4").waitFor();
  });

  await check("Finanças: importação CSV com conferência (inválidas ficam de fora)", async () => {
    await page.goto(`${BASE}/financas?aba=importar`);
    await page.getByText("Ou cole o conteúdo do CSV").click();
    await page.locator("textarea").fill(
      "Data do Negócio;Tipo de Movimentação;Código de Negociação;Quantidade;Preço unitário;Taxas\n" +
        "08/11/2026;Compra;TESTE3;10;20,00;0\n09/11/2026;Compra;FUND11;5;100,00;0\n10/11/2026;Transferência;TESTE3;1;1;0\n",
    );
    await page.getByRole("button", { name: "Analisar" }).click();
    await page.getByText("2 válidas").waitFor();
    await page.getByText("1 inválidas").waitFor();
    await page.getByRole("button", { name: "Importar 2 linhas" }).click();
    await page.getByText("2 linhas importadas").waitFor();
  });

  await check("Finanças: cotações manuais fecham o patrimônio (cálculo exato)", async () => {
    await page.goto(`${BASE}/financas`);
    await page.getByText("2 ativos estão sem cotação").waitFor();
    for (const [sym, price] of [["TESTE3", "22"], ["FUND11", "98"]]) {
      await page.getByRole("button", { name: `Atualizar cotação de ${sym}` }).click();
      await page.getByLabel("Nova cotação").fill(price);
      await page.getByRole("button", { name: "OK" }).click();
      await page.getByRole("button", { name: `Atualizar cotação de ${sym}` }).waitFor();
    }
    // 10×22 + 5×98 = 710 em ativos; caixa = −700 (compras sem depósito) → patrimônio R$ 10,00
    await page.getByText("Patrimônio total").locator("..").getByText("R$ 10,00").waitFor();
    await page.getByText("Resultado não realizado").locator("..").getByText("R$ 10,00").waitFor();
  });

  await check("Finanças: modo privacidade oculta os valores", async () => {
    await page.getByRole("button", { name: "Ocultar valores" }).click();
    assert((await page.locator("html").getAttribute("data-privacy")) === "on", "privacidade não ativou");
    await page.getByRole("button", { name: "Mostrar valores" }).click();
    await shot("07-financas");
    const data = await (await page.request.get(`${BASE}/api/export`)).json();
    assert(data.financas?.holdings?.length === 2, "carteira ausente na exportação");
  });

  await check("Logout encerra a sessão", async () => {
    await page.goto(`${BASE}/`);
    await page.getByRole("button", { name: "Sair" }).click();
    await page.waitForURL(/\/login$/);
    const res = await page.request.get(`${BASE}/api/export`);
    assert(res.status() === 401, `esperado 401, veio ${res.status()}`);
  });

  await check("Login exige senha + MFA (reutilização de código: ver teste unitário)", async () => {
    await page.fill("#email", EMAIL);
    await page.fill("#password", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(/\/login\/mfa$/);
    await shot("00-login-mfa");
    const next = generateSync({ secret, epoch: Math.floor(Date.now() / 1000) + 30 });
    await page.fill("#code", next);
    await page.click("button[type=submit]");
    await page.waitForURL(`${BASE}/`);
  });

  await check("Bloqueio após 5 senhas erradas", async () => {
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    for (let i = 0; i < 5; i++) {
      await p2.goto(`${BASE}/login`);
      await p2.fill("#email", EMAIL);
      await p2.fill("#password", "errada-" + i);
      await p2.click("button[type=submit]");
      await p2.getByText("E-mail ou senha incorretos").waitFor();
    }
    await p2.goto(`${BASE}/login`);
    await p2.fill("#email", EMAIL);
    await p2.fill("#password", PASSWORD);
    await p2.click("button[type=submit]");
    await p2.getByText("temporariamente bloqueado").waitFor();
    await ctx2.close();
  });

  await check("Layout responsivo (celular)", async () => {
    const m = await browser.newContext({ ...devices["iPhone 15"] });
    const mp = await m.newPage();
    await mp.context().addCookies(await ctx.cookies());
    await mp.goto(`${BASE}/chat`);
    await mp.getByText("Em que posso ajudar agora?").waitFor();
    if (SHOTS) await mp.screenshot({ path: `${SHOTS}/06-celular.png` });
    await mp.goto(`${BASE}/financas`);
    await mp.getByText("Patrimônio total").waitFor();
    if (SHOTS) await mp.screenshot({ path: `${SHOTS}/08-financas-celular.png` });
    await m.close();
  });

  await check("App instalável no iPhone e no Mac (manifesto, ícones e metadados Apple)", async () => {
    const anon = await browser.newContext();
    const ap = await anon.newPage();
    for (const [path, type] of [["/manifest.webmanifest", "manifest"], ["/apple-touch-icon.png", "image/png"], ["/icon-512.png", "image/png"], ["/sw.js", "javascript"], ["/offline.html", "text/html"]]) {
      const res = await ap.request.get(`${BASE}${path}`);
      assert(res.ok(), `${path} → ${res.status()} (deve ser público)`);
      assert((res.headers()["content-type"] ?? "").includes(type), `${path} com tipo ${res.headers()["content-type"]}`);
    }
    const manifest = await (await ap.request.get(`${BASE}/manifest.webmanifest`)).json();
    assert(manifest.display === "standalone" && manifest.icons.some((i) => i.sizes === "512x512"), "manifesto incompleto");
    await ap.goto(`${BASE}/login`);
    assert(await ap.locator("link[rel=apple-touch-icon]").count(), "falta apple-touch-icon");
    assert(await ap.locator("meta[name=mobile-web-app-capable], meta[name=apple-mobile-web-app-capable]").count(), "falta meta de app");
    assert((await ap.locator("meta[name=viewport]").getAttribute("content")).includes("viewport-fit=cover"), "falta viewport-fit");
    await anon.close();
  });
} catch {
  // o resultado já foi registrado; captura a tela do erro para diagnóstico
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/erro.png` }).catch(() => {});
  console.log("URL no erro:", page.url());
} finally {
  await browser.close();
  console.log(results.join("\n"));
  if (SHOTS) fs.writeFileSync(`${SHOTS}/resultado.txt`, results.join("\n"));
  process.exitCode = results.some((r) => r.startsWith("❌")) ? 1 : 0;
}
