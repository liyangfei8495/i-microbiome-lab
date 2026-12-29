/* i-Microbiome Lab 站内悬浮智能助手 · 纯前端零依赖 */
(function () {
  'use strict';
  if (window.__LAB_ASSISTANT_LOADED__) return;
  window.__LAB_ASSISTANT_LOADED__ = true;

  var IS_NEWS = /\/news\//.test(location.pathname);
  var PREFIX = IS_NEWS ? '../' : '';
  var EN = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  var T = EN ? {
      title: 'Lab Assistant', sub: 'Ask about this lab', placeholder: 'Ask a question…',
      send: 'Send', close: 'Close', open: 'Open lab assistant', welcome: 'Hi! I can help you find members, news, software and research in this lab.',
      quick: ['Lab software', 'Principal Investigator', 'Recent talks', 'Contact us'],
      view: 'Open ↗', sections: 'Browse sections', more: 'Try another keyword or jump to:',
      none: 'No exact match found.', thinking: 'Thinking…', aiNote: 'AI · based on lab data',
      aiOn: 'Local AI: on', aiOff: 'Enable local AI', aiLoad: 'Loading model…',
      aiReady: 'Local AI ready · runs in your browser', aiFail: 'Local AI unavailable; using site search.',
      localNote: 'Local AI · generated in your browser, verify with links below',
      noGpu: 'WebGPU is required for local AI; using site search.'
    } : {
      title: '实验室助手', sub: '基于站内内容 · 即问即答', placeholder: '问问实验室…',
      send: '发送', close: '关闭', open: '打开实验室助手', welcome: '你好！可以问我团队成员、最新动态、软件下载、研究方向和联系方式。',
      quick: ['实验室有哪些软件？', '梁元可教授简介', '近期学术报告', '如何加入团队？'],
      view: '查看详情 ↗', sections: '快速跳转', more: '换个关键词试试，或直接前往：',
      none: '暂未找到精确匹配。', thinking: '正在思考…', aiNote: 'AI 回答 · 依据站内资料',
      aiOn: '本地 AI · 已开启', aiOff: '启用本地 AI', aiLoad: '正在加载模型…',
      aiReady: '本地 AI 就绪 · 在您的浏览器内运行', aiFail: '本地 AI 暂不可用，已使用站内检索。',
      localNote: '本地 AI 生成，仅供参考 · 请以下方站内链接为准',
      noGpu: '当前浏览器不支持 WebGPU，继续使用站内检索。'
    };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function txt(v) { return typeof v === 'string' ? v : (Array.isArray(v) ? v.join(' ') : ''); }
  function joinText() {
    return Array.prototype.slice.call(arguments).filter(Boolean).join(' ');
  }
  function safeUrl(u) {
    if (!u) return '';
    u = String(u).trim();
    if (/^(https?:\/\/liang-lab\.cn\/|\/)/.test(u)) return u;
    if (/^[a-zA-Z0-9_./?=&#-]+$/.test(u) && u.indexOf('//') !== 0 && u.indexOf('..') === -1) return PREFIX + u.replace(/^\/+/, '');
    return '';
  }
  function plain(s, max) {
    s = String(s || '').replace(/\s+/g, ' ').replace(/[#>*`\[\]()]/g, ' ').trim();
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  var D = window.__DATA || window.__ASSISTANT_DATA__ || {};
  var AI_URL = (window.__LAB_AI_CONFIG__ && window.__LAB_AI_CONFIG__.endpoint) || '';
  var WEBLLM_URL = PREFIX + 'js/webllm/index.js?v=20261229c';
  var MODEL_BASE = 'https://modelscope.cn/models/mlc-ai/';
  var MODEL_F16 = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
  var MODEL_F32 = 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
  var WASM_BASE = 'https://liang-lab.cn/js/webllm/';
  var history = [];
  var items = [];

  function buildKnowledge() {
    var lines = ['站点：i-Microbiome Lab（https://liang-lab.cn）智能微生态与生物制造实验室。只依据以下资料回答，不确定就说不知道，不要编造人名、版本号、奖项或链接。'];
    (D.members || []).forEach(function (m) {
      lines.push('成员：' + plain(joinText(m.nameZh, m.nameEn, m.roleZh, m.roleEn, (m.bioZh || '').slice(0, 90)), 160));
    });
    (D.software || []).forEach(function (s) {
      lines.push('软件：' + plain(joinText(s.nameZh, s.nameEn, s.version), 100));
    });
    (D.news || []).slice(0, 10).forEach(function (n) {
      lines.push('动态：' + plain(joinText(n.date || (n.month + '.' + n.day), n.titleZh, n.titleEn), 110));
    });
    if (D.contact) lines.push('联系：' + plain(JSON.stringify(D.contact).replace(/[{}\[\]"]/g, ' '), 180));
    return lines.join('\n').slice(0, 2600);
  }

  function buildIndex() {
    items = [];
    (D.members || []).forEach(function (m) {
      items.push({
        kind: 'member',
        title: EN ? (m.nameEn || m.nameZh) : (m.nameZh || m.nameEn),
        sub: EN ? (m.roleEn || m.roleZh) : (m.roleZh || m.roleEn),
        text: joinText(m.nameZh, m.nameEn, m.roleZh, m.roleEn, m.bioZh, m.bioEn,
          m.researchZh, m.researchEn, m.eduZh, m.achZh, m.wordsZh, m.contactZh),
        aliases: [m.nameZh, m.nameEn].filter(Boolean),
        url: m.id ? 'members/' + m.id + '.html' : '#members',
        section: '#members'
      });
    });
    (D.news || []).forEach(function (n) {
      var body = (n.blocks || []).map(function (b) {
        return EN ? (b.en || b.zh || '') : (b.zh || b.en || '');
      }).join(' ');
      items.push({
        kind: 'news',
        title: EN ? (n.titleEn || n.titleZh) : (n.titleZh || n.titleEn),
        sub: (n.month || '') + '.' + (n.day || ''),
        text: joinText(n.titleZh, n.titleEn, body),
        url: n.id ? 'news/' + n.id + '.html' : '#news',
        section: '#news'
      });
    });
    (D.software || []).forEach(function (s) {
      items.push({
        kind: 'software',
        title: (EN ? (s.nameEn || s.nameZh) : (s.nameZh || s.nameEn)) + (s.version ? ' ' + s.version : ''),
        sub: EN ? (s.summaryEn || s.summaryZh) : (s.summaryZh || s.summaryEn),
        text: joinText(s.nameZh, s.nameEn, s.version, s.summaryZh, s.summaryEn, s.descZh, s.descEn,
          txt(s.tags), txt(s.platforms)),
        url: s.id ? 'software/' + s.id + '.html' : '#resources',
        section: '#resources'
      });
    });
    (D.projects || []).forEach(function (p) {
      items.push({
        kind: 'project',
        title: EN ? (p.titleEn || p.titleZh) : (p.titleZh || p.titleEn),
        sub: p.lead || '',
        text: joinText(p.titleZh, p.titleEn, p.agency, p.lead, p.descZh, p.descEn, p.contentZh),
        url: '#projects', section: '#projects'
      });
    });
    (D.research && D.research.pillars || D.highlights || []).forEach(function (r) {
      items.push({
        kind: 'research',
        title: EN ? (r.en || r.titleEn || r.zh || r.titleZh) : (r.zh || r.titleZh || r.en || r.titleEn),
        sub: EN ? 'Research' : '研究方向',
        text: joinText(r.zh, r.en, r.titleZh, r.titleEn, r.descZh, r.descEn),
        url: r.pillarId ? '#' + r.pillarId : '#research', section: '#research'
      });
    });
    var contact = D.contact || {};
    var contactText = [contact.email ? (EN ? 'Email: ' : '邮箱：') + contact.email : '',
      contact.addressZh ? '地址：' + contact.addressZh : '',
      contact.addressEn ? 'Address: ' + contact.addressEn : ''].filter(Boolean).join(' ');
    items.push({
      kind: 'contact',
      title: EN ? 'Contact' : '联系方式',
      sub: EN ? 'Address & email' : '地址与邮箱',
      text: contactText,
      url: '#contact', section: '#contact', priorityText: true
    });
    var join = D.join || {};
    items.push({
      kind: 'join',
      title: EN ? 'Join us' : '加入我们 / 招新方向',
      sub: EN ? 'Recruitment' : '博士、博士后与研究生',
      text: JSON.stringify(join).replace(/[{}"\[\]]/g, ' '),
      url: '#about', section: '#about', priorityText: true
    });
  }

  var STOP = { '的': 1, '了': 1, '是': 1, '有': 1, '吗': 1, '呢': 1, '啊': 1, '请': 1, '问': 1, '一下': 1,
    '我们': 1, '你们': 1, '这个': 1, '什么': 1, '怎么': 1, '哪些': 1, '多少': 1, '可以': 1, '能不能': 1,
    'the': 1, 'a': 1, 'an': 1, 'of': 1, 'is': 1, 'are': 1, 'do': 1, 'what': 1, 'how': 1, 'about': 1 };

  function tokens(q) {
    var out = [];
    var low = String(q || '').toLowerCase();
    var enWords = low.match(/[a-z0-9][a-z0-9.+-]*/g) || [];
    enWords.forEach(function (w) { if (!STOP[w] && w.length > 1) out.push(w); });
    var zhRuns = low.match(/[\u4e00-\u9fa5]+/g) || [];
    zhRuns.forEach(function (run) {
      if (run.length <= 3) { if (!STOP[run]) out.push(run); }
      for (var i = 0; i < run.length - 1; i++) {
        var bi = run.slice(i, i + 2);
        if (!STOP[bi]) out.push(bi);
      }
      for (var j = 0; j < run.length - 2; j++) out.push(run.slice(j, j + 3));
    });
    return out;
  }

  function intentBoost(q, kind) {
    var rules = [
      { kind: 'contact', re: /联系|邮箱|电话|地址|邮件|location|email|address|contact/i },
      { kind: 'join', re: /加入|招新|招聘|招生|博士后|申请|报名|join|recruit|apply|postdoc/i },
      { kind: 'software', re: /软件|下载|安装包|版本|量微|量言|apk|software|download|version/i },
      { kind: 'news', re: /动态|新闻|报告|讲座|活动|交流|学术|news|talk|seminar|event/i },
      { kind: 'member', re: /成员|老师|教授|博士|研究员|简介|谁|团队|member|professor|pi|who/i, boost: 12 },
      { kind: 'project', re: /项目|基金|课题|资助|grant|project/i },
      { kind: 'research', re: /方向|研究|领域|research|direction/i }
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].re.test(q)) return rules[i].kind === kind ? (rules[i].boost || 8) : 0;
    }
    return 0;
  }

  function excerpt(text, toks) {
    var t = plain(text, 400);
    if (!t) return '';
    var hit = -1;
    for (var i = 0; i < toks.length; i++) {
      var p = t.toLowerCase().indexOf(toks[i]);
      if (p >= 0) { hit = p; break; }
    }
    if (hit < 0) return plain(t, 78);
    var start = Math.max(0, hit - 24);
    return (start > 0 ? '…' : '') + plain(t.slice(start), 82);
  }

  function search(q) {
    var toks = tokens(q);
    var low = String(q || '').toLowerCase().trim();
    return items.map(function (it) {
      var title = (it.title || '').toLowerCase();
      var sub = (it.sub || '').toLowerCase();
      var text = (it.text || '').toLowerCase();
      var score = intentBoost(q, it.kind);
      if (low.length >= 2 && (title.indexOf(low) >= 0 || text.indexOf(low) >= 0)) score += 12;
      if (it.aliases) {
        it.aliases.forEach(function (alias) {
          if (alias && alias.length >= 2 && low.indexOf(alias.toLowerCase()) >= 0) score += 40;
        });
      }
      toks.forEach(function (tk) {
        if (title.indexOf(tk) >= 0) score += 6;
        if (sub.indexOf(tk) >= 0) score += 3;
        if (text.indexOf(tk) >= 0) score += (it.priorityText ? 2 : 1);
      });
      return { item: it, score: score };
    }).filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 3)
      .map(function (r) {
        return {
          title: r.item.title,
          excerpt: excerpt(r.item.text || r.item.sub, toks),
          url: safeUrl(r.item.url),
          section: r.item.section
        };
      });
  }

  var CSS = [
    '#lab-assist-ball,#lab-assist-panel{font-family:"Songti SC","STSong","SimSun","Noto Serif SC",serif}',
    '#lab-assist-ball{position:fixed;right:22px;bottom:22px;width:46px;height:46px;border-radius:50%;',
    'background:var(--bg);border:1px solid var(--border-color);cursor:pointer;z-index:9998;padding:6px;',
    'box-shadow:0 4px 18px rgba(0,0,0,.12);transition:transform .25s cubic-bezier(.16,1,.3,1),border-color .2s;display:flex;align-items:center;justify-content:center}',
    '#lab-assist-ball:hover{transform:translateY(-2px) scale(1.06);border-color:var(--primary)}',
    '#lab-assist-ball img{width:100%;height:100%;object-fit:contain;display:block}',
    '#lab-assist-ball .lab-assist-dot{position:absolute;right:2px;bottom:2px;width:9px;height:9px;border-radius:50%;background:var(--primary);border:2px solid var(--bg)}',
    '#lab-assist-panel{position:fixed;right:22px;bottom:80px;width:330px;max-width:calc(100vw - 32px);max-height:min(480px,calc(100vh - 120px));',
    'background:var(--bg);color:var(--text-color);border:1px solid var(--border-color);border-radius:14px;',
    'box-shadow:0 14px 46px rgba(0,0,0,.16);z-index:9999;display:none;flex-direction:column;overflow:hidden}',
    '#lab-assist-panel.la-open{display:flex}',
    '.la-head{display:flex;align-items:center;gap:9px;padding:12px 14px;border-bottom:1px solid var(--border-color)}',
    '.la-head img{width:26px;height:26px;object-fit:contain}',
    '.la-head h2{font-size:15px;font-weight:600;margin:0;line-height:1.25;color:var(--text-color)}',
    '.la-head p{font-size:11px;margin:1px 0 0;color:var(--light-text-color)}',
    '.la-close{background:none;border:0;color:var(--light-text-color);font-size:20px;line-height:1;cursor:pointer;padding:2px 6px}',
    '.la-mode{margin-left:auto;font-size:11px;padding:4px 8px;border:1px solid var(--border-color);border-radius:7px;background:var(--section-bg);color:var(--light-text-color);cursor:pointer;white-space:nowrap}',
    '.la-mode.on{border-color:var(--primary);color:var(--primary)}',
    '.la-status{font-size:11px;line-height:1.4;padding:6px 14px;border-bottom:1px solid var(--border-color);color:var(--light-text-color);display:none}',
    '.la-status.show{display:block}',
    '.la-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}',
    '.la-quick{display:flex;flex-wrap:wrap;gap:6px}',
    '.la-quick button{font-size:12px;padding:5px 9px;border:1px solid var(--border-color);border-radius:8px;background:var(--section-bg);color:var(--text-color);cursor:pointer;transition:border-color .2s}',
    '.la-quick button:hover{border-color:var(--primary)}',
    '.la-msg{font-size:13px;line-height:1.65;padding:9px 11px;border-radius:10px;max-width:92%}',
    '.la-msg.la-bot{background:var(--section-bg);color:var(--text-color);align-self:flex-start}',
    '.la-msg.la-me{background:var(--primary);color:#fff;align-self:flex-end}',
    '.la-res{border-top:1px solid var(--border-color);padding:9px 0 2px;margin-top:6px}',
    '.la-res:first-child{border-top:0;margin-top:0;padding-top:4px}',
    '.la-res a{display:block;color:var(--primary);font-size:13px;font-weight:600;text-decoration:none;line-height:1.45}',
    '.la-res a:hover{text-decoration:underline}',
    '.la-res p{font-size:12px;color:var(--light-text-color);margin:3px 0 0;line-height:1.55}',
    '.la-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
    '.la-links a{font-size:12px;color:var(--primary);text-decoration:none;border:1px solid var(--border-color);border-radius:8px;padding:4px 8px}',
    '.la-links a:hover{border-color:var(--primary)}',
    '.la-note{font-size:11px;color:var(--light-text-color);margin:8px 0 0}',
    '.la-foot{display:flex;gap:6px;padding:10px 12px;border-top:1px solid var(--border-color)}',
    '.la-foot input{flex:1;min-width:0;font:13px/1.4 inherit;padding:8px 10px;border:1px solid var(--border-color);border-radius:8px;background:var(--bg);color:var(--text-color);outline:none}',
    '.la-foot input:focus{border-color:var(--primary)}',
    '.la-foot button{padding:7px 13px;border:0;border-radius:8px;background:var(--primary);color:#fff;font-size:13px;cursor:pointer}',
    '@media(max-width:640px){#lab-assist-ball{right:16px;bottom:16px;width:44px;height:44px}#lab-assist-panel{right:12px;bottom:70px;width:calc(100vw - 24px);max-height:min(440px,calc(100vh - 100px))}}'
  ].join('');

  function init() {
    buildIndex();
    var style = document.createElement('style');
    style.id = 'lab-assist-style';
    style.textContent = CSS;
    document.head.appendChild(style);

    var logo = PREFIX + 'images/site/logo-mark.png?v=20261228b';
    var ball = document.createElement('button');
    ball.id = 'lab-assist-ball';
    ball.type = 'button';
    ball.title = T.open;
    ball.setAttribute('aria-label', T.open);
    ball.setAttribute('aria-expanded', 'false');
    ball.innerHTML = '<img src="' + esc(logo) + '" alt=""><span class="lab-assist-dot" aria-hidden="true"></span>';

    var panel = document.createElement('div');
    panel.id = 'lab-assist-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', T.title);
    panel.innerHTML =
      '<div class="la-head"><img src="' + esc(logo) + '" alt=""><div><h2>' + T.title + '</h2><p>' + T.sub + '</p></div>' +
      '<button class="la-mode" type="button">' + T.aiOff + '</button>' +
      '<button class="la-close" type="button" aria-label="' + T.close + '">×</button></div>' +
      '<div class="la-status"></div>' +
      '<div class="la-body"><div class="la-msg la-bot">' + T.welcome + '</div>' +
      '<div class="la-quick">' + T.quick.map(function (q) { return '<button type="button">' + esc(q) + '</button>'; }).join('') + '</div></div>' +
      '<form class="la-foot"><input type="text" placeholder="' + T.placeholder + '" aria-label="' + T.placeholder + '" maxlength="120">' +
      '<button type="submit">' + T.send + '</button></form>';

    document.body.appendChild(panel);
    document.body.appendChild(ball);
    var body = panel.querySelector('.la-body');
    var input = panel.querySelector('.la-foot input');
    var modeBtn = panel.querySelector('.la-mode');
    var statusBar = panel.querySelector('.la-status');
    var localAI = { state: 'off', engine: null };
    var knowledge = buildKnowledge();

    function setStatus(text) {
      if (text) { statusBar.textContent = text; statusBar.classList.add('show'); }
      else { statusBar.textContent = ''; statusBar.classList.remove('show'); }
    }
    function setMode(state, text) {
      localAI.state = state;
      modeBtn.textContent = state === 'on' ? T.aiOn : T.aiOff;
      modeBtn.classList.toggle('on', state === 'on');
      if (text) setStatus(text);
      else if (state === 'on') setStatus(T.aiReady);
      else setStatus('');
    }
    async function loadLocalAI() {
      if (localAI.state === 'on') { setMode('off'); return; }
      if (localAI.state === 'loading') return;
      if (!navigator.gpu) { setStatus(T.noGpu); return; }
      setMode('loading', T.aiLoad + ' (≈300–420 MB)');
      try {
        var adapter = await navigator.gpu.requestAdapter();
        if (!adapter) throw new Error('no gpu adapter');
        var hasF16 = adapter.features.has('shader-f16');
        var modelId = hasF16 ? MODEL_F16 : MODEL_F32;
        var libName = hasF16
          ? 'Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm'
          : 'Qwen2-0.5B-Instruct-q4f32_1_cs1k-webgpu.wasm';
        var appConfig = { model_list: [{
          model: MODEL_BASE + modelId + '/resolve/master/',
          model_id: modelId,
          model_lib: WASM_BASE + libName + '?v=20261229c',
          vram_required_MB: 944.62,
          low_resource_required: true,
          overrides: { context_window_size: 4096 }
        }] };
        var mod = await import(WEBLLM_URL);
        var engine = await mod.CreateMLCEngine(modelId, {
          appConfig: appConfig,
          initProgressCallback: function (p) {
            var pct = p && typeof p.progress === 'number' ? Math.round(p.progress * 100) : 0;
            setStatus(T.aiLoad + ' ' + pct + '%');
          }
        });
        localAI.engine = engine;
        setMode('on');
      } catch (e) {
        setMode('off', T.aiFail);
      }
    }
    function askLocal(q) {
      var msgs = [{ role: 'system', content: knowledge }]
        .concat(history.slice(0, -1).slice(-7).map(function (h) {
          return { role: h.role === 'user' ? 'user' : 'assistant', content: String(h.content || '').slice(0, 300) };
        }))
        .concat([{ role: 'user', content: q }]);
      return Promise.race([
        localAI.engine.chat.completions.create({ messages: msgs, max_tokens: 180, temperature: 0.2, stream: false }),
        new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 60000); })
      ]).then(function (res) {
        var a = res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content;
        a = String(a || '').trim();
        if (!a) throw new Error('empty');
        return a;
      });
    }

    function scrollEnd() { body.scrollTop = body.scrollHeight; }
    function toggle(force) {
      var open = typeof force === 'boolean' ? force : !panel.classList.contains('la-open');
      panel.classList.toggle('la-open', open);
      ball.setAttribute('aria-expanded', String(open));
      if (open) { scrollEnd(); setTimeout(function () { input.focus(); }, 60); }
    }
    function linkHref(h) {
      var u = h.url || (IS_NEWS ? '../index.html' + (h.section || '') : (h.section || '#top'));
      return (IS_NEWS && u.charAt(0) === '#') ? '../index.html' + u : u;
    }
    function appendLinks(box, hits) {
      if (!hits || !hits.length) return;
      var links = document.createElement('div');
      links.className = 'la-links';
      hits.slice(0, 3).forEach(function (h) {
        var a = document.createElement('a');
        a.href = linkHref(h);
        a.textContent = h.title + ' ↗';
        links.appendChild(a);
      });
      box.appendChild(links);
    }
    function renderLocal(q) {
      var hits = search(q);
      var box = document.createElement('div');
      box.className = 'la-msg la-bot';
      if (!hits.length) {
        box.textContent = T.none + ' ' + T.more;
        appendLinks(box, [
          { title: EN ? 'Research' : '研究方向', section: '#research' },
          { title: EN ? 'Members' : '团队成员', section: '#members' },
          { title: EN ? 'News' : '团队动态', section: '#news' },
          { title: EN ? 'Software' : '软件下载', section: '#resources' },
          { title: EN ? 'Contact' : '联系我们', section: '#contact' }
        ]);
      } else {
        hits.forEach(function (h) {
          var wrap = document.createElement('div');
          wrap.className = 'la-res';
          var a = document.createElement('a');
          a.href = linkHref(h);
          a.textContent = h.title + (T.view.indexOf('↗') >= 0 ? ' ↗' : '');
          wrap.appendChild(a);
          if (h.excerpt) {
            var p = document.createElement('p');
            p.textContent = h.excerpt;
            wrap.appendChild(p);
          }
          box.appendChild(wrap);
        });
      }
      body.appendChild(box);
      scrollEnd();
      history.push({ role: 'assistant', content: hits.length ? hits[0].title : T.none });
    }
    function answer(q) {
      q = String(q || '').trim();
      if (!q) return;
      var me = document.createElement('div');
      me.className = 'la-msg la-me';
      me.textContent = q;
      body.appendChild(me);
      history.push({ role: 'user', content: q });
      if (history.length > 8) history = history.slice(-8);

      if (localAI.state === 'on' && localAI.engine) {
        var waitLocal = document.createElement('div');
        waitLocal.className = 'la-msg la-bot';
        waitLocal.textContent = T.thinking;
        body.appendChild(waitLocal);
        scrollEnd();
        askLocal(q).then(function (a) {
          waitLocal.textContent = a;
          appendLinks(waitLocal, search(q));
          history.push({ role: 'assistant', content: a.slice(0, 300) });
          var n = document.createElement('p');
          n.className = 'la-note';
          n.textContent = T.localNote;
          waitLocal.appendChild(n);
          scrollEnd();
        }).catch(function () {
          if (waitLocal.parentNode) waitLocal.parentNode.removeChild(waitLocal);
          renderLocal(q);
        });
        return;
      }
      if (!AI_URL) { renderLocal(q); return; }

      var wait = document.createElement('div');
      wait.className = 'la-msg la-bot';
      wait.textContent = T.thinking;
      body.appendChild(wait);
      scrollEnd();

      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
      fetch(AI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history: history.slice(-7), lang: EN ? 'en' : 'zh' }),
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          clearTimeout(timer);
          if (!j || typeof j.answer !== 'string' || !j.answer.trim()) throw new Error('empty');
          wait.textContent = j.answer.trim();
          appendLinks(wait, search(q));
          history.push({ role: 'assistant', content: j.answer.trim().slice(0, 300) });
          var note = document.createElement('p');
          note.className = 'la-note';
          note.textContent = T.aiNote;
          wait.appendChild(note);
          scrollEnd();
        })
        .catch(function () {
          clearTimeout(timer);
          if (wait.parentNode) wait.parentNode.removeChild(wait);
          renderLocal(q);
        });
    }

    ball.addEventListener('click', function () { toggle(); });
    modeBtn.addEventListener('click', loadLocalAI);
    panel.querySelector('.la-close').addEventListener('click', function () { toggle(false); ball.focus(); });
    panel.querySelectorAll('.la-quick button').forEach(function (b) {
      b.addEventListener('click', function () { answer(b.textContent); });
    });
    panel.querySelector('.la-foot').addEventListener('submit', function (e) {
      e.preventDefault(); answer(input.value); input.value = '';
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('la-open')) toggle(false);
    });
    document.addEventListener('click', function (e) {
      if (!panel.classList.contains('la-open')) return;
      if (!panel.contains(e.target) && !ball.contains(e.target)) toggle(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
