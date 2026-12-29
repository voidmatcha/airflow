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

import { formatJsonText, isIntegerText, jsonFields, omitJsonString } from "./formatJsonText";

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

describe("jsonFields", () => {
  it("keeps nested numbers and ignores punctuation inside strings", () => {
    const fields = jsonFields(
      String.raw`{"key\":,":[1.0, {"id": 1234567890123456789}], "str":"},:","last":-0}`,
    );

    expect([...fields]).toEqual([
      ['key":,', '[1.0,{"id":1234567890123456789}]'],
      ["str", '"},:"'],
      ["last", "-0"],
    ]);
  });
});

describe("omitJsonString", () => {
  it.each([
    '{"first":"***","middle":"***","last":"***"}',
    '{"a":1,"b":"***","c":2,"d":"***","e":"***"}',
    String.raw`{"***":"keep","a":"\u002a**","b":[1,"***",{"c":"***"}]}`,
    '{"nested":{"***":"visible","k":"***"},"keep":"prefix ***"}',
    '{"***":"not a masked value"}',
  ])("matches the redaction reviver for %s", (text) => {
    const result = omitJsonString(text, "***");
    const expected = JSON.parse(text, (_key, value: unknown) =>
      value === "***" ? undefined : value,
    ) as unknown;

    expect(result.text).toBe(JSON.stringify(expected, undefined, 2));
    expect(result.omitted).toBe(result.text !== formatJsonText(text));
  });
});

describe("isIntegerText", () => {
  it.each(["1.0", "1.20e2", "-10e-1", "0.0e-400", "1234567890123456789", ".5e1"])("accepts %s", (value) => {
    expect(isIntegerText(value)).toBe(true);
  });

  it.each(["1.0000000000000001", "9007199254740992.5", "-1e-400", ".5", "12e-2"])("rejects %s", (value) => {
    expect(isIntegerText(value)).toBe(false);
  });
});
