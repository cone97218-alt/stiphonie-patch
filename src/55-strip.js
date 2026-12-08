  /* ------------------------------------------------------------------ *
   * ⑦-0 正文请求里剪掉「音效 / 配乐 / 台词」规则
   *    插件把这三段随正文请求一起发（promptPlan / soundHost.promptPlan /
   *    musicHost.promptPlan），于是写故事那次就顺手写了标签。
   *    这里在发请求前把这三段从 messages 里剪掉（别的规则、正文原样不动），
   *    标签就只会在手动配音那一次请求里出现。
   *    规则原文从 context().extensionPrompts 里取（key 为 sttts.entry.*），
   *    并在 GENERATION_AFTER_COMMANDS 时留一份快照，免得发请求时它已经被清掉。
   * ------------------------------------------------------------------ */
  const RULE_TESTS = [
    t => /<ambience>/.test(t) && /<sfx>/.test(t),                       // 音效规则
    t => /<bgm>/.test(t) && /(歌名|背景音乐|配乐)/.test(t),               // 配乐规则
    t => /<(?:i-tts|tts)\b/.test(t) && /(台词|配音|朗读|角色\|情绪)/.test(t), // 台词/朗读规则
  ];
  let ruleSnapshot = [];

  /** 这次注入的规则里，属于“音效 / 配乐 / 台词”的那几段 */
  function storyRuleTexts() {
    const out = [];
    try {
      const prompts = liveCtx()?.extensionPrompts || {};
      const all = OPTIONS.storyPrompt?.all === true;
      for (const [key, value] of Object.entries(prompts)) {
        if (!key.startsWith('sttts.entry.') || key === 'sttts.entry.zz-keep') continue;
        const text = typeof value === 'string' ? value : value?.value;
        if (typeof text !== 'string') continue;
        const t = text.trim();
        if (t.length < 20) continue;
        if (all || RULE_TESTS.some(test => test(t)) || /^【(?:音效|配乐|背景音乐|台词|配音|朗读)/.test(t)) out.push(t);
      }
    } catch { /* 忽略 */ }
    return out;
  }

  /** 正文请求：把这几段规则从请求体里剪掉（返回新 body；没剪就不返回） */
  function stripStoryRules(body) {
    if (OPTIONS.storyPrompt?.strip === false) return null;
    if (typeof body !== 'string' || body.length < 40) return null;
    const texts = ruleSnapshot.length ? ruleSnapshot : storyRuleTexts();
    if (!texts.length) return null;
    let json;
    try { json = JSON.parse(body); } catch { return null; }
    let changed = false;
    if (Array.isArray(json?.messages)) {
      const kept = [];
      for (const m of json.messages) {
        if (typeof m?.content !== 'string' || !m.content) { kept.push(m); continue; }
        let content = m.content;
        for (const t of texts) if (content.includes(t)) content = content.split(t).join('');
        if (content === m.content) { kept.push(m); continue; }
        changed = true;
        content = content.replace(/\n{3,}/g, '\n\n').trim();
        if (content) kept.push({...m, content});
      }
      if (changed) json.messages = kept;
    } else if (typeof json?.prompt === 'string') {
      let prompt = json.prompt;
      for (const t of texts) if (prompt.includes(t)) prompt = prompt.split(t).join('');
      if (prompt !== json.prompt) { json.prompt = prompt.replace(/\n{3,}/g, '\n\n').trim(); changed = true; }
    }
    return changed ? JSON.stringify(json) : null;
  }

  /** 把补的规则接到这次请求最后一条 user 消息后面；改不了就返回 null（按原样发） */
  function injectExtras(body, rules) {
    try {
      if (typeof body !== 'string') return null;
      const json = JSON.parse(body);
      const messages = Array.isArray(json?.messages) ? json.messages : null;
      if (!messages?.length) return null;
      const last = [...messages].reverse().find(m => m?.role === 'user') || messages[messages.length - 1];
      if (typeof last?.content !== 'string') return null;
      last.content += '\n\n' + rules;
      return JSON.stringify(json);
    } catch { return null; }
  }

  /** 内容变长了，Content-Length 如果有就跟着改 */
  function withLength(headers, body) {
    try {
      if (!headers) return headers;
      const out = new Headers(headers);
      if (out.has('content-length')) out.set('content-length', String(new TextEncoder().encode(body).length));
      return out;
    } catch { return headers; }
  }

  /** 占位词（模型写「无」的时候不要当成标签） */
