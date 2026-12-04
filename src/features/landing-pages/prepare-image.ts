import { IMAGE_LIMIT, IMAGE_TYPES } from "./catalog";

export async function prepareLandingImage(file: File) {
  if (!IMAGE_TYPES.includes(file.type) || file.size === 0 || file.size > 25 * 1024 * 1024) {
    throw new Error("Selecione uma imagem JPG, PNG ou WebP de até 25 MB.");
  }

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Não foi possível abrir esta imagem. Escolha outro arquivo.");
  });
  try {
    const maxSide = 1920;
    if (file.size <= IMAGE_LIMIT && Math.max(bitmap.width, bitmap.height) <= maxSide) return file;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar esta imagem.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55, 0.4]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.type === "image/webp" && blob.size <= IMAGE_LIMIT) {
        return new File([blob], "imagem.webp", { type: blob.type });
      }
    }
    throw new Error("A imagem continua acima de 512 KB. Escolha um arquivo menor.");
  } finally {
    bitmap.close();
  }
}
