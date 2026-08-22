export interface OgFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: 'normal';
}

let cachedFonts: OgFont[] | null = null;

/**
 * Load the Geist weights used by the OG card.
 *
 * Satori has no system fonts, so every weight the card renders must be passed
 * to ImageResponse explicitly. The `new URL(..., import.meta.url)` form is the
 * pattern Next documents for route assets — it makes the bundler trace the
 * files into the deployment, which `path.join(process.cwd(), ...)` does not.
 */
export async function loadOgFonts(): Promise<OgFont[]> {
  if (cachedFonts) return cachedFonts;

  const [regular, bold] = await Promise.all([
    fetch(new URL('./fonts/Geist-Regular.ttf', import.meta.url)).then((res) => res.arrayBuffer()),
    fetch(new URL('./fonts/Geist-Bold.ttf', import.meta.url)).then((res) => res.arrayBuffer()),
  ]);

  cachedFonts = [
    { name: 'Geist', data: regular, weight: 400, style: 'normal' },
    { name: 'Geist', data: bold, weight: 700, style: 'normal' },
  ];

  return cachedFonts;
}
