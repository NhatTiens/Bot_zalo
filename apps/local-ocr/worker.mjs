import { createWorker, OEM, PSM } from 'tesseract.js';
import vie from '@tesseract.js-data/vie';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { validatePicture } from './engine.mjs';
if (!process.send) process.exit(1);
process.on('disconnect', () => process.exit(0));
process.once('message', async (bytes) => {
  let worker;
  try {
    const { w, h } = validatePicture(bytes);
    const page =
      bytes[0] === 255
        ? jpeg.decode(bytes, { maxResolutionInMP: 8, maxMemoryUsageInMB: 160, tolerantDecoding: false })
        : PNG.sync.read(bytes, { checkCRC: true });
    if (page.width !== w || page.height !== h) throw Error();
    // Composite alpha on white and improve readability of dark-mode screenshots.
    const data = page.data;
    let mean = 0;
    for (let i = 0; i < data.length; i += 4) {
      const light =
        ((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) * data[i + 3]) / 255 +
        255 -
        data[i + 3];
      data[i] = data[i + 1] = data[i + 2] = Math.round(light);
      data[i + 3] = 255;
      mean += light;
    }
    if (mean / (w * h) < 110)
      for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 255 - data[i];
    const image = PNG.sync.write({ width: w, height: h, data }, { colorType: 0 });
    worker = await createWorker('vie', OEM.LSTM_ONLY, {
      langPath: vie.langPath,
      cacheMethod: 'none',
      gzip: true,
      logger: () => {},
      errorHandler: () => {},
    });
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, user_defined_dpi: '220' });
    const { data: r } = await worker.recognize(image);
    const text = r.text
      .normalize('NFC')
      .replace(/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/gu, '')
      .trim();
    if (!text || text.length > 12000) throw Error();
    process.send({ text, confidence: Math.round(r.confidence) });
  } catch {
    process.send?.({ failed: true });
  } finally {
    await worker?.terminate();
  }
});
