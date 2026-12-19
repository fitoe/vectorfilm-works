/**
 * Zero-dependency JSON Schema (Draft 2020-12 subset) validator for VF-Cinema.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = path.resolve(__dirname, "..", "schemas");
const schemaCache = new Map();

export function loadSchema(name) {
  if (!schemaCache.has(name)) {
    const p = path.join(SCHEMA_DIR, name);
    schemaCache.set(name, JSON.parse(fs.readFileSync(p, "utf8")));
  }
  return schemaCache.get(name);
}

function checkType(val, expected) {
  if (expected === "array") return Array.isArray(val);
  if (expected === "object") return val !== null && typeof val === "object" && !Array.isArray(val);
  if (expected === "integer") return typeof val === "number" && Number.isInteger(val);
  if (expected === "number") return typeof val === "number" && Number.isFinite(val);
  if (expected === "string") return typeof val === "string";
  if (expected === "boolean") return typeof val === "boolean";
  return true;
}

function validateNode(val, schema, loc, errors) {
  if (!schema || typeof schema !== "object") return;

  if (schema.const !== undefined && val !== schema.const) {
    errors.push({ path: loc, code: "schema_const", message: `Expected constant '${schema.const}', got '${val}'.` });
    return;
  }

  if (schema.enum && !schema.enum.includes(val)) {
    errors.push({ path: loc, code: "schema_enum", message: `Value '${val}' not in allowed enum [${schema.enum.join(", ")}].` });
    return;
  }

  if (schema.type && !checkType(val, schema.type)) {
    errors.push({ path: loc, code: "schema_type", message: `Expected type '${schema.type}', got '${Array.isArray(val) ? "array" : typeof val}'.` });
    return;
  }

  if (typeof val === "string") {
    if (schema.minLength !== undefined && val.length < schema.minLength) {
      errors.push({ path: loc, code: "schema_min_length", message: `String length ${val.length} < minLength ${schema.minLength}.` });
    }
  }

  if (typeof val === "number") {
    if (schema.minimum !== undefined && val < schema.minimum) {
      errors.push({ path: loc, code: "schema_minimum", message: `Number ${val} < minimum ${schema.minimum}.` });
    }
    if (schema.maximum !== undefined && val > schema.maximum) {
      errors.push({ path: loc, code: "schema_maximum", message: `Number ${val} > maximum ${schema.maximum}.` });
    }
  }

  if (Array.isArray(val)) {
    if (schema.minItems !== undefined && val.length < schema.minItems) {
      errors.push({ path: loc, code: "schema_min_items", message: `Array length ${val.length} < minItems ${schema.minItems}.` });
    }
    if (schema.maxItems !== undefined && val.length > schema.maxItems) {
      errors.push({ path: loc, code: "schema_max_items", message: `Array length ${val.length} > maxItems ${schema.maxItems}.` });
    }
    if (schema.items) {
      val.forEach((item, idx) => validateNode(item, schema.items, `${loc}[${idx}]`, errors));
    }
  }

  if (val !== null && typeof val === "object" && !Array.isArray(val)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (val[key] === undefined) {
          errors.push({ path: loc, code: "schema_required", message: `Missing required property '${key}'.` });
        }
      }
    }
    if (schema.properties) {
      for (const [k, propSchema] of Object.entries(schema.properties)) {
        if (val[k] !== undefined) {
          validateNode(val[k], propSchema, loc ? `${loc}.${k}` : k, errors);
        }
      }
    }
    if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
      for (const [k, v] of Object.entries(val)) {
        if (!schema.properties || !(k in schema.properties)) {
          validateNode(v, schema.additionalProperties, loc ? `${loc}.${k}` : k, errors);
        }
      }
    }
  }
}

export function validateAgainstSchema(doc, schemaFileName) {
  const schema = loadSchema(schemaFileName);
  const errors = [];
  validateNode(doc, schema, "$", errors);
  return { ok: errors.length === 0, errors };
}
