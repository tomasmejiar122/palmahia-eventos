export function esImagen(url: string | null | undefined): boolean {
  return !!url && /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url);
}
