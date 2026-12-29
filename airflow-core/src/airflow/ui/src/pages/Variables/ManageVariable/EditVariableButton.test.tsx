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
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "src/i18n/config";
import { Wrapper } from "src/utils/Wrapper";

import adminLocale from "../../../../public/i18n/locales/en/admin.json";
import EditVariableButton from "./EditVariableButton";

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));

vi.mock("src/queries/useConfig.tsx", () => ({ useConfig: () => false }));
vi.mock("openapi/queries", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useVariableServicePatchVariable: () => ({ isPending: false, mutate }),
}));

const editor = (value: string) => (
  <EditVariableButton
    disabled={false}
    variable={{ description: "", is_encrypted: false, key: "config", team_name: null, value }}
  />
);

const openEditor = async (value: string) => {
  render(editor(value), { wrapper: Wrapper });
  fireEvent.click(screen.getByRole("button"));

  return screen.findByRole<HTMLTextAreaElement>("textbox", { name: /Value/u });
};

const save = async () => {
  const button = screen.getByRole("button", { name: "Save" });

  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(mutate).toHaveBeenCalledOnce());
};

describe("EditVariableButton", () => {
  it("keeps the original comparison value when the list refreshes during an edit", async () => {
    const { rerender } = render(editor('{"id":1234567890123456789}'), { wrapper: Wrapper });

    fireEvent.click(screen.getByRole("button"));
    fireEvent.change(await screen.findByRole("textbox", { name: "Description" }), {
      target: { value: "new" },
    });
    rerender(editor('{"id":1234567890123456790}'));
    expect(screen.getByRole("textbox", { name: "Description" })).toHaveValue("new");
    await save();

    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["description"] }));
  });

  beforeEach(() => {
    mutate.mockClear();
    i18n.addResourceBundle("en", "admin", adminLocale, true, true);
  });

  it("preserves a large integer in the PATCH request when editing a sibling field", async () => {
    const input = await openEditor('{"id":1234567890123456789,"region":"eu"}');

    fireEvent.change(input, { target: { value: input.value.replace('"eu"', '"us"') } });
    fireEvent.blur(input);
    await save();

    expect(mutate).toHaveBeenCalledWith({
      requestBody: { key: "config", value: '{\n  "id": 1234567890123456789,\n  "region": "us"\n}' },
      updateMask: ["value"],
      variableKey: "config",
    });
  });

  it("excludes value from the update mask when editing only the description", async () => {
    await openEditor('{"id":1234567890123456789}');
    fireEvent.change(screen.getByRole("textbox", { name: "Description" }), { target: { value: "new" } });
    await save();

    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["description"] }));
  });

  it.each([
    ['{"ratio":1.0}', '{\n  "ratio": 1.0\n}'],
    ["1234567890123456789", "1234567890123456789"],
    ["plain text", "plain text"],
  ])("preserves %s on open", async (value, expected) => {
    expect(await openEditor(value)).toHaveValue(expected);
  });
});
