/* 纯函数域（lib/core/image.ts 与 lib/core/model.ts）的直接单元测试。
   确保图片文件头解析（PNG / GIF / JPEG / WebP）与模型能力探测在 DSH 运行时退役后
   依然保持高覆盖率与严格纯函数边界。 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  imageKindOfExtension,
  parseImageHeader,
  parseSizeCell,
} from '../../lib/core/image.ts';
import { probeModel, unmetRequirement } from '../../lib/core/model.ts';
import {
  gifBytes,
  htmlBytes,
  jpegBytes,
  pngBytes,
  truncatedBytes,
  webpBytes,
  webpExtendedBytes,
  webpLossyBytes,
} from './fixtures/images.mjs';

test('imageKindOfExtension 识别四种位图扩展名并拒绝其余输入', () => {
  assert.equal(imageKindOfExtension('diagram.png'), 'png');
  assert.equal(imageKindOfExtension('photo.JPG'), 'jpeg');
  assert.equal(imageKindOfExtension('photo.jpeg'), 'jpeg');
  assert.equal(imageKindOfExtension('anim.gif'), 'gif');
  assert.equal(imageKindOfExtension('hero.WebP'), 'webp');
  assert.equal(imageKindOfExtension('vector.svg'), null);
  assert.equal(imageKindOfExtension('no-extension'), null);
});

test('parseSizeCell 识别常见乘号分隔并拒绝非法或非正尺寸', () => {
  assert.deepEqual(parseSizeCell('800×600'), { width: 800, height: 600 });
  assert.deepEqual(parseSizeCell(' 1024 x 768 '), { width: 1024, height: 768 });
  assert.deepEqual(parseSizeCell('640X480'), { width: 640, height: 480 });
  assert.deepEqual(parseSizeCell('320*240'), { width: 320, height: 240 });
  assert.equal(parseSizeCell('0×600'), null);
  assert.equal(parseSizeCell('800×0'), null);
  assert.equal(parseSizeCell('wide×tall'), null);
  assert.equal(parseSizeCell(''), null);
});

test('parseImageHeader 正确解析 PNG / GIF / JPEG / WebP 文件头宽高', () => {
  assert.deepEqual(parseImageHeader(pngBytes(800, 600)), { kind: 'png', width: 800, height: 600 });
  assert.deepEqual(parseImageHeader(gifBytes(320, 240)), { kind: 'gif', width: 320, height: 240 });
  assert.deepEqual(parseImageHeader(jpegBytes(640, 480)), { kind: 'jpeg', width: 640, height: 480 });
  assert.deepEqual(parseImageHeader(webpBytes(512, 256)), { kind: 'webp', width: 512, height: 256 });
  assert.deepEqual(parseImageHeader(webpLossyBytes(400, 300)), { kind: 'webp', width: 400, height: 300 });
  assert.deepEqual(parseImageHeader(webpExtendedBytes(1024, 512)), { kind: 'webp', width: 1024, height: 512 });

  // JPEG 含填充字节、APP0 段、RST0 无长度标记与 SOF2
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
  const rst0 = Buffer.from([0xff, 0xff, 0xd0]);
  const sof2 = Buffer.from([0xff, 0xc2, 0x00, 0x0b, 0x08, 0x01, 0x20, 0x02, 0x40, 0x01, 0x01, 0x11, 0x00]);
  const complexJpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0x00]), app0, rst0, sof2, Buffer.from([0xff, 0xd9])]);
  assert.deepEqual(parseImageHeader(complexJpeg), { kind: 'jpeg', width: 0x0240, height: 0x0120 });

  // GIF87a
  const gif87 = Buffer.from(gifBytes(120, 90));
  gif87.write('GIF87a', 0, 'ascii');
  assert.deepEqual(parseImageHeader(gif87), { kind: 'gif', width: 120, height: 90 });
});

test('parseImageHeader 对坏头、截断头、0 尺寸与 HTML 错误页返回 null', () => {
  assert.equal(parseImageHeader(new Uint8Array(0)), null);
  assert.equal(parseImageHeader(htmlBytes()), null);
  assert.equal(parseImageHeader(truncatedBytes(3)), null);
  assert.equal(parseImageHeader(truncatedBytes(20)), null);
  assert.equal(parseImageHeader(pngBytes(0, 100)), null);

  // 破坏 PNG IHDR 签名与魔数
  const badPngSig = Buffer.from(pngBytes(10, 10));
  badPngSig[1] = 0x00;
  assert.equal(parseImageHeader(badPngSig), null);
  const badPngChunk = Buffer.from(pngBytes(10, 10));
  badPngChunk.write('NOPE', 12, 'ascii');
  assert.equal(parseImageHeader(badPngChunk), null);

  // GIF 坏头 / 0 尺寸 / 过短
  assert.equal(parseImageHeader(Buffer.from('GIF00a\x01\x00\x01\x00')), null);
  assert.equal(parseImageHeader(Buffer.from('GIF89a')), null);
  assert.equal(parseImageHeader(gifBytes(0, 10)), null);

  // JPEG 提前结束 / 坏段长 / 帧截断 / 0 尺寸 / 仅 SOI+EOI
  assert.equal(parseImageHeader(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), null);
  assert.equal(parseImageHeader(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02])), null);
  assert.equal(parseImageHeader(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01])), null);
  assert.equal(parseImageHeader(Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x04, 0x08])), null);
  assert.equal(parseImageHeader(jpegBytes(0, 10)), null);
  assert.equal(parseImageHeader(Buffer.from([0xff, 0xd8, 0xff])), null);

  // WebP 坏块 / 坏签名 / 截断 / 0 尺寸
  assert.equal(parseImageHeader(Buffer.from('RIFF1234NOPEVP8 1234567890')), null);
  assert.equal(parseImageHeader(Buffer.from('RIFF1234WEBPXXXX1234567890')), null);
  assert.equal(parseImageHeader(Buffer.from('RIFF1234')), null);
  assert.equal(parseImageHeader(webpLossyBytes(10, 10).subarray(0, 24)), null);
  const badLossy = Buffer.from(webpLossyBytes(10, 10));
  badLossy[23] = 0x00;
  assert.equal(parseImageHeader(badLossy), null);
  assert.equal(parseImageHeader(webpLossyBytes(0, 10)), null);
  assert.equal(parseImageHeader(webpBytes(10, 10).subarray(0, 22)), null);
  const badLossless = Buffer.from(webpBytes(10, 10));
  badLossless[20] = 0x00;
  assert.equal(parseImageHeader(badLossless), null);
  assert.equal(parseImageHeader(webpExtendedBytes(10, 10).subarray(0, 24)), null);
});

test('probeModel 与 unmetRequirement 覆盖无服务、异常、空 provider 与可用分支', () => {
  const noLlm = probeModel({});
  assert.equal(noLlm.available, false);
  assert.match(noLlm.reason, /ctx\.llm 不在/);

  const getThrows = probeModel({ get: () => { throw new Error('boom'); } });
  assert.equal(getThrows.available, false);
  assert.match(getThrows.reason, /boom/);

  const listThrows = probeModel({
    get: () => ({ listProviders: () => { throw new Error('provider-err'); } }),
  });
  assert.equal(listThrows.available, false);
  assert.match(listThrows.reason, /provider-err/);

  const noListFn = probeModel({ get: () => ({}) });
  assert.equal(noListFn.available, false);
  assert.match(noListFn.reason, /provider 都没注册/);

  const emptyProviders = probeModel({ get: () => ({ listProviders: () => [] }) });
  assert.equal(emptyProviders.available, false);

  const ok = probeModel({
    get: () => ({
      listProviders: () => [
        { id: 'google', name: 'Gemini' },
        { id: 'local', name: 'local' },
        'raw-provider',
      ],
    }),
  });
  assert.equal(ok.available, true);
  assert.deepEqual(ok.providers, ['google（Gemini）', 'local', 'raw-provider']);

  assert.equal(unmetRequirement({}, []), null);
  const unmet = unmetRequirement({}, ['model']);
  assert.equal(unmet.available, false);
  assert.ok(unmet.reason.length > 0);
  assert.equal(unmetRequirement({ get: () => ({ listProviders: () => [{ id: 'g' }] }) }, ['model']), null);
});
