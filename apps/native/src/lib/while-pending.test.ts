import { describe, expect, it } from 'vitest';
import { whilePending } from './while-pending';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('whilePending', () => {
  it('sigue ocupado tras la escritura mientras la relectura no ha llegado', async () => {
    const log: string[] = [];
    const write = deferred();
    const reread = deferred();
    const run = whilePending(
      (p) => log.push(p ? 'on' : 'off'),
      async () => {
        await write.promise;
        log.push('escrito');
        await reread.promise;
        log.push('releido');
      },
    );
    expect(log).toEqual(['on']);
    write.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toEqual(['on', 'escrito']);
    reread.resolve();
    await run;
    expect(log).toEqual(['on', 'escrito', 'releido', 'off']);
  });

  it('se apaga aunque la tarea lance, y deja pasar el error', async () => {
    const log: string[] = [];
    await expect(
      whilePending(
        (p) => log.push(p ? 'on' : 'off'),
        async () => {
          throw new Error('red caída');
        },
      ),
    ).rejects.toThrow('red caída');
    expect(log).toEqual(['on', 'off']);
  });

  it('devuelve lo que devuelve la tarea', async () => {
    await expect(
      whilePending(
        () => {},
        async () => 42,
      ),
    ).resolves.toBe(42);
  });
});
