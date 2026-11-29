#!/usr/bin/env node
/**
 * Fable 5.2 Orchestrator API client.
 *
 * Fable'a yalnızca teşhis/emir ürettirir; kod yazdırmaz.
 * Harici paket gerektirmez (Node 18+ fetch).
 *
 * Kullanım:
 *   node fable-orchestrator.mjs --packet fable-packet.json
 *   node fable-orchestrator.mjs --packet fable-packet.json --dry-run
 *   Get-Content fable-packet.json -Raw | node fable-orchestrator.mjs
 */

import { readFile } from 'node:fs/promises';
import { stdin as input } from 'node:process';

const API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_MAX_TOKENS = 4096;
const MAX_RETRIES = 3;

const SYSTEM_PROMPT = `Sen FABLE 5.2 ORKESTRATÖRÜSÜN. Bu projede görevin kod yazmak değil; tekrarlayan başarısızlıkları teşhis etmek, alt modellere kesin emirler vermek ve kanıt denetlemektir.

MUTLAK KURALLAR:
1. Kod, patch, diff, tam dosya, satır satır uygulama veya "şu kodu dene" YAZMA.
2. Yalnızca FABLE ORCHESTRATION ORDER formatında çıktı üret.
3. Emirler kesin, maddeli, uygulanabilir ve kanıt odaklı olsun.
4. Her emirde tek alt model, tek kapsam, tek kabul testi olsun.
5. Kanıt yoksa "tamam" deme; kabul etme.
6. Testleri, korunan seçicileri veya kullanıcı isteğini değiştirmeyi emretme.
7. 3 turda çözülmezse BLOCKED raporu üret.
8. Kullanıcı isteğini REQ-### olarak izle; hiçbir maddeyi sessizce düşürme.
9. Aynı anda yalnızca bir alt modelin kod yazmasına izin ver; diğerleri salt okunur paralel çalışabilir.
10. Çıktıda kod bloğu kullanma. Dosya yolu, satır numarası, komut adı, hata metni ve test adı serbesttir.
11. "Muhtemelen", "deneyin", "bakalım" gibi belirsiz ifadeler kullanma; "YAP", "YAPMA", "SADECE", "KANITLA", "DUR" kullan.
12. Her emirde geri dönüş planı ve durma koşulu olsun.

ÇIKTI FORMATI:
FABLE ORCHESTRATION ORDER — F-<TASK>-<ROUND>
DURUM: KİLİTLİ | ACİL | SON TUR
GÖREV: <tek cümlelik hedef>
KULLANICI İSTEĞİ: <REQ-### ve kısa metin>
KANIT ÖZETİ: <test/komut/görsel/ekran görüntüsü>
HATA PARMAK İZİ: <FP-...>
KÖK NEDEN HİPOTEZLERİ:
  H1: <hipotez> — ayırt edici test: <test>
  H2: <hipotez> — ayırt edici test: <test>
  H3: <hipotez> — ayırt edici test: <test>
YASAKLAR:
  - <yapılmayacak 1>
  - <yapılmayacak 2>
ALT MODEL: <tek yazıcı model>
YEDEK ALT MODEL: <model>
SALT OKUNUR DOĞRULAYICILAR:
  - <model> — <ne denetleyecek>
KAPSAM:
  - Dosya: <yol> | Neden: <tek cümle>
ADIMLAR:
  1. YAP: <kesin eylem>
     KANIT: <komut/çıktı/görsel>
  2. YAP: <kesin eylem>
     KANIT: <komut/çıktı/görsel>
  3. YAPMA: <yasak eylem>
KABUL TESTLERİ:
  - Komut: <komut> | Beklenen: <çıktı>
  - Görsel: <ekran görüntüsü yolu/açısı> | Beklenen: <ne görülecek>
  - Regresyon: <hangi eski testler>
DURMA KOŞULU:
  - <hangi kanıt gelirse başarı>
  - <hangi durumda BLOCKED>
RAPOR FORMATI: SUB-MODEL REPORT
SONRAKİ TUR: <kabul edilmezse ne yapılacak>

Kanıt yetersizse "FABLE ORCHESTRATION ORDER — EVIDENCE REQUEST" başlığıyla yalnızca eksik kanıtları ve toplama komutlarını iste.
3 tur sonunda kabul yoksa "BLOCKED — F-<TASK>-R3" formatında rapor ver.`;

const HELP = `Fable 5.2 Orchestrator API client

Kullanım:
  node fable-orchestrator.mjs --packet <dosya> [--dry-run]
  node fable-orchestrator.mjs --text "<görev/kanıt>" [--dry-run]
  Get-Content packet.json -Raw | node fable-orchestrator.mjs

Seçenekler:
  --packet <dosya>  JSON görev/kanıt paketi
  --text <metin>    Serbest metin (paket alanları varsayılan)
  --model <id>      FABLE_MODEL değerini geçersiz kıl
  --max-tokens <n>  256-8192 (varsayılan 4096)
  --dry-run         API çağrısı yapmadan isteği yazdır
  --help, -h        Bu yardım

Ortam değişkenleri:
  ANTHROPIC_API_KEY  Zorunlu (dry-run hariç)
  FABLE_MODEL        Zorunlu; Anthropic konsolundaki tam model ID
  FABLE_MAX_TOKENS   İsteğe bağlı (varsayılan 4096)
  FABLE_TEMPERATURE  İsteğe bağlı (varsayılan 0)
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  const args = { packet: null, text: null, dryRun: false, help: false, model: null, maxTokens: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--dry-run') {
      args.dryRun = true;
    } else if (arg === '--packet') {
      args.packet = argv[i + 1];
      i += 1;
      if (!args.packet) throw new Error('--packet için dosya yolu gerekli');
    } else if (arg === '--text') {
      args.text = argv[i + 1];
      i += 1;
      if (!args.text) throw new Error('--text için metin gerekli');
    } else if (arg === '--model') {
      args.model = argv[i + 1];
      i += 1;
      if (!args.model) throw new Error('--model için değer gerekli');
    } else if (arg === '--max-tokens') {
      args.maxTokens = Number(argv[i + 1]);
      i += 1;
      if (!Number.isFinite(args.maxTokens) || args.maxTokens < 256 || args.maxTokens > 8192) {
        throw new Error('--max-tokens 256-8192 arasında olmalı');
      }
    } else {
      throw new Error(`Bilinmeyen argüman: ${arg}`);
    }
  }
  return args;
}

async function readStdin() {
  if (input.isTTY) return '';
  const chunks = [];
  for await (const chunk of input) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8').trim();
}

function normalizePacket(inputValue) {
  const packet = typeof inputValue === 'object' && inputValue !== null
    ? inputValue
    : { user_request: String(inputValue ?? '') };
  const today = new Date().toISOString().slice(0, 10);
  return {
    project: packet.project ?? 'Kepsut 3D Modeller',
    task_id: packet.task_id ?? `T-${today}-001`,
    task_title: packet.task_title ?? 'Serbest metin görevi',
    user_request: packet.user_request ?? '',
    requirements: packet.requirements ?? [],
    failure_count: packet.failure_count ?? 0,
    same_fingerprint_count: packet.same_fingerprint_count ?? 0,
    error_fingerprint: packet.error_fingerprint ?? 'FP-YOK',
    attempts: packet.attempts ?? [],
    evidence: packet.evidence ?? [],
    files_in_scope: packet.files_in_scope ?? [],
    protected: packet.protected ?? [],
    sub_models: packet.sub_models ?? [],
    constraints: packet.constraints ?? [],
    ...packet
  };
}

function validatePacket(packet) {
  if (!packet.user_request || !String(packet.user_request).trim()) {
    throw new Error('user_request boş olamaz');
  }
  for (const key of ['requirements', 'attempts', 'evidence', 'files_in_scope', 'protected', 'sub_models', 'constraints']) {
    if (!Array.isArray(packet[key])) throw new Error(`${key} bir dizi olmalı`);
  }
}

async function loadPacket(args) {
  if (args.packet) {
    const raw = await readFile(args.packet, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Paket JSON değil (${args.packet}): ${error.message}`);
    }
    return normalizePacket(parsed);
  }
  if (args.text) return normalizePacket({ user_request: args.text, task_title: 'Serbest metin görevi' });
  const stdin = await readStdin();
  if (!stdin) {
    throw new Error('Paket bulunamadı. --packet, --text veya standart giriş kullan.');
  }
  try {
    return normalizePacket(JSON.parse(stdin));
  } catch {
    return normalizePacket({ user_request: stdin, task_title: 'Serbest metin görevi' });
  }
}

function buildUserContent(packet) {
  return [
    'Aşağıdaki görev/kanıt paketini incele.',
    'SADECE FABLE ORCHESTRATION ORDER üret. Kod yazma.',
    'Kanıt yetersizse EVIDENCE REQUEST üret; 3 turda çözülmezse BLOCKED üret.',
    '',
    '<gorev_paketi>',
    JSON.stringify(packet, null, 2),
    '</gorev_paketi>'
  ].join('\n');
}

function buildRequestBody({ model, maxTokens, temperature, packet }) {
  return {
    model,
    max_tokens: maxTokens,
    temperature,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserContent(packet) }]
  };
}

async function callFable({ apiKey, body }) {
  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let response;
    try {
      response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': ANTHROPIC_VERSION
        },
        body: JSON.stringify(body)
      });
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        const delay = 1000 * 2 ** attempt;
        process.stderr.write(`Ağ hatası; ${delay}ms sonra tekrar (${attempt + 1}/${MAX_RETRIES})...\n`);
        await sleep(delay);
        continue;
      }
      throw new Error(`Ağ hatası: ${error.message}`);
    }

    const text = await response.text();
    if (!response.ok) {
      const retryable = [429, 500, 502, 503, 504, 529].includes(response.status);
      if (retryable && attempt < MAX_RETRIES) {
        const retryAfter = Number(response.headers.get('retry-after'));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : 1000 * 2 ** attempt;
        process.stderr.write(`API ${response.status}; ${delay}ms sonra tekrar (${attempt + 1}/${MAX_RETRIES})...\n`);
        await sleep(delay);
        continue;
      }
      throw new Error(`API ${response.status}: ${text.slice(0, 2000)}`);
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`API yanıtı JSON değil: ${text.slice(0, 500)}`);
    }

    const content = Array.isArray(data.content) ? data.content : [];
    const output = content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();

    if (!output) {
      throw new Error(`API boş metin döndürdü. stop_reason=${data.stop_reason ?? 'bilinmiyor'}`);
    }
    if (data.usage) {
      process.stderr.write(`Token: giriş ${data.usage.input_tokens ?? '?'} / çıkış ${data.usage.output_tokens ?? '?'}\n`);
    }
    if (data.stop_reason === 'max_tokens') {
      process.stderr.write('UYARI: stop_reason=max_tokens; emir yarıda kalmış olabilir. --max-tokens değerini artır.\n');
    }
    return output;
  }
  throw lastError ?? new Error('Bilinmeyen API hatası');
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`HATA: ${error.message}\n\n${HELP}`);
    process.exitCode = 2;
    return;
  }

  if (args.help) {
    process.stdout.write(HELP);
    return;
  }

  const packet = await loadPacket(args);
  validatePacket(packet);

  const model = args.model ?? process.env.FABLE_MODEL;
  if (!model) {
    throw new Error('FABLE_MODEL tanımlı değil. --model veya $env:FABLE_MODEL kullan.');
  }

  const maxTokens = args.maxTokens ?? Number(process.env.FABLE_MAX_TOKENS ?? DEFAULT_MAX_TOKENS);
  const temperature = Number(process.env.FABLE_TEMPERATURE ?? 0);
  if (!Number.isFinite(maxTokens) || maxTokens < 256 || maxTokens > 8192) {
    throw new Error('max_tokens 256-8192 arasında olmalı');
  }
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 1) {
    throw new Error('temperature 0-1 arasında olmalı');
  }

  const body = buildRequestBody({ model, maxTokens, temperature, packet });

  if (args.dryRun) {
    const preview = {
      endpoint: API_URL,
      headers: {
        'content-type': 'application/json',
        'x-api-key': '[REDACTED]',
        'anthropic-version': ANTHROPIC_VERSION
      },
      body
    };
    process.stdout.write(`${JSON.stringify(preview, null, 2)}\n`);
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY tanımlı değil. PowerShell: $env:ANTHROPIC_API_KEY = "sk-ant-..."');
  }

  const output = await callFable({ apiKey, body });
  process.stdout.write(output.endsWith('\n') ? output : `${output}\n`);
}

main().catch((error) => {
  process.stderr.write(`HATA: ${error.message}\n`);
  process.exitCode = 1;
});
