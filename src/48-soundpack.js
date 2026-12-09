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
    {i:'pjy0001',n:'暴雪',t:'a',f:'pjy0001.mp3',b:2501533},
    {i:'pjy0002',n:'炒菜',t:'a',f:'pjy0002.mp3',b:146751},
    {i:'pjy0003',n:'虫鸣',t:'a',f:'pjy0003.mp3',b:2024590},
    {i:'pjy0004',n:'打字',t:'a',f:'pjy0004.mp3',b:33276},
    {i:'pjy0005',n:'地铁',t:'a',f:'pjy0005.mp3',b:1152779},
    {i:'pjy0006',n:'房间',t:'a',f:'pjy0006.mp3',b:2013825},
    {i:'pjy0007',n:'飞机',t:'a',f:'pjy0007.mp3',b:1455954},
    {i:'pjy0008',n:'钢琴',t:'a',f:'pjy0008.mp3',b:1726032},
    {i:'pjy0009',n:'公园',t:'a',f:'pjy0009.mp3',b:3456220},
    {i:'pjy0010',n:'海浪',t:'a',f:'pjy0010.mp3',b:1980756},
    {i:'pjy0011',n:'火车',t:'a',f:'pjy0011.mp3',b:2032583},
    {i:'pjy0012',n:'酒吧',t:'a',f:'pjy0012.mp3',b:2006833},
    {i:'pjy0013',n:'咖啡厅',t:'a',f:'pjy0013.mp3',b:3021475},
    {i:'pjy0014',n:'口交吮吸',t:'a',f:'pjy0014.ogg',b:328943},
    {i:'pjy0015',n:'口交吮吸',t:'a',f:'pjy0015.ogg',b:327672},
    {i:'pjy0016',n:'口交吮吸',t:'a',f:'pjy0016.ogg',b:341410},
    {i:'pjy0017',n:'狂风',t:'a',f:'pjy0017.mp3',b:2016808},
    {i:'pjy0018',n:'淋浴',t:'a',f:'pjy0018.mp3',b:168551},
    {i:'pjy0019',n:'鸟鸣',t:'a',f:'pjy0019.mp3',b:5263168},
    {i:'pjy0020',n:'瀑布',t:'a',f:'pjy0020.ogg',b:1401663},
    {i:'pjy0021',n:'奇幻抽插',t:'a',f:'pjy0021.ogg',b:162697},
    {i:'pjy0022',n:'奇幻抽插',t:'a',f:'pjy0022.ogg',b:222075},
    {i:'pjy0023',n:'奇幻抽插',t:'a',f:'pjy0023.ogg',b:264377},
    {i:'pjy0024',n:'奇幻抽插',t:'a',f:'pjy0024.ogg',b:292129},
    {i:'pjy0025',n:'汽车行驶',t:'a',f:'pjy0025.mp3',b:1450760},
    {i:'pjy0026',n:'人群',t:'a',f:'pjy0026.mp3',b:3022310},
    {i:'pjy0027',n:'肉感抽插',t:'a',f:'pjy0027.ogg',b:126825},
    {i:'pjy0028',n:'肉感抽插',t:'a',f:'pjy0028.ogg',b:177810},
    {i:'pjy0029',n:'肉感抽插',t:'a',f:'pjy0029.ogg',b:234749},
    {i:'pjy0030',n:'肉感抽插',t:'a',f:'pjy0030.ogg',b:291479},
    {i:'pjy0031',n:'森林起风',t:'a',f:'pjy0031.ogg',b:1899826},
    {i:'pjy0032',n:'森林清晨',t:'a',f:'pjy0032.ogg',b:1993520},
    {i:'pjy0033',n:'沙滩海浪',t:'a',f:'pjy0033.ogg',b:6418972},
    {i:'pjy0034',n:'商场',t:'a',f:'pjy0034.mp3',b:3005058},
    {i:'pjy0035',n:'舌头舔舐',t:'a',f:'pjy0035.ogg',b:350056},
    {i:'pjy0036',n:'深喉顶弄',t:'a',f:'pjy0036.ogg',b:236078},
    {i:'pjy0037',n:'湿滑打桩',t:'a',f:'pjy0037.ogg',b:218137},
    {i:'pjy0038',n:'湿滑打桩',t:'a',f:'pjy0038.ogg',b:297652},
    {i:'pjy0039',n:'湿滑打桩',t:'a',f:'pjy0039.ogg',b:322643},
    {i:'pjy0040',n:'湿滑打桩',t:'a',f:'pjy0040.ogg',b:350533},
    {i:'pjy0041',n:'湿润抽插',t:'a',f:'pjy0041.ogg',b:211441},
    {i:'pjy0042',n:'湿润抽插',t:'a',f:'pjy0042.ogg',b:280375},
    {i:'pjy0043',n:'湿润抽插',t:'a',f:'pjy0043.ogg',b:310171},
    {i:'pjy0044',n:'湿润抽插',t:'a',f:'pjy0044.ogg',b:334367},
    {i:'pjy0045',n:'时钟',t:'a',f:'pjy0045.mp3',b:31500},
    {i:'pjy0046',n:'市场',t:'a',f:'pjy0046.mp3',b:2787835},
    {i:'pjy0047',n:'室内打桩',t:'a',f:'pjy0047.ogg',b:250925},
    {i:'pjy0048',n:'室内打桩',t:'a',f:'pjy0048.ogg',b:303935},
    {i:'pjy0049',n:'室内打桩',t:'a',f:'pjy0049.ogg',b:314205},
    {i:'pjy0050',n:'室内打桩',t:'a',f:'pjy0050.ogg',b:329334},
    {i:'pjy0051',n:'手淫',t:'a',f:'pjy0051.ogg',b:333093},
    {i:'pjy0052',n:'手淫',t:'a',f:'pjy0052.ogg',b:329219},
    {i:'pjy0053',n:'手淫',t:'a',f:'pjy0053.ogg',b:255650},
    {i:'pjy0054',n:'体内晃动',t:'a',f:'pjy0054.ogg',b:200809},
    {i:'pjy0055',n:'体内精液流动',t:'a',f:'pjy0055.ogg',b:195042},
    {i:'pjy0056',n:'体内冒泡',t:'a',f:'pjy0056.ogg',b:190638},
    {i:'pjy0057',n:'体内子宫灌满',t:'a',f:'pjy0057.ogg',b:208813},
    {i:'pjy0058',n:'蛙鸣',t:'a',f:'pjy0058.mp3',b:5382475},
    {i:'pjy0059',n:'微风',t:'a',f:'pjy0059.mp3',b:1505955},
    {i:'pjy0060',n:'乡村傍晚',t:'a',f:'pjy0060.ogg',b:2902261},
    {i:'pjy0061',n:'校园',t:'a',f:'pjy0061.mp3',b:2392557},
    {i:'pjy0062',n:'心跳',t:'a',f:'pjy0062.ogg',b:68307},
    {i:'pjy0063',n:'心跳',t:'a',f:'pjy0063.ogg',b:79620},
    {i:'pjy0064',n:'心跳',t:'a',f:'pjy0064.ogg',b:91798},
    {i:'pjy0065',n:'悬疑',t:'a',f:'pjy0065.mp3',b:956024},
    {i:'pjy0066',n:'夜晚',t:'a',f:'pjy0066.mp3',b:1937458},
    {i:'pjy0067',n:'雨声',t:'a',f:'pjy0067.ogg',b:2346539},
    {i:'pjy0068',n:'雨声室内',t:'a',f:'pjy0068.ogg',b:1069246},
    {i:'pjy0069',n:'粘液蠕动',t:'a',f:'pjy0069.ogg',b:301440},
    {i:'pjy0070',n:'粘液吞噬',t:'a',f:'pjy0070.ogg',b:315318},
    {i:'pjy0071',n:'震动棒',t:'a',f:'pjy0071.ogg',b:153223},
    {i:'pjy0072',n:'震动棒',t:'a',f:'pjy0072.ogg',b:191114},
    {i:'pjy0073',n:'正常抽插',t:'a',f:'pjy0073.ogg',b:286279},
    {i:'pjy0074',n:'正常抽插',t:'a',f:'pjy0074.ogg',b:317550},
    {i:'pjy0075',n:'正常抽插',t:'a',f:'pjy0075.ogg',b:341494},
    {i:'pjy0076',n:'正常抽插',t:'a',f:'pjy0076.ogg',b:360037},
    {i:'pjy0077',n:'指交',t:'a',f:'pjy0077.ogg',b:400464},
    {i:'pjy0078',n:'指交',t:'a',f:'pjy0078.ogg',b:332274},
    {i:'pjy0079',n:'3档抽插',t:'s',f:'pjy0079.wav',b:5468444},
    {i:'pjy0080',n:'4档抽插',t:'s',f:'pjy0080.wav',b:5292044},
    {i:'pjy0081',n:'5档抽插',t:'s',f:'pjy0081.wav',b:5292044},
    {i:'pjy0082',n:'拔出厚实',t:'s',f:'pjy0082.ogg',b:18391},
    {i:'pjy0083',n:'拔出慢拉',t:'s',f:'pjy0083.ogg',b:19086},
    {i:'pjy0084',n:'插入厚实',t:'s',f:'pjy0084.ogg',b:15388},
    {i:'pjy0085',n:'插入湿润',t:'s',f:'pjy0085.ogg',b:14815},
    {i:'pjy0086',n:'抽插声',t:'s',f:'pjy0086.wav',b:882044},
    {i:'pjy0087',n:'刀剑',t:'s',f:'pjy0087.mp3',b:9935},
    {i:'pjy0088',n:'电梯',t:'s',f:'pjy0088.mp3',b:36015},
    {i:'pjy0089',n:'短信',t:'s',f:'pjy0089.mp3',b:22579},
    {i:'pjy0090',n:'房间开门',t:'s',f:'pjy0090.ogg',b:75355},
    {i:'pjy0091',n:'干呕剧烈',t:'s',f:'pjy0091.ogg',b:7774},
    {i:'pjy0092',n:'干呕轻柔',t:'s',f:'pjy0092.ogg',b:6898},
    {i:'pjy0093',n:'鼓掌',t:'s',f:'pjy0093.mp3',b:24707},
    {i:'pjy0094',n:'挂断',t:'s',f:'pjy0094.mp3',b:18020},
    {i:'pjy0095',n:'喝水日常',t:'s',f:'pjy0095.ogg',b:12795},
    {i:'pjy0096',n:'呼吸嗅闻',t:'s',f:'pjy0096.ogg',b:43236},
    {i:'pjy0097',n:'警笛',t:'s',f:'pjy0097.mp3',b:105919},
    {i:'pjy0098',n:'救护车',t:'s',f:'pjy0098.mp3',b:76989},
    {i:'pjy0099',n:'鸣笛',t:'s',f:'pjy0099.mp3',b:8825},
    {i:'pjy0100',n:'闹钟',t:'s',f:'pjy0100.mp3',b:50203},
    {i:'pjy0101',n:'拍照',t:'s',f:'pjy0101.mp3',b:8407},
    {i:'pjy0102',n:'亲吻轻吻',t:'s',f:'pjy0102.ogg',b:10605},
    {i:'pjy0103',n:'亲吻深吻',t:'s',f:'pjy0103.ogg',b:8188},
    {i:'pjy0104',n:'射精',t:'s',f:'pjy0104.ogg',b:10822},
    {i:'pjy0105',n:'射精',t:'s',f:'pjy0105.ogg',b:22273},
    {i:'pjy0106',n:'射精',t:'s',f:'pjy0106.ogg',b:45824},
    {i:'pjy0107',n:'深喉口爆',t:'s',f:'pjy0107.ogg',b:44500},
    {i:'pjy0108',n:'深喉呛咳',t:'s',f:'pjy0108.ogg',b:12700},
    {i:'pjy0109',n:'碎裂',t:'s',f:'pjy0109.mp3',b:23473},
    {i:'pjy0110',n:'舔舐单次',t:'s',f:'pjy0110.ogg',b:14724},
    {i:'pjy0111',n:'吞咽写实',t:'s',f:'pjy0111.ogg',b:9037},
    {i:'pjy0112',n:'吞咽粘稠',t:'s',f:'pjy0112.ogg',b:12527},
    {i:'pjy0113',n:'微信',t:'s',f:'pjy0113.mp3',b:22613},
    {i:'pjy0114',n:'笑声',t:'s',f:'pjy0114.mp3',b:12586},
    {i:'pjy0115',n:'衣物解皮带',t:'s',f:'pjy0115.ogg',b:10874},
    {i:'pjy0116',n:'衣物拉链',t:'s',f:'pjy0116.ogg',b:11987},
    {i:'pjy0117',n:'衣物首饰',t:'s',f:'pjy0117.ogg',b:17394},
    {i:'pjy0118',n:'衣物撕裂',t:'s',f:'pjy0118.ogg',b:9811},
    {i:'pjy0119',n:'粘液吸裹',t:'s',f:'pjy0119.ogg',b:39936},
    {i:'pjy0120',n:'粘液重压',t:'s',f:'pjy0120.ogg',b:38648},
    {i:'pjy0121',n:'震动',t:'s',f:'pjy0121.mp3',b:128779},
    {i:'pjy0122',n:'震动棒关机',t:'s',f:'pjy0122.ogg',b:26914},
    {i:'pjy0123',n:'震动棒开机',t:'s',f:'pjy0123.ogg',b:37469},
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
  /** pack.json 里要并进去的行（形状和插件自带包一样；size 是给音效 App 显示体积用的） */
  const extraRows = () => EXTRA_SOUNDS.map(s => ({
    file: s.i + '.mp3', name: s.n, type: s.t === 'a' ? 'ambience' : 'sfx',
    layer: s.t === 'a' ? 'bed' : '', size: s.b || 0, seconds: 0,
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
  /**
   * 造出和插件 packRows() 一模一样形状的行（id / url / mime / size 都要对得上），
   * 这样插件自己的 findSounds()、packSounds()、soundBlob() 直接就能用。
   */
  function extraPackRows(base) {
    return EXTRA_SOUNDS.map(s => {
      const type = s.t === 'a' ? 'ambience' : 'sfx';
      const layer = type === 'ambience' ? 'bed' : '';
      const file = s.i + '.mp3';
      return {
        name: s.n, type, layer, strength: '', source: 'pack', describe: '', seconds: 0,
        id: 'pack:' + file + '#' + s.n + '#' + layer,
        mime: 'audio/mpeg', size: s.b || 0, at: 0, credit: '',
        url: base ? new URL(file, base).href : '',
      };
    });
  }
  /**
   * 关键一步：插件是在它自己 enable() 的时候读 pack.json 的，通常比补丁脚本还早，
   * 所以光截 fetch 会赶不上（表现就是「还是 445 行 / 141 个名字」）。
   * 这里直接换掉 TTSBackend.prototype.packAll：不管读没读过、缓存没缓存，
   * 插件每次“列音效 / 取音频”都从这儿过，我们的行永远都在。
   */
  let packProtoDone = false;
  async function installPackRows() {
    if (packProtoDone) return true;
    if (!EXTRA_ON()) return false;
    try {
      const extBase = findExtensionBase();
      if (!extBase) return false;
      const mod = await import(extBase + 'core/backend.js');
      const proto = mod?.TTSBackend?.prototype;
      if (!proto || typeof proto.packAll !== 'function') return false;
      if (proto.__stipnPack) { packProtoDone = true; return true; }
      const orig = proto.packAll;
      proto.packAll = function (...args) {
        return orig.apply(this, args).then(rows => {
          try {
            const list = Array.isArray(rows) ? rows : [];
            const have = new Set(list.map(r => r.id));
            const add = extraPackRows(this?.soundPack || new URL('sounds/', extBase).href).filter(r => !have.has(r.id));
            return add.length ? [...list, ...add] : list;
          } catch { return rows; }
        });
      };
      proto.__stipnPack = true;
      packProtoDone = true;
      log('额外音效包：已接管 packAll（' + EXTRA_SOUNDS.length + ' 行）');
      // 每个版本只弹一次：让人当场知道这一步有没有成，不用去猜 445 还是 568
      try {
        if (top.localStorage.getItem('stipn.packToast') !== VERSION) {
          top.localStorage.setItem('stipn.packToast', VERSION);
          top.toastr?.info?.('额外音效包已并进音效库：' + new Set(EXTRA_SOUNDS.map(s => s.n)).size + ' 个名字，设置 → 音效 里能看到', '小手机·补丁', {timeOut: 8000});
        }
      } catch { /* 忽略 */ }
      return true;
    } catch (e) { warn('接管音效包', e); return false; }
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
