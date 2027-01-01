
const MAX_COMPRESSED_BYTES = 1_000_000;
const MAX_DIMENSION = 1440;

function canvasBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Your browser could not compress this image."));
    }, "image/jpeg", quality);
  });
}

// Compresses locally before encryption so the D1-backed starter photo store
// stays within D1's 2 MB maximum string/row size. Original file bytes are never uploaded.
export async function preparePhoto(file) {
  if (!(file instanceof Blob) || !file.type.startsWith("image/")) {
    throw new Error("Choose a valid image file.");
  }
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
  if (file.type.toLowerCase() === "image/gif") {
    // Re-encoding would freeze the animation, so keep the original bytes.
    if (file.size > MAX_COMPRESSED_BYTES) throw new Error("Choose a GIF under 1 MB.");
    return new Uint8Array(await file.arrayBuffer());
  }
  if (!globalThis.createImageBitmap || typeof document === "undefined") {
    throw new Error("This browser does not support local photo compression.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Could not prepare the photo for encryption.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let blob = null;
    for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
      blob = await canvasBlob(canvas, quality);
      if (blob.size <= MAX_COMPRESSED_BYTES) break;
      canvas.width = Math.max(1, Math.round(canvas.width * 0.82));
      canvas.height = Math.max(1, Math.round(canvas.height * 0.82));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }
    if (!blob || blob.size > MAX_COMPRESSED_BYTES) {
      throw new Error("This photo is too detailed to fit the private-space limit. Choose a smaller image.");
    }
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap.close?.();
  }
}
