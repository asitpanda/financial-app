import { ConflictException } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { isDeepStrictEqual } from 'node:util';

type MockWrite = {
  validate: Array<() => boolean>;
  commit: Array<() => void>;
};

const scope = new AsyncLocalStorage<MockWrite>();
const stores: Array<{
  run<T>(work: () => Promise<T>): Promise<T>;
}> = [];
let pending: Promise<void> = Promise.resolve();

export function createMockStore<T>(initial: T[]): T[] {
  const committed = structuredClone(initial);
  const local = new AsyncLocalStorage<T[]>();
  stores.push({
    run<R>(work: () => Promise<R>): Promise<R> {
      const original = structuredClone(committed);
      const staged = structuredClone(committed);
      const write = scope.getStore();
      if (!write) throw new Error('Mock write context is missing.');
      write.validate.push(() => isDeepStrictEqual(committed, original));
      write.commit.push(() => {
        committed.splice(0, committed.length, ...staged);
      });
      return local.run(staged, work);
    },
  });
  return new Proxy(committed, {
    get(_target, key) {
      const current = local.getStore() ?? committed;
      const value = Reflect.get(current, key);
      return typeof value === 'function' ? value.bind(current) : value;
    },
    set(_target, key, value) {
      return Reflect.set(local.getStore() ?? committed, key, value);
    },
    deleteProperty(_target, key) {
      return Reflect.deleteProperty(local.getStore() ?? committed, key);
    },
  });
}

export async function runMockUnitOfWork<T>(work: () => Promise<T>): Promise<T> {
  if (scope.getStore()) return work();
  const previous = pending;
  let release: () => void;
  pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await scope.run({ validate: [], commit: [] }, async () => {
      const enter = (index: number): Promise<T> =>
        index < stores.length
          ? stores[index].run(() => enter(index + 1))
          : work();
      const result = await enter(0);
      const write = scope.getStore();
      if (!write || !write.validate.every((validate) => validate())) {
        throw new ConflictException(
          'Mock financial data changed during this operation. Refresh and retry.',
        );
      }
      write.commit.forEach((commit) => commit());
      return result;
    });
  } finally {
    release();
  }
}
