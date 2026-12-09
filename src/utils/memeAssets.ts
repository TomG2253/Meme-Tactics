const rawGifs = import.meta.glob<string>('../assets/memes/*.gif', {
  eager: true,
  import: 'default',
});

export const MEME_GIFS: Record<string, string> = Object.fromEntries(
  Object.entries(rawGifs).map(([path, url]) => {
    const fileName = path.split('/').pop() ?? '';
    const templateId = fileName.replace(/\.gif$/i, '');
    return [templateId, url];
  })
);

export function getMemeGifUrl(templateId: string): string | undefined {
  return MEME_GIFS[templateId];
}