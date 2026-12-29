/*!
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

// Strings, punctuation, and everything else (numbers, true, false, null).
const TOKEN = /"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/gu;

const newLine = (depth: number) => `\n${"  ".repeat(depth)}`;

/**
 * Indent JSON text like `JSON.stringify(JSON.parse(text), undefined, 2)`, but leave numbers as they
 * were written. Going through a parsed value rounds integers beyond `Number.MAX_SAFE_INTEGER` and
 * turns `1.0` into `1`. Strings are still normalized, because the API escapes non-ASCII characters.
 *
 * Throws a `SyntaxError` when the text is not valid JSON.
 */
export const formatJsonText = (text: string): string => {
  JSON.parse(text);

  const tokens = text.match(TOKEN) ?? [];
  let depth = 0;
  let result = "";

  tokens.forEach((token, index) => {
    if (token === "{" || token === "[") {
      depth += 1;
      result += token;
      if (tokens[index + 1] !== "}" && tokens[index + 1] !== "]") {
        result += newLine(depth);
      }
    } else if (token === "}" || token === "]") {
      depth -= 1;
      result += tokens[index - 1] === "{" || tokens[index - 1] === "[" ? token : `${newLine(depth)}${token}`;
    } else if (token === ",") {
      result += `,${newLine(depth)}`;
    } else if (token === ":") {
      result += ": ";
    } else {
      result += token.startsWith('"') ? JSON.stringify(JSON.parse(token)) : token;
    }
  });

  return result;
};

// Keep the value tokens of each top-level field or array item. A provider form edits one field at a time,
// and serializing the other fields through JS numbers can change their values.
export const jsonFields = (text: string) => {
  const tokens = text.match(TOKEN) ?? [];
  const fields = new Map<string, string>();
  const array = tokens[0] === "[";
  let depth = 0;
  let start = array ? 1 : 0;

  for (const [index, token] of tokens.entries()) {
    if (array && depth === 1 && (token === "," || token === "]")) {
      if (start < index) {
        fields.set(String(fields.size), tokens.slice(start, index).join(""));
      }
      start = index + 1;
    } else if (depth === 1 && token === ":") {
      start = index + 1;
    } else if (depth === 1 && (token === "," || token === "}") && start > 0) {
      fields.set(JSON.parse(tokens[start - 2] ?? "") as string, tokens.slice(start, index).join(""));
    }
    if (token === "{" || token === "[") {
      depth += 1;
    } else if (token === "}" || token === "]") {
      depth -= 1;
    }
  }

  return fields;
};

// Match JSON.parse's reviver semantics without converting numeric literals to JS numbers.
// Omit matching object properties, but keep array positions by replacing matches with null.
export const omitJsonString = (text: string, value: string) => {
  JSON.parse(text);
  const tokens = text.match(TOKEN) ?? [];
  const kept: Array<string> = [];
  const keys: Array<Set<string>> = [];
  let omitted = false;

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? "";

    // Dropping a masked duplicate would silently restore the earlier value.
    if (token === "{") {
      keys.push(new Set());
    } else if (token === "}") {
      keys.pop();
    } else if (tokens[index + 1] === ":") {
      const key = JSON.parse(token) as string;
      const current = keys.at(-1);

      if (current?.has(key)) {
        throw new SyntaxError("Duplicate key in connection extra");
      }
      current?.add(key);
    }

    if (tokens[index + 1] === ":" || !token.startsWith('"') || JSON.parse(token) !== value) {
      kept.push(token);
      continue;
    }

    omitted = true;
    if (tokens[index - 1] === ":") {
      kept.splice(-2); // Remove the key and colon, and one adjacent comma if present.
      if (kept.at(-1) === ",") {
        kept.pop();
      } else if (tokens[index + 1] === ",") {
        index += 1;
      }
    } else {
      kept.push("null");
    }
  }

  return { omitted, text: formatJsonText(kept.join("")) };
};

// An invalid Extra cannot be copied safely, especially if it contains masked fields.
export const readConnectionExtra = (extra: string | null, redacted?: string) => {
  const text = extra?.trim() ? extra.trim() : "{}";

  if (!text.startsWith("{")) {
    return undefined;
  }

  try {
    return redacted === undefined
      ? { omitted: false, text: formatJsonText(text) }
      : omitJsonString(text, redacted);
  } catch {
    return undefined;
  }
};

// Check the decimal digits before conversion to Number can round a fraction to an integer.
// The input is a JSON number token or a number input's value (which can start with ".").
export const isIntegerText = (text: string) => {
  const [coefficient = "", exponent = "0"] = text.trim().split(/[eE]/u);
  const digits = coefficient.replace("-", "").replace(".", "");
  const point = coefficient.indexOf(".");
  const decimals = point < 0 ? 0 : coefficient.length - point - 1;
  let end = digits.length;

  while (end > 0 && digits[end - 1] === "0") {
    end -= 1;
  }

  return end === 0 || Number(exponent) >= decimals - (digits.length - end);
};

// The caller has already parsed the JSON. Only a flat list of numeric tokens is valid here.
export const isIntegerArray = (text: string) => {
  const items = text.trim().slice(1, -1).trim();

  return items === "" || items.split(",").every((item) => /^-?\d/u.test(item.trim()) && isIntegerText(item));
};
