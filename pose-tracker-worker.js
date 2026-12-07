let canvas;
let context;
let maskBuf = new Uint8Array(0);
let visitedBuf = new Uint8Array(0);
let queueBuf = new Int32Array(0);

function ensureBuffers(size) {
  if (maskBuf.length < size) {
    maskBuf = new Uint8Array(size);
    visitedBuf = new Uint8Array(size);
    queueBuf = new Int32Array(size);
  }
}

function findBlobs(data, width, height, color, minArea, roi = null) {
  const size = width * height;
  ensureBuffers(size);

  const x0 = roi ? Math.max(0, roi.x0) : 0;
  const y0 = roi ? Math.max(0, roi.y0) : 0;
  const x1 = roi ? Math.min(width - 1, roi.x1) : width - 1;
  const y1 = roi ? Math.min(height - 1, roi.y1) : height - 1;
  const isMagenta = color === 'magenta';

  for (let y = y0; y <= y1; y++) {
    const rowStart = y * width;
    visitedBuf.fill(0, rowStart + x0, rowStart + x1 + 1);
    let offset = (rowStart + x0) * 4;
    for (let x = x0; x <= x1; x++, offset += 4) {
      const r = data[offset], g = data[offset + 1], b = data[offset + 2];
      maskBuf[rowStart + x] = isMagenta
        ? (r > 125 && b > 80 && g < 135 && r > g * 1.3 && b > g * 1.1 ? 1 : 0)
        : (g > 120 && g > r * 1.35 && g > b * 1.15 && r < 190 && b < 190 ? 1 : 0);
    }
  }

  const blobs = [];
  for (let yStart = y0; yStart <= y1; yStart++) {
    const rowStart = yStart * width;
    for (let xStart = x0; xStart <= x1; xStart++) {
      const start = rowStart + xStart;
      if (!maskBuf[start] || visitedBuf[start]) continue;
      let head = 0, tail = 0, area = 0, sumX = 0, sumY = 0;
      let minX = width, minY = height, maxX = 0, maxY = 0;
      queueBuf[tail++] = start;
      visitedBuf[start] = 1;

      while (head < tail) {
        const pixel = queueBuf[head++];
        const x = pixel % width;
        const y = (pixel / width) | 0;
        area++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;

        if (x > x0) {
          const n = pixel - 1;
          if (!visitedBuf[n] && maskBuf[n]) { visitedBuf[n] = 1; queueBuf[tail++] = n; }
        }
        if (x < x1) {
          const n = pixel + 1;
          if (!visitedBuf[n] && maskBuf[n]) { visitedBuf[n] = 1; queueBuf[tail++] = n; }
        }
        if (y > y0) {
          const n = pixel - width;
          if (!visitedBuf[n] && maskBuf[n]) { visitedBuf[n] = 1; queueBuf[tail++] = n; }
        }
        if (y < y1) {
          const n = pixel + width;
          if (!visitedBuf[n] && maskBuf[n]) { visitedBuf[n] = 1; queueBuf[tail++] = n; }
        }
      }

      if (area >= minArea) {
        blobs.push({
          x: sumX / area,
          y: sumY / area,
          area,
          width: maxX - minX + 1,
          height: maxY - minY + 1
        });
      }
    }
  }
  return blobs;
}

function detectMarker(imageData) {
  const { width, height, data } = imageData;
  const magenta = findBlobs(data, width, height, 'magenta', 12)
    .sort((a, b) => b.area - a.area);
  if (!magenta.length) return null;

  const body = magenta[0];
  const markerSize = Math.max(body.width, body.height);
  const ratio = body.width / body.height;
  if (ratio < 0.55 || ratio > 1.45) return null;

  const searchRadius = Math.ceil(markerSize * 0.9);
  const roi = {
    x0: Math.floor(body.x - searchRadius),
    y0: Math.floor(body.y - searchRadius),
    x1: Math.ceil(body.x + searchRadius),
    y1: Math.ceil(body.y + searchRadius)
  };

  let bestGreen = null;
  let bestDist = Infinity;
  const minDist = markerSize * 0.2;
  const maxDist = markerSize * 0.85;
  const green = findBlobs(data, width, height, 'green', 2, roi);
  for (const blob of green) {
    const distance = Math.hypot(blob.x - body.x, blob.y - body.y);
    if (distance >= minDist && distance <= maxDist && distance < bestDist) {
      bestDist = distance;
      bestGreen = blob;
    }
  }
  if (!bestGreen) return null;

  return {
    center: { x: body.x, y: body.y },
    front: { x: bestGreen.x, y: bestGreen.y }
  };
}

self.onmessage = event => {
  const { slot, bitmap, timestamp } = event.data || {};
  if (!bitmap) return;
  try {
    if (!canvas) {
      canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      context = canvas.getContext('2d', { willReadFrequently: true });
    } else if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const marker = detectMarker(context.getImageData(0, 0, canvas.width, canvas.height));
    self.postMessage({ slot, timestamp, width: canvas.width, height: canvas.height, marker });
  } catch (error) {
    self.postMessage({ slot, timestamp, error: error.message || 'Frame processing failed.' });
  } finally {
    bitmap.close();
  }
};
