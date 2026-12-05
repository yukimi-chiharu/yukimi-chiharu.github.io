import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import config from '../site.config.mjs';
import { lyricCandidates, normalizeHomeLyrics, parsePlaylistId, parseSongIds } from '../src/home-lyrics.mjs';

const destination = fileURLToPath(new URL('../content/home-lyrics.json', import.meta.url));

function shuffle(list, random = Math.random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export async function collectLyrics(playlistId, { get, limit = 24, random = Math.random }) {
  const response = await get('/playlist/detail', { id: playlistId });
  const playlist = response.playlist ?? response.result;
  if (!playlist) throw new Error('无法读取歌单。请确认链接正确，且歌单允许公开访问。');
  const tracks = new Map((playlist.tracks ?? []).filter(track => track?.id).map(track => [String(track.id), track]));
  const ids = [...new Set([...(playlist.trackIds ?? []).map(track => String(track.id ?? track)), ...tracks.keys()])].filter(id => /^\d+$/.test(id));
  if (!ids.length) throw new Error('歌单未返回歌曲；私密歌单可能无法匿名访问。');
  return collectSongLyrics(ids, { get, limit, random, tracks });
}

export async function collectSongLyrics(ids, { get, limit = 24, random = Math.random, tracks = new Map() }) {
  const pending = shuffle(ids, random).slice(0, limit * 3);
  const entries = [];
  while (pending.length && entries.length < limit) {
    const batch = pending.splice(0, Math.min(3, limit - entries.length));
    const results = await Promise.all(batch.map(async id => {
      let track = tracks.get(id);
      if (!track?.name) {
        const details = await get('/song/detail', { id, ids: JSON.stringify([id]) });
        track = details.songs?.find(song => String(song.id) === id);
      }
      const title = track?.name?.trim();
      const artist = (track?.ar ?? track?.artists ?? []).map(item => item.name).filter(Boolean).join(' / ');
      if (!title || !artist) return null;
      const lyrics = await get('/song/lyric', { id, lv: '-1', kv: '-1', tv: '-1', os: 'pc' });
      const lines = lyricCandidates(lyrics.lrc?.lyric);
      if (!lines.length) return null;
      const text = lines[Math.floor(random() * lines.length)];
      const lang = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? 'ja' : /\p{Script=Hangul}/u.test(text) ? 'ko' : '';
      return { id, title, artist, text, ...(lang ? { lang } : {}) };
    }));
    entries.push(...results.filter(Boolean));
  }
  if (!entries.length) throw new Error('未能获取适合首页展示的歌词短句，已有缓存保持不变。');
  return normalizeHomeLyrics(entries);
}

async function getPublicMusic(path, parameters) {
  // Only anonymous requests to NetEase's own web service. Never use browser cookies or account credentials.
  const url = new URL(`https://music.163.com/api${path}`);
  url.search = new URLSearchParams(parameters).toString();
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000), redirect: 'error',
  });
  if (!response.ok) throw new Error(`网易云接口 ${path} 返回 HTTP ${response.status}。已有缓存保持不变。`);
  const payload = await response.json();
  if (payload.code === 20001 && path === '/playlist/detail') throw new Error('网易云未允许匿名读取这个歌单。可使用公开歌单，或通过 --songs 导入本地导出的歌曲 ID。');
  if (payload.code && payload.code !== 200 && payload.code !== 404) throw new Error(`网易云接口 ${path} 暂不可用（${payload.code}）。已有缓存保持不变。`);
  return payload;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const settings = config.homeIntro?.lyrics ?? {};
    const args = process.argv.slice(2);
    const limit = settings.limit ?? 24;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('lyrics.limit 必须是 1 到 50 的整数。');
    if (args[0] === '--songs' && args.length !== 2 || args[0] !== '--songs' && args.length > 1) throw new Error('用法：npm run lyrics:sync -- [歌单链接或 ID | --songs 歌曲列表文件]');
    console.log('正在同步公开歌曲的歌词短句…');
    const entries = args[0] === '--songs'
      ? await collectSongLyrics(parseSongIds(await fs.readFile(args[1], 'utf8')), { get: getPublicMusic, limit })
      : await collectLyrics(parsePlaylistId(args[0] || settings.playlist), { get: getPublicMusic, limit });
    const temporary = `${destination}.tmp`;
    await fs.writeFile(temporary, `${JSON.stringify(entries, null, 2)}\n`);
    await fs.rename(temporary, destination);
    console.log(`已缓存 ${entries.length} 首歌的短句至 content/home-lyrics.json。请查看并确认这些摘录可以公开展示，再部署博客。`);
  } catch (error) {
    console.error(`同步停止：${error.message}`);
    process.exitCode = 1;
  }
}
