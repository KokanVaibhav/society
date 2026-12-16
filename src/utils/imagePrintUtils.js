//src/utils/imagePrintUtils.j
import { toPng } from 'html-to-image';

export async function exportElementAsImage(elementId, filename = 'kv-card') {
  const node = document.getElementById(elementId);
  if (!node) return false;

  const dataUrl = await toPng(node, { quality: 0.98, pixelRatio: 2, backgroundColor: '#ffffff' });
  const link = document.createElement('a');
  link.download = `${filename}_${new Date().toISOString().slice(0, 10)}.png`;
  link.href = dataUrl;
  link.click();
  return true;
}
