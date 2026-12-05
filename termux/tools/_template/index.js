// Copy this folder to termux/tools/<your_tool> and edit it.
// Folders starting with "_" are ignored. Restart the agent afterwards.
export default {
  // Unique; letters, digits, "_" or "-" only.
  name: "your_tool",
  // Tell Claude when to use this tool.
  description: "Describe when Claude should use this tool",
  // JSON Schema for the arguments.
  inputSchema: {
    type: "object",
    properties: {
      text: { type: "string", description: "Input text" }
    },
    required: ["text"]
  },
  // Receives the arguments. Return a string or any JSON-serializable value.
  async handler({ text }) {
    return { result: text };
  }
};
