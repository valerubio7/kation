import { scaledSize } from "./article";

// Downsizes to MAX_PHOTO_SIDE and encodes JPEG ~0.85 (decision L34).
export async function prepareImage(file: File): Promise<Blob> {
	const bitmap = await createImageBitmap(file, {
		imageOrientation: "from-image",
	});
	const { width, height } = scaledSize(bitmap.width, bitmap.height);
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("no canvas");
	// JPEG has no transparency: a PNG's clear pixels would turn black.
	ctx.fillStyle = "#fff";
	ctx.fillRect(0, 0, width, height);
	ctx.drawImage(bitmap, 0, 0, width, height);
	bitmap.close();
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error("encode failed"))),
			"image/jpeg",
			0.85,
		),
	);
}
