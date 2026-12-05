import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { parsePlaylistId, parseSongIds, lyricCandidates, normalizeHomeLyrics } from '../src/home-lyrics.mjs';
import { collectLyrics, collectSongLyrics } from '../scripts/sync-lyrics.mjs';
import { chooseLyric } from '../public/assets/home-lyrics.js';
import { home, base } from '../src/templates.mjs';

test('accepts NetEase playlist and song share links; rejects other hosts', () => {
  assert.equal(parsePlaylistId('https://music.163.com/#/playlist?id=123&x=y'), '123');
  assert.equal(parsePlaylistId('https://y.music.163.com/m/playlist?id=456'), '456');
  assert.equal(parsePlaylistId('789'), '789');
  assert.throws(() => parsePlaylistId('https://example.invalid/playlist?id=123'));
  assert.deepEqual(parseSongIds('100\nhttps://music.163.com/#/song?id=200\n100'), ['100','200']);
  assert.deepEqual(parseSongIds('["100",{"id":"200"}]'), ['100','200']);
  assert.throws(() => parseSongIds('https://example.invalid/song?id=123'));
});

test('LRC yields only deduplicated short lyric lines, no timestamps or credits', () => {
  const lrc = '[ar:Sample Artist]\n[00:00.00]作词：测试\n[00:01.00][00:02.00] 海辺に灯りがともる\n[00:02.00] 海辺に灯りがともる\n[00:03.00] ...\n[00:04.00]One two three four five six seven eight nine ten eleven\n[00:05.00] A small fictional phrase';
  assert.deepEqual(lyricCandidates(lrc), ['海辺に灯りがともる','A small fictional phrase']);
});

test('public playlist uses its track IDs, skips songs without usable lyrics, and caches only one short line per song', async () => {
  const calls = [];
  const tracks = [{ id: 1, name: 'Example A', artists: [{ name: 'Fictional A' }] }];
  const get = async (path, params) => {
    calls.push([path, params]);
    if (path === '/playlist/detail') return { result: { tracks, trackIds: [{ id: 1 }, { id: 2 }, { id: 3 }] } };
    if (path === '/song/detail') return { songs: [{ id: Number(params.id), name: `Example ${params.id}`, ar: [{ name: 'Fictional Artist' }] }] };
    if (path === '/song/lyric') return params.id === '2' ? { lrc: { lyric: '' } } : { lrc: { lyric: '[00:00.00] Lyrics: metadata\n[00:01.00] A sample line\n[00:02.00] Another sample line' } };
    throw new Error('Unexpected API path');
  };
  const entries = await collectLyrics('123', { get, limit: 2, random: () => 0.9 });
  assert.deepEqual(entries.map(item => item.id).sort(), ['1','3']);
  assert.ok(entries.every(item => item.text === 'Another sample line' && !('lrc' in item)));
  assert.equal(calls[0][0], '/playlist/detail');
  calls.length = 0;
  assert.equal((await collectSongLyrics(['3'], { get, limit: 1, random: () => 0 })).length, 1);
  assert.ok(calls.every(([path]) => path !== '/playlist/detail'));
  await assert.rejects(collectLyrics('123', { get: async () => ({ code: 20001 }) }), /无法读取歌单/);
});

test('homepage randomly avoids immediate repeats, embeds data safely and keeps fallback', () => {
  const entries = normalizeHomeLyrics([
    { id: '1', title: 'Sample', artist: 'Fictional', text: '<script>not markup</script>', lang: 'en' },
    { id: '2', title: 'Another sample', artist: 'Fictional', text: 'A short example' },
  ]);
  assert.equal(chooseLyric(entries, '1', () => 0).id, '2');
  assert.equal(chooseLyric([entries[0]], '1', () => 0).id, '1');
  assert.equal(chooseLyric([], null), null);
  const $ = load(home([], 1, entries));
  assert.deepEqual(JSON.parse($('#home-lyrics-data').text()), entries);
  assert.equal($('script[src]').attr('src'), `${base}/assets/home-lyrics.js`);
  assert.ok($('#home-lyric-text').text());
  assert.ok($('#home-lyric-attribution').is('[hidden]'));
  assert.equal(load(home([], 2, entries))('#home-lyrics-data').length, 0);
  const fallback = load(home([], 1, []));
  assert.ok(fallback('.intro-description').text());
  assert.equal(fallback('#home-lyrics-data').length, 0);
});
