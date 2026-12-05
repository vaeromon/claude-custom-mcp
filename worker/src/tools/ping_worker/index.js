export default {
  name: "ping_worker",
  description: "Check that the Cloudflare Worker is up",
  inputSchema: { type: "object", properties: {} },
  async handler() {
    return { status: "up", server: "cloudflare-workers", time: new Date().toISOString() };
  }
};
