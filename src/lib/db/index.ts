import { connect, type Db } from "./connect";
import * as schema from "./schema";

/**
 * Conexão única por processo, aberta no primeiro uso (não durante o build).
 * `db` é um atalho que espera a conexão ficar pronta.
 */
const g = globalThis as unknown as { __cfDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  g.__cfDb ??= connect().then((c) => c.db);
  return g.__cfDb;
}

type Lazy<T> = { [K in keyof T]: T[K] };

/**
 * Os métodos de consulta do Drizzle (select, insert, update, delete, transaction...)
 * devolvem construtores "thenable"; aqui eles são encadeados depois da conexão.
 */
export const db: Lazy<Db> = new Proxy({} as Db, {
  get(_t, prop) {
    return (...args: unknown[]) => chain(prop, args);
  },
});

function chain(first: PropertyKey, firstArgs: unknown[]) {
  const steps: { prop: PropertyKey; args: unknown[] }[] = [{ prop: first, args: firstArgs }];
  const run = async () => {
    let cur: unknown = await getDb();
    for (const s of steps) {
      const fn = (cur as Record<PropertyKey, (...a: unknown[]) => unknown>)[s.prop];
      cur = fn.apply(cur, s.args);
    }
    return await cur;
  };
  const proxy: unknown = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === "then") return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej);
      if (prop === "catch") return (rej: (e: unknown) => unknown) => run().catch(rej);
      if (prop === "finally") return (f: () => void) => run().finally(f);
      return (...args: unknown[]) => {
        steps.push({ prop, args });
        return proxy;
      };
    },
  });
  return proxy;
}

export { schema };
