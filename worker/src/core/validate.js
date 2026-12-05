// Same file lives in termux/lib/validate.js. Keep both in sync (a test checks this).
export const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const TYPES = {
  string: (v) => typeof v === "string",
  number: (v) => typeof v === "number" && Number.isFinite(v),
  integer: (v) => Number.isInteger(v),
  boolean: (v) => typeof v === "boolean",
  array: Array.isArray,
  object: isPlainObject,
  null: (v) => v === null
};

// Basic check of arguments against a tool's inputSchema: arguments must be an
// object, `required` keys must exist and top-level `type`s must match.
// It is not a full JSON Schema validator; tools should still validate what they use.
// Returns a problem description, or null when the arguments look fine.
export function checkArgs(schema, args) {
  if (!isPlainObject(args)) return "arguments must be an object";
  if (!isPlainObject(schema)) return null;
  for (const key of Array.isArray(schema.required) ? schema.required : []) {
    if (!Object.hasOwn(args, key)) return `missing required argument "${key}"`;
  }
  for (const [key, spec] of Object.entries(isPlainObject(schema.properties) ? schema.properties : {})) {
    if (!Object.hasOwn(args, key) || !isPlainObject(spec) || !spec.type) continue;
    const types = [].concat(spec.type);
    if (!types.some((t) => Object.hasOwn(TYPES, t) && TYPES[t](args[key]))) {
      return `argument "${key}" must be ${types.join(" or ")}`;
    }
  }
  return null;
}
