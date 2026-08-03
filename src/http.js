function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetry(status) {
  return status === 408 || status === 429 || status >= 500;
}

export async function fetchWithTimeout(url, { timeoutMs = 15000, attempts = 3, headers = {} } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          "user-agent": "Mozilla/5.0 stock-premarket-briefing/1.0",
          ...headers
        }
      });
      if (!response.ok) {
        const error = new Error(`${response.status} ${response.statusText}`);
        error.retryable = shouldRetry(response.status);
        await response.arrayBuffer().catch(() => undefined);
        throw error;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (error.retryable === false || attempt >= attempts) break;
      await sleep(350 * attempt);
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError;
}

export async function fetchJson(url, options = {}) {
  const response = await fetchWithTimeout(url, options);
  return response.json();
}

export async function fetchText(url, options = {}) {
  const response = await fetchWithTimeout(url, options);
  return response.text();
}
