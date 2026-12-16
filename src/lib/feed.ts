export type NormalizedYoutubeItem = {
  id: { videoId: string };
  youtubeId: string;
  snippet: {
    title: string;
    channelTitle: string;
    channelId: string;
  };
  status?: { embeddable?: boolean };
};

export function normalizeYoutubeShorts<T extends {
  id?: { videoId?: string };
  snippet?: { title?: string; channelTitle?: string; channelId?: string };
  status?: { embeddable?: boolean };
}>(
  items: T[] = [],
  seenIds: Set<string> = new Set(),
  options: { allowMusic?: boolean } = {}
): Array<T & { youtubeId: string }> {
  const deduped = new Set<string>();
  const allowMusic = Boolean(options.allowMusic);

  return items
    .filter((item) => {
      const videoId = item?.id?.videoId;
      if (!videoId || seenIds.has(videoId) || deduped.has(videoId)) {
        return false;
      }

      if (item?.status && item.status.embeddable === false) {
        return false;
      }

      const title = item?.snippet?.title?.trim() ?? '';
      const channelTitle = item?.snippet?.channelTitle?.trim() ?? '';
      if (!title || /private video|deleted video|unavailable|removed/i.test(title)) {
        return false;
      }

      // Filter out outdated years or generic cringe/boring compilations
      if (/\b(2020|2021|2022|old trend|try not to laugh challenge 2020)\b/i.test(title)) {
        return false;
      }

      // Filter out entire music songs / official music videos unless user explicitly opted into Music
      if (!allowMusic) {
        if (
          /\b(official\s+(music\s+)?video|official\s+audio|official\s+lyric|lyric\s+video|lyrics|full\s+song|music\s+video|karaoke|album\s+version|ft\.|feat\.)\b/i.test(title) ||
          /(vevo$|-\s*topic$)/i.test(channelTitle)
        ) {
          return false;
        }
      }

      deduped.add(videoId);
      return true;
    })
    .map((item) => ({
      ...item,
      youtubeId: item.id!.videoId!
    }));
}
