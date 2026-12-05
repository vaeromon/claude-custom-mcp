import { DurableObject } from "cloudflare:workers";

export class Store extends DurableObject {
  async read() {
    return (await this.ctx.storage.get("termux")) ?? null;
  }

  async write(data) {
    await this.ctx.storage.put("termux", data);
  }

  async consume(id, exp) {
    const now = Date.now() / 1000;
    const used = await this.ctx.storage.list({ prefix: "used:" });
    if (used.has(`used:${id}`)) return false;
    for (const [key, expiry] of used) {
      if (expiry < now) await this.ctx.storage.delete(key);
    }
    await this.ctx.storage.put(`used:${id}`, exp);
    return true;
  }
}

export function getStore(env) {
  return env.STORE.get(env.STORE.idFromName("main"));
}
