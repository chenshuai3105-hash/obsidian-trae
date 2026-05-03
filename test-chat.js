/**
 * 精确复制插件代码路径的测试
 * 包含：combineAbortSignals + readWithSignal(有超时) + readResponseStream + withRetry
 * 用于验证流式处理管道在 Node.js 中是否完整工作
 *
 * 使用方法：
 * 1. 填写下方 CONFIG 的 apiKey
 * 2. 终端运行: node test-chat.js
 */

const CONFIG = {
  apiUrl: 'https://api.deepseek.com',
  apiKey: 'sk-a95037bd040747c0b6f82543570800ae',
  model: 'deepseek-v4-flash',
};

const TEST_MESSAGE = '你好，请用一句话自我介绍。';
const STREAM_TIMEOUT_MS = 5 * 60 * 1000;

function getApiBaseUrl() {
  return CONFIG.apiUrl.replace(/\/+$/, '');
}

function combineAbortSignals(...signals) {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort();
      return controller.signal;
    }
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return controller.signal;
}

function processSSELine(line, onChunk) {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith('data: ')) return;
  const data = trimmed.slice(6);
  if (data === '[DONE]') return;
  try {
    const parsed = JSON.parse(data);
    const delta = parsed.choices?.[0]?.delta;
    if (delta?.content) {
      onChunk(delta.content);
    }
  } catch {}
}

async function readWithSignal(reader, abortSignal, timeoutMs) {
  if (abortSignal.aborted) {
    throw new Error('Request aborted');
  }

  const readPromise = reader.read();
  let timeoutId;

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      if (timeoutId) clearTimeout(timeoutId);
      reject(new Error('Request aborted'));
    };
    abortSignal.addEventListener('abort', onAbort, { once: true });

    if (timeoutMs && timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        abortSignal.removeEventListener('abort', onAbort);
        reject(new Error('Stream read timeout'));
      }, timeoutMs);
    }

    readPromise.then(
      (result) => {
        if (timeoutId) clearTimeout(timeoutId);
        abortSignal.removeEventListener('abort', onAbort);
        resolve(result);
      },
      (err) => {
        if (timeoutId) clearTimeout(timeoutId);
        abortSignal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

async function readResponseStream(response, onChunk, abortSignal) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Response body is not readable');

  const decoder = new TextDecoder();
  let buffer = '';

  let firstChunk;
  try {
    firstChunk = await readWithSignal(reader, abortSignal, 30000);
  } catch {
    throw new Error('Stream timeout: no data received for 30 seconds');
  }
  if (firstChunk.done) {
    throw new Error('Stream ended before any data received');
  }

  const firstText = decoder.decode(firstChunk.value, { stream: true });
  const trimmedFirst = firstText.trimStart();

  if (trimmedFirst.startsWith('{')) {
    let jsonText = firstText;
    let readerDone = false;
    while (!readerDone) {
      if (abortSignal.aborted) throw new Error('Request aborted');
      const result = await readWithSignal(reader, abortSignal, 30000);
      if (result.done) {
        readerDone = true;
      } else {
        jsonText += decoder.decode(result.value, { stream: true });
      }
    }
    jsonText += decoder.decode();
    try {
      const json = JSON.parse(jsonText);
      const content = json.choices?.[0]?.message?.content || '';
      if (content) onChunk(content);
    } catch {
      throw new Error('Failed to parse JSON response');
    }
  } else {
    buffer = firstText;
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) processSSELine(line, onChunk);

    let readerDone = false;
    while (!readerDone) {
      if (abortSignal.aborted) throw new Error('Request aborted');
      const result = await readWithSignal(reader, abortSignal, 30000);
      if (result.done) {
        readerDone = true;
      } else {
        buffer += decoder.decode(result.value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) processSSELine(line, onChunk);
      }
    }
  }
}

// 测试 1: 直接调用 (无 withRetry)
async function testDirect() {
  console.log('\n' + '='.repeat(60));
  console.log('测试1: 直接调用 (无 withRetry)');
  console.log('='.repeat(60));

  const ctrl = new AbortController();
  const timeoutId = setTimeout(() => ctrl.abort(), STREAM_TIMEOUT_MS);

  try {
    const response = await fetch(`${getApiBaseUrl()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CONFIG.apiKey}` },
      body: JSON.stringify({
        model: CONFIG.model,
        messages: [{ role: 'user', content: TEST_MESSAGE }],
        stream: true,
        max_tokens: 4096,
        temperature: 0.7,
      }),
      signal: ctrl.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${errBody}`);
    }

    let accumulated = '';
    const chunkCount = { count: 0 };

    await readResponseStream(response, (chunk) => {
      accumulated += chunk;
      chunkCount.count++;
    }, ctrl.signal);

    console.log(`  块数: ${chunkCount.count}`);
    console.log(`  内容(${accumulated.length}字): ${accumulated}`);
    return { success: true, content: accumulated, chunks: chunkCount.count };
  } catch (err) {
    console.log(`  失败: ${err.message}`);
    return { success: false, error: err.message };
  } finally {
    clearTimeout(timeoutId);
  }
}

// 测试 2: 通过 withRetry 包装 (模拟 BaseRuntime)
function calculateBackoff(attempt, baseDelayMs, maxDelayMs) {
  return Math.min(baseDelayMs * Math.pow(2, attempt - 1), maxDelayMs);
}

function isRetryable(error) {
  const nonRetryableMessages = [
    'tool_call', 'not found', 'invalid api key', 'unauthorized', 'forbidden', 'not supported',
  ];
  const msg = error.message.toLowerCase();
  return !nonRetryableMessages.some(nr => msg.includes(nr));
}

async function withRetry(fn, options = {}) {
  const { maxRetries = 2, baseDelayMs = 1000, maxDelayMs = 10000, onRetry = () => {} } = options;
  let lastError = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    try {
      return await fn(controller.signal);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (!isRetryable(lastError)) throw lastError;
      if (attempt < maxRetries) {
        onRetry(attempt, lastError);
        await new Promise(r => setTimeout(r, calculateBackoff(attempt, baseDelayMs, maxDelayMs)));
      }
    }
  }
  throw lastError || new Error('Retry failed');
}

async function testWithRetry() {
  console.log('\n' + '='.repeat(60));
  console.log('测试2: withRetry 包装 (模拟插件完全路径)');
  console.log('='.repeat(60));

  const sessionCtrl = new AbortController();
  let responseContent = '';
  let chunkCount = 0;

  try {
    await withRetry(
      async (retrySignal) => {
        const combinedCtrl = new AbortController();
        const abortHandler = () => combinedCtrl.abort();
        sessionCtrl.signal.addEventListener('abort', abortHandler, { once: true });
        retrySignal.addEventListener('abort', () => combinedCtrl.abort(), { once: true });

        try {
          const ctrl = new AbortController();
          const combinedSignal = combineAbortSignals(combinedCtrl.signal, ctrl.signal);
          const timeoutId = setTimeout(() => ctrl.abort(), STREAM_TIMEOUT_MS);

          try {
            const response = await fetch(`${getApiBaseUrl()}/chat/completions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CONFIG.apiKey}` },
              body: JSON.stringify({
                model: CONFIG.model,
                messages: [{ role: 'user', content: TEST_MESSAGE }],
                stream: true,
                max_tokens: 4096,
                temperature: 0.7,
              }),
              signal: combinedSignal,
            });

            if (!response.ok) {
              const errBody = await response.text().catch(() => '');
              throw new Error(`HTTP ${response.status}: ${errBody}`);
            }

            await readResponseStream(response, (chunk) => {
              responseContent += chunk;
              chunkCount++;
            }, combinedSignal);
            return '';
          } finally {
            clearTimeout(timeoutId);
          }
        } finally {
          sessionCtrl.signal.removeEventListener('abort', abortHandler);
        }
      },
      { maxRetries: 1, baseDelayMs: 1000 }
    );

    console.log(`  块数: ${chunkCount}`);
    console.log(`  内容(${responseContent.length}字): ${responseContent}`);
    return { success: true, content: responseContent, chunks: chunkCount };
  } catch (err) {
    console.log(`  失败: ${err.message}`);
    return { success: false, error: err.message };
  }
}

// 测试 3: 模拟标签切换 - 中途 abort 后重试非流式
async function testAbortAndFallback() {
  console.log('\n' + '='.repeat(60));
  console.log('测试3: 模拟中途 abort + 非流式降级');
  console.log('='.repeat(60));

  const ctrl = new AbortController();

  // 启动流式，500ms 后 abort (模拟标签切换)
  const abortTimer = setTimeout(() => {
    console.log('  [模拟标签切换] 中断流式请求...');
    ctrl.abort();
  }, 500);

  try {
    const response = await fetch(`${getApiBaseUrl()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CONFIG.apiKey}` },
      body: JSON.stringify({
        model: CONFIG.model,
        messages: [{ role: 'user', content: TEST_MESSAGE }],
        stream: true,
        max_tokens: 4096,
        temperature: 0.7,
      }),
      signal: ctrl.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${errBody}`);
    }

    let accumulated = '';
    await readResponseStream(response, (chunk) => {
      accumulated += chunk;
    }, ctrl.signal);

    console.log(`  流式已取消，已收到 ${accumulated.length} 个字`);
    return { success: true, partial: true, content: accumulated };
  } catch (err) {
    if (err.message === 'Request aborted') {
      console.log('  [预期行为] 流式请求被中断');
      // 模拟非流式降级
      console.log('  [降级] 开始非流式请求...');
      try {
        const fallbackResponse = await fetch(`${getApiBaseUrl()}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CONFIG.apiKey}` },
          body: JSON.stringify({
            model: CONFIG.model,
            messages: [{ role: 'user', content: TEST_MESSAGE }],
            stream: false,
            max_tokens: 4096,
            temperature: 0.7,
          }),
        });

        const json = await fallbackResponse.json();
        const content = json.choices?.[0]?.message?.content || '';
        console.log(`  非流式响应(${content.length}字): ${content}`);
        return { success: true, content };
      } catch (fallbackErr) {
        console.log(`  非流式降级失败: ${fallbackErr.message}`);
        return { success: false, error: fallbackErr.message };
      }
    }
    console.log(`  失败: ${err.message}`);
    return { success: false, error: err.message };
  } finally {
    clearTimeout(abortTimer);
  }
}

async function main() {
  console.log('Trae 助手 - 精确插件代码路径测试');
  console.log(`URL: ${CONFIG.apiUrl}`);
  console.log(`模型: ${CONFIG.model}`);

  if (CONFIG.apiKey === 'YOUR_API_KEY_HERE') {
    console.log('\n请先填写 test-chat.js 中的 apiKey！');
    process.exit(1);
  }

  const r1 = await testDirect();
  const r2 = await testWithRetry();
  const r3 = await testAbortAndFallback();

  console.log('\n' + '='.repeat(60));
  console.log('最终结果:');
  console.log(`  直接调用:           ${r1.success ? 'OK' : 'FAIL'} ${r1.success ? `(${r1.chunks}块, ${r1.content?.length}字)` : `(${r1.error})`}`);
  console.log(`  withRetry包装:       ${r2.success ? 'OK' : 'FAIL'} ${r2.success ? `(${r2.chunks}块, ${r2.content?.length}字)` : `(${r2.error})`}`);
  console.log(`  中途abort+降级:      ${r3.success ? 'OK' : 'FAIL'} ${r3.success ? `(${r3.content?.length}字)` : `(${r3.error})`}`);

  if (r1.success && r2.success && r3.success) {
    console.log('\n三个路径在 Node.js 中均正常工作！');
    console.log('问题可能出在 Obsidian/Electron 环境。');
    console.log('\n本次更新新增修复:');
    console.log('1. 每 30 秒超时读 -> 流式不再无限挂起');
    console.log('2. 120 秒总安全超时 -> 即使流式卡死也会降级');
    console.log('3. activeRequestSessionId 追踪 -> 切换标签不混数据');
    console.log('4. 流式超时自动降级非流式 -> 保证有回复');
    console.log('\n请检查:');
    console.log('1. 是否已完全重启 Obsidian？(必须完全重启)');
    console.log('2. 插件设置的 API URL/Key/Model 是否与测试一致？');
    console.log('3. 按 Ctrl+Shift+I 打开开发者工具，看 Console 有无报错');
  } else if (r1.success && !r2.success) {
    console.log('\nwithRetry 包装路径有问题！需要修复。');
  } else if (r3.success === false && !r1.success) {
    console.log('\nAPI 配置可能有误，请检查 Key 和 URL。');
  }
}

main().catch(console.error);
