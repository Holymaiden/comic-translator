import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { OVERLAY_SCRIPT } from './overlay-script';

// The script runs inside a web page, so it is exercised against a real DOM.
const posted: any[] = [];

beforeAll(() => GlobalRegistrator.register({ url: 'https://reader.example.com/ch1' }));
afterAll(() => GlobalRegistrator.unregister());

function addImage(src: string, natural: number, shown = 360) {
  const img = document.createElement('img');
  img.src = src;
  Object.defineProperties(img, {
    complete: { value: true },
    naturalWidth: { value: natural },
    naturalHeight: { value: natural },
  });
  img.getBoundingClientRect = () => ({ left: 0, top: 0, width: shown, height: shown }) as DOMRect;
  document.body.appendChild(img);
  return img;
}

const ct = () => (window as any).__ct;
const block = { rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 }, text: '<img src=x onerror=alert(1)>', background: '#ffffff', color: '#111111' };
const boxes = () => [...document.querySelectorAll('div[translate="no"] > div')] as HTMLElement[];

describe('overlay script', () => {
  beforeEach(() => {
    ct()?.stop();
    delete (window as any).__ct;
    document.body.innerHTML = '';
    posted.length = 0;
    (window as any).ReactNativeWebView = { postMessage: (data: string) => posted.push(JSON.parse(data)) };
    new Function(OVERLAY_SCRIPT)();
  });

  test('reports only comic-sized https images, once each', () => {
    addImage('https://cdn.example.com/page1.jpg', 900);
    addImage('https://cdn.example.com/icon.png', 64);
    addImage('https://cdn.example.com/thumb.jpg', 900, 120);
    addImage('http://cdn.example.com/insecure.jpg', 900);
    ct().start();
    ct().start();
    expect(posted).toHaveLength(1);
    expect(posted[0].images).toEqual([{ id: expect.any(String), url: 'https://cdn.example.com/page1.jpg' }]);
  });

  test('sends the pixels of blob: images, which only the page can read', () => {
    Object.assign((window as any).HTMLCanvasElement.prototype, {
      getContext: () => ({ drawImage() {} }),
      toDataURL: () => 'data:image/jpeg;base64,QUJD',
    });
    addImage('blob:https://reader.example.com/1234', 900);
    ct().start();
    expect(posted[0].images).toEqual([{ id: expect.any(String), url: 'blob:https://reader.example.com/1234', data: 'QUJD' }]);
  });

  test('draws translations as text, never as markup', () => {
    addImage('https://cdn.example.com/page1.jpg', 900);
    ct().start();
    ct().render(posted[0].images[0].id, [block]);
    expect(boxes()).toHaveLength(1);
    expect(boxes()[0].textContent).toBe(block.text);
    expect(boxes()[0].querySelector('img')).toBeNull();
  });

  test('drops old boxes and late answers when the page picture changes', () => {
    const img = addImage('https://cdn.example.com/page1.jpg', 900);
    ct().start();
    const first = posted[0].images[0].id;
    ct().render(first, [block]);
    img.src = 'https://cdn.example.com/page2.jpg';
    ct().render(first, [block]);
    expect(boxes()).toHaveLength(0);
    ct().start();
    expect(posted[1].images[0].url).toBe('https://cdn.example.com/page2.jpg');
    expect(posted[1].images[0].id).not.toBe(first);
  });

  test('hides boxes of a previous page that the reader keeps but no longer shows', async () => {
    const img = addImage('https://cdn.example.com/page1.jpg', 900);
    ct().start();
    img.checkVisibility = () => false;
    ct().render(posted[0].images[0].id, [block]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(boxes()[0].style.display).toBe('none');
  });

  test('sends the pictures of the next three numbered pages', async () => {
    window.history.pushState({}, '', '/g/7/1/');
    const asked: string[] = [];
    window.fetch = (async (address: string) => {
      asked.push(address);
      const n = address.split('/').at(-2);
      return new Response(`<section id="c"><img src="https://cdn.example.com/${n}.jpg"></section>`);
    }) as unknown as typeof fetch;
    const section = document.createElement('section');
    section.id = 'c';
    document.body.appendChild(section);
    section.appendChild(addImage('https://cdn.example.com/1.jpg', 900));
    ct().start();
    ct().prefetch();
    ct().prefetch();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toEqual([2, 3, 4].map((n) => `https://reader.example.com/g/7/${n}/`));
    const ahead = posted.filter((message) => message.prefetch);
    expect(ahead.map((message) => message.images[0].url)).toEqual([2, 3, 4].map((n) => `https://cdn.example.com/${n}.jpg`));
  });

  test('a tapped box switches between translation and original', () => {
    addImage('https://cdn.example.com/page1.jpg', 900);
    ct().start();
    ct().render(posted[0].images[0].id, [{ ...block, original: '你好' }]);
    boxes()[0].click();
    expect(boxes()[0].textContent).toBe('你好');
    boxes()[0].click();
    expect(boxes()[0].textContent).toBe(block.text);
  });

  test('shows the original again and removes everything on stop', () => {
    addImage('https://cdn.example.com/page1.jpg', 900);
    ct().start();
    ct().render(posted[0].images[0].id, [block]);
    ct().setVisible(false);
    expect(boxes()[0].style.visibility).toBe('hidden');
    ct().stop();
    expect(document.querySelector('div[translate="no"]')).toBeNull();
  });

  test('reads a canvas page and reads it again after a page turn', () => {
    let pixel = 1;
    Object.assign((window as any).HTMLCanvasElement.prototype, {
      getContext: () => ({
        drawImage() {},
        getImageData: () => ({ data: Uint8Array.from({ length: 1024 }, (_, i) => (i < 4 ? pixel : 0)) }),
      }),
      toDataURL: () => 'data:image/jpeg;base64,QUJD',
    });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 900;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 360 }) as DOMRect;
    document.body.appendChild(canvas);
    ct().start();
    ct().start();
    expect(posted).toHaveLength(1);
    expect(posted[0].images[0].url).toStartWith('canvas:');
    pixel = 2;
    ct().start();
    expect(posted).toHaveLength(2);
    expect(posted[1].images[0].url).not.toBe(posted[0].images[0].url);
  });

  test('a block with a balloon paints its outline behind the text', () => {
    addImage('https://cdn.example.com/page1.jpg', 900);
    ct().start();
    ct().render(posted[0].images[0].id, [{ ...block, bubble: { rect: { x: 0, y: 0, w: 0.5, h: 0.5 }, outline: [[0, 0], [100, 0], [50, 100]] } }]);
    const [paint, text] = boxes();
    expect(paint.style.cssText).toContain('polygon(0% 0%');
    expect(text.style.backgroundImage).toBeFalsy();
    ct().setVisible(false);
    expect(paint.style.visibility).toBe('hidden');
    ct().stop();
    expect(document.querySelector('div[translate="no"]')).toBeNull();
  });

  test('says so when the site forbids reading its canvas', () => {
    Object.assign((window as any).HTMLCanvasElement.prototype, {
      getContext: () => {
        throw new TypeError('locked');
      },
    });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 900;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 360 }) as DOMRect;
    document.body.appendChild(canvas);
    ct().start();
    ct().start();
    expect(posted).toHaveLength(1);
    expect(posted[0].locked).toBe(true);
  });
});
