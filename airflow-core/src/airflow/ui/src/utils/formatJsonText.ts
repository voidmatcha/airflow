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
