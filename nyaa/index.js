
// @ts-check
/// <reference path="../extension-api.d.ts" />

const BASE_URL = 'https://nyaa.si';

/**
 * Convert Nyaa file sizes such as 1.25 GiB or 850 MiB to bytes.
 * @param {string} value
 */
function parseSize(value) {
  const match = value.trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB|KiB|MiB|GiB|TiB)$/i);
  if (!match) return 0;

  const amount = Number(match[1]);
  const unit = match[2].toUpperCase();
  const powers = {
    B: 1,
    KB: 1000,
    MB: 1000 ** 2,
    GB: 1000 ** 3,
    TB: 1000 ** 4,
    KIB: 1024,
    MIB: 1024 ** 2,
    GIB: 1024 ** 3,
    TIB: 1024 ** 4,
  };

  return Math.round(amount * powers[unit]);
}

/**
 * Convert a displayed count to a number.
 * @param {string} value
 */
function parseCount(value) {
  const number = Number(value.replace(/,/g, '').trim());
  return Number.isFinite(number) ? number : 0;
}

/** @type {Source} */
const nyaa = {
  async searchTorrents(query, ctx) {
    const response = await ctx.http.get(BASE_URL, {
      query: {
        q: query,
        f: 0,
        c: '0_0',
        s: 'seeders',
        o: 'desc',
      },
      cache: 'liveSearch',
    });

    if (!response.ok) {
      throw new SourceError(`Nyaa returned HTTP ${response.status}`);
    }

    const document = await ctx.html.parse(response.body);

    const rows = await document.select(
      'table.torrent-list tbody tr',
      {
        fields: {
          title: 'td:nth-child(2) a:last-child',
          torrent: 'td:nth-child(3) a[href$=".torrent"]@href',
          magnet: 'td:nth-child(3) a[href^="magnet:"]@href',
          size: 'td:nth-child(4)',
          date: 'td:nth-child(5)@title',
          dateText: 'td:nth-child(5)',
          seeders: 'td:nth-child(6)',
          leechers: 'td:nth-child(7)',
          downloads: 'td:nth-child(8)',
        },
      },
    );

    /** @type {TorrentResult[]} */
    const results = [];

    for (const row of rows) {
      const fields = row.fields;
      const title = fields.title?.trim();
      const torrentPath = fields.torrent;
      const size = fields.size ?? '';
      const date = fields.date || fields.dateText || '';

      if (!title || !torrentPath) continue;

      const publishedAt = Date.parse(date);
      if (!Number.isFinite(publishedAt)) continue;

      const torrentUrl = torrentPath.startsWith('http')
        ? torrentPath
        : `${BASE_URL}${torrentPath}`;

      /** @type {TorrentResult} */
      const result = {
        title,
        torrentUrl,
        sizeBytes: parseSize(size),
        publishedAt,
        seeders: parseCount(fields.seeders ?? '0'),
        leechers: parseCount(fields.leechers ?? '0'),
        downloads: parseCount(fields.downloads ?? '0'),
      };

      if (fields.magnet) {
        result.magnet = fields.magnet;
      }

      results.push(result);
    }

    return results;
  },
};

registerExtension({
  sources: {
    nyaa,
  },
});
