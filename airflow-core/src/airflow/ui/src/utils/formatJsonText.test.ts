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
import { describe, expect, it } from "vitest";

import { formatJsonText } from "./formatJsonText";

describe("formatJsonText", () => {
  it.each([
    "{}",
    "[]",
    "null",
    '"text"',
    '{"a":{},"b":[],"c":[{}]}',
    ' { "a" : [ 1 , true , null ] , "b" : { "c" : "x" } } ',
    String.raw`{"tricky":"{[,:]} \"quoted\" \\","k:e,y":"\n"}`,
    String.raw`{"\ud55c\uad6d":"tea \u00e9 \/ \ud83d\ude00"}`,
  ])("indents %s like JSON.stringify", (text) => {
    expect(formatJsonText(text)).toBe(JSON.stringify(JSON.parse(text), undefined, 2));
  });

  it("keeps numbers as they were written", () => {
    expect(formatJsonText('{"id":1234567890123456789,"ratio":1.0,"big":[1e400,-0]}')).toBe(
      '{\n  "id": 1234567890123456789,\n  "ratio": 1.0,\n  "big": [\n    1e400,\n    -0\n  ]\n}',
    );
  });

  it("throws on invalid JSON", () => {
    expect(() => formatJsonText('{"a":')).toThrow(SyntaxError);
  });
});
