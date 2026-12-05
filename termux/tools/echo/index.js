export default {
  name: "echo",
  description: "Return the given text unchanged. Useful to test the Termux tool path end to end.",
  inputSchema: {
    type: "object",
    properties: { text: { type: "string", description: "Text to echo back" } },
    required: ["text"]
  },
  async handler({ text }) {
    return { result: text };
  }
};
