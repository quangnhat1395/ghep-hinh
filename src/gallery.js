// Kho "Ảnh của bạn": ảnh người chơi đã ghép xong và chọn lưu lại.
import { dbAll, dbPut, dbDelete } from './db.js';
import { loadImage } from './image.js';

const THUMB = 360;
const MAX_IMAGES = 60;

function newId() {
  return 'img_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

async function makeThumb(src) {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = c.height = THUMB;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, THUMB, THUMB);
  return c.toDataURL('image/jpeg', 0.82);
}

/** Danh sách ảnh đã lưu, mới nhất trước. */
export async function listImages() {
  try {
    const all = await dbAll('images');
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/** Lưu ảnh vuông (dataURL). Trả về bản ghi đã lưu. */
export async function saveImage(image) {
  const rec = { id: newId(), image, thumb: await makeThumb(image), createdAt: Date.now() };
  await dbPut('images', rec);
  // giữ kho gọn: xoá ảnh cũ nhất nếu vượt giới hạn
  const all = await listImages();
  for (const old of all.slice(MAX_IMAGES)) await dbDelete('images', old.id);
  return rec;
}

export function deleteImage(id) {
  return dbDelete('images', id);
}
