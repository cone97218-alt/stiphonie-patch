  /* ------------------------------------------------------------------ *
   * ⑩ 额外音效包（pjy）：并进插件的自带音效包，音频放在补丁仓库里
   *    插件只认自带文件夹里的 .mp3 行，音频是它自己照「文件名」取的，
   *    所以这里做两件事：
   *      ① 截 sounds/pack.json 的返回，把 EXTRA_SOUNDS 的行并进去
   *         （file 用 pjyNNNN.mp3 这个名字，插件按名字取文件）
   *      ② 插件来取 pjyNNNN.mp3 时，改从 CDN 拿真正的文件
   *         （ogg / wav 都行：解码看内容不看后缀）
   *    结果：手机上不用手动导入，也不占存储，播到哪个才下哪个。
   * ------------------------------------------------------------------ */
  const EXTRA_SOUNDS = [
    {i:'pjy0001',n:'暴雪',t:'a',f:'pjy0001.mp3'},
    {i:'pjy0002',n:'炒菜',t:'a',f:'pjy0002.mp3'},
    {i:'pjy0003',n:'虫鸣',t:'a',f:'pjy0003.mp3'},
    {i:'pjy0004',n:'打字',t:'a',f:'pjy0004.mp3'},
    {i:'pjy0005',n:'地铁',t:'a',f:'pjy0005.mp3'},
    {i:'pjy0006',n:'房间',t:'a',f:'pjy0006.mp3'},
    {i:'pjy0007',n:'飞机',t:'a',f:'pjy0007.mp3'},
    {i:'pjy0008',n:'钢琴',t:'a',f:'pjy0008.mp3'},
    {i:'pjy0009',n:'公园',t:'a',f:'pjy0009.mp3'},
    {i:'pjy0010',n:'海浪',t:'a',f:'pjy0010.mp3'},
    {i:'pjy0011',n:'火车',t:'a',f:'pjy0011.mp3'},
    {i:'pjy0012',n:'酒吧',t:'a',f:'pjy0012.mp3'},
    {i:'pjy0013',n:'咖啡厅',t:'a',f:'pjy0013.mp3'},
    {i:'pjy0014',n:'口交吮吸',t:'a',f:'pjy0014.ogg'},
    {i:'pjy0015',n:'口交吮吸',t:'a',f:'pjy0015.ogg'},
    {i:'pjy0016',n:'口交吮吸',t:'a',f:'pjy0016.ogg'},
    {i:'pjy0017',n:'狂风',t:'a',f:'pjy0017.mp3'},
    {i:'pjy0018',n:'淋浴',t:'a',f:'pjy0018.mp3'},
    {i:'pjy0019',n:'鸟鸣',t:'a',f:'pjy0019.mp3'},
    {i:'pjy0020',n:'瀑布',t:'a',f:'pjy0020.ogg'},
    {i:'pjy0021',n:'奇幻抽插',t:'a',f:'pjy0021.ogg'},
    {i:'pjy0022',n:'奇幻抽插',t:'a',f:'pjy0022.ogg'},
    {i:'pjy0023',n:'奇幻抽插',t:'a',f:'pjy0023.ogg'},
    {i:'pjy0024',n:'奇幻抽插',t:'a',f:'pjy0024.ogg'},
    {i:'pjy0025',n:'汽车行驶',t:'a',f:'pjy0025.mp3'},
    {i:'pjy0026',n:'人群',t:'a',f:'pjy0026.mp3'},
    {i:'pjy0027',n:'肉感抽插',t:'a',f:'pjy0027.ogg'},
    {i:'pjy0028',n:'肉感抽插',t:'a',f:'pjy0028.ogg'},
    {i:'pjy0029',n:'肉感抽插',t:'a',f:'pjy0029.ogg'},
    {i:'pjy0030',n:'肉感抽插',t:'a',f:'pjy0030.ogg'},
    {i:'pjy0031',n:'森林起风',t:'a',f:'pjy0031.ogg'},
    {i:'pjy0032',n:'森林清晨',t:'a',f:'pjy0032.ogg'},
    {i:'pjy0033',n:'沙滩海浪',t:'a',f:'pjy0033.ogg'},
    {i:'pjy0034',n:'商场',t:'a',f:'pjy0034.mp3'},
    {i:'pjy0035',n:'舌头舔舐',t:'a',f:'pjy0035.ogg'},
    {i:'pjy0036',n:'深喉顶弄',t:'a',f:'pjy0036.ogg'},
    {i:'pjy0037',n:'湿滑打桩',t:'a',f:'pjy0037.ogg'},
    {i:'pjy0038',n:'湿滑打桩',t:'a',f:'pjy0038.ogg'},
    {i:'pjy0039',n:'湿滑打桩',t:'a',f:'pjy0039.ogg'},
    {i:'pjy0040',n:'湿滑打桩',t:'a',f:'pjy0040.ogg'},
    {i:'pjy0041',n:'湿润抽插',t:'a',f:'pjy0041.ogg'},
    {i:'pjy0042',n:'湿润抽插',t:'a',f:'pjy0042.ogg'},
    {i:'pjy0043',n:'湿润抽插',t:'a',f:'pjy0043.ogg'},
    {i:'pjy0044',n:'湿润抽插',t:'a',f:'pjy0044.ogg'},
    {i:'pjy0045',n:'时钟',t:'a',f:'pjy0045.mp3'},
    {i:'pjy0046',n:'市场',t:'a',f:'pjy0046.mp3'},
    {i:'pjy0047',n:'室内打桩',t:'a',f:'pjy0047.ogg'},
    {i:'pjy0048',n:'室内打桩',t:'a',f:'pjy0048.ogg'},
    {i:'pjy0049',n:'室内打桩',t:'a',f:'pjy0049.ogg'},
    {i:'pjy0050',n:'室内打桩',t:'a',f:'pjy0050.ogg'},
    {i:'pjy0051',n:'手淫',t:'a',f:'pjy0051.ogg'},
    {i:'pjy0052',n:'手淫',t:'a',f:'pjy0052.ogg'},
    {i:'pjy0053',n:'手淫',t:'a',f:'pjy0053.ogg'},
    {i:'pjy0054',n:'体内晃动',t:'a',f:'pjy0054.ogg'},
    {i:'pjy0055',n:'体内精液流动',t:'a',f:'pjy0055.ogg'},
    {i:'pjy0056',n:'体内冒泡',t:'a',f:'pjy0056.ogg'},
    {i:'pjy0057',n:'体内子宫灌满',t:'a',f:'pjy0057.ogg'},
    {i:'pjy0058',n:'蛙鸣',t:'a',f:'pjy0058.mp3'},
    {i:'pjy0059',n:'微风',t:'a',f:'pjy0059.mp3'},
    {i:'pjy0060',n:'乡村傍晚',t:'a',f:'pjy0060.ogg'},
    {i:'pjy0061',n:'校园',t:'a',f:'pjy0061.mp3'},
    {i:'pjy0062',n:'心跳',t:'a',f:'pjy0062.ogg'},
    {i:'pjy0063',n:'心跳',t:'a',f:'pjy0063.ogg'},
    {i:'pjy0064',n:'心跳',t:'a',f:'pjy0064.ogg'},
    {i:'pjy0065',n:'悬疑',t:'a',f:'pjy0065.mp3'},
    {i:'pjy0066',n:'夜晚',t:'a',f:'pjy0066.mp3'},
    {i:'pjy0067',n:'雨声',t:'a',f:'pjy0067.ogg'},
    {i:'pjy0068',n:'雨声室内',t:'a',f:'pjy0068.ogg'},
    {i:'pjy0069',n:'粘液蠕动',t:'a',f:'pjy0069.ogg'},
    {i:'pjy0070',n:'粘液吞噬',t:'a',f:'pjy0070.ogg'},
    {i:'pjy0071',n:'震动棒',t:'a',f:'pjy0071.ogg'},
    {i:'pjy0072',n:'震动棒',t:'a',f:'pjy0072.ogg'},
    {i:'pjy0073',n:'正常抽插',t:'a',f:'pjy0073.ogg'},
    {i:'pjy0074',n:'正常抽插',t:'a',f:'pjy0074.ogg'},
    {i:'pjy0075',n:'正常抽插',t:'a',f:'pjy0075.ogg'},
    {i:'pjy0076',n:'正常抽插',t:'a',f:'pjy0076.ogg'},
    {i:'pjy0077',n:'指交',t:'a',f:'pjy0077.ogg'},
    {i:'pjy0078',n:'指交',t:'a',f:'pjy0078.ogg'},
    {i:'pjy0079',n:'3档抽插',t:'s',f:'pjy0079.wav'},
    {i:'pjy0080',n:'4档抽插',t:'s',f:'pjy0080.wav'},
    {i:'pjy0081',n:'5档抽插',t:'s',f:'pjy0081.wav'},
    {i:'pjy0082',n:'拔出厚实',t:'s',f:'pjy0082.ogg'},
    {i:'pjy0083',n:'拔出慢拉',t:'s',f:'pjy0083.ogg'},
    {i:'pjy0084',n:'插入厚实',t:'s',f:'pjy0084.ogg'},
    {i:'pjy0085',n:'插入湿润',t:'s',f:'pjy0085.ogg'},
    {i:'pjy0086',n:'抽插声',t:'s',f:'pjy0086.wav'},
    {i:'pjy0087',n:'刀剑',t:'s',f:'pjy0087.mp3'},
    {i:'pjy0088',n:'电梯',t:'s',f:'pjy0088.mp3'},
    {i:'pjy0089',n:'短信',t:'s',f:'pjy0089.mp3'},
    {i:'pjy0090',n:'房间开门',t:'s',f:'pjy0090.ogg'},
    {i:'pjy0091',n:'干呕剧烈',t:'s',f:'pjy0091.ogg'},
    {i:'pjy0092',n:'干呕轻柔',t:'s',f:'pjy0092.ogg'},
    {i:'pjy0093',n:'鼓掌',t:'s',f:'pjy0093.mp3'},
    {i:'pjy0094',n:'挂断',t:'s',f:'pjy0094.mp3'},
    {i:'pjy0095',n:'喝水日常',t:'s',f:'pjy0095.ogg'},
    {i:'pjy0096',n:'呼吸嗅闻',t:'s',f:'pjy0096.ogg'},
    {i:'pjy0097',n:'警笛',t:'s',f:'pjy0097.mp3'},
    {i:'pjy0098',n:'救护车',t:'s',f:'pjy0098.mp3'},
    {i:'pjy0099',n:'鸣笛',t:'s',f:'pjy0099.mp3'},
    {i:'pjy0100',n:'闹钟',t:'s',f:'pjy0100.mp3'},
    {i:'pjy0101',n:'拍照',t:'s',f:'pjy0101.mp3'},
    {i:'pjy0102',n:'亲吻轻吻',t:'s',f:'pjy0102.ogg'},
    {i:'pjy0103',n:'亲吻深吻',t:'s',f:'pjy0103.ogg'},
    {i:'pjy0104',n:'射精',t:'s',f:'pjy0104.ogg'},
    {i:'pjy0105',n:'射精',t:'s',f:'pjy0105.ogg'},
    {i:'pjy0106',n:'射精',t:'s',f:'pjy0106.ogg'},
    {i:'pjy0107',n:'深喉口爆',t:'s',f:'pjy0107.ogg'},
    {i:'pjy0108',n:'深喉呛咳',t:'s',f:'pjy0108.ogg'},
    {i:'pjy0109',n:'碎裂',t:'s',f:'pjy0109.mp3'},
    {i:'pjy0110',n:'舔舐单次',t:'s',f:'pjy0110.ogg'},
    {i:'pjy0111',n:'吞咽写实',t:'s',f:'pjy0111.ogg'},
    {i:'pjy0112',n:'吞咽粘稠',t:'s',f:'pjy0112.ogg'},
    {i:'pjy0113',n:'微信',t:'s',f:'pjy0113.mp3'},
    {i:'pjy0114',n:'笑声',t:'s',f:'pjy0114.mp3'},
    {i:'pjy0115',n:'衣物解皮带',t:'s',f:'pjy0115.ogg'},
    {i:'pjy0116',n:'衣物拉链',t:'s',f:'pjy0116.ogg'},
    {i:'pjy0117',n:'衣物首饰',t:'s',f:'pjy0117.ogg'},
    {i:'pjy0118',n:'衣物撕裂',t:'s',f:'pjy0118.ogg'},
    {i:'pjy0119',n:'粘液吸裹',t:'s',f:'pjy0119.ogg'},
    {i:'pjy0120',n:'粘液重压',t:'s',f:'pjy0120.ogg'},
    {i:'pjy0121',n:'震动',t:'s',f:'pjy0121.mp3'},
    {i:'pjy0122',n:'震动棒关机',t:'s',f:'pjy0122.ogg'},
    {i:'pjy0123',n:'震动棒开机',t:'s',f:'pjy0123.ogg'},
  ];
  const EXTRA_ON = () => OPTIONS.extraSounds !== false;
  const EXTRA_FILE = new Map(EXTRA_SOUNDS.map(s => [s.i, s]));
  const PACK_JSON_URL = /(?:^|\/)sounds\/pack\.json(?:[?#].*)?$/i;
  const EXTRA_AUDIO_URL = /\/sounds\/(pjy\d{4})\.mp3(?:[?#].*)?$/i;
  /** 音频从哪儿取（依次试，一条不通换下一条；都是这个仓库自己的文件） */
  const SOUND_HOSTS = [
    'https://cdn.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/sfx/',
    'https://fastly.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/sfx/',
    'https://gcore.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/sfx/',
    'https://cdn.statically.io/gh/cone97218-alt/stiphonie-patch/main/sfx/',
    'https://raw.githubusercontent.com/cone97218-alt/stiphonie-patch/main/sfx/',
  ];
  function soundHosts() {
    // 换源 / 测试用：localStorage 里塞一个地址就只走它
    try {
      const own = String(top.localStorage.getItem('stipn.soundBase') || '').trim();
      if (own) return [own.endsWith('/') ? own : own + '/'];
    } catch { /* 无痕模式 */ }
    return SOUND_HOSTS;
  }
  /** pack.json 里要并进去的行（形状和插件自带包一样） */
  const extraRows = () => EXTRA_SOUNDS.map(s => ({
    file: s.i + '.mp3', name: s.n, type: s.t === 'a' ? 'ambience' : 'sfx',
    layer: s.t === 'a' ? 'bed' : '', size: 0, seconds: 0,
  }));
  /** 把自带包的行加上我们的：插件下一次读 pack.json 就多出这些名字 */
  async function mergePackJson(run, self, input, init) {
    const res = await run.call(self, input, init);
    if (!res?.ok) return res;
    let copy;
    try { copy = res.clone(); } catch { return res; }
    try {
      const json = await res.json();
      if (json?.format !== 'st-iphonie-pack' || !Array.isArray(json.sounds)) return copy;
      const have = new Set(json.sounds.map(r => String(r?.file || '')));
      let added = 0;
      for (const row of extraRows()) if (!have.has(row.file)) { json.sounds.push(row); added++; }
      if (!added) return copy;
      return new Response(JSON.stringify(json), {status: 200, headers: {'content-type': 'application/json'}});
    } catch { return copy; }
  }
  /** 插件来取 pjyNNNN.mp3：改从 CDN 取真文件（返回 null = 不归这里管） */
  async function extraAudio(id, run, self) {
    const item = EXTRA_FILE.get(id);
    if (!item) return null;
    const hosts = soundHosts();
    for (const base of hosts) {
      try {
        const res = await run.call(self, base + item.f);
        if (res?.ok) return res;
      } catch { /* 这条线路不通，换下一条 */ }
    }
    throw Error('补丁音效包取不到「' + item.n + '」（' + hosts.length + ' 条线路都不通）');
  }
  /** 额外的名字也要进 {{氛围音}} / {{音效}} 那两行，不然模型不知道能写它们 */
  const NAME_LIMIT = 300;
  function addExtraNames(out) {
    if (!out || !EXTRA_ON()) return out;
    for (const s of EXTRA_SOUNDS) {
      const key = s.t === 'a' ? 'ambience' : 'sfx';
      if (!out[key].includes(s.n)) out[key].push(s.n);
    }
    for (const key of ['sfx', 'ambience']) out[key] = [...new Set(out[key])].sort((a, b) => a.localeCompare(b, 'zh')).slice(0, NAME_LIMIT);
    return out;
  }
