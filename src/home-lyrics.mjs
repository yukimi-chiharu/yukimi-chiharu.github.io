const shortText = (value, max) => typeof value === 'string' && value.trim() && [...value.trim()].length <= max;

// The public cache contains only individual short excerpts and song attribution.
export function normalizeHomeLyrics(entries) {
  if (!Array.isArray(entries)) throw new Error('content/home-lyrics.json 必须是数组。');
  const seen = new Set();
  return entries.map((item, index) => {
    const id = String(item?.id ?? '');
    if (!/^\d+$/.test(id) || !shortText(item?.title, 200) || !shortText(item?.artist, 200) || !shortText(item?.text, 80)) {
      throw new Error(`首页歌词第 ${index + 1} 项无效：需要歌曲 ID、歌名、歌手和一条不超过 80 字符的短句。`);
    }
    if (seen.has(id)) throw new Error(`首页歌词中存在重复歌曲：${id}`);
    seen.add(id);
    const lang = typeof item.lang === 'string' && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(item.lang) ? item.lang : '';
    return { id, title: item.title.trim(), artist: item.artist.trim(), text: item.text.trim(), ...(lang ? { lang } : {}) };
  });
}

export function parsePlaylistId(input) {
  const value = String(input ?? '').trim();
  if (/^\d+$/.test(value)) return value;
  try {
    const url = new URL(value.match(/https?:\/\/[^\s]+/)?.[0] ?? value);
    if (!['music.163.com', 'y.music.163.com', 'm.music.163.com'].includes(url.hostname)) throw new Error();
    const route = url.hash.startsWith('#/') ? new URL(url.hash.slice(1), url.origin) : url;
    const id = route.searchParams.get('id');
    if (/\/playlist\/?$/.test(route.pathname) && /^\d+$/.test(id ?? '')) return id;
  } catch {}
  throw new Error('请提供网易云歌单 ID，或包含 playlist?id=... 的完整分享链接。');
}

export function parseSongIds(input) {
  let values;
  try { values = JSON.parse(input); } catch { values = input.split(/\r?\n/); }
  if (!Array.isArray(values)) throw new Error('歌曲列表必须是 JSON 数组，或每行一首歌曲的 ID/链接。');
  const ids = values.flatMap(value => {
    const text = String(value?.id ?? value ?? '').trim();
    if (!text) return [];
    if (/^\d+$/.test(text)) return [text];
    try {
      const url = new URL(text.match(/https?:\/\/[^\s]+/)?.[0] ?? text);
      if (!['music.163.com', 'y.music.163.com', 'm.music.163.com'].includes(url.hostname)) throw new Error();
      const route = url.hash.startsWith('#/') ? new URL(url.hash.slice(1), url.origin) : url;
      const id = route.searchParams.get('id');
      if (/\/song\/?$/.test(route.pathname) && /^\d+$/.test(id ?? '')) return [id];
    } catch {}
    throw new Error('歌曲列表包含无效 ID 或分享链接。');
  });
  if (!ids.length) throw new Error('歌曲列表为空。');
  return [...new Set(ids)];
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
export function lyricCandidates(lrc) {
  if (typeof lrc !== 'string') return [];
  const lines = lrc.split(/\r?\n/).flatMap(line => {
    if (!/^\s*\[\d{1,3}:\d{2}(?:[.:]\d+)?\]/.test(line)) return [];
    const text = line.replace(/^\s*(?:\[\d{1,3}:\d{2}(?:[.:]\d+)?\]\s*)+/, '').trim();
    if (!text || [...text].length < 3 || [...text].length > 48 || !/[\p{L}]/u.test(text)) return [];
    if (/^(?:作[词詞曲]|编曲|編曲|编词|编曲|制作|製作|演[唱奏]|歌手|原唱|翻[译譯唱]|词曲|詞曲|录音|錄音|混音|母带|母帶|发行|發行|监制|監製|和声|和聲|吉他|贝斯|鋼琴|钢琴|鼓手|歌词|歌詞|lyrics?|written|composer|arranger|producer|vocal|translation|mixed|mastered|copyright)\s*[:：/／-]/i.test(text)) return [];
    if ([...segmenter.segment(text)].filter(s => s.isWordLike).length > 10) return [];
    return [text];
  });
  return [...new Set(lines)];
}
