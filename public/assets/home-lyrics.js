export function chooseLyric(entries, previousId, random = Math.random) {
  if (!entries.length) return null;
  const remaining = entries.filter(entry => entry.id !== previousId);
  const pool = remaining.length ? remaining : entries;
  return pool[Math.floor(random() * pool.length)];
}

if (typeof document !== 'undefined') {
  const data = document.querySelector('#home-lyrics-data');
  const text = document.querySelector('#home-lyric-text');
  const attribution = document.querySelector('#home-lyric-attribution');
  const songLink = attribution?.querySelector('a');
  if (data && text && attribution && songLink) {
    try {
      const entries = JSON.parse(data.textContent);
      let previousId;
      try { previousId = sessionStorage.getItem('blog-home-lyric'); } catch {}
      const selected = chooseLyric(entries, previousId);
      if (selected) {
        text.textContent = selected.text;
        if (selected.lang) text.lang = selected.lang; else text.removeAttribute('lang');
        songLink.textContent = `${selected.title} · ${selected.artist}`;
        songLink.href = `https://music.163.com/song?id=${encodeURIComponent(selected.id)}`;
        attribution.hidden = false;
        try { sessionStorage.setItem('blog-home-lyric', selected.id); } catch {}
      }
    } catch { /* Keep the original subtitle if the cache is unavailable. */ }
  }
}
